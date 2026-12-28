import { AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useEffect, useState } from 'react'
import { colors, fonts } from '../theme'

export function Brand() {
  return <View style={styles.brand}>
    <Image source={require('../../assets/mox-logo.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="MOX F&B" />
    <Text style={styles.brandText}>MOX Billing</Text>
  </View>
}

function BottleLoader() {
  const [offset] = useState(() => new Animated.Value(17))
  useEffect(() => {
    let active = true
    const animation = Animated.timing(offset, {
      toValue: 0, duration: 960, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
    })
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active) return
      if (reduced) offset.setValue(0)
      else animation.start()
    }).catch(() => { if (active) offset.setValue(0) })
    return () => { active = false; animation.stop() }
  }, [offset])
  return <View style={styles.bottle} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <View style={styles.cap} />
    <View style={styles.bottleBody}>
      <Animated.View style={[styles.water, { transform: [{ translateY: offset }] }]} />
      <View style={styles.bottleLabel} />
    </View>
  </View>
}

export function Action({ label, onPress, working = false, quiet = false }: {
  label: string; onPress: () => void; working?: boolean; quiet?: boolean
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: working, busy: working }} disabled={working} onPress={onPress}
    style={({ pressed }) => [styles.action, quiet && styles.quiet, pressed && styles.pressed]}>
    {working && <BottleLoader />}
    <Text style={[styles.actionText, quiet && styles.quietText]}>{label}</Text>
  </Pressable>
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 58, height: 35 },
  brandText: { color: colors.navy, fontFamily: fonts.display, fontSize: 19, letterSpacing: -.4 },
  action: { minHeight: 54, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.navy, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  quiet: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.border },
  pressed: { opacity: .76 },
  actionText: { color: colors.paper, fontFamily: fonts.bold, fontSize: 16, textAlign: 'center' },
  quietText: { color: colors.navy },
  bottle: { width: 15, height: 23, justifyContent: 'flex-end', alignItems: 'center' },
  cap: { width: 7, height: 4, backgroundColor: '#6AC9EE', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  bottleBody: { width: 13, height: 19, backgroundColor: colors.ice, borderWidth: 1, borderColor: '#6AC9EE', borderRadius: 4, overflow: 'hidden' },
  water: { ...StyleSheet.absoluteFill, backgroundColor: '#6AC9EE' },
  bottleLabel: { position: 'absolute', top: 6, height: 5, width: '100%', backgroundColor: colors.blue },
})
