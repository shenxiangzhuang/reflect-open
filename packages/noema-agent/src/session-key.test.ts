import { describe, expect, it } from 'vitest'
import { agentSessionKey } from './session-key'

describe('agentSessionKey', () => {
  it('keeps each note, role, and Agent session independent', () => {
    expect(agentSessionKey('note-1', 'mentor', 'mentor')).not.toBe(
      agentSessionKey('note-1', 'domain', 'mentor'),
    )
    expect(agentSessionKey('note-1', 'domain', 'english')).not.toBe(
      agentSessionKey('note-2', 'domain', 'english'),
    )
  })
})
