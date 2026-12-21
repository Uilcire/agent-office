// The Recap of a task force: a short "while you were away" paragraph, then one
// lane per person and an arrow for each message from its author to whoever it
// went to. Ported from the web app's src/components/RecapView.tsx; the model
// itself is ../../../shared/recap.ts.

import { Fragment, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';

import { HR_CHAT_ID, type Bot, type Message } from '../../../shared/types';
import { YOU, buildRecap, laneName, type RecapEvent, type RecapRound, type RecapSummary } from '../../../shared/recap';
import * as db from '../core/db';
import { recapSummary } from '../core/engine';
import { HR_BOT } from '../hr';
import { Avatar } from './Face';
import { FileIcon, PauseIcon, PlayIcon } from './Icons';
import { OpenFileContext } from './Markdown';
import { colors, fonts, LINE } from './theme';

/** Lane colours, one per teammate in seat order; the user's lane is ink. */
const LANE_COLORS = ['#6b2fa0', '#c0532c', '#17663a', '#2a6fd6', '#a34a00', '#0b6e6e', '#9a2f5a', '#5f5b53'];
const ROW = 40;
const PAD = 26;
/** How long each message stays highlighted while the Recap replays. */
const REPLAY_STEP_MS = 1100;

function timeLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function roundTitle(round: RecapRound, index: number, messages: Map<string, Message>): string {
  const time = timeLabel(round.startedAt);
  if (round.opener === 'user') {
    const first = round.events[0];
    const text = first ? (messages.get(first.messageId)?.content ?? '') : '';
    return `Round ${index + 1} · ${time} · You: ${text.replace(/\s+/g, ' ').slice(0, 60)}`;
  }
  if (round.opener === 'hr') return `Round ${index + 1} · ${time} · Harper's brief`;
  if (round.opener === 'continued') return `Round ${index + 1} · ${time} · They kept talking`;
  return `Round ${index + 1} · ${time}`;
}

export function RecapView({
  roomId,
  members,
  bots,
  messages,
  busy,
  onOpenMessage,
}: {
  roomId: string;
  members: Bot[];
  bots: Bot[];
  /** The saved messages of the room, oldest first. */
  messages: Message[];
  /** True while the team is still talking; the summary waits until they stop. */
  busy: boolean;
  onOpenMessage: (messageId: string) => void;
}) {
  const everyone = useMemo(() => [...bots, HR_BOT], [bots]);
  const recap = useMemo(() => buildRecap(messages, members, everyone), [messages, members, everyone]);
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const [extra, setExtra] = useState(0);
  const shown = Math.min(recap.rounds.length, Math.max(1, recap.recentRounds) + extra);
  const rounds = recap.rounds.slice(recap.rounds.length - shown);
  const firstRound = recap.rounds.length - shown;
  const events = rounds.flatMap((r) => r.events);
  const [selected, setSelected] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [summary, setSummary] = useState<RecapSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [width, setWidth] = useState(340);
  const openFile = useContext(OpenFileContext);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const rowY = useRef(new Map<string, number>());
  const lanesY = useRef(0);

  useEffect(() => {
    setExtra(0);
    setSelected(null);
    setStep(null);
    setSummary(null);
    let live = true;
    db.getStored(`recap:${roomId}`)
      .then((raw) => live && raw && setSummary(JSON.parse(raw) as RecapSummary))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [roomId]);

  // Ask for a fresh paragraph once the team has stopped and something new was said.
  useEffect(() => {
    if (busy || !recap.lastMessageId || summary?.lastMessageId === recap.lastMessageId) return;
    let live = true;
    setLoading(true);
    recapSummary(roomId)
      .then((result) => {
        if (!live) return;
        setSummary(result);
        void db.setStored(`recap:${roomId}`, JSON.stringify(result)).catch(() => undefined);
      })
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [busy, roomId, recap.lastMessageId, summary?.lastMessageId]);

  // Replay: highlight one message after another, keeping it in view.
  useEffect(() => {
    if (step === null) return;
    if (step >= events.length) {
      setStep(null);
      return;
    }
    const id = events[step].messageId;
    setSelected(id);
    const y = rowY.current.get(id);
    if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, lanesY.current + y - 160), animated: true });
    const timer = setTimeout(() => setStep(step + 1), REPLAY_STEP_MS);
    return () => clearTimeout(timer);
  }, [step, events]);

  const lanes = recap.lanes;
  const colorOf = (id: string) => {
    if (id === YOU) return colors.ink;
    const index = lanes.indexOf(id) - 1;
    return LANE_COLORS[(index < 0 ? 0 : index) % LANE_COLORS.length];
  };
  const usable = Math.max(width - PAD * 2, 1);
  const xOf = (id: string) => {
    const index = lanes.indexOf(id);
    return PAD + (lanes.length <= 1 ? usable / 2 : (index * usable) / (lanes.length - 1));
  };
  const botOf = (id: string): Bot | null => (id === HR_CHAT_ID ? HR_BOT : (bots.find((bot) => bot.id === id) ?? null));

  const away = recap.rounds.slice(-Math.max(1, recap.recentRounds));
  const awayCount = away.reduce((sum, r) => sum + r.events.filter((e) => e.from !== YOU).length, 0);
  const awayFrom = away[0]?.startedAt;
  const lastAt = messages[messages.length - 1]?.createdAt;
  const replayIndex = step ?? -1;

  if (messages.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>Nothing to recap yet. When the task force talks, you'll see who said what to whom here.</Text>
      </View>
    );
  }

  const arrow = (event: RecapEvent) => {
    const from = xOf(event.from);
    const isSel = event.messageId === selected;
    const color = isSel ? colors.accent : colorOf(event.from);
    const y = ROW / 2 + 6;
    const parts: ReactElement[] = [];
    let center = from;
    if (event.to.length === 0) {
      parts.push(<Line key="all" x1={PAD - 8} y1={y} x2={width - PAD + 8} y2={y} stroke={color} strokeWidth={1.5} strokeDasharray="4 4" opacity={0.7} />);
    } else {
      const xs = event.to.map(xOf);
      xs.forEach((to, i) => {
        const dir = to >= from ? 1 : -1;
        parts.push(
          <G key={i}>
            <Line x1={from + dir * 6} y1={y} x2={to - dir * 9} y2={y} stroke={color} strokeWidth={isSel ? 3 : 2} />
            <Path d={`M${to - dir * 10} ${y - 5} L${to - dir * 2} ${y} L${to - dir * 10} ${y + 5} Z`} fill={color} />
          </G>,
        );
      });
      const far = xs.reduce((a, b) => (Math.abs(b - from) > Math.abs(a - from) ? b : a), xs[0]);
      center = (from + far) / 2;
    }
    parts.push(<Circle key="dot" cx={from} cy={y} r={4} fill={color} />);
    const labelWidth = Math.min(230, width - 4);
    const left = Math.min(Math.max(center - labelWidth / 2, 2), width - labelWidth - 2);
    return { parts, left, labelWidth };
  };

  let eventIndex = -1;
  return (
    <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
      <View style={styles.summary} accessibilityLiveRegion="polite">
        <View style={styles.summaryHead}>
          <Text style={styles.summaryTitle} numberOfLines={2}>
            {awayFrom ? `Since your last message · ${timeLabel(awayFrom)} to ${timeLabel(lastAt ?? awayFrom)}` : 'Recap'}
          </Text>
          {events.length > 1 && (
            <Pressable
              style={styles.replay}
              onPress={() => setStep(step === null ? 0 : null)}
              accessibilityRole="button"
              accessibilityState={{ selected: step !== null }}
              accessibilityLabel={step === null ? 'Replay the conversation' : 'Stop the replay'}
            >
              {step === null ? <PlayIcon size={12} /> : <PauseIcon size={12} />}
              <Text style={styles.replayText}>
                {step === null ? 'Replay' : `${Math.min(replayIndex + 1, events.length)} of ${events.length}`}
              </Text>
            </Pressable>
          )}
        </View>
        {summary && summary.lastMessageId === recap.lastMessageId ? (
          <>
            <Text style={styles.summaryText}>{summary.summary}</Text>
            <Text style={styles.ai}>
              {summary.ai ? 'AI summary' : 'Count only: no teammate here has an AI provider'} · covers {awayCount} message
              {awayCount === 1 ? '' : 's'}
            </Text>
          </>
        ) : (
          <Text style={[styles.summaryText, { color: colors.muted }]}>
            {busy ? 'The team is still talking. The summary comes when they stop.' : loading ? 'Summing up…' : (summary?.summary ?? 'Summing up…')}
          </Text>
        )}
      </View>

      <View
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
          lanesY.current = e.nativeEvent.layout.y;
        }}
      >
        <View style={styles.heads}>
          {lanes.map((id) => {
            const bot = botOf(id);
            return (
              <View key={id} style={[styles.head, { left: xOf(id) - 32 }]}>
                {id === YOU ? (
                  <View style={styles.you}>
                    <Text style={styles.youText}>You</Text>
                  </View>
                ) : bot ? (
                  <Avatar config={bot.avatar} size={30} />
                ) : (
                  <View style={[styles.you, { backgroundColor: colors.borderStrong }]} />
                )}
                <Text style={styles.headName} numberOfLines={1}>
                  {laneName(id, everyone).replace(' (HR)', '')}
                </Text>
              </View>
            );
          })}
        </View>

        {firstRound > 0 && (
          <Pressable style={styles.earlier} onPress={() => setExtra(extra + 3)} accessibilityRole="button">
            <Text style={styles.earlierText}>Show earlier rounds ({firstRound})</Text>
          </Pressable>
        )}

        {rounds.map((round, r) => (
          <Fragment key={round.events[0]?.messageId ?? r}>
            <View style={styles.round}>
              <Text style={styles.roundText} numberOfLines={1}>
                {roundTitle(round, firstRound + r, byId)}
              </Text>
              <View style={styles.roundLine} />
            </View>
            {round.events.map((event) => {
              eventIndex += 1;
              const drawn = arrow(event);
              const dim = step !== null && eventIndex > replayIndex;
              const isOpen = selected === event.messageId;
              const target = event.to.length === 0 ? 'everyone' : event.to.map((id) => laneName(id, everyone)).join(', ');
              return (
                <Fragment key={event.messageId}>
                  <Pressable
                    style={[styles.row, dim && { opacity: 0.25 }]}
                    onLayout={(e) => rowY.current.set(event.messageId, e.nativeEvent.layout.y)}
                    onPress={() => setSelected(isOpen ? null : event.messageId)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    accessibilityLabel={`${laneName(event.from, everyone)} to ${target}: ${event.label}`}
                  >
                    <Svg width={width} height={ROW} style={StyleSheet.absoluteFill}>
                      {lanes.map((id) => (
                        <Line key={id} x1={xOf(id)} y1={0} x2={xOf(id)} y2={ROW} stroke="#dedad2" strokeWidth={1.5} strokeDasharray="2 4" />
                      ))}
                      {drawn.parts}
                    </Svg>
                    <Text
                      numberOfLines={1}
                      style={[styles.label, { left: drawn.left, width: drawn.labelWidth }, isOpen && { color: colors.accentDark }]}
                    >
                      {event.label || '(no text)'}
                    </Text>
                  </Pressable>
                  {isOpen && (
                    <View style={styles.detail}>
                      <View style={styles.detailHead}>
                        <Text style={styles.detailWho}>
                          {laneName(event.from, everyone)} {event.reason === 'reply' ? 'replying to' : 'to'} {target}
                        </Text>
                        <Text style={styles.detailTime}>{timeLabel(event.createdAt)}</Text>
                      </View>
                      <Text style={styles.detailText}>{event.gist}</Text>
                      {event.files.length > 0 && openFile && (
                        <View style={styles.files}>
                          {event.files.map((path) => (
                            <Pressable key={path} style={styles.file} onPress={() => openFile(path)} accessibilityRole="button">
                              <FileIcon size={14} />
                              <Text style={styles.fileText}>{path.split('/').pop()}</Text>
                            </Pressable>
                          ))}
                        </View>
                      )}
                      <Pressable onPress={() => onOpenMessage(event.messageId)} accessibilityRole="button" hitSlop={8}>
                        <Text style={styles.open}>Read it in the chat</Text>
                      </Pressable>
                    </View>
                  )}
                </Fragment>
              );
            })}
          </Fragment>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 16, gap: 10 },
  emptyBox: { flex: 1, justifyContent: 'center', padding: 24 },
  emptyText: { fontFamily: fonts.body, fontSize: 15, color: colors.muted, textAlign: 'center', lineHeight: 21 },
  summary: {
    backgroundColor: colors.card,
    borderWidth: LINE,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  summaryHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  summaryTitle: { flex: 1, fontFamily: fonts.labelBold, fontSize: 12, color: '#5f5b53' },
  replay: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  replayText: { fontFamily: fonts.label, fontSize: 13, color: colors.ink },
  summaryText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink },
  ai: { fontFamily: fonts.label, fontSize: 11, fontStyle: 'italic', color: '#5b4fc4' },
  heads: { height: 56 },
  head: { position: 'absolute', top: 0, width: 64, alignItems: 'center', gap: 2 },
  headName: { fontFamily: fonts.label, fontSize: 11, color: colors.ink, maxWidth: 64 },
  you: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  youText: { fontFamily: fonts.labelBold, fontSize: 10, color: colors.white },
  earlier: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  earlierText: { fontFamily: fonts.label, fontSize: 13, color: colors.accent },
  round: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 2 },
  roundText: { flexShrink: 1, fontFamily: fonts.labelBold, fontSize: 11, color: '#5f5b53' },
  roundLine: { flex: 1, minWidth: 16, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
  row: { height: ROW, width: '100%' },
  label: {
    position: 'absolute',
    top: 1,
    textAlign: 'center',
    fontFamily: fonts.label,
    fontSize: 11.5,
    color: colors.ink,
  },
  detail: {
    marginTop: 2,
    marginBottom: 8,
    backgroundColor: colors.card,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    padding: 12,
    gap: 6,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
  detailHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  detailWho: { flex: 1, fontFamily: fonts.labelBold, fontSize: 13, color: colors.ink },
  detailTime: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  detailText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
  },
  fileText: { fontFamily: fonts.label, fontSize: 13, color: colors.ink },
  open: { fontFamily: fonts.label, fontSize: 13, color: colors.accent, paddingVertical: 6 },
});
