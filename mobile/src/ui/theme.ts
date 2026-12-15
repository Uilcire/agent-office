// Colors and shared styles, from the web app's src/styles.css.

import { StyleSheet } from 'react-native';

export const colors = {
  ink: '#2b2433',
  paper: '#fbf5ea',
  card: '#fffaf0',
  sand: '#f0e6d2',
  muted: '#5f566a',
  coral: '#ff7a59',
  coralSoft: '#ffe1d6',
  teal: '#3ba99c',
  yellow: '#ffc94d',
  blue: '#5b8def',
  red: '#d93a40',
  white: '#ffffff',
  floor: '#dcae78',
  wall: '#f3e4c8',
  wallStripe: '#efdcba',
  baseboard: '#b8733e',
  rug: '#cfe7df',
};

/** Pixel fonts, loaded in App.tsx: VT323 for body text, Silkscreen for labels, headings and buttons. */
export const fonts = {
  body: 'VT323_400Regular',
  label: 'Silkscreen_400Regular',
  labelBold: 'Silkscreen_700Bold',
};

export const LINE = 3;

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  h1: { fontFamily: fonts.label, fontSize: 19, color: colors.ink },
  h2: { fontFamily: fonts.label, fontSize: 13, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 20, color: colors.ink, lineHeight: 23 },
  muted: { fontFamily: fonts.body, fontSize: 18, color: colors.muted, lineHeight: 21 },
  card: {
    backgroundColor: colors.card,
    borderWidth: LINE,
    borderColor: colors.ink,
    padding: 16,
    gap: 12,
    shadowColor: colors.ink,
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  error: { color: colors.red, fontFamily: fonts.body, fontSize: 18 },
  notice: { color: colors.teal, fontFamily: fonts.body, fontSize: 18 },
});
