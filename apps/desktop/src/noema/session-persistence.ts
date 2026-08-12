import { call } from '@reflect/core'
import type { AgentSessionPersistence } from '@noema/agent'
import { z } from 'zod'

const sessionFilesSchema = z.array(z.string())
const voidSchema = z.null()

export class TauriAgentSessionPersistence implements AgentSessionPersistence {
  async list(): Promise<readonly string[]> {
    return await call('noema_session_list', {}, sessionFilesSchema)
  }

  async create(sessionId: string, header: string): Promise<void> {
    await call('noema_session_create', { sessionId, header }, voidSchema)
  }

  async append(sessionId: string, entry: string): Promise<void> {
    await call('noema_session_append', { sessionId, entry }, voidSchema)
  }
}
