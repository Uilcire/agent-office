// Colors and shared styles, matching the web app's src/styles.css: white
// cards on warm grey, thin borders, rounded corners, one indigo accent.

import { StyleSheet } from 'react-native';

export const colors = {
  ink: '#1e1c22',
  paper: '#f6f5f2',
  card: '#ffffff',
  sand: '#f1efeb',
  muted: '#6a6670',
  border: '#e7e4de',
  borderStrong: '#dcd8d0',
  accent: '#4552d6',
  accentDark: '#2f3bb0',
  accentSoft: '#eceafd',
  green: '#16683f',
  // Old names, kept so every style maps onto the calm palette.
  coral: '#4552d6',
  coralSoft: '#eceafd',
  teal: '#3ba99c',
  yellow: '#eceafd',
  blue: '#5b8def',
  red: '#c9343a',
  white: '#ffffff',
  bubble: '#f4f2ee',
};

/** Inter, loaded in App.tsx: regular for body text, semibold and bold for labels, headings and buttons. */
export const fonts = {
  body: 'Inter_400Regular',
  label: 'Inter_600SemiBold',
  labelBold: 'Inter_700Bold',
};

export const LINE = 1;
export const RADIUS = 12;

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  h1: { fontFamily: fonts.labelBold, fontSize: 22, color: colors.ink },
  h2: { fontFamily: fonts.label, fontSize: 13, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 16, color: colors.ink, lineHeight: 22 },
  muted: { fontFamily: fonts.body, fontSize: 14, color: colors.muted, lineHeight: 20 },
  card: {
    backgroundColor: colors.card,
    borderWidth: LINE,
    borderColor: colors.border,
    borderRadius: RADIUS,
    padding: 16,
    gap: 12,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  error: { color: colors.red, fontFamily: fonts.body, fontSize: 14 },
  notice: { color: colors.teal, fontFamily: fonts.body, fontSize: 14 },
});
