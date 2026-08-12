import { describe, expect, it } from 'vitest'
import { buildDomainSystemPrompt, buildMentorSystemPrompt } from './prompts'
import type { NoemaAgentConfig } from './types'

const config: NoemaAgentConfig = {
  language: 'zh-CN',
  mentor: { id: 'mentor', name: 'Mentor' },
  domains: [
    {
      id: 'general',
      name: 'Generalist',
      description: 'General questions',
      systemPrompt: 'Answer precisely.',
      enabled: true,
      ambientSelection: false,
    },
    {
      id: 'disabled',
      name: 'Disabled',
      description: 'Unavailable',
      systemPrompt: 'Do not run.',
      enabled: false,
      ambientSelection: false,
    },
  ],
}

describe('Noema Agent prompts', () => {
  it('keeps Mentor tool-only and exposes only enabled Domain Agents', () => {
    const prompt = buildMentorSystemPrompt(config)

    expect(prompt).toContain('Never answer')
    expect(prompt).toContain('general: Generalist')
    expect(prompt).not.toContain('disabled: Disabled')
  })

  it('keeps Domain Agent note access read-only and edits reviewable', () => {
    const prompt = buildDomainSystemPrompt(config.domains[0]!, config.language)

    expect(prompt).toContain('Note tools are read-only')
    expect(prompt).toContain('proposal until the user applies it')
    expect(prompt).toContain('Simplified Chinese')
  })
})
