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

    expect(callMock).toHaveBeenNthCalledWith(1, 'noema_session_list', {}, expect.anything())
    expect(callMock).toHaveBeenNthCalledWith(
      2,
      'noema_session_create',
      { sessionId: 'session-1', header: '{"type":"noema.session"}' },
      expect.anything(),
    )
    expect(callMock).toHaveBeenNthCalledWith(
      3,
      'noema_session_append',
      { sessionId: 'session-1', entry: '{"type":"message"}' },
      expect.anything(),
    )
  })
})
