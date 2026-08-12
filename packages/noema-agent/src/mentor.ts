import {
  AgentHarness,
  type AgentTool,
  type AgentToolResult,
  type ExecutionEnv,
} from '@earendil-works/pi-agent-core'
import type { AssistantMessage, Models } from '@earendil-works/pi-ai'
import { Type, type Static, type TSchema } from 'typebox'
import { buildReadonlyNoteTools } from './note-tools'
import {
  buildDomainRequest,
  buildDomainSystemPrompt,
  buildMentorSystemPrompt,
  buildRouterRequest,
} from './prompts'
import type { AgentSessionRepo } from './session-repo'
import type {
  DomainAgentProfile,
  MentorRequest,
  MentorResponse,
  NoemaAgentConfig,
  ReadonlyNoteTools,
} from './types'

interface HarnessRecord {
  readonly harness: AgentHarness
  readonly sessionId: string
}

interface Delegation {
  readonly profile?: DomainAgentProfile
  readonly text: string
}

// ponytail: Agents only receive explicit note tools. Add a real environment if a future
// user-approved capability needs filesystem or shell access.
const NO_CAPABILITIES_ENV = { cwd: '/' } as ExecutionEnv

export class NoteMentor {
  private readonly harnesses = new Map<string, HarnessRecord>()
  private queue = Promise.resolve()
  private active:
    | { config: NoemaAgentConfig; request: MentorRequest; delegation?: Delegation }
    | undefined

  constructor(
    private readonly models: Models,
    private readonly sessions: AgentSessionRepo,
    private readonly notes: ReadonlyNoteTools,
  ) {}

  async respond(config: NoemaAgentConfig, request: MentorRequest): Promise<MentorResponse> {
    if (request.private) throw new Error('Private notes cannot be sent to an Agent.')
    if (request.prompt.trim() === '') throw new Error('Mentor requests require a prompt.')

    const previous = this.queue
    let release = () => {}
    this.queue = new Promise<void>((resolve) => {
      release = resolve
    })
    await previous

    try {
      this.active = { config, request }
      const mentor = await this.harness(config, request, config.mentor.id, 'mentor')
      assertSucceeded(await mentor.prompt(buildRouterRequest(request)), 'Mentor routing failed')
      const delegation = this.active.delegation
      if (delegation === undefined) {
        throw new Error('Mentor did not delegate the request.')
      }
      return {
        runId: crypto.randomUUID(),
        notePath: request.notePath,
        kind: request.kind,
        text: delegation.text,
        ...(delegation.profile === undefined
          ? {}
          : {
              sourceAgent: {
                id: delegation.profile.id,
                name: delegation.profile.name,
                ...(delegation.profile.avatar === undefined
                  ? {}
                  : { avatar: delegation.profile.avatar }),
                ...(delegation.profile.model === undefined
                  ? {}
                  : { model: delegation.profile.model }),
              },
            }),
        ...(request.selection === undefined
          ? {}
          : { anchor: { from: request.selection.from, to: request.selection.to } }),
      }
    } finally {
      this.active = undefined
      release()
    }
  }

  abort(): void {
    for (const { harness } of this.harnesses.values()) void harness.abort()
  }

  private async harness(
    config: NoemaAgentConfig,
    request: MentorRequest,
    agentId: string,
    role: 'domain' | 'mentor',
  ): Promise<AgentHarness> {
    const profile =
      role === 'mentor'
        ? config.mentor
        : config.domains.find((candidate) => candidate.id === agentId)
    if (profile === undefined) throw new Error(`Unknown Domain Agent: ${agentId}`)
    if (profile.model === undefined) throw new Error(`Configure a model for ${profile.name}.`)
    const model = this.models.getModel(profile.model.providerId, profile.model.modelId)
    if (model === undefined) {
      throw new Error(`Model is unavailable: ${profile.model.providerId}/${profile.model.modelId}`)
    }

    const session = await this.sessions.getOrCreate({
      noteId: request.noteId,
      notePath: request.notePath,
      role,
      agentId,
    })
    const sessionId = (await session.getMetadata()).id
    const key = `${request.noteId}:${role}:${agentId}`
    const cached = this.harnesses.get(key)
    if (cached?.sessionId === sessionId) {
      if (cached.harness.getModel() !== model) await cached.harness.setModel(model)
      return cached.harness
    }
    if (cached !== undefined) void cached.harness.abort()

    const tools = role === 'mentor' ? this.mentorTools() : buildReadonlyNoteTools(this.notes)
    const harness = new AgentHarness({
      env: NO_CAPABILITIES_ENV,
      session,
      models: this.models,
      model,
      tools,
      activeToolNames: tools.map((candidate) => candidate.name),
      systemPrompt:
        role === 'mentor'
          ? () => buildMentorSystemPrompt(this.requireActive().config)
          : () =>
              buildDomainSystemPrompt(
                profile as DomainAgentProfile,
                this.requireActive().config.language,
              ),
    })
    this.harnesses.set(key, { harness, sessionId })
    return harness
  }

  private mentorTools(): AgentTool[] {
    return [
      tool({
        name: 'delegate_to_domain',
        label: 'Consult Domain Agent',
        description: 'Delegate the request to exactly one enabled Domain Agent.',
        parameters: Type.Object({
          agentId: Type.String(),
          task: Type.String(),
        }),
        execute: async (_id, params) => await this.delegate(params.agentId, params.task),
      }),
      tool({
        name: 'stay_silent',
        label: 'Stay Silent',
        description: 'Use only for ambient observations with no useful Domain Agent response.',
        parameters: Type.Object({ reason: Type.String() }),
        execute: async () => {
          const active = this.requireActive()
          if (active.request.kind !== 'observe') {
            throw new Error('Ask and edit requests must be delegated.')
          }
          active.delegation = { text: '' }
          return text('No Domain Agent was invoked.', true)
        },
      }),
    ]
  }

  private async delegate(agentId: string, task: string): Promise<AgentToolResult<unknown>> {
    const active = this.requireActive()
    if (active.delegation !== undefined) throw new Error('Request already delegated.')
    const profile = active.config.domains.find(
      (candidate) => candidate.id === agentId && candidate.enabled,
    )
    if (profile === undefined) throw new Error(`Domain Agent is unavailable: ${agentId}`)
    if (
      active.request.kind === 'observe' &&
      active.request.observeSource === 'selection' &&
      !profile.ambientSelection
    ) {
      throw new Error(`Domain Agent is not enabled for ambient selections: ${agentId}`)
    }

    const domain = await this.harness(active.config, active.request, profile.id, 'domain')
    const assistant = await domain.prompt(buildDomainRequest(active.request, task))
    assertSucceeded(assistant, `${profile.name} failed`)
    const answer = assistantText(assistant).trim()
    active.delegation = {
      profile,
      text: answer === 'ABSTAIN' || answer === 'NO_COMMENT' ? '' : answer,
    }
    return text(active.delegation.text || 'The Domain Agent abstained.', true)
  }

  private requireActive() {
    if (this.active === undefined) throw new Error('No active Mentor request.')
    return this.active
  }
}

function assistantText(message: AssistantMessage): string {
  return message.content
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('')
}

function assertSucceeded(message: AssistantMessage, label: string): void {
  if (message.stopReason === 'error' || message.stopReason === 'aborted') {
    throw new Error(message.errorMessage || label)
  }
}

function tool<T extends TSchema>(definition: {
  name: string
  label: string
  description: string
  parameters: T
  execute: (id: string, params: Static<T>) => Promise<AgentToolResult<unknown>>
}): AgentTool {
  return { ...definition, executionMode: 'sequential' } as AgentTool
}

function text(value: string, terminate = false): AgentToolResult<unknown> {
  return { content: [{ type: 'text', text: value }], details: null, terminate }
}
