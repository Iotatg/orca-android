import { useEffect, useMemo, useState } from 'react'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { useAllHostClients } from '../transport/connection/use-all-host-clients'
import { loadHosts, peekHosts } from '../host-catalog/host-store'
import type { HostProfile } from '../host-catalog/host-profile'

export type FreefallHost = {
  client: RpcClient | null
  hostId: string | null
  hostName: string
  state: string
  connecting: boolean
}

/** Acquires the paired desktop the same way Orca settings screens do. */
export function useFreefallHost(): FreefallHost {
  const [hosts, setHosts] = useState<HostProfile[] | null>(() => peekHosts())
  useEffect(() => {
    void loadHosts().then(setHosts)
  }, [])
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    setFocused(true)
    return () => setFocused(false)
  }, [])
  const hostIds = useMemo(() => (hosts ?? []).map((h) => h.id), [hosts])
  const clients = useAllHostClients(focused ? hostIds : [], { closeUnusedOnRelease: true })
  const connected = clients.find((entry) => entry.state === 'connected') ?? null
  const connecting =
    !connected &&
    (hosts === null ||
      (hosts.length > 0 &&
        (clients.length === 0 || clients.some((e) => e.state !== 'disconnected' && e.state !== 'auth-failed'))))
  return {
    client: connected?.client ?? null,
    hostId: connected?.hostId ?? null,
    hostName: hosts?.find((h) => h.id === connected?.hostId)?.name ?? 'No paired computer',
    state: connected?.state ?? 'disconnected',
    connecting
  }
}

type RpcResult = { result?: unknown }

function unwrap(response: RpcResult): any {
  return response?.result
}

export type FreefallAgent = {
  id: string
  title: string
  agent: string | null
  state: string
}

export async function freefallListAgents(client: RpcClient): Promise<FreefallAgent[]> {
  const response = await client.sendRequest('agent.list', {})
  const result = unwrap(response)
  const rows = Array.isArray(result?.agents) ? result.agents : []
  return rows
    .filter((row: any) => typeof row?.orcaSessionId === 'string' && row.orcaSessionId.length > 0)
    .map((row: any) => ({
      id: row.orcaSessionId as string,
      title: String(row.title ?? row.workspace ?? 'Agent'),
      agent: row.agent ?? null,
      state: String(row.state ?? 'unknown')
    }))
}

export async function freefallSendToAgent(client: RpcClient, id: string, text: string): Promise<void> {
  await client.sendRequest('agent.send', { id, text }, { timeoutMs: 20_000 })
}

export type FreefallReadEntry = { kind: string; role?: string; text?: string; pending?: boolean }

export async function freefallReadAgent(client: RpcClient, id: string): Promise<{ entries: FreefallReadEntry[]; state: string }> {
  const response = await client.sendRequest('agent.read', { id, limit: 12 }, { timeoutMs: 15_000 })
  const result = unwrap(response)
  return {
    entries: Array.isArray(result?.entries) ? result.entries : [],
    state: String(result?.state ?? 'unknown')
  }
}

/** Ask the paired computer to take a screenshot and return it as a data URL when supported. */
export async function freefallCaptureScreen(client: RpcClient): Promise<string | null> {
  try {
    const response = await client.sendRequest('screen.capture', {}, { timeoutMs: 10_000 })
    const result = unwrap(response)
    return typeof result?.dataUrl === 'string' ? result.dataUrl : null
  } catch {
    return null
  }
}

/** Send a Freefall line as an executable instruction to the paired Orca agent. */
export async function freefallExecute(client: RpcClient, id: string, line: string): Promise<void> {
  await freefallSendToAgent(client, id, `[freefall:execute] ${line}`)
}

export function freefallDictationStart(client: RpcClient, dictationId: string): Promise<unknown> {
  return client.sendRequest('speech.dictation.start', { dictationId }, { timeoutMs: 15_000 })
}

export function freefallDictationChunk(
  client: RpcClient,
  dictationId: string,
  audioBase64: string,
  seq: number
): Promise<unknown> {
  return client.sendRequest(
    'speech.dictation.chunk',
    { dictationId, audioBase64, sampleRate: 16000, seq },
    { timeoutMs: 15_000 }
  )
}

export function freefallDictationFinish(client: RpcClient, dictationId: string): Promise<unknown> {
  return client.sendRequest('speech.dictation.finish', { dictationId }, { timeoutMs: 30_000 })
}
