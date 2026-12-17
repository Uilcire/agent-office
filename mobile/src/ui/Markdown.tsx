// A small Markdown renderer for chat replies: headings, lists, quotes, code
// blocks, and inline bold, italic, code and links. It is deliberately simple
// (no nested lists) so it needs no extra library in Expo Go. Tables of up to
// two columns are drawn as tables; wider ones become one card per row, which
// reads better on a phone. Links like [plan.md](file:notes/plan.md) open the
// workspace file through OpenFileContext.

import { createContext, memo, useContext, type ReactNode } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { fileLinkTarget } from '../../../shared/tools';
import { colors, fonts } from './theme';

/** Opens a workspace file in the Files tab; provided by App. */
export const OpenFileContext = createContext<((path: string) => void) | null>(null);

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+?\*\*)|(__[^_\n]+?__)|(\*[^*\s][^*\n]*?\*)|(\b_[^_\n]+?_\b)|(\[[^\]\n]+\]\((?:(?:https?:\/\/|mailto:)[^)\s]+|file:[^)\n]+)\))/g;

function inline(text: string, keyBase: string, openFile: ((path: string) => void) | null = null): ReactNode[] {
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
          {inline(token.slice(2, -2), key, openFile)}
        </Text>,
      );
    } else if (match[4] || match[5]) {
      out.push(
        <Text key={key} style={styles.italic}>
          {inline(token.slice(1, -1), key, openFile)}
        </Text>,
      );
    } else {
      const split = token.indexOf('](');
      const url = token.slice(split + 2, -1);
      const file = fileLinkTarget(url);
      const open = () => {
        if (file) openFile?.(file);
        else void Linking.openURL(url).catch(() => {});
      };
      out.push(
        <Text key={key} style={styles.link} onPress={open}>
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
  | { kind: 'table'; rows: string[][] }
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
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flush();
      const rows: string[][] = [];
      for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) {
        const cells = lines[i].trim().slice(1, -1).split('|').map((cell) => cell.trim());
        // The |---|---| line under the header only marks it; skip it.
        if (!cells.every((cell) => /^:?-+:?$/.test(cell))) rows.push(cells);
      }
      i--;
      blocks.push({ kind: 'table', rows });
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
  const openFile = useContext(OpenFileContext);
  const line = (t: string, key: string) => inline(t, key, openFile);
  return (
    <View style={styles.root}>
      {parse(text).map((block, index) => {
        const key = `b${index}`;
        switch (block.kind) {
          case 'h':
            return (
              <Text key={key} selectable style={[styles.text, block.level === 1 ? styles.h1 : block.level === 2 ? styles.h2 : styles.h3]}>
                {line(block.text, key)}
              </Text>
            );
          case 'li':
            return (
              <View key={key} style={styles.li}>
                <Text style={[styles.text, styles.marker]}>{block.marker}</Text>
                <Text selectable style={[styles.text, { flex: 1 }]}>
                  {line(block.text, key)}
                </Text>
              </View>
            );
          case 'quote':
            return (
              <View key={key} style={styles.quote}>
                <Text selectable style={styles.text}>
                  {line(block.text, key)}
                </Text>
              </View>
            );
          case 'table': {
            const [head, ...rows] = block.rows;
            if (head && head.length > 2 && rows.length > 0) {
              // Wide tables don't fit a phone: one card per row, each cell labelled with its column.
              return (
                <View key={key} style={styles.cards}>
                  {rows.map((row, r) => (
                    <View key={r} style={styles.card}>
                      {row.map((cell, c) =>
                        c === 0 ? (
                          <Text key={c} selectable style={[styles.text, styles.cardTitle]}>
                            {line(cell, `${key}-${r}-${c}`)}
                          </Text>
                        ) : (
                          <Text key={c} selectable style={[styles.text, styles.cardLine]}>
                            <Text style={styles.cardLabel}>{head[c] ?? ''}: </Text>
                            {line(cell, `${key}-${r}-${c}`)}
                          </Text>
                        ),
                      )}
                    </View>
                  ))}
                </View>
              );
            }
            return (
              <ScrollView key={key} horizontal style={{ flexGrow: 0 }}>
                <View style={styles.table}>
                  {block.rows.map((row, r) => (
                    <View key={r} style={[styles.tr, r === 0 && styles.th]}>
                      {row.map((cell, c) => (
                        <Text key={c} selectable style={[styles.text, styles.td, r === 0 && styles.thText]}>
                          {line(cell, `${key}-${r}-${c}`)}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            );
          }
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
                {line(block.text, key)}
              </Text>
            );
        }
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: 7 },
  text: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink },
  h1: { fontFamily: fonts.labelBold, fontSize: 20, lineHeight: 26 },
  h2: { fontFamily: fonts.label, fontSize: 17, lineHeight: 23 },
  h3: { fontFamily: fonts.label, fontSize: 15 },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: 6, overflow: 'hidden' },
  tr: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
  th: { borderTopWidth: 0, backgroundColor: colors.sand },
  td: { minWidth: 90, maxWidth: 220, paddingHorizontal: 10, paddingVertical: 6, fontSize: 15 },
  thText: { fontFamily: fonts.label },
  cards: { gap: 8 },
  card: { gap: 3, padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.card },
  cardTitle: { fontFamily: fonts.label },
  cardLine: { fontSize: 15, lineHeight: 21 },
  cardLabel: { fontFamily: fonts.label, color: colors.muted },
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
