import {
  Session,
  SessionError,
  uuidv7,
  type SessionMetadata,
  type SessionStorage,
  type SessionTreeEntry,
} from '@earendil-works/pi-agent-core'
import { agentSessionKey } from './session-key'
import type { AgentSessionRole } from './types'

export interface AgentSessionBinding {
  readonly noteId: string
  readonly notePath: string
  readonly role: AgentSessionRole
  readonly agentId: string
}

export interface AgentSessionMetadata extends SessionMetadata, AgentSessionBinding {}

export interface AgentSessionPersistence {
  list(): Promise<readonly string[]>
  create(sessionId: string, header: string): Promise<void>
  append(sessionId: string, entry: string): Promise<void>
}

interface SessionHeader extends AgentSessionMetadata {
  readonly type: 'noema.session'
  readonly version: 1
}

export class AgentSessionRepo {
  private readonly records = new Map<string, AgentSessionMetadata>()
  private readonly sessions = new Map<string, Session<AgentSessionMetadata>>()
  private initialized = false

  constructor(private readonly persistence: AgentSessionPersistence) {}

  async getOrCreate(binding: AgentSessionBinding): Promise<Session<AgentSessionMetadata>> {
    await this.initialize()
    const key = sessionKey(binding)
    const metadata = this.records.get(key)
    if (metadata !== undefined) {
      return await this.open(metadata)
    }

    const header: SessionHeader = {
      type: 'noema.session',
      version: 1,
      id: uuidv7(),
      createdAt: new Date().toISOString(),
      ...binding,
    }
    await this.persistence.create(header.id, JSON.stringify(header))
    const session = new Session(new AppendOnlySessionStorage(this.persistence, header, []))
    this.records.set(key, header)
    this.sessions.set(header.id, session)
    return session
  }

  async list(): Promise<AgentSessionMetadata[]> {
    await this.initialize()
    return [...this.records.values()].sort((left, right) =>
      right.createdAt.localeCompare(left.createdAt),
    )
  }

  private async initialize(): Promise<void> {
    if (this.initialized) return
    for (const content of await this.persistence.list()) {
      const parsed = parseSession(content)
      if (parsed === null) continue
      const storage = new AppendOnlySessionStorage(this.persistence, parsed.header, parsed.entries)
      const session = new Session(storage)
      this.records.set(sessionKey(parsed.header), parsed.header)
      this.sessions.set(parsed.header.id, session)
    }
    this.initialized = true
  }

  private async open(metadata: AgentSessionMetadata): Promise<Session<AgentSessionMetadata>> {
    const session = this.sessions.get(metadata.id)
    if (session === undefined) {
      throw new SessionError('not_found', `Session not found: ${metadata.id}`)
    }
    return session
  }
}

class AppendOnlySessionStorage implements SessionStorage<AgentSessionMetadata> {
  private readonly entries: SessionTreeEntry[]
  private readonly byId: Map<string, SessionTreeEntry>
  private readonly labelsById = new Map<string, string>()
  private leafId: string | null = null

  constructor(
    private readonly persistence: AgentSessionPersistence,
    private readonly metadata: AgentSessionMetadata,
    entries: readonly SessionTreeEntry[],
  ) {
    this.entries = [...entries]
    this.byId = new Map(entries.map((entry) => [entry.id, entry]))
    for (const entry of entries) this.acceptEntry(entry)
  }

  async getMetadata(): Promise<AgentSessionMetadata> {
    return this.metadata
  }

  async getLeafId(): Promise<string | null> {
    return this.leafId
  }

  async setLeafId(leafId: string | null): Promise<void> {
    if (leafId !== null && !this.byId.has(leafId)) {
      throw new SessionError('not_found', `Entry ${leafId} not found`)
    }
    await this.appendEntry({
      type: 'leaf',
      id: await this.createEntryId(),
      parentId: this.leafId,
      timestamp: new Date().toISOString(),
      targetId: leafId,
    })
  }

  async createEntryId(): Promise<string> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const id = uuidv7().slice(-8)
      if (!this.byId.has(id)) return id
    }
    return uuidv7()
  }

  async appendEntry(entry: SessionTreeEntry): Promise<void> {
    await this.persistence.append(this.metadata.id, JSON.stringify(entry))
    this.entries.push(entry)
    this.byId.set(entry.id, entry)
    this.acceptEntry(entry)
  }

  async getEntry(id: string): Promise<SessionTreeEntry | undefined> {
    return this.byId.get(id)
  }

  async findEntries<SessionType extends SessionTreeEntry['type']>(
    type: SessionType,
  ): Promise<Array<Extract<SessionTreeEntry, { type: SessionType }>>> {
    return this.entries.filter(
      (entry): entry is Extract<SessionTreeEntry, { type: SessionType }> => entry.type === type,
    )
  }

  async getLabel(id: string): Promise<string | undefined> {
    return this.labelsById.get(id)
  }

  async getPathToRoot(leafId: string | null): Promise<SessionTreeEntry[]> {
    if (leafId === null) return []
    const path: SessionTreeEntry[] = []
    let current = this.byId.get(leafId)
    if (current === undefined) {
      throw new SessionError('not_found', `Entry ${leafId} not found`)
    }
    while (current !== undefined) {
      path.unshift(current)
      if (current.parentId === null) break
      current = this.byId.get(current.parentId)
      if (current === undefined) {
        throw new SessionError('invalid_session', 'Session entry has a missing parent')
      }
    }
    return path
  }

  async getEntries(): Promise<SessionTreeEntry[]> {
    return [...this.entries]
  }

  private acceptEntry(entry: SessionTreeEntry): void {
    if (entry.type === 'label') {
      const label = entry.label?.trim()
      if (label) this.labelsById.set(entry.targetId, label)
      else this.labelsById.delete(entry.targetId)
    }
    this.leafId = entry.type === 'leaf' ? entry.targetId : entry.id
  }
}

function parseSession(
  content: string,
): { header: SessionHeader; entries: SessionTreeEntry[] } | null {
  const lines = content.split('\n').filter((line) => line.trim() !== '')
  if (lines.length === 0) return null
  const header = parseHeader(lines[0]!)
  if (header === null) return null
  const entries: SessionTreeEntry[] = []
  for (const line of lines.slice(1)) {
    const entry = parseEntry(line)
    if (entry === null) return null
    entries.push(entry)
  }
  return { header, entries }
}

function parseHeader(line: string): SessionHeader | null {
  const value = parseRecord(line)
  if (
    value === null ||
    value.type !== 'noema.session' ||
    value.version !== 1 ||
    typeof value.id !== 'string' ||
    typeof value.createdAt !== 'string' ||
    typeof value.noteId !== 'string' ||
    typeof value.notePath !== 'string' ||
    (value.role !== 'mentor' && value.role !== 'domain') ||
    typeof value.agentId !== 'string'
  ) {
    return null
  }
  return {
    type: 'noema.session',
    version: 1,
    id: value.id,
    createdAt: value.createdAt,
    noteId: value.noteId,
    notePath: value.notePath,
    role: value.role,
    agentId: value.agentId,
  }
}

function parseEntry(line: string): SessionTreeEntry | null {
  const value = parseRecord(line)
  if (
    value === null ||
    typeof value.type !== 'string' ||
    typeof value.id !== 'string' ||
    (value.parentId !== null && typeof value.parentId !== 'string') ||
    typeof value.timestamp !== 'string'
  ) {
    return null
  }
  return value as unknown as SessionTreeEntry
}

function parseRecord(line: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(line)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function sessionKey(binding: AgentSessionBinding): string {
  return agentSessionKey(binding.noteId, binding.role, binding.agentId)
}
