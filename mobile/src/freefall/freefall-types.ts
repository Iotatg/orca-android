// Freefall types. Mirrors the Freefall protocol vocabulary inside Orca mobile.
export type FreefallMode = 'dry-run' | 'background' | 'drive' | 'guide'
export type FreefallPhase = 'idle' | 'listening' | 'transcribing' | 'planning' | 'deciding' | 'acting' | 'done' | 'error'
export type FreefallLineKind = 'click' | 'type' | 'press' | 'scroll' | 'drag' | 'answer' | 'note' | 'draw' | 'routine' | 'stop'

export type FreefallSettings = {
  plannerModel: string
  decisionModel: string
  sttLanguage: string
  localStt: boolean
  speakReplies: boolean
  privacyMode: boolean
  shortcut: string
  confirmRisky: boolean
  liveDuplex: boolean
  maxSteps: number
}

export const FREEFALL_DEFAULT_SETTINGS: FreefallSettings = {
  plannerModel: 'openrouter:anthropic/claude-sonnet-4.5',
  decisionModel: 'openai:gpt-4.1-mini',
  sttLanguage: 'en',
  localStt: false,
  speakReplies: false,
  privacyMode: false,
  shortcut: 'ctrl+space',
  confirmRisky: true,
  liveDuplex: false,
  maxSteps: 24
}

export const FREEFALL_MODE_COPY: Record<FreefallMode, { title: string; detail: string }> = {
  'dry-run': { title: 'Dry run', detail: 'Plan every step, post nothing' },
  background: { title: 'Background', detail: 'Act while your pointer stays put' },
  drive: { title: 'Drive', detail: 'Move the pointer and click for real' },
  guide: { title: 'Guide', detail: 'Explain, point and draw — never acts' }
}

export type FreefallClock = {
  observation: number
  transport: number
  inference: number
  dispatch: number
  appResponse: number
  feedback: number
}

export type FreefallEvent = {
  id: string
  at: number
  kind: FreefallLineKind | 'system' | 'decision' | 'safety'
  text: string
  verdict?: 'allow' | 'confirm' | 'deny'
  role?: 'planner' | 'decider' | 'executor' | 'client'
}

export type FreefallSession = {
  id: string
  at: number
  request: string
  mode: FreefallMode
  events: FreefallEvent[]
  clocks: FreefallClock
  status: 'done' | 'stopped' | 'error'
}

export type FreefallRoutine = {
  name: string
  steps: string[]
  createdAt: number
}

export const FREEFALL_CAPABILITIES = [
  'screen-stream',
  'elements',
  'voice',
  'instant-commands',
  'safety-gate',
  'draw',
  'routines',
  'decision-model',
  'six-clocks',
  'live-duplex',
  'mcp-server',
  'brain-server'
] as const

export function freefallId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
