// A small Markdown renderer for chat replies: headings, lists, quotes, code
// blocks, and inline bold, italic, code and links. It is deliberately simple
// (no tables or nested lists) so it needs no extra library in Expo Go.

import { memo, type ReactNode } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from './theme';

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+?\*\*)|(__[^_\n]+?__)|(\*[^*\s][^*\n]*?\*)|(\b_[^_\n]+?_\b)|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))/g;

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(INLINE)) {
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const token = match[0];
    const key = `${keyBase}-${index++}`;
    if (match[1]) {
      out.push(
        <Text key={key} style={styles.code}>
          {token.slice(1, -1)}
        </Text>,
      );
    } else if (match[2] || match[3]) {
      out.push(
        <Text key={key} style={styles.bold}>
          {inline(token.slice(2, -2), key)}
        </Text>,
      );
    } else if (match[4] || match[5]) {
      out.push(
        <Text key={key} style={styles.italic}>
          {inline(token.slice(1, -1), key)}
        </Text>,
      );
    } else {
      const split = token.indexOf('](');
      const url = token.slice(split + 2, -1);
      out.push(
        <Text key={key} style={styles.link} onPress={() => void Linking.openURL(url).catch(() => {})}>
          {token.slice(1, split)}
        </Text>,
      );
    }
    last = at + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Block =
  | { kind: 'p'; text: string }
  | { kind: 'h'; level: number; text: string }
  | { kind: 'li'; marker: string; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'rule' };

function parse(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: 'p', text: paragraph.join('\n') });
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      flush();
      const code: string[] = [];
      i++;
      // An unfinished block (still streaming) runs to the end.
      while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
      blocks.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    if (line.trim() === '') {
      flush();
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: 'h', level: heading[1].length, text: heading[2] });
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      blocks.push({ kind: 'rule' });
      continue;
    }
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (bullet) {
      flush();
      blocks.push({ kind: 'li', marker: '•', text: bullet[1] });
      continue;
    }
    const numbered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
    if (numbered) {
      flush();
      blocks.push({ kind: 'li', marker: `${numbered[1]}.`, text: numbered[2] });
      continue;
    }
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      flush();
      blocks.push({ kind: 'quote', text: quote[1] });
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks;
}

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <View style={styles.root}>
      {parse(text).map((block, index) => {
        const key = `b${index}`;
        switch (block.kind) {
          case 'h':
            return (
              <Text key={key} selectable style={[styles.text, block.level <= 2 ? styles.h2 : styles.h3]}>
                {inline(block.text, key)}
              </Text>
            );
          case 'li':
            return (
              <View key={key} style={styles.li}>
                <Text style={[styles.text, styles.marker]}>{block.marker}</Text>
                <Text selectable style={[styles.text, { flex: 1 }]}>
                  {inline(block.text, key)}
                </Text>
              </View>
            );
          case 'quote':
            return (
              <View key={key} style={styles.quote}>
                <Text selectable style={styles.text}>
                  {inline(block.text, key)}
                </Text>
              </View>
            );
          case 'code':
            return (
              <ScrollView key={key} horizontal style={styles.codeBlock} contentContainerStyle={{ padding: 10 }}>
                <Text selectable style={styles.codeText}>
                  {block.text}
                </Text>
              </ScrollView>
            );
          case 'rule':
            return <View key={key} style={styles.rule} />;
          default:
            return (
              <Text key={key} selectable style={styles.text}>
                {inline(block.text, key)}
              </Text>
            );
        }
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: 7 },
  text: { fontFamily: fonts.body, fontSize: 20, lineHeight: 23, color: colors.ink },
  h2: { fontFamily: fonts.label, fontSize: 13, lineHeight: 17 },
  h3: { fontFamily: fonts.label, fontSize: 12, },
  bold: { fontWeight: '800' },
  italic: { fontStyle: 'italic' },
  code: { fontFamily: MONO, fontSize: 14, backgroundColor: colors.sand },
  link: { color: colors.blue, textDecorationLine: 'underline' },
  li: { flexDirection: 'row', gap: 7 },
  marker: { minWidth: 14, fontWeight: '700' },
  quote: { borderLeftWidth: 3, borderLeftColor: colors.sand, paddingLeft: 10 },
  codeBlock: { backgroundColor: colors.ink, flexGrow: 0 },
  codeText: { fontFamily: MONO, fontSize: 13, lineHeight: 18, color: '#fbf5ea' },
  rule: { height: 2, backgroundColor: colors.sand },
});
