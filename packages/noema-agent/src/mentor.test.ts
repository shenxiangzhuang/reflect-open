import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentTool } from '@earendil-works/pi-agent-core'
import type { AssistantMessage, Model, Models } from '@earendil-works/pi-ai'
import { NoteMentor } from './mentor'
import type { AgentSessionBinding, AgentSessionRepo } from './session-repo'
import type { MentorRequest, NoemaAgentConfig, ReadonlyNoteTools } from './types'

const harnesses: FakeHarness[] = []

vi.mock('@earendil-works/pi-agent-core', async (importOriginal) => {
  const original = await importOriginal<typeof import('@earendil-works/pi-agent-core')>()
  return {
    ...original,
    AgentHarness: class FakeAgentHarness {
      readonly tools: AgentTool[]
      private model: Model<string>

      constructor(options: { tools: AgentTool[]; model: Model<string> }) {
        this.tools = options.tools
        this.model = options.model
        harnesses.push(this as unknown as FakeHarness)
      }

      async prompt() {
        const delegate = this.tools.find((tool) => tool.name === 'delegate_to_domain')
        if (delegate !== undefined) {
          await delegate.execute('call', { agentId: 'general', task: 'Answer carefully.' })
          return assistant('')
        }
        return assistant('Domain answer')
      }

      getModel() {
        return this.model
      }

      async setModel(model: Model<string>) {
        this.model = model
      }

      async abort() {}
    },
  }
})

interface FakeHarness {
  tools: AgentTool[]
}

const config: NoemaAgentConfig = {
  language: 'en',
  mentor: { id: 'mentor', name: 'Mentor', model: { providerId: 'test', modelId: 'model' } },
  domains: [
    {
      id: 'general',
      name: 'General',
      description: 'General reasoning',
      systemPrompt: 'Answer precisely.',
      model: { providerId: 'test', modelId: 'model' },
      enabled: true,
      ambientSelection: true,
    },
  ],
}

const request: MentorRequest = {
  noteId: 'note-1',
  notePath: 'Notes/one.md',
  content: '# One',
  private: false,
  prompt: 'What does this mean?',
  kind: 'ask',
}

beforeEach(() => harnesses.splice(0))

describe('NoteMentor', () => {
  it('rejects private notes before opening sessions or resolving models', async () => {
    const getModel = vi.fn()
    const getOrCreate = vi.fn()
    const mentor = new NoteMentor(
      { getModel } as unknown as Models,
      { getOrCreate } as unknown as AgentSessionRepo,
      notes(),
    )

    await expect(mentor.respond(config, { ...request, private: true })).rejects.toThrow(
      'Private notes',
    )
    expect(getModel).not.toHaveBeenCalled()
    expect(getOrCreate).not.toHaveBeenCalled()
  })

  it('routes through Mentor and stores independent Mentor and Domain sessions', async () => {
    const bindings: unknown[] = []
    const model = modelDescriptor('test', 'model')
    const mentor = new NoteMentor(
      { getModel: () => model } as unknown as Models,
      {
        getOrCreate: vi.fn(async (binding: AgentSessionBinding) => {
          bindings.push(binding)
          return { getMetadata: async () => ({ id: `${binding.role}-${binding.agentId}` }) }
        }),
      } as unknown as AgentSessionRepo,
      notes(),
    )

    await expect(mentor.respond(config, request)).resolves.toMatchObject({
      text: 'Domain answer',
      sourceAgent: { id: 'general', name: 'General' },
    })
    expect(bindings).toEqual([
      { noteId: 'note-1', notePath: 'Notes/one.md', role: 'mentor', agentId: 'mentor' },
      { noteId: 'note-1', notePath: 'Notes/one.md', role: 'domain', agentId: 'general' },
    ])
    expect(harnesses).toHaveLength(2)
  })
})

function assistant(text: string): AssistantMessage {
  return {
    role: 'assistant',
    content: [{ type: 'text', text }],
    api: 'test',
    provider: 'test',
    model: 'model',
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: 'stop',
    timestamp: Date.now(),
  }
}

function notes(): ReadonlyNoteTools {
  return { search: async () => [], read: async () => null }
}

function modelDescriptor(provider: string, id: string): Model<string> {
  return {
    id,
    name: id,
    api: 'test',
    provider,
    baseUrl: '',
    reasoning: false,
    input: ['text'],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128_000,
    maxTokens: 8_192,
  }
}
