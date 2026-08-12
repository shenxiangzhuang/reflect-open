import { convertArrayToReadableStream, MockLanguageModelV3 } from 'ai/test'
import type { LanguageModelV3StreamPart, LanguageModelV3Usage } from '@ai-sdk/provider'
import { describe, expect, it } from 'vitest'
import { NoteMentor } from './mentor'
import { AgentSessionRepo, type AgentSessionPersistence } from './session-repo'
import { createVercelPiModels } from './vercel-models'

const USAGE: LanguageModelV3Usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
}

describe('createVercelPiModels', () => {
  it('translates Vercel text and tool calls into pi stream events', async () => {
    const parts: LanguageModelV3StreamPart[] = [
      { type: 'stream-start', warnings: [] },
      { type: 'text-start', id: 'text-1' },
      { type: 'text-delta', id: 'text-1', delta: 'hello' },
      { type: 'text-end', id: 'text-1' },
      { type: 'tool-call', toolCallId: 'call-1', toolName: 'lookup', input: '{"q":"x"}' },
      { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage: USAGE },
    ]
    const languageModel = new MockLanguageModelV3({
      doStream: async () => ({ stream: convertArrayToReadableStream(parts) }),
    })
    const models = createVercelPiModels({
      providerId: 'provider-1',
      modelId: 'model-1',
      model: languageModel,
    })
    const model = models.getModel('provider-1', 'model-1')!
    const stream = models.streamSimple(model, {
      messages: [{ role: 'user', content: 'hi', timestamp: 0 }],
      tools: [],
    })
    const events = []

    for await (const event of stream) events.push(event)

    expect(events.map((event) => event.type)).toEqual([
      'start',
      'text_start',
      'text_delta',
      'text_end',
      'toolcall_start',
      'toolcall_end',
      'done',
    ])
    await expect(stream.result()).resolves.toMatchObject({
      stopReason: 'toolUse',
      content: [
        { type: 'text', text: 'hello' },
        { type: 'toolCall', id: 'call-1', name: 'lookup', arguments: { q: 'x' } },
      ],
    })
  })

  it('runs the pi Mentor and Domain Agent loop through a Vercel model', async () => {
    let call = 0
    const languageModel = new MockLanguageModelV3({
      doStream: async () => {
        const parts: LanguageModelV3StreamPart[] =
          call++ === 0
            ? [
                { type: 'stream-start', warnings: [] },
                {
                  type: 'tool-call',
                  toolCallId: 'delegate-1',
                  toolName: 'delegate_to_domain',
                  input: '{"agentId":"general","task":"Answer from the note."}',
                },
                {
                  type: 'finish',
                  finishReason: { unified: 'tool-calls', raw: undefined },
                  usage: USAGE,
                },
              ]
            : [
                { type: 'stream-start', warnings: [] },
                { type: 'text-start', id: 'answer' },
                { type: 'text-delta', id: 'answer', delta: 'Domain answer' },
                { type: 'text-end', id: 'answer' },
                {
                  type: 'finish',
                  finishReason: { unified: 'stop', raw: undefined },
                  usage: USAGE,
                },
              ]
        return { stream: convertArrayToReadableStream(parts) }
      },
    })
    const persistence = memoryPersistence()
    const mentor = new NoteMentor(
      createVercelPiModels({
        providerId: 'provider-1',
        modelId: 'model-1',
        model: languageModel,
      }),
      new AgentSessionRepo(persistence),
      { search: async () => [], read: async () => null },
    )

    await expect(
      mentor.respond(
        {
          language: 'en',
          mentor: {
            id: 'mentor',
            name: 'Mentor',
            model: { providerId: 'provider-1', modelId: 'model-1' },
          },
          domains: [
            {
              id: 'general',
              name: 'General',
              description: 'General reasoning',
              systemPrompt: 'Answer precisely.',
              model: { providerId: 'provider-1', modelId: 'model-1' },
              enabled: true,
              ambientSelection: false,
            },
          ],
        },
        {
          noteId: 'note-1',
          notePath: 'notes/one.md',
          content: '# One',
          private: false,
          prompt: 'Explain this.',
          kind: 'ask',
        },
      ),
    ).resolves.toMatchObject({ text: 'Domain answer', sourceAgent: { id: 'general' } })
    expect(persistence.files).toHaveLength(2)
  })
})

function memoryPersistence(): AgentSessionPersistence & { files: Map<string, string> } {
  const files = new Map<string, string>()
  return {
    files,
    list: async () => [...files.values()],
    create: async (id, header) => void files.set(id, `${header}\n`),
    append: async (id, entry) => void files.set(id, `${files.get(id) ?? ''}${entry}\n`),
  }
}
