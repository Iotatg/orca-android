import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import {
  Activity, ArrowUp, Eye, Hand, History, Mic, Radio, Settings2, Shield, Sparkles, Square, Zap
} from 'lucide-react-native'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { radii, spacing, type } from '../theme/mobile-theme'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { FreefallCompanion } from './FreefallCompanion'
import { FreefallHistorySheet } from './FreefallHistorySheet'
import { FreefallSettingsSheet } from './FreefallSettingsSheet'
import { runFreefallTask } from './freefall-engine'
import { useFreefallHost } from './freefall-rpc'
import {
  appendFreefallSession, clearFreefallHistory, loadFreefallHistory,
  loadFreefallSettings, saveFreefallSettings
} from './freefall-storage'
import {
  FREEFALL_CAPABILITIES, FREEFALL_MODE_COPY, FREEFALL_DEFAULT_SETTINGS,
  type FreefallEvent, type FreefallMode, type FreefallPhase, type FreefallSession, type FreefallSettings
} from './freefall-types'
import { useFreefallVoice } from './freefall-voice'

const MODES: FreefallMode[] = ['dry-run', 'background', 'drive', 'guide']

export function FreefallScreen() {
  const router = useRouter()
  const colors = useMobileColors()
  const host = useFreefallHost()
  const voice = useFreefallVoice(host.client)
  const [settings, setSettings] = useState<FreefallSettings>(FREEFALL_DEFAULT_SETTINGS)
  const [mode, setMode] = useState<FreefallMode>('dry-run')
  const [phase, setPhase] = useState<FreefallPhase>('idle')
  const [input, setInput] = useState('')
  const [events, setEvents] = useState<FreefallEvent[]>([])
  const [sessions, setSessions] = useState<FreefallSession[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const current = useRef<FreefallSession | null>(null)

  useEffect(() => {
    void loadFreefallSettings().then(setSettings)
    void loadFreefallHistory().then(setSessions)
  }, [])

  const updateSettings = useCallback((next: FreefallSettings) => {
    setSettings(next)
    void saveFreefallSettings(next)
  }, [])

  const addEvent = useCallback((event: FreefallEvent) => setEvents((prev) => [...prev.slice(-120), event]), [])

  const run = useCallback(async (text: string) => {
    const request = text.trim()
    if (!request || !host.client || phase === 'planning' || phase === 'acting') return
    setInput('')
    setEvents([])
    abort.current = new AbortController()
    const session = await runFreefallTask({
      client: host.client,
      request,
      mode,
      settings,
      onEvent: addEvent,
      onPhase: (p) => setPhase(p as FreefallPhase),
      signal: abort.current.signal
    })
    current.current = session
    setSessions(await appendFreefallSession(session))
  }, [host.client, mode, settings, phase, addEvent])

  const onMic = useCallback(async () => {
    if (voice.listening) {
      setPhase('transcribing')
      const text = await voice.stop()
      if (text) await run(text)
      else setPhase('idle')
    } else {
      setPhase('listening')
      await voice.start()
    }
  }, [voice, run])

  const capabilityIcons = useMemo(() => [Mic, Eye, Zap, Shield, Hand, Radio, Activity, Sparkles], [])
  const busy = phase === 'listening' || phase === 'planning' || phase === 'deciding' || phase === 'acting'

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bgBase }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={[type.navAction, { color: colors.accentBlue }]}>Back</Text>
        </Pressable>
        <View style={styles.titleWrap}>
          <Text style={[type.navTitle, { color: colors.textPrimary }]}>Freefall</Text>
          <Text style={[type.navSubtitle, { color: colors.textSecondary }]}>Freefall systems inside Orca</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable onPress={() => setHistoryOpen(true)} hitSlop={8}><History size={20} color={colors.textSecondary} /></Pressable>
          <Pressable onPress={() => setSettingsOpen(true)} hitSlop={8}><Settings2 size={20} color={colors.textSecondary} /></Pressable>
        </View>
      </View>

      <View style={[styles.status, { backgroundColor: colors.bgRaised }]}>
        <View style={[styles.dot, { backgroundColor: host.client ? '#34c759' : colors.textSecondary }]} />
        <Text style={[type.meta, { color: colors.textSecondary }]}>
          {host.client ? `Linked to ${host.hostName}` : host.connecting ? 'Linking to your computer…' : 'Pair a computer in Orca to drive it'}
        </Text>
      </View>

      <View style={styles.companionWrap}>
        <FreefallCompanion phase={phase} level={voice.level} />
        <Text style={[type.sectionHeaderProminent, { color: colors.textPrimary, textTransform: 'capitalize' }]}>{phase}</Text>
        <Text style={[type.meta, { color: colors.textSecondary }]}>
          {settings.plannerModel} · {settings.decisionModel}
        </Text>
      </View>

      <View style={styles.modes}>
        {MODES.map((item) => (
          <Pressable
            key={item}
            onPress={() => setMode(item)}
            style={[
              styles.mode,
              { borderColor: mode === item ? colors.accentBlue : colors.borderSubtle, backgroundColor: mode === item ? colors.bgRaised : colors.bgBase }
            ]}
          >
            <Text style={[type.meta, { color: mode === item ? colors.accentBlue : colors.textSecondary }]}>{FREEFALL_MODE_COPY[item].title}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.capabilities}>
        {FREEFALL_CAPABILITIES.map((capability, index) => {
          const Icon = capabilityIcons[index % capabilityIcons.length]
          return (
            <View key={capability} style={[styles.capability, { backgroundColor: colors.bgRaised }]}>
              <Icon size={14} color={colors.textSecondary} />
              <Text style={[styles.capabilityText, { color: colors.textSecondary }]}>{capability.replace(/-/g, ' ')}</Text>
            </View>
          )
        })}
      </View>

      <ScrollView style={styles.log} contentContainerStyle={styles.logContent}>
        {events.length === 0 && (
          <Text style={[type.body, { color: colors.textSecondary }]}>
            Tap the mic and say what you want done, or type a request. Instant commands run without a model call.
          </Text>
        )}
        {events.map((event) => (
          <View key={event.id} style={[styles.event, { backgroundColor: colors.bgRaised, borderColor: colors.borderSubtle }]}>
            <Text style={[type.meta, { color: colors.accentBlue }]}>{event.role ?? 'client'} · {event.kind}</Text>
            <Text style={[type.chatRow, { color: colors.textPrimary, marginTop: 2 }]}>{event.text}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.composer, { borderColor: colors.composerBorder, backgroundColor: colors.composerSurface }]}>
        <Pressable
          onPress={() => void onMic()}
          disabled={!host.client}
          style={[styles.round, { backgroundColor: voice.listening ? colors.accentBlue : colors.composerControl }]}
        >
          {voice.listening ? <Square size={18} color={colors.textPrimary} /> : <Mic size={18} color={colors.textPrimary} />}
        </Pressable>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Tell Freefall what to do…"
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.textPrimary }]}
          multiline
          maxLength={2000}
        />
        <Pressable
          onPress={() => void run(input)}
          disabled={!host.client || busy || !input.trim()}
          style={[styles.round, { backgroundColor: colors.accentBlue, opacity: !host.client || busy || !input.trim() ? 0.4 : 1 }]}
        >
          <ArrowUp size={18} color="#ffffff" />
        </Pressable>
      </View>

      <FreefallSettingsSheet visible={settingsOpen} settings={settings} onClose={() => setSettingsOpen(false)} onChange={updateSettings} />
      <FreefallHistorySheet
        visible={historyOpen}
        sessions={sessions}
        onClose={() => setHistoryOpen(false)}
        onClear={() => { void clearFreefallHistory().then(() => setSessions([])) }}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  titleWrap: { flex: 1, alignItems: 'center' },
  headerActions: { flexDirection: 'row', gap: spacing.md },
  status: { marginHorizontal: spacing.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  companionWrap: { alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.xs },
  modes: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  mode: { flex: 1, paddingVertical: spacing.sm, alignItems: 'center', borderRadius: radii.control, borderWidth: 1 },
  capabilities: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  capability: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', gap: 4 },
  capabilityText: { fontSize: 10, textTransform: 'capitalize' },
  log: { flex: 1, paddingHorizontal: spacing.lg },
  logContent: { gap: spacing.sm, paddingBottom: spacing.md },
  event: { padding: spacing.md, borderRadius: radii.surface, borderWidth: StyleSheet.hairlineWidth },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, margin: spacing.lg, padding: spacing.sm, borderRadius: radii.floating, borderWidth: 1 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, maxHeight: 110, paddingTop: spacing.sm, fontSize: 15 }
})
