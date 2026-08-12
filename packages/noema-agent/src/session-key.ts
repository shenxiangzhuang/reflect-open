import type { AgentSessionRole } from './types'

export function agentSessionKey(noteId: string, role: AgentSessionRole, agentId: string): string {
  return `${noteId}\0${role}\0${agentId}`
}
