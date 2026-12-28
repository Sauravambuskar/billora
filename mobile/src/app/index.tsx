import AsyncStorage from '@react-native-async-storage/async-storage'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type ScrollViewInstance } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Action, Brand } from '../components/controls'
import { businessOrigin } from '../billing'
import { colors, fonts, type } from '../theme'

const introKey = 'mox-mobile-intro-v1'
const demoId = 'demo@moxfandb.example'
const slides = [
  { title: 'Billing for every delivery.', detail: 'Create invoices, track distributor balances and keep your dispatch details together.' },
  { title: 'From carton to invoice.', detail: 'Enter quantities, check the GST breakup and share a branded invoice PDF from your phone.' },
  { title: 'Know what’s outstanding.', detail: 'Review what customers owe, check what’s payable and run your GST reports.' },
]

function SlidePreview({ slide, height }: { slide: number; height: number }) {
  if (slide === 0) return <Image source={require('../../assets/mox-bottles.webp')} resizeMode="cover"
    style={[styles.heroPhoto, { height }]} accessibilityLabel="MOX water bottles" />
  if (slide === 1) return <View style={[styles.artPanel, { minHeight: height }]}>
    <View style={styles.paper}>
      <View style={styles.line}><Text style={styles.previewTitle}>Tax invoice</Text><Text style={styles.previewNote}>Sample</Text></View>
      <Text style={styles.previewNote}>MOX Drinking Water 500 ml</Text>
      <View style={styles.line}><Text style={type.label}>12 cartons</Text><Text style={type.label}>₹3,456.00</Text></View>
      <View style={styles.taxTotal}><Text style={styles.taxText}>Total with GST</Text><Text style={styles.taxText}>₹4,078.08</Text></View>
    </View>
  </View>
  return <View style={[styles.artPanel, styles.balancePanel, { minHeight: height }]}>
    <View style={styles.line}><Text style={styles.previewTitle}>Party balances</Text><Text style={styles.previewNote}>Sample</Text></View>
    <View style={styles.balanceRow}>
      <View style={styles.balance}><Text style={styles.previewNote}>Receivable</Text><Text style={styles.balanceValue}>₹24,850</Text></View>
      <View style={styles.balance}><Text style={styles.previewNote}>Payable</Text><Text style={styles.balanceValue}>₹8,400</Text></View>
    </View>
    <View style={styles.track}><View style={styles.receivable} /></View>
  </View>
}

function Onboarding({ onFinish }: { onFinish: () => void }) {
  const [index, setIndex] = useState(0)
  const { width, height } = useWindowDimensions()
  const pageWidth = Math.min(width, 500)
  const previewHeight = Math.min(214, Math.max(146, height * .28))
  const scroll = useRef<ScrollViewInstance>(null)

  function go(page: number) {
    setIndex(page)
    scroll.current?.scrollTo({ x: page * pageWidth, animated: true })
  }

  return <View style={[styles.screen, { maxWidth: pageWidth }]}>
    <View style={styles.introHeader}>
      <Brand />
      <Pressable accessibilityRole="button" onPress={onFinish} hitSlop={6} style={styles.skip}>
        <Text style={styles.linkText}>Skip intro</Text>
      </Pressable>
    </View>
    <ScrollView horizontal pagingEnabled ref={scroll} showsHorizontalScrollIndicator={false}
      style={styles.pager} onMomentumScrollEnd={event => {
        const page = Math.round(event.nativeEvent.contentOffset.x / pageWidth)
        setIndex(Math.max(0, Math.min(slides.length - 1, page)))
      }}>
      {slides.map((slide, page) => <ScrollView key={slide.title} style={{ width: pageWidth }} contentContainerStyle={styles.slide} nestedScrollEnabled
        aria-hidden={page !== index} accessibilityElementsHidden={page !== index}
        importantForAccessibility={page === index ? 'auto' : 'no-hide-descendants'}>
        <SlidePreview slide={page} height={previewHeight} />
        <Text accessibilityRole="header" style={type.title}>{slide.title}</Text>
        <Text style={type.body}>{slide.detail}</Text>
      </ScrollView>)}
    </ScrollView>
    <View style={styles.introFooter}>
      <View style={styles.dots}>
        {slides.map((slide, page) => <Pressable key={slide.title} accessibilityRole="button" accessibilityLabel={`Slide ${page + 1} of ${slides.length}`}
          accessibilityState={{ selected: page === index }} onPress={() => go(page)} style={styles.dotButton}>
          <View style={[styles.dot, page === index && styles.currentDot]} />
        </Pressable>)}
      </View>
      <Action label={index === slides.length - 1 ? 'Get started' : 'Continue'}
        onPress={() => index === slides.length - 1 ? onFinish() : go(index + 1)} />
    </View>
  </View>
}

function Login() {
  const router = useRouter()
  const [opening, setOpening] = useState(false)

  useEffect(() => {
    if (!opening) return
    const timer = setTimeout(() => router.replace('/workspace'), 1000)
    return () => clearTimeout(timer)
  }, [opening, router])

  return <ScrollView contentContainerStyle={styles.loginScroll}>
    <View style={styles.login}>
      <Brand />
      <Image source={require('../../assets/mox-bottles.webp')} resizeMode="cover" style={styles.loginPhoto} accessibilityLabel="MOX water bottles" />
      <View style={styles.loginCopy}>
        <Text accessibilityRole="header" style={type.title}>Sign in to MOX</Text>
        <Text style={type.body}>{businessOrigin ? 'Sign in to your business workspace or explore sample invoices and GST reports.' :
          'Open the demo workspace with sample invoices and GST reports.'}</Text>
      </View>
      <Action label="Business sign-in" onPress={() => router.replace({ pathname: '/workspace', params: { mode: 'business' } })} />
      <View style={styles.form}>
        <View style={styles.field}>
          <Text style={type.label}>Demo login ID</Text>
          <TextInput accessibilityLabel="Demo login ID" style={styles.input} editable={false} autoComplete="off"
            placeholder={demoId} placeholderTextColor={colors.muted} value={opening ? demoId : ''} />
        </View>
        <View style={styles.field}>
          <Text style={type.label}>Demo password</Text>
          <TextInput accessibilityLabel="Demo password" style={styles.input} editable={false} autoComplete="off"
            secureTextEntry placeholder="Fills automatically" placeholderTextColor={colors.muted} value={opening ? 'mox-demo' : ''} />
        </View>
        <Action label={opening ? 'Opening demo…' : 'Click here to login'} quiet={!!businessOrigin} working={opening} onPress={() => setOpening(true)} />
      </View>
    </View>
  </ScrollView>
}

export default function Home() {
  const [showIntro, setShowIntro] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true
    void AsyncStorage.getItem(introKey).then(value => { if (active) setShowIntro(value !== '1') })
      .catch(() => { if (active) setShowIntro(true) })
    return () => { active = false }
  }, [])

  function finishIntro() {
    setShowIntro(false)
    void AsyncStorage.setItem(introKey, '1').catch(() => {})
  }

  return <SafeAreaView style={styles.safe}>
    {showIntro === null ? <ActivityIndicator style={styles.loading} color={colors.blue} />
      : showIntro ? <Onboarding onFinish={finishIntro} /> : <Login />}
  </SafeAreaView>
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ice },
  screen: { flex: 1, width: '100%', alignSelf: 'center' },
  loading: { flex: 1 },
  introHeader: { minHeight: 64, paddingHorizontal: 22, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  skip: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: fonts.bold, fontSize: 14, color: colors.blue },
  pager: { flex: 1 },
  slide: { paddingHorizontal: 22, paddingTop: 14, gap: 14, justifyContent: 'flex-start' },
  heroPhoto: { width: '100%', borderRadius: 22, backgroundColor: colors.border },
  artPanel: { backgroundColor: '#DAF2F8', borderRadius: 22, padding: 18, justifyContent: 'center' },
  paper: { backgroundColor: colors.paper, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 9 },
  previewTitle: { color: colors.navy, fontFamily: fonts.display, fontSize: 20, letterSpacing: -.35 },
  previewNote: { color: colors.muted, fontFamily: fonts.regular, fontSize: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  taxTotal: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5, backgroundColor: colors.navy, borderRadius: 7, padding: 8 },
  taxText: { color: colors.paper, fontFamily: fonts.bold, fontSize: 12 },
  balancePanel: { gap: 14 },
  balanceRow: { flexDirection: 'row', gap: 9 },
  balance: { flex: 1, backgroundColor: colors.paper, borderRadius: 12, padding: 9 },
  balanceValue: { fontFamily: fonts.display, color: colors.navy, fontSize: 19, marginTop: 4 },
  track: { height: 7, borderRadius: 9, backgroundColor: '#A0CCDE', overflow: 'hidden' },
  receivable: { width: '73%', height: '100%', backgroundColor: colors.blue, borderRadius: 9 },
  introFooter: { justifyContent: 'flex-end', paddingHorizontal: 22, paddingTop: 8, paddingBottom: 16 },
  dots: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  dotButton: { minHeight: 42, minWidth: 34, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 5, backgroundColor: '#9CBFCC' },
  currentDot: { width: 24, backgroundColor: colors.blue },
  loginScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  login: { width: '100%', maxWidth: 500, paddingHorizontal: 22, paddingVertical: 20, gap: 21 },
  loginPhoto: { width: '100%', height: 142, borderRadius: 20, backgroundColor: colors.border },
  loginCopy: { gap: 7 },
  form: { gap: 13 },
  field: { gap: 5 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 11, backgroundColor: colors.paper, minHeight: 50, paddingHorizontal: 13, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
})
