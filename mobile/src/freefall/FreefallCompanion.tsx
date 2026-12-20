import { useEffect, useRef } from 'react'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { View } from 'react-native'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { FreefallPhase } from './freefall-types'

/** Freefall-style companion: a small orb that shows where the agent is in its turn. */
export function FreefallCompanion({ phase, level }: { phase: FreefallPhase; level: number }) {
  const colors = useMobileColors()
  const pulse = useSharedValue(1)
  const spin = useSharedValue(0)
  const active = phase === 'listening' || phase === 'planning' || phase === 'deciding' || phase === 'acting'

  useEffect(() => {
    if (active) {
      pulse.value = withRepeat(withTiming(1.18, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true)
      spin.value = withRepeat(withTiming(360, { duration: 4200, easing: Easing.linear }), -1, false)
    } else {
      pulse.value = withTiming(1, { duration: 200 })
    }
  }, [active, phase, pulse, spin])

  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }, { rotate: `${spin.value}deg` }]
  }))

  const color =
    phase === 'error' ? colors.textPrimary :
    phase === 'acting' ? colors.accentBlue :
    phase === 'done' ? colors.accentBlue : colors.textSecondary

  return (
    <View style={{ width: 104, height: 104, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[
          ring,
          {
            position: 'absolute', width: 96, height: 96, borderRadius: 48,
            borderWidth: 2, borderColor: color, opacity: 0.32
          }
        ]}
      />
      <Animated.View
        style={[
          {
            width: 62 + level * 16, height: 62 + level * 16, borderRadius: 40,
            backgroundColor: color, opacity: active ? 0.9 : 0.5
          }
        ]}
      />
      <View style={{ position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: colors.bgBase }} />
    </View>
  )
}
