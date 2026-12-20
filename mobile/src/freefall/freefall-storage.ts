import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  FREEFALL_DEFAULT_SETTINGS,
  type FreefallRoutine,
  type FreefallSession,
  type FreefallSettings
} from './freefall-types'

const SETTINGS_KEY = 'freefall.settings.v1'
const HISTORY_KEY = 'freefall.history.v1'
const ROUTINES_KEY = 'freefall.routines.v1'

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key)
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback
  } catch {
    return fallback
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage can be full or locked; Freefall keeps working in memory
  }
}

export async function loadFreefallSettings(): Promise<FreefallSettings> {
  return readJson(SETTINGS_KEY, FREEFALL_DEFAULT_SETTINGS)
}

export async function saveFreefallSettings(settings: FreefallSettings): Promise<void> {
  await writeJson(SETTINGS_KEY, settings)
}

export async function loadFreefallHistory(): Promise<FreefallSession[]> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.slice(0, 50) : []
  } catch {
    return []
  }
}

export async function appendFreefallSession(session: FreefallSession): Promise<FreefallSession[]> {
  const next = [session, ...(await loadFreefallHistory())].slice(0, 50)
  await writeJson(HISTORY_KEY, next)
  return next
}

export async function clearFreefallHistory(): Promise<void> {
  await writeJson(HISTORY_KEY, [])
}

export async function loadFreefallRoutines(): Promise<FreefallRoutine[]> {
  try {
    const raw = await AsyncStorage.getItem(ROUTINES_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function saveFreefallRoutines(routines: FreefallRoutine[]): Promise<void> {
  await writeJson(ROUTINES_KEY, routines.slice(0, 40))
}
