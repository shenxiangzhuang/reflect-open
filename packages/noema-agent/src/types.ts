export type InterfaceLanguage = 'en' | 'zh-CN'
export type MentorMode = 'active' | 'quiet'
export type MentorRequestKind = 'ask' | 'edit' | 'observe'
export type AgentSessionRole = 'domain' | 'mentor'

export interface ModelRef {
  readonly providerId: string
  readonly modelId: string
}

export interface MentorAgentProfile {
  readonly id: 'mentor'
  readonly name: string
  readonly avatar?: string
  readonly model?: ModelRef
  readonly additionalInstructions?: string
}

export interface DomainAgentProfile {
  readonly id: string
  readonly name: string
  readonly avatar?: string
  readonly description: string
  readonly systemPrompt: string
  readonly whenToUse?: string
  readonly whenToStaySilent?: string
  readonly model?: ModelRef
  readonly enabled: boolean
  readonly ambientSelection: boolean
}

export interface NoemaAgentConfig {
  readonly language: InterfaceLanguage
  readonly mentor: MentorAgentProfile
  readonly domains: readonly DomainAgentProfile[]
}

export interface MentorSelection {
  readonly from: number
  readonly to: number
  readonly text: string
}

export interface MentorRequest {
  readonly noteId: string
  readonly notePath: string
  readonly content: string
  readonly private: boolean
  readonly prompt: string
  readonly kind: MentorRequestKind
  readonly observeSource?: 'selection' | 'writing'
  readonly selection?: MentorSelection
}

export interface VocabularyProposal {
  readonly term: string
  readonly pronunciation: string
  readonly definition: string
  readonly context: string
  readonly memoryTip: string
  readonly sourceNotePath: string
}

export interface MentorResponse {
  readonly runId: string
  readonly notePath: string
  readonly kind: MentorRequestKind
  readonly text: string
  readonly sourceAgent?: Pick<DomainAgentProfile, 'avatar' | 'id' | 'name'> & {
    readonly model?: ModelRef
  }
  readonly vocabularyProposal?: VocabularyProposal
  readonly anchor?: Omit<MentorSelection, 'text'>
}

export interface NoteSearchResult {
  readonly path: string
  readonly title: string
  readonly snippet: string
  readonly private: boolean
}

export interface ReadableNote {
  readonly path: string
  readonly title: string
  readonly content: string
  readonly private: boolean
}

export interface ReadonlyNoteTools {
  search(query: string, limit: number): Promise<readonly NoteSearchResult[]>
  read(path: string): Promise<ReadableNote | null>
}
