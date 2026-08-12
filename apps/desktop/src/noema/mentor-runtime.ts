import type { ToolExecutionOptions } from 'ai'
import {
  AgentSessionRepo,
  NoteMentor,
  createVercelPiModels,
  type MentorResponse,
  type NoemaAgentConfig,
  type ReadonlyNoteTools,
} from '@noema/agent'
import {
  aiApiKeyForConfig,
  assertCloudAllowed,
  buildNoteTools,
  languageModel,
  parseNote,
  readNote,
  resolveChatModel,
  splitFrontmatter,
  type Settings,
} from '@reflect/core'
import { providerFetch } from '@/lib/provider-fetch'
import { TauriAgentSessionPersistence } from './session-persistence'

const sessions = new AgentSessionRepo(new TauriAgentSessionPersistence())
const TOOL_CALL: ToolExecutionOptions<Record<string, unknown>> = {
  toolCallId: 'noema',
  messages: [],
  context: {},
}

export async function askMentor(
  settings: Settings,
  notePath: string,
  prompt: string,
): Promise<MentorResponse> {
  const source = await readNote(notePath)
  const parsed = parseNote({ path: notePath, source })
  assertCloudAllowed({ path: notePath, isPrivate: parsed.frontmatter.private })

  const provider = resolveChatModel(
    { providers: settings.aiProviders, defaultProviderId: settings.defaultAiProviderId },
    settings.chatModelSelection,
  )
  if (provider === null) throw new Error('Add an AI provider in Settings first.')
  const apiKey = await aiApiKeyForConfig(provider)
  if (apiKey === null) throw new Error('The selected AI provider has no API key.')

  const model = { providerId: provider.id, modelId: provider.model }
  const config: NoemaAgentConfig = {
    language: navigator.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en',
    mentor: { id: 'mentor', name: 'Mentor', model },
    domains: [
      {
        id: 'general',
        name: 'General',
        description: 'General reasoning, writing, learning, and knowledge work.',
        systemPrompt: [
          'Give a precise, useful answer grounded in the current note.',
          settings.chatSystemPrompt,
        ]
          .filter(Boolean)
          .join('\n\n'),
        model,
        enabled: true,
        ambientSelection: false,
      },
    ],
  }
  const mentor = new NoteMentor(
    createVercelPiModels({
      providerId: provider.id,
      modelId: provider.model,
      model: languageModel(provider, apiKey, providerFetch),
    }),
    sessions,
    reflectNoteTools(settings.semanticSearchEnabled),
  )

  return await mentor.respond(config, {
    noteId: parsed.id ?? notePath,
    notePath,
    content: splitFrontmatter(source).body,
    private: parsed.frontmatter.private,
    prompt,
    kind: 'ask',
  })
}

function reflectNoteTools(semanticSearchEnabled: boolean): ReadonlyNoteTools {
  const tools = buildNoteTools({ semanticSearchEnabled })
  return {
    async search(query, limit) {
      const execute = tools.search_notes.execute
      if (execute === undefined) throw new Error('Note search is unavailable.')
      const result = await execute({ query, limit }, TOOL_CALL)
      if (isAsyncIterable(result)) throw new Error('Streaming note search is unsupported.')
      return result.hits.map((hit) => ({ ...hit, private: false }))
    },
    async read(path) {
      const execute = tools.read_notes.execute
      if (execute === undefined) throw new Error('Note reading is unavailable.')
      const result = await execute({ paths: [path] }, TOOL_CALL)
      if (isAsyncIterable(result)) throw new Error('Streaming note reads are unsupported.')
      const [first] = result.notes
      if (first === undefined || !first.ok) return null
      return {
        path: first.note.path,
        title: first.note.title ?? first.note.path,
        content: first.note.content,
        private: false,
      }
    },
  }
}

function isAsyncIterable(value: object): value is AsyncIterable<unknown> {
  return Symbol.asyncIterator in value
}
