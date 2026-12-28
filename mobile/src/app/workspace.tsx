import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import BillingView from '../components/BillingView'
import { Brand } from '../components/controls'
import { businessOrigin, demoWorkspaceUrl } from '../billing'
import { colors, fonts } from '../theme'

export default function Workspace() {
  const router = useRouter()
  const { mode } = useLocalSearchParams<{ mode?: string }>()
  const exit = useCallback(() => router.replace('/'), [router])
  const demo = mode !== 'business'
  const url = demo ? demoWorkspaceUrl : businessOrigin
  if (!url) return <Redirect href="/" />

  return <SafeAreaView style={styles.safe}>
    <View style={styles.header}>
      <Brand />
      <Pressable accessibilityRole="button" onPress={exit} hitSlop={6} style={styles.exit}>
        <Text style={styles.exitText}>{demo ? 'Sign out' : 'Back'}</Text>
      </Pressable>
    </View>
    <BillingView key={url} url={url} demo={demo} onExit={exit} />
  </SafeAreaView>
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: { paddingHorizontal: 15, flexDirection: 'row', minHeight: 52, alignItems: 'center', justifyContent: 'space-between', gap: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  exit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  exitText: { color: colors.blue, fontFamily: fonts.bold, fontSize: 14 },
})
