import type {
  DomainAgentProfile,
  InterfaceLanguage,
  MentorRequest,
  NoemaAgentConfig,
} from './types'

const MENTOR_ROUTER_PROMPT = `You are Noema's Mentor Agent. You are a thin, tool-only router between the user and Domain Agents.

Never answer the user's substantive question, analyze the note, rewrite text, explain a term, or provide domain content yourself.

For every request, do exactly one of the following:
1. Call delegate_to_domain exactly once with the best enabled Domain Agent and a focused task.
2. For ambient observation only, call stay_silent when no enabled Domain Agent can add clear value.

Explicit Ask and Edit requests must be delegated. Prefer a specialized Domain Agent when its declared domain matches. Otherwise use the enabled general Domain Agent. Never invent an Agent id or call note tools. Do not emit prose before or after a tool call.`

export function buildMentorSystemPrompt(config: NoemaAgentConfig): string {
  const domains = config.domains
    .filter((domain) => domain.enabled)
    .map(
      (domain) =>
        `- ${domain.id}: ${domain.name}\n  Domain: ${domain.description}\n  Use when: ${domain.whenToUse || 'its domain matches the request'}`,
    )
    .join('\n')

  return [
    MENTOR_ROUTER_PROMPT,
    languageInstruction(config.language, 'routing'),
    `Enabled Domain Agents:\n${domains || '(none)'}`,
    config.mentor.additionalInstructions?.trim()
      ? `Additional user routing instructions:\n${config.mentor.additionalInstructions.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}

export function buildDomainSystemPrompt(
  profile: DomainAgentProfile,
  language: InterfaceLanguage,
): string {
  return [
    `You are ${profile.name}, a Domain Agent in Noema.`,
    profile.systemPrompt,
    languageInstruction(language, 'answering'),
    profile.whenToStaySilent ? `Silence policy:\n${profile.whenToStaySilent}` : '',
    [
      'System constraints:',
      '- Produce the actual domain answer; do not discuss routing or pretend to be the Mentor.',
      '- Stay grounded in the supplied note and notes you actually read.',
      '- Note tools are read-only. Never claim to have written, created, or deleted a note.',
      '- Any edit is a proposal until the user applies it through the editor.',
      '- Follow an explicit user language request over the interface default.',
    ].join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n')
}

export function buildRouterRequest(request: MentorRequest): string {
  const selection = request.selection
    ? `\nSelected text:\n${request.selection.text.slice(0, 8_000)}`
    : ''
  return `Request kind: ${request.kind}\nUser request:\n${request.prompt.trim()}${selection}`
}

export function buildDomainRequest(request: MentorRequest, routingTask: string): string {
  const selection = request.selection
    ? `Selected text:\n${request.selection.text.slice(0, 8_000)}`
    : ''
  return [
    `Mentor task:\n${routingTask.trim()}`,
    `Original user request:\n${request.prompt.trim()}`,
    selection,
    `Current note path: ${request.notePath}`,
    `Current note content:\n${request.content.slice(0, 60_000)}`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

function languageInstruction(
  language: InterfaceLanguage,
  purpose: 'answering' | 'routing',
): string {
  const label = language === 'zh-CN' ? 'Simplified Chinese (zh-CN)' : 'English (en)'
  return purpose === 'routing'
    ? `Interface language: ${label}. Use it for delegated tasks unless the user requests another language.`
    : `Interface language: ${label}. Answer in it by default unless the user requests another language.`
}
