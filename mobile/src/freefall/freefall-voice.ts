import { useCallback, useEffect, useRef, useState } from 'react'
import {
  addExpoTwoWayAudioEventListener,
  initialize,
  requestMicrophonePermissionsAsync,
  tearDown,
  toggleRecording
} from '@orca/expo-two-way-audio'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { freefallId } from './freefall-types'
import {
  freefallDictationChunk,
  freefallDictationFinish,
  freefallDictationStart
} from './freefall-rpc'

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function base64(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = bytes[i + 1]
    const c = bytes[i + 2]
    out += B64[a >> 2]
    out += B64[((a & 3) << 4) | ((b ?? 0) >> 4)]
    out += b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)]
    out += c === undefined ? '=' : B64[c & 63]
  }
  return out
}

function findTranscript(value: unknown): string {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object') return ''
  const obj = value as Record<string, unknown>
  for (const key of ['text', 'transcript', 'finalText']) {
    if (typeof obj[key] === 'string' && (obj[key] as string).trim()) return (obj[key] as string).trim()
  }
  for (const key of ['result', 'dictation', 'data']) {
    const found = findTranscript(obj[key])
    if (found) return found
  }
  return ''
}

export type FreefallVoice = {
  listening: boolean
  level: number
  error: string | null
  start: () => Promise<void>
  stop: () => Promise<string>
  cancel: () => Promise<void>
}

/** Push-to-talk bridge: native mic -> Orca host dictation -> Freefall request text. */
export function useFreefallVoice(client: RpcClient | null): FreefallVoice {
  const [listening, setListening] = useState(false)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const dictationId = useRef<string | null>(null)
  const seq = useRef(0)
  const unsubscribe = useRef<(() => void) | null>(null)
  const capture = useRef(false)

  useEffect(() => () => {
    capture.current = false
    unsubscribe.current?.()
    try { tearDown() } catch { /* already torn down */ }
  }, [])

  const start = useCallback(async () => {
    if (!client || listening) return
    setError(null)
    try {
      const permission = await requestMicrophonePermissionsAsync()
      if (!permission.granted) throw new Error('Microphone permission denied')
      if (!(await initialize())) throw new Error('Audio engine unavailable')
      const id = freefallId('freefall voice')
      dictationId.current = id
      seq.current = 0
      await freefallDictationStart(client, id)
      unsubscribe.current?.()
      unsubscribe.current = addExpoTwoWayAudioEventListener('onMicrophoneData', (event: any) => {
        if (!capture.current || !client || !dictationId.current) return
        const raw = event?.data
        const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw ?? [])
        if (!bytes.length) return
        let sum = 0
        for (let i = 0; i < bytes.length; i += 64) sum += Math.abs(bytes[i])
        setLevel(Math.min(1, sum / (bytes.length / 64) / 128))
        void freefallDictationChunk(client, dictationId.current, base64(bytes), seq.current++).catch(() => {})
      })
      capture.current = true
      toggleRecording(true)
      setListening(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setListening(false)
    }
  }, [client, listening])

  const finish = useCallback(async (cancel: boolean): Promise<string> => {
    capture.current = false
    unsubscribe.current?.()
    unsubscribe.current = null
    try { toggleRecording(false) } catch { /* ignore */ }
    try { tearDown() } catch { /* ignore */ }
    setListening(false)
    setLevel(0)
    const id = dictationId.current
    dictationId.current = null
    if (!id || !client) return ''
    try {
      if (cancel) {
        await client.sendRequest('speech.dictation.cancel', { dictationId: id }, { timeoutMs: 10_000 })
        return ''
      }
      const response = await freefallDictationFinish(client, id)
      return findTranscript(response) || findTranscript((response as any)?.result)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      return ''
    }
  }, [client])

  const stop = useCallback(() => finish(false), [finish])
  const cancel = useCallback(async () => { await finish(true) }, [finish])

  return { listening, level, error, start, stop, cancel }
}
