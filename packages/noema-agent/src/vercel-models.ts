import {
  jsonSchema,
  streamText,
  tool,
  type LanguageModel,
  type LanguageModelUsage,
  type ModelMessage,
} from 'ai'
import {
  createAssistantMessageEventStream,
  type Api,
  type AssistantMessage,
  type AssistantMessageEventStream,
  type Context,
  type Message,
  type Model,
  type Models,
  type SimpleStreamOptions,
  type ToolCall,
  type Usage,
} from '@earendil-works/pi-ai'

export interface VercelModelBinding {
  readonly providerId: string
  readonly modelId: string
  readonly model: LanguageModel
}

export function createVercelPiModels(binding: VercelModelBinding): Models {
  const descriptor: Model<Api> = {
    id: binding.modelId,
    name: binding.modelId,
    api: 'noema-vercel',
    provider: binding.providerId,
    baseUrl: '',
    reasoning: false,
    input: ['text'],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128_000,
    maxTokens: 8_192,
  }

  // ponytail: AgentHarness currently uses only getModel and streamSimple. Fill out the
  // wider Models surface when Noema enables pi compaction or provider login itself.
  return {
    getModel: (providerId, modelId) =>
      providerId === descriptor.provider && modelId === descriptor.id ? descriptor : undefined,
    streamSimple: (_model, context, options) =>
      streamVercelModel(binding.model, descriptor, context, options),
  } as Models
}

function streamVercelModel(
  model: LanguageModel,
  descriptor: Model<Api>,
  context: Context,
  options?: SimpleStreamOptions,
): AssistantMessageEventStream {
  const events = createAssistantMessageEventStream()
  const output = emptyAssistant(descriptor)
  events.push({ type: 'start', partial: output })

  void (async () => {
    try {
      const result = streamText({
        model,
        ...(context.systemPrompt === undefined ? {} : { instructions: context.systemPrompt }),
        messages: context.messages.map(toModelMessage),
        tools: Object.fromEntries(
          (context.tools ?? []).map((candidate) => [
            candidate.name,
            tool({
              description: candidate.description,
              inputSchema: jsonSchema(candidate.parameters),
            }),
          ]),
        ),
        ...(options?.maxTokens === undefined ? {} : { maxOutputTokens: options.maxTokens }),
        ...(options?.signal === undefined ? {} : { abortSignal: options.signal }),
      })
      let finished = false

      for await (const part of result.fullStream) {
        switch (part.type) {
          case 'text-start': {
            output.content.push({ type: 'text', text: '' })
            events.push({
              type: 'text_start',
              contentIndex: output.content.length - 1,
              partial: output,
            })
            break
          }
          case 'text-delta': {
            const index = output.content.findLastIndex((content) => content.type === 'text')
            const content = output.content[index]
            if (content?.type === 'text') content.text += part.text
            events.push({
              type: 'text_delta',
              contentIndex: index,
              delta: part.text,
              partial: output,
            })
            break
          }
          case 'text-end': {
            const index = output.content.findLastIndex((content) => content.type === 'text')
            const content = output.content[index]
            events.push({
              type: 'text_end',
              contentIndex: index,
              content: content?.type === 'text' ? content.text : '',
              partial: output,
            })
            break
          }
          case 'reasoning-start': {
            output.content.push({ type: 'thinking', thinking: '' })
            events.push({
              type: 'thinking_start',
              contentIndex: output.content.length - 1,
              partial: output,
            })
            break
          }
          case 'reasoning-delta': {
            const index = output.content.findLastIndex((content) => content.type === 'thinking')
            const content = output.content[index]
            if (content?.type === 'thinking') content.thinking += part.text
            events.push({
              type: 'thinking_delta',
              contentIndex: index,
              delta: part.text,
              partial: output,
            })
            break
          }
          case 'reasoning-end': {
            const index = output.content.findLastIndex((content) => content.type === 'thinking')
            const content = output.content[index]
            events.push({
              type: 'thinking_end',
              contentIndex: index,
              content: content?.type === 'thinking' ? content.thinking : '',
              partial: output,
            })
            break
          }
          case 'tool-call': {
            const call: ToolCall = {
              type: 'toolCall',
              id: part.toolCallId,
              name: part.toolName,
              arguments: isRecord(part.input) ? part.input : {},
            }
            output.content.push(call)
            const contentIndex = output.content.length - 1
            events.push({ type: 'toolcall_start', contentIndex, partial: output })
            events.push({ type: 'toolcall_end', contentIndex, toolCall: call, partial: output })
            break
          }
          case 'finish':
            output.usage = usage(part.totalUsage)
            output.stopReason = finishReason(part.finishReason)
            events.push({ type: 'done', reason: output.stopReason, message: output })
            finished = true
            break
          case 'abort':
            throw new DOMException(part.reason ?? 'Aborted', 'AbortError')
          case 'error':
            throw part.error
          default:
            break
        }
      }

      if (!finished) {
        output.usage = usage(await result.usage)
        output.stopReason = finishReason(await result.finishReason)
        events.push({ type: 'done', reason: output.stopReason, message: output })
      }
    } catch (cause) {
      const aborted =
        options?.signal?.aborted === true ||
        (cause instanceof DOMException && cause.name === 'AbortError')
      output.stopReason = aborted ? 'aborted' : 'error'
      output.errorMessage = cause instanceof Error ? cause.message : String(cause)
      events.push({ type: 'error', reason: output.stopReason, error: output })
    }
  })()

  return events
}

function toModelMessage(message: Message): ModelMessage {
  if (message.role === 'user') {
    const text =
      typeof message.content === 'string'
        ? message.content
        : message.content
            .filter((part) => part.type === 'text')
            .map((part) => part.text)
            .join('')
    return { role: 'user', content: text }
  }
  if (message.role === 'assistant') {
    return {
      role: 'assistant',
      content: message.content.map((part) => {
        if (part.type === 'text') return { type: 'text' as const, text: part.text }
        if (part.type === 'thinking') {
          return { type: 'reasoning' as const, text: part.thinking }
        }
        return {
          type: 'tool-call' as const,
          toolCallId: part.id,
          toolName: part.name,
          input: part.arguments,
        }
      }),
    }
  }
  const value =
    message.details ??
    message.content.map((part) => (part.type === 'text' ? part.text : '')).join('')
  return {
    role: 'tool',
    content: [
      {
        type: 'tool-result',
        toolCallId: message.toolCallId,
        toolName: message.toolName,
        output: { type: 'json', value },
      },
    ],
  }
}

function emptyAssistant(model: Model<Api>): AssistantMessage {
  return {
    role: 'assistant',
    content: [],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: usage(),
    stopReason: 'stop',
    timestamp: Date.now(),
  }
}

function usage(value?: LanguageModelUsage): Usage {
  const input = value?.inputTokens ?? 0
  const output = value?.outputTokens ?? 0
  const cacheRead = value?.inputTokenDetails?.cacheReadTokens ?? 0
  const cacheWrite = value?.inputTokenDetails?.cacheWriteTokens ?? 0
  return {
    input,
    output,
    cacheRead,
    cacheWrite,
    totalTokens: value?.totalTokens ?? input + output,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  }
}

function finishReason(reason: string): 'length' | 'stop' | 'toolUse' {
  if (reason === 'tool-calls') return 'toolUse'
  return reason === 'length' ? 'length' : 'stop'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
