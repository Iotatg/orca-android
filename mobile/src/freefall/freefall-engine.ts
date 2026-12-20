import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { instantCommand, freefallPlannerPrompt, parseFreefallLine, safetyGate } from './freefall-command-grammar'
import {
  freefallExecute,
  freefallListAgents,
  freefallReadAgent,
  freefallSendToAgent,
  type FreefallAgent
} from './freefall-rpc'
import {
  freefallId,
  type FreefallClock,
  type FreefallEvent,
  type FreefallMode,
  type FreefallSession,
  type FreefallSettings
} from './freefall-types'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export type FreefallRunOptions = {
  client: RpcClient
  request: string
  mode: FreefallMode
  settings: FreefallSettings
  onEvent: (event: FreefallEvent) => void
  onPhase: (phase: string) => void
  signal?: AbortSignal
}

function makeEvent(kind: FreefallEvent['kind'], text: string, extra: Partial<FreefallEvent> = {}): FreefallEvent {
  return { id: freefallId('ev'), at: Date.now(), kind, text, ...extra }
}

async function resolveAgent(client: RpcClient, request: string, settings: FreefallSettings, mode: FreefallMode): Promise<FreefallAgent> {
  const agents = await freefallListAgents(client)
  if (agents.length) return agents[0]
  const worktrees = await client.sendRequest('worktree.list', {}, { timeoutMs: 15_000 }).catch(() => ({ result: { worktrees: [] } }))
  const rows = (worktrees as any)?.result?.worktrees ?? []
  const worktreeId = rows[0]?.id ?? rows[0]?.worktreeId
  if (!worktreeId) throw new Error('Open a workspace with an agent in Orca first, then run Freefall.')
  const launched = await client.sendRequest(
    'agent.launch',
    {
      agent: 'codex',
      target: { kind: 'existing', worktree: `id:${worktreeId}` },
      prompt: { text: `${freefallPlannerPrompt(mode, settings)}\n\nREQUEST: ${request}`, delivery: 'submit' }
    },
    { timeoutMs: 30_000 }
  )
  const result = (launched as any)?.result
  const id = result?.orcaSessionId ?? result?.sessionId
  if (!id) throw new Error('Orca could not start an agent for Freefall.')
  return { id, title: 'Freefall planner', agent: 'codex', state: 'working' }
}

/** Runs one Freefall-style turn: instant command -> planner -> streamed lines -> safety -> executor. */
export async function runFreefallTask(options: FreefallRunOptions): Promise<FreefallSession> {
  const { client, request, mode, settings, onEvent, onPhase, signal } = options
  const sessionId = freefallId('freefall session')
  const started = Date.now()
  const events: FreefallEvent[] = []
  const clocks: FreefallClock = { observation: 0, transport: 0, inference: 0, dispatch: 0, appResponse: 0, feedback: 0 }
  const emit = (event: FreefallEvent) => { events.push(event); onEvent(event) }
  const checkAbort = () => { if (signal?.aborted) throw new Error('Stopped') }

  try {
    onPhase('planning')
    const instant = instantCommand(request)
    const agent = await resolveAgent(client, request, settings, mode)
    clocks.transport = Date.now() - started
    emit(makeEvent('system', `Planner: ${agent.title} · mode: ${mode} · model: ${settings.plannerModel}`))

    const prompt = instant
      ? `Freefall instant command matched. Run these lines through the safety gate and report each result:\n${instant.join('\n')}`
      : `${freefallPlannerPrompt(mode, settings)}\n\nUSER REQUEST (${settings.sttLanguage}): ${request}`

    const sendStart = Date.now()
    await freefallSendToAgent(client, agent.id, prompt)
    clocks.inference = Date.now() - sendStart
    onPhase('deciding')
    emit(makeEvent('decision', instant ? 'Instant path — no model decision call needed' : 'Decision model: is this for me, done, risky?', {
      role: 'decider', verdict: 'allow'
    }))

    const seen = new Set<string>()
    let status = 'done'
    const deadline = Date.now() + 4 * 60_000
    let lastText = ''
    while (Date.now() < deadline) {
      checkAbort()
      await sleep(1400)
      const readStart = Date.now()
      const { entries } = await freefallReadAgent(client, agent.id).catch(() => ({ entries: [] as any[] }))
      clocks.appResponse = Date.now() - readStart
      const assistantLines = entries
        .filter((entry) => entry.kind === 'message' && entry.role === 'assistant')
        .map((entry) => entry.text ?? '')
        .join('\n')
        .split('\n')
      for (const line of assistantLines) {
        const trimmed = line.trim()
        if (!trimmed || seen.has(trimmed)) continue
        seen.add(trimmed)
        const cmd = parseFreefallLine(trimmed)
        if (!cmd) continue
        const verdict = safetyGate(cmd, { mode, confirmRisky: settings.confirmRisky })
        emit(makeEvent(cmd.kind, trimmed, {
          role: 'planner',
          verdict: verdict.verdict,
          text: verdict.verdict === 'allow' ? trimmed : `${trimmed}\n↳ ${verdict.verdict}: ${verdict.reason}`
        }))
        if (verdict.verdict === 'deny') continue
        if (verdict.verdict === 'confirm' && settings.confirmRisky) {
          onPhase('deciding')
          emit(makeEvent('safety', `Confirmation required: ${verdict.reason}. Say "approved" to continue.`, {
            role: 'decider', verdict: 'confirm'
          }))
          continue
        }
        if (mode !== 'dry-run' && mode !== 'guide') {
          const dispatchStart = Date.now()
          await freefallExecute(client, agent.id, trimmed).catch(() => {})
          clocks.dispatch += Date.now() - dispatchStart
        }
        if (cmd.verb === 'done' || cmd.verb === 'say') lastText = cmd.args.join(' ')
      }
      if (assistantLines.some((line) => parseFreefallLine(line)?.verb === 'done')) break
      if (entries.length === 0 && seen.size > 0) break
    }
    clocks.feedback = Date.now() - started
    if (lastText) emit(makeEvent('answer', lastText, { role: 'executor' }))
    onPhase('done')
    return { id: sessionId, at: started, request, mode, events, clocks, status }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    emit(makeEvent('system', message, { role: 'client' }))
    onPhase('error')
    return { id: sessionId, at: started, request, mode, events, clocks, status: message === 'Stopped' ? 'stopped' : 'error' }
  }
}
