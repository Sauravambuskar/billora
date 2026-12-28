import { File, Paths } from 'expo-file-system'
import { isAvailableAsync, shareAsync } from 'expo-sharing'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, BackHandler, StyleSheet, Text, View } from 'react-native'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import { billingUrl, downloadBridge, exportLimit } from '../billing'
import { colors, type } from '../theme'
import { Action } from './controls'

const exportTypes = {
  pdf: { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' },
  xlsx: { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', UTI: 'org.openxmlformats.spreadsheetml.sheet' },
}

export default function BillingView({ onExit, url, demo }: { onExit: () => void; url: string; demo: boolean }) {
  const web = useRef<WebView<object>>(null)
  const canGoBack = useRef(false)
  const sharing = useRef(false)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack.current) web.current?.goBack()
      else onExit()
      return true
    })
    return () => back.remove()
  }, [onExit])

  function allowNavigation(value: string) {
    const url = billingUrl(value)
    if (!url) return value === 'about:blank'
    if (demo && url.pathname === '/' && url.searchParams.get('demo') !== '1') {
      onExit()
      return false
    }
    return true
  }

  async function shareDownload({ nativeEvent }: WebViewMessageEvent) {
    if (!billingUrl(nativeEvent.url) || sharing.current || nativeEvent.data.length > Math.ceil(exportLimit / 3) * 4 + 1000) return
    let message: { type?: unknown; name?: unknown; data?: unknown; sizeLimit?: unknown }
    try { message = JSON.parse(nativeEvent.data) } catch { return }
    if (!message || typeof message !== 'object') return
    if (message.type === 'download-error') {
      Alert.alert('Could not export', message.sizeLimit ? 'Choose a shorter report period to export.' : 'Try the download again.')
      return
    }
    if (message.type !== 'download' || typeof message.name !== 'string' || typeof message.data !== 'string') return
    const extension = message.name.split('.').pop()?.toLowerCase()
    if ((extension !== 'pdf' && extension !== 'xlsx') || !/^[A-Za-z0-9+/]+={0,2}$/.test(message.data)) return
    sharing.current = true
    const stem = message.name.slice(0, -(extension.length + 1)).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 96)
    const file = new File(Paths.cache, `${stem || 'MOX-export'}.${extension}`)
    try {
      if (!await isAvailableAsync()) throw new Error('Sharing unavailable')
      await file.write(message.data, { encoding: 'base64' })
      await shareAsync(file.uri, { ...exportTypes[extension], dialogTitle: 'Share MOX export' })
    } catch {
      Alert.alert('Could not share export', 'Try the download again.')
    } finally {
      sharing.current = false
    }
  }

  if (error) return <View style={styles.center}>
    <Text accessibilityRole="header" style={type.label}>Billing workspace unavailable</Text>
    <Text style={type.body}>Check your connection and try again.</Text>
    <Action label="Retry" onPress={() => { canGoBack.current = false; setAttempt(value => value + 1); setError(false) }} />
  </View>

  return <WebView<object> key={attempt} ref={web} source={{ uri: url }}
    originWhitelist={['*']} onShouldStartLoadWithRequest={({ url }) => allowNavigation(url)}
    onNavigationStateChange={state => {
      if (state.url === 'about:blank') return
      canGoBack.current = state.canGoBack
      if (billingUrl(state.url)) allowNavigation(state.url)
    }}
    onOpenWindow={({ nativeEvent }) => {
      const url = billingUrl(nativeEvent.targetUrl)
      if (url && allowNavigation(url.href)) web.current?.injectJavaScript(`window.location.assign(${JSON.stringify(url.href)}); true;`)
    }}
    mixedContentMode="never" allowFileAccess={false} thirdPartyCookiesEnabled={false}
    injectedJavaScript={downloadBridge} onMessage={event => { void shareDownload(event) }}
    startInLoadingState renderLoading={() => <ActivityIndicator color={colors.blue} style={styles.loading} accessibilityLabel="Loading billing workspace" />}
    onError={() => setError(true)} onHttpError={({ nativeEvent }) => {
      if (nativeEvent.url === url) setError(true)
    }} onRenderProcessGone={() => setError(true)} onContentProcessDidTerminate={() => setError(true)}
    style={styles.web} />
}

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: colors.paper },
  loading: { ...StyleSheet.absoluteFill, backgroundColor: colors.paper },
  center: { flex: 1, justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.paper },
})
