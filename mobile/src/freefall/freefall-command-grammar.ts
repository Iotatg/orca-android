// TypeScript port of the parts of Freefall's command grammar that run on a client:
// line parsing, instant commands (no model call) and the safety gate's local rules.
// Source: freefall/src/freefall/{commands.py,instant.py,safety/gate.py,safety/local.py}
import type { FreefallLineKind, FreefallMode } from './freefall-types'

export type ParsedCommand = {
  verb: string
  args: string[]
  raw: string
  kind: FreefallLineKind
  mutating: boolean
  guideOnly: boolean
}

const VERBS = new Set([
  'move', 'click', 'double', 'drag', 'scroll', 'type', 'press', 'hold', 'release',
  'wait', 'inspect', 'say', 'done', 'note', 'task', 'point', 'focus', 'open',
  'copy', 'clear', 'circle', 'arrow', 'highlight', 'box', 'ellipse', 'line',
  'stroke', 'step', 'label', 'card', 'text', 'pen', 'marker', 'erase', 'answer'
])

const ALIASES: Record<string, string> = {
  doubleclick: 'double', double_click: 'double', dblclick: 'double',
  rightclick: 'click', right_click: 'click', mouse_move: 'move', hover: 'move',
  key: 'press', hotkey: 'press', keypress: 'press', sleep: 'wait',
  finish: 'done', write: 'type', point_at: 'point', el_point: 'point'
}

const MUTATING = new Set([
  'click', 'double', 'drag', 'type', 'press', 'hold', 'scroll', 'open', 'copy', 'focus'
])
const GUIDE_VERBS = new Set([
  'say', 'done', 'note', 'task', 'wait', 'inspect', 'point', 'circle', 'arrow',
  'highlight', 'clear', 'box', 'ellipse', 'line', 'stroke', 'step', 'label',
  'card', 'text', 'pen', 'marker', 'erase', 'answer'
])
const DRAW_VERBS = new Set([
  'circle', 'arrow', 'highlight', 'clear', 'box', 'ellipse', 'line', 'stroke',
  'step', 'label', 'card', 'text', 'pen', 'marker', 'erase', 'answer'
])

function kindFor(verb: string): FreefallLineKind {
  if (verb === 'click' || verb === 'double' || verb === 'move') return 'click'
  if (verb === 'type' || verb === 'open') return 'type'
  if (verb === 'press' || verb === 'hold' || verb === 'release' || verb === 'focus') return 'press'
  if (verb === 'scroll' || verb === 'drag') return 'scroll'
  if (verb === 'say' || verb === 'done' || verb === 'answer') return 'answer'
  if (verb === 'task' || verb === 'note') return 'routine'
  if (DRAW_VERBS.has(verb) || verb === 'point') return 'draw'
  if (verb === 'wait' || verb === 'inspect') return 'note'
  return 'note'
}

/** Parse one planner line. Returns null for prose, exactly like Freefall's LineParser. */
export function parseFreefallLine(line: string): ParsedCommand | null {
  let cleaned = line.trim().replace(/^[-*•]\s+/, '').replace(/^\d+[.)]\s+/, '').replace(/^`+|`+$/g, '')
  if (!cleaned || cleaned.startsWith('#') || cleaned.startsWith('```')) return null
  const first = cleaned.split(/\s+/, 1)[0].toLowerCase().replace(/[,(]$/, '')
  const verb = ALIASES[first] ?? first
  if (!VERBS.has(verb)) return null
  const rest = cleaned.slice(cleaned.indexOf(first) + first.length).trim()
  const args = (rest.match(/"[^"]*"|\S+/g) ?? []).map((a) => a.replace(/^"|"$/g, '').replace(/,$/, ''))
  return {
    verb,
    args,
    raw: cleaned,
    kind: kindFor(verb),
    mutating: MUTATING.has(verb),
    guideOnly: GUIDE_VERBS.has(verb)
  }
}

const RISK_WORDS = /\b(delete|remove|send|submit|pay|purchase|buy|confirm|place order|transfer|erase|quit|close|sign out|log out)\b/i
const DANGEROUS_SHELL = /\b(curl|wget)\b[^|]*\|\s*(sh|bash|zsh)|sudo\s|rm\s+-rf|eval\s+\$\(|bash\s+<\(/i
const CLOSE_CHORDS = /\b(cmd|ctrl|control)\+([qw])\b/i

export type SafetyVerdict = {
  verdict: 'allow' | 'confirm' | 'deny'
  reason: string
}

/** Local safety gate. Mirrors Freefall's hard-deny / always-confirm / risk-floor order. */
export function safetyGate(
  cmd: ParsedCommand,
  opts: { mode: FreefallMode; confirmRisky: boolean; focusName?: string }
): SafetyVerdict {
  const text = cmd.raw
  if (cmd.verb === 'type' && DANGEROUS_SHELL.test(text)) {
    return { verdict: 'deny', reason: 'dangerous shell text' }
  }
  if (CLOSE_CHORDS.test(text)) {
    return { verdict: 'confirm', reason: 'quits or closes an app' }
  }
  if (opts.mode === 'guide' && cmd.mutating) {
    return { verdict: 'deny', reason: 'Guide mode never acts' }
  }
  if (!opts.confirmRisky && cmd.verb !== 'press') {
    return { verdict: 'allow', reason: 'confirmations disabled' }
  }
  const target = (opts.focusName ?? '') + ' ' + text
  if (RISK_WORDS.test(target)) {
    return { verdict: 'confirm', reason: 'risky target or text' }
  }
  if (cmd.mutating && opts.mode === 'drive') {
    return { verdict: 'allow', reason: 'drive mode' }
  }
  return { verdict: 'allow', reason: 'local rules cleared' }
}

const TASKY = /\b(and|then|into|onto|with|for|from|about|after|before|until|so|that|which|if)\b|[,;:!?]/i
const SHORTCUTS: Record<string, string> = {
  find: 'press ctrl+f', back: 'press alt+left', forward: 'press alt+right',
  reload: 'press ctrl+r', refresh: 'press ctrl+r', 'new tab': 'press ctrl+t',
  undo: 'press ctrl+z', 'next tab': 'press ctrl+tab', 'previous tab': 'press ctrl+shift+tab',
  'zoom in': 'press ctrl+=', 'zoom out': 'press ctrl+-'
}

/** Instant commands: no model, no network, no key. Returns Freefall command lines. */
export function instantCommand(phrase: string): string[] | null {
  const p = phrase.trim().toLowerCase().replace(/\s+please[.!]*$/, '').replace(/[.!]+$/, '')
  if (!p || TASKY.test(p)) return null
  if (SHORTCUTS[p]) return [SHORTCUTS[p]]
  const scroll = p.match(/^scroll\s+(up|down)(?:\s+(\d{1,3}))?$/)
  if (scroll) {
    const n = Math.min(30, Number(scroll[2] ?? 3))
    return [`scroll 500 400 0 ${(scroll[1] === 'down' ? 1 : -1) * n * 120}`]
  }
  if (p === 'again' || p === 'a little more' || p === 'another page') {
    return ['scroll 500 400 0 360']
  }
  if (/^(click|double click|right click)(?:\s+(here|there|it|that))?$/.test(p)) {
    return ['click 500 400']
  }
  const type = p.match(/^type\s+(.+)$/)
  if (type) return [`type "${type[1].replace(/^"|"$/g, '')}"`]
  const open = p.match(/^open\s+(.+)$/)
  if (open && /^[\w .'&+~/-]+$/.test(open[1]) && open[1].length <= 60) {
    return [`open "${open[1]}"`]
  }
  const press = p.match(/^press\s+(.+)$/)
  if (press) return [`press ${press[1]}`]
  return null
}

/** Freefall's planner system prompt, adapted for an Orca agent on the paired desktop. */
export function freefallPlannerPrompt(mode: FreefallMode, settings: { plannerModel: string; sttLanguage: string; maxSteps: number }): string {
  return [
    'You are Freefall, the Freefall-compatible voice-and-screen planner inside Orca.',
    'Write one Freefall command per line and nothing else. Commands run as they stream.',
    'Grammar: move X Y | click X Y | double X Y | drag X1 Y1 X2 Y2 | scroll X Y DX DY |',
    'type "text" | press KEY+KEY | hold KEY | release KEY | wait MS | inspect X Y W H |',
    'say "reply" | done "summary" | note "text" | task add "..." | point X Y |',
    'circle X Y R | arrow X1 Y1 X2 Y2 | highlight X Y W H | clear.',
    `Mode: ${mode}. ${mode === 'guide' ? 'Guide never acts: only say/done/note/point/draw lines.' : 'Act only when needed.'}`,
    `Model: ${settings.plannerModel}. Speak/understand user language ${settings.sttLanguage}; commands stay English.`,
    `At most ${settings.maxSteps} steps. Prefer instant commands. Ask before sending, deleting, paying or credentials.`,
    'When finished emit: done "short summary".'
  ].join('\n')
}
