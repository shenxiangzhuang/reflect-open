import { describe, expect, it, vi } from 'vitest'
import { readCloudSafeNote, searchCloudSafeNotes } from './note-tools'
import type { ReadonlyNoteTools } from './types'

describe('read-only note tools', () => {
  it('removes private notes before results can reach an Agent', async () => {
    const notes: ReadonlyNoteTools = {
      search: vi.fn().mockResolvedValue([
        { path: 'notes/public.md', title: 'Public', snippet: 'safe', private: false },
        { path: 'notes/private.md', title: 'Private', snippet: 'secret', private: true },
      ]),
      read: vi.fn(),
    }

    await expect(searchCloudSafeNotes(notes, 'query')).resolves.toEqual([
      { path: 'notes/public.md', title: 'Public', snippet: 'safe', private: false },
    ])
  })

  it('rejects a private note even if the host returns it', async () => {
    const notes: ReadonlyNoteTools = {
      search: vi.fn(),
      read: vi.fn().mockResolvedValue({
        path: 'notes/private.md',
        title: 'Private',
        content: 'secret',
        private: true,
      }),
    }

    await expect(readCloudSafeNote(notes, 'notes/private.md')).rejects.toThrow('Private notes')
  })
})
