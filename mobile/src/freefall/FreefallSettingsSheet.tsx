import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { spacing, radii, type } from '../theme/mobile-theme'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { FreefallSettings } from './freefall-types'

const MODEL_CHOICES = [
  'openrouter:anthropic/claude-sonnet-4.5',
  'openrouter:google/gemini-3-flash',
  'anthropic:claude-sonnet-4-5',
  'openai:gpt-5',
  'gemini:gemini-3.1-flash-lite',
  'ollama:qwen3'
]
const DECIDER_CHOICES = ['openai:gpt-4.1-mini', 'structured', 'offline-heuristic', 'gemini:flash-lite']
const LANGUAGES = ['en', 'hi', 'es', 'fr', 'de', 'pt-BR', 'ar', 'zh', 'ja', 'ko', 'ru']

type Props = {
  visible: boolean
  settings: FreefallSettings
  onClose: () => void
  onChange: (next: FreefallSettings) => void
}

function Row({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const colors = useMobileColors()
  return (
    <Pressable onPress={onPress} style={[styles.row, { borderBottomColor: colors.separator }]}>
      <Text style={[type.rowTitle, { color: colors.textPrimary }]}>{label}</Text>
      <Text style={[type.rowValue, { color: colors.accentBlue }]}>{value}</Text>
    </Pressable>
  )
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const colors = useMobileColors()
  return (
    <View style={[styles.row, { borderBottomColor: colors.separator }]}>
      <Text style={[type.rowTitle, { color: colors.textPrimary }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} />
    </View>
  )
}

function Cycle({ label, values, value, onChange }: { label: string; values: string[]; value: string; onChange: (v: string) => void }) {
  return <Row label={label} value={value} onPress={() => onChange(values[(values.indexOf(value) + 1) % values.length])} />
}

export function FreefallSettingsSheet({ visible, settings, onClose, onChange }: Props) {
  const colors = useMobileColors()
  const set = (patch: Partial<FreefallSettings>) => onChange({ ...settings, ...patch })
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: colors.bgBase }]}>
        <View style={styles.header}>
          <Text style={[type.detailTitle, { color: colors.textPrimary }]}>Freefall settings</Text>
          <Pressable onPress={onClose}><Text style={[type.navAction, { color: colors.accentBlue }]}>Done</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[type.sectionHeaderProminent, { color: colors.textPrimary }]}>Models</Text>
          <Cycle label="Planner model" values={MODEL_CHOICES} value={settings.plannerModel} onChange={(v) => set({ plannerModel: v })} />
          <Cycle label="Decision model" values={DECIDER_CHOICES} value={settings.decisionModel} onChange={(v) => set({ decisionModel: v })} />
          <Cycle label="Speech language" values={LANGUAGES} value={settings.sttLanguage} onChange={(v) => set({ sttLanguage: v })} />
          <Text style={[type.sectionHeaderProminent, { color: colors.textPrimary, marginTop: spacing.xl }]}>Voice</Text>
          <Toggle label="Speak replies" value={settings.speakReplies} onChange={(v) => set({ speakReplies: v })} />
          <Toggle label="Voice stays on device" value={settings.localStt} onChange={(v) => set({ localStt: v })} />
          <Toggle label="Full-duplex live voice" value={settings.liveDuplex} onChange={(v) => set({ liveDuplex: v })} />
          <Text style={[type.sectionHeaderProminent, { color: colors.textPrimary, marginTop: spacing.xl }]}>Safety & privacy</Text>
          <Toggle label="Confirm risky actions" value={settings.confirmRisky} onChange={(v) => set({ confirmRisky: v })} />
          <Toggle label="Private / single-app mode" value={settings.privacyMode} onChange={(v) => set({ privacyMode: v })} />
          <Cycle label="Talk shortcut" values={['ctrl+space', 'cmd+space', 'double-esc']} value={settings.shortcut} onChange={(v) => set({ shortcut: v })} />
          <Cycle label="Max steps" values={['8', '16', '24', '40']} value={String(settings.maxSteps)} onChange={(v) => set({ maxSteps: Number(v) })} />
          <Text style={[type.meta, { color: colors.textSecondary, marginTop: spacing.xl }]}>
            Freefall v0.3.0 systems vendored in orca/freefall: brain loop, command grammar, safety gate,
            decision backends, providers, capture, audio, draw, live, MCP server and protocol v1.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  sheet: { flex: 1, paddingTop: spacing.xl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: radii.mark }
})
