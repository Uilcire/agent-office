// Colors and shared styles, from the web app's src/styles.css.

import { StyleSheet } from 'react-native';

export const colors = {
  ink: '#2b2433',
  paper: '#fbf5ea',
  card: '#fffaf0',
  sand: '#f0e6d2',
  muted: '#6d6478',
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

export const LINE = 2.5;

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  h1: { fontSize: 26, fontWeight: '900', color: colors.ink },
  h2: { fontSize: 18, fontWeight: '800', color: colors.ink },
  text: { fontSize: 15, color: colors.ink, lineHeight: 21 },
  muted: { fontSize: 13.5, color: colors.muted, lineHeight: 19 },
  card: {
    backgroundColor: colors.card,
    borderWidth: LINE,
    borderColor: colors.ink,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    shadowColor: colors.ink,
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  error: { color: colors.red, fontWeight: '700', fontSize: 14 },
  notice: { color: colors.teal, fontWeight: '700', fontSize: 14 },
});
