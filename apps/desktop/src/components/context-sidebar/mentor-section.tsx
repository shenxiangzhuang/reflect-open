import { useState, type ReactElement } from 'react'
import { ArrowUp } from 'lucide-react'
import { MarkdownPreview } from '@/editor/markdown-preview'
import { askMentor } from '@/noema/mentor-runtime'
import { useSettings } from '@/providers/settings-provider'
import { Button } from '@/components/ui/button'
import { SidebarSection } from './sidebar-section'

interface MentorSectionProps {
  path: string
}

interface Turn {
  readonly prompt: string
  readonly answer: string
  readonly agent: string
}

export function MentorSection({ path }: MentorSectionProps): ReactElement {
  const { settings } = useSettings()
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const send = async (): Promise<void> => {
    const prompt = draft.trim()
    if (prompt === '' || pending) return
    setDraft('')
    setError('')
    setPending(true)
    try {
      const response = await askMentor(settings, path, prompt)
      setTurns((current) => [
        ...current,
        {
          prompt,
          answer: response.text || 'No Domain Agent had a useful response.',
          agent: response.sourceAgent?.name ?? 'Mentor',
        },
      ])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setPending(false)
    }
  }

  return (
    <SidebarSection storageKey="mentor" title="Mentor">
      <div className="space-y-3">
        {turns.length > 0 ? (
          <div className="max-h-80 space-y-4 overflow-y-auto px-1 text-sm">
            {turns.map((turn, index) => (
              <div key={index} className="space-y-2">
                <p className="rounded-lg bg-surface-hover px-3 py-2 text-text">{turn.prompt}</p>
                <div className="space-y-1 px-1">
                  <p className="text-2xs font-medium text-text-muted">{turn.agent}</p>
                  <MarkdownPreview content={turn.answer} interactive={false} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-1 text-xs text-text-muted">
            Ask about this note. Mentor routes the request to a Domain Agent; private notes stay
            local.
          </p>
        )}
        {pending ? (
          <p className="px-1 text-xs text-text-muted">Consulting a Domain Agent…</p>
        ) : null}
        {error ? (
          <p role="alert" className="px-1 text-xs text-danger">
            {error}
          </p>
        ) : null}
        <div className="rounded-lg border border-border bg-surface focus-within:border-ring">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void send()
              }
            }}
            placeholder="Ask Mentor…"
            aria-label="Ask Mentor"
            rows={2}
            className="field-sizing-content max-h-32 w-full resize-none bg-transparent px-3 pt-2.5 text-sm text-text outline-none placeholder:text-text-muted"
          />
          <div className="flex justify-end p-2 pt-0">
            <Button
              size="icon-sm"
              aria-label="Send to Mentor"
              disabled={draft.trim() === '' || pending}
              onClick={() => void send()}
            >
              <ArrowUp aria-hidden className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </SidebarSection>
  )
}
