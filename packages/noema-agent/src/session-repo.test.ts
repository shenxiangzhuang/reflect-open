import { describe, expect, it } from 'vitest'
import { AgentSessionRepo, type AgentSessionPersistence } from './session-repo'

class MemoryPersistence implements AgentSessionPersistence {
  readonly files = new Map<string, string>()

  async list(): Promise<string[]> {
    return [...this.files.values()]
  }

  async create(sessionId: string, header: string): Promise<void> {
    this.files.set(sessionId, `${header}\n`)
  }

  async append(sessionId: string, entry: string): Promise<void> {
    this.files.set(sessionId, `${this.files.get(sessionId) ?? ''}${entry}\n`)
  }
}

const mentor = {
  noteId: 'note-1',
  notePath: 'notes/one.md',
  role: 'mentor' as const,
  agentId: 'mentor',
}

describe('AgentSessionRepo', () => {
  it('restores full pi session history from append-only persistence', async () => {
    const persistence = new MemoryPersistence()
    const session = await new AgentSessionRepo(persistence).getOrCreate(mentor)
    await session.appendCustomEntry('noema.user_message', { text: 'hello' })

    const restored = await new AgentSessionRepo(persistence).getOrCreate(mentor)
    const entries = await restored.getEntries()

    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ type: 'custom', customType: 'noema.user_message' })
  })

  it('creates independent sessions for each note and Domain Agent', async () => {
    const persistence = new MemoryPersistence()
    const repo = new AgentSessionRepo(persistence)
    await repo.getOrCreate(mentor)
    await repo.getOrCreate({ ...mentor, role: 'domain', agentId: 'general' })
    await repo.getOrCreate({ ...mentor, noteId: 'note-2', notePath: 'notes/two.md' })

    expect(await repo.list()).toHaveLength(3)
    expect(persistence.files).toHaveLength(3)
  })
})
