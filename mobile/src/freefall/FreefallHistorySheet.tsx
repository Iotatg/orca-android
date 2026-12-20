import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { spacing, type } from '../theme/mobile-theme'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { FreefallSession } from './freefall-types'

export function FreefallHistorySheet({
  visible, sessions, onClose, onClear
}: { visible: boolean; sessions: FreefallSession[]; onClose: () => void; onClear: () => void }) {
  const colors = useMobileColors()
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: colors.bgBase }]}>
        <View style={styles.header}>
          <Text style={[type.detailTitle, { color: colors.textPrimary }]}>Runs & six clocks</Text>
          <Pressable onPress={onClose}><Text style={[type.navAction, { color: colors.accentBlue }]}>Done</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {sessions.length === 0 && <Text style={[type.body, { color: colors.textSecondary }]}>No runs yet.</Text>}
          {sessions.map((session) => (
            <View key={session.id} style={[styles.card, { backgroundColor: colors.bgRaised, borderColor: colors.borderSubtle }]}>
              <Text style={[type.rowTitle, { color: colors.textPrimary }]}>{session.request}</Text>
              <Text style={[type.meta, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                {new Date(session.at).toLocaleString()} · {session.mode} · {session.status}
              </Text>
              <Text style={[type.meta, { color: colors.textSecondary, marginTop: spacing.sm }]}>
                observe {session.clocks.observation}ms · transport {session.clocks.transport}ms · infer {session.clocks.inference}ms
                {'\n'}dispatch {session.clocks.dispatch}ms · app {session.clocks.appResponse}ms · feedback {session.clocks.feedback}ms
              </Text>
              {session.events.slice(0, 6).map((event) => (
                <Text key={event.id} style={[type.meta, { color: colors.textSecondary, marginTop: spacing.xs }]}>
                  {event.verdict ?? '•'} {event.text.split('\n')[0]}
                </Text>
              ))}
            </View>
          ))}
          {sessions.length > 0 && (
            <Pressable onPress={onClear} style={styles.clear}>
              <Text style={[type.rowTitle, { color: colors.textPrimary }]}>Clear history</Text>
            </Pressable>
          )}
        </ScrollView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  sheet: { flex: 1, paddingTop: spacing.xl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  card: { padding: spacing.md, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, marginBottom: spacing.md },
  clear: { padding: spacing.md, alignItems: 'center' }
})
