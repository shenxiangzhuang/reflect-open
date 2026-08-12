import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MentorSection } from './mentor-section'

const askMentor = vi.hoisted(() => vi.fn())
const settings = vi.hoisted(() => ({ aiProviders: [] }))

vi.mock('@/noema/mentor-runtime', () => ({ askMentor }))
vi.mock('@/providers/settings-provider', () => ({ useSettings: () => ({ settings }) }))
vi.mock('@/editor/markdown-preview', () => ({
  MarkdownPreview: ({ content }: { content: string }) => <div>{content}</div>,
}))

beforeEach(() => {
  window.sessionStorage.clear()
  askMentor.mockReset().mockResolvedValue({
    text: 'A grounded answer.',
    sourceAgent: { id: 'general', name: 'General' },
  })
})

describe('MentorSection', () => {
  it('asks about the current note and renders the Domain Agent answer', async () => {
    const view = await render(<MentorSection path="notes/one.md" />)

    await userEvent.fill(view.getByLabelText('Ask Mentor'), 'What is the key idea?')
    await userEvent.click(view.getByLabelText('Send to Mentor'))

    await vi.waitFor(() =>
      expect(askMentor).toHaveBeenCalledWith(settings, 'notes/one.md', 'What is the key idea?'),
    )
    await expect.element(view.getByText('A grounded answer.')).toBeInTheDocument()
    await expect.element(view.getByText('General')).toBeInTheDocument()
    await view.unmount()
  })
})
