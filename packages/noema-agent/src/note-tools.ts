import type { AgentTool, AgentToolResult } from '@earendil-works/pi-agent-core'
import { Type, type Static, type TSchema } from 'typebox'
import type { ReadableNote, ReadonlyNoteTools } from './types'

export async function searchCloudSafeNotes(notes: ReadonlyNoteTools, query: string, limit = 5) {
  const results = await notes.search(query, Math.min(Math.max(limit, 1), 10))
  return results.filter((note) => !note.private)
}

export async function readCloudSafeNote(
  notes: ReadonlyNoteTools,
  path: string,
): Promise<ReadableNote | null> {
  const note = await notes.read(path)
  if (note?.private) {
    throw new Error('Private notes cannot be sent to an Agent.')
  }
  return note
}

export function buildReadonlyNoteTools(notes: ReadonlyNoteTools): AgentTool[] {
  const search = tool({
    name: 'note_search',
    label: 'Search Notes',
    description: 'Search non-private Markdown notes when prior context is relevant.',
    parameters: Type.Object({
      query: Type.String({ description: 'A focused search query' }),
      limit: Type.Optional(Type.Number({ minimum: 1, maximum: 10 })),
    }),
    async execute(_id, params) {
      const results = await searchCloudSafeNotes(notes, params.query, params.limit)
      return text(
        results.length > 0 ? `Found ${results.length} relevant notes.` : 'No matching notes found.',
        results,
      )
    },
  })

  const read = tool({
    name: 'note_read',
    label: 'Read Note',
    description: 'Read a non-private Markdown note returned by note_search.',
    parameters: Type.Object({
      path: Type.String({ description: 'Graph-relative note path' }),
    }),
    async execute(_id, params) {
      const note = await readCloudSafeNote(notes, params.path)
      return note === null ? text('Note not found.', null) : text(`Read "${note.title}".`, note)
    },
  })

  return [search, read]
}

function tool<TSchemaType extends TSchema>(definition: {
  name: string
  label: string
  description: string
  parameters: TSchemaType
  execute: (id: string, params: Static<TSchemaType>) => Promise<AgentToolResult<unknown>>
}): AgentTool {
  return { ...definition, executionMode: 'sequential' } as AgentTool
}

function text<T>(value: string, details: T): AgentToolResult<T> {
  return { content: [{ type: 'text', text: value }], details }
}
