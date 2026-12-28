import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular'
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold'
import { DMSans_900Black } from '@expo-google-fonts/dm-sans/900Black'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { colors, fonts } from '../theme'

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [fonts.regular]: DMSans_400Regular,
    [fonts.bold]: DMSans_700Bold,
    [fonts.display]: DMSans_900Black,
  })
  if (!loaded && !error) return null

  return <SafeAreaProvider>
    <StatusBar style="dark" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ice } }} />
  </SafeAreaProvider>
}
