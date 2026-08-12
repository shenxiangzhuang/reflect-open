import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TauriAgentSessionPersistence } from './session-persistence'

const { callMock } = vi.hoisted(() => ({ callMock: vi.fn() }))

vi.mock('@reflect/core', () => ({ call: callMock }))

describe('TauriAgentSessionPersistence', () => {
  beforeEach(() => callMock.mockReset())

  it('uses only the narrow Noema session commands', async () => {
    callMock.mockResolvedValueOnce(['session-jsonl']).mockResolvedValue(null)
    const persistence = new TauriAgentSessionPersistence()

    await expect(persistence.list()).resolves.toEqual(['session-jsonl'])
    await persistence.create('session-1', '{"type":"noema.session"}')
    await persistence.append('session-1', '{"type":"message"}')

    expect(callMock.mock.calls.map(([command]) => command)).toEqual([
      'noema_session_list',
      'noema_session_create',
      'noema_session_append',
    ])
  })
})
