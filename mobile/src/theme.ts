import { StyleSheet } from 'react-native'

export const colors = {
  ink: '#112F3C', navy: '#073B50', blue: '#076D98', ice: '#F0FAFD',
  paper: '#FFFFFF', border: '#CDE5ED', muted: '#49636D',
}

export const fonts = { regular: 'DM Sans', bold: 'DM Sans Bold', display: 'DM Sans Display' }

export const type = StyleSheet.create({
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 36, lineHeight: 41, letterSpacing: -1.45 },
  body: { color: colors.muted, fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  label: { color: colors.ink, fontFamily: fonts.bold, fontSize: 14 },
})
