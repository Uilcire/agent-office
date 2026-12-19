// The messenger-style list of conversations, rooms and teammates together,
// most recent first. Ported from the web app's src/components/ChatList.tsx.

import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Bot, MessagePreview, Room } from '../../../shared/types';
import { HR_BOT } from '../hr';
import { useFeedbackScreen } from '../feedback';
import { Avatar } from '../ui/Face';
import type { Turn } from '../store';
import { Button } from '../ui/controls';
import { PlusIcon, TeamIcon } from '../ui/Icons';
import { colors, fonts, LINE, ui } from '../ui/theme';

function shortTime(timestamp: number): string {
  const date = new Date(timestamp);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

interface Row {
  id: string;
  name: string;
  /** Shown when there are no messages yet. */
  fallback: string;
  /** The faces on the row: one for a teammate, up to two for a room. */
  faces: Bot[];
  isRoom: boolean;
  /** Harper from HR, who opens the hiring chat. */
  isHr?: boolean;
  /** A teammate's job, shown as a tag next to their name. */
  role: string | null;
  /** Lower-case text the search box matches: name, job, members. */
  haystack: string;
  lastMessage: MessagePreview | null;
  sortAt: number;
}

export function ChatListScreen({
  bots,
  rooms,
  streaming,
  unread,
  onOpenChat,
  onHire,
  onNewRoom,
  hrBusy,
}: {
  /** True while HR is writing in the hiring chat. */
  hrBusy: boolean;
  bots: Bot[];
  rooms: Room[];
  streaming: Record<string, Turn | undefined>;
  unread: Record<string, boolean | undefined>;
  onOpenChat: (chatId: string) => void;
  onHire: () => void;
  onNewRoom: () => void;
}) {
  useFeedbackScreen('Chats');
  const insets = useSafeAreaInsets();
  const nameOf = (botId: string | null) => (botId === HR_BOT.id ? HR_BOT.name : (bots.find((bot) => bot.id === botId)?.name ?? 'Someone'));

  const rows: Row[] = [
    ...rooms.map((room) => {
      const members = room.memberIds.map((id) => bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => bot !== undefined);
      return {
        id: room.id,
        name: room.name,
        fallback: members.length === 0 ? 'Nobody here yet' : members.map((bot) => bot.name).join(', '),
        faces: members.slice(0, 2),
        isRoom: true,
        role: null,
        haystack: [room.name, ...members.map((bot) => `${bot.name} ${bot.role}`)].join(' ').toLowerCase(),
        lastMessage: room.lastMessage,
        sortAt: room.lastMessage?.createdAt ?? room.createdAt,
      };
    }),
    ...bots.map((bot) => ({
      id: bot.id,
      name: bot.name,
      fallback: 'No messages yet',
      faces: [bot],
      isRoom: false,
      role: bot.role,
      haystack: `${bot.name} ${bot.role}`.toLowerCase(),
      lastMessage: bot.lastMessage,
      sortAt: bot.lastMessage?.createdAt ?? bot.createdAt,
    })),
  ].sort((a, b) => b.sortAt - a.sortAt);
  const counts = { all: rows.length, people: rows.filter((r) => !r.isRoom).length, rooms: rows.filter((r) => r.isRoom).length };
  // Harper from HR is always at the top.
  rows.unshift({
    id: HR_BOT.id,
    name: HR_BOT.name,
    fallback: 'Hire a new teammate',
    faces: [HR_BOT],
    isRoom: false,
    isHr: true,
    role: null,
    haystack: `${HR_BOT.name} hr hiring hire`.toLowerCase(),
    lastMessage: null,
    sortAt: 0,
  });

  const [filter, setFilter] = useState<'all' | 'people' | 'rooms'>('all');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = rows.filter(
    (row) =>
      (filter === 'all' || (filter === 'rooms') === row.isRoom) &&
      (q === '' || row.haystack.includes(q) || (row.lastMessage?.content.toLowerCase().includes(q) ?? false)),
  );

  const previewText = (row: Row): string => {
    if (row.isHr) return hrBusy ? 'working…' : row.fallback;
    const turn = streaming[row.id];
    if (turn) return `${row.isRoom && turn.authorId ? `${nameOf(turn.authorId)} is ` : ''}${turn.activity ?? 'working'}…`;
    const last = row.lastMessage;
    if (!last) return row.fallback;
    const content = last.content.replace(/\s+/g, ' ');
    if (last.sender === 'user') return `You: ${content}`;
    return row.isRoom ? `${nameOf(last.authorId)}: ${content}` : content;
  };

  return (
    <View style={[ui.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={[ui.h1, { flex: 1 }]}>Chats</Text>
        {bots.length > 0 && <Button small label="Task force" icon={<TeamIcon size={16} />} onPress={onNewRoom} />}
        <Button small label="Hire" icon={<PlusIcon size={16} />} onPress={onHire} />
      </View>

      <View style={styles.tools}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search names, jobs, messages"
          placeholderTextColor={colors.muted}
          style={styles.search}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
          accessibilityLabel="Search chats"
        />
        <View style={styles.filter} accessibilityRole="tablist">
          {(['all', 'people', 'rooms'] as const).map((key) => (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === key }}
              onPress={() => setFilter(key)}
              style={[styles.filterBtn, filter === key && styles.filterOn]}
            >
              <Text style={[styles.filterText, filter === key && { color: colors.ink }]}>
                {key === 'all' ? 'All' : key === 'people' ? 'People' : 'Task forces'}
                <Text style={styles.filterCount}>  {counts[key]}</Text>
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {(
        <FlatList
          data={shown}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          keyExtractor={(row) => row.id}
          contentContainerStyle={{ paddingBottom: 24 }}
          ListFooterComponent={
            q !== '' && shown.length === 0 ? (
              <View style={styles.empty}>
                <Text style={ui.muted}>Nothing matches "{query.trim()}".</Text>
              </View>
            ) : filter === 'rooms' && shown.length === 0 ? (
              <View style={styles.empty}>
                <Text style={ui.muted}>No task forces yet.</Text>
                {bots.length > 0 && <Button label="New task force" onPress={onNewRoom} />}
              </View>
            ) : bots.length === 0 && filter !== 'rooms' ? (
              <View style={styles.empty}>
                <Text style={ui.text}>No teammates yet.</Text>
                <Button kind="primary" label={`Ask ${HR_BOT.name} to hire your first`} onPress={onHire} />
              </View>
            ) : undefined
          }
          renderItem={({ item: row }) => (
            <Pressable style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sand }]} onPress={() => (row.isHr ? onHire() : onOpenChat(row.id))}>
              {row.isRoom ? (
                <View style={styles.faces}>
                  {row.faces.length === 0 ? (
                    <TeamIcon size={24} />
                  ) : row.faces.length === 1 ? (
                    <Avatar config={row.faces[0].avatar} size={44} />
                  ) : (
                    <>
                      <View style={styles.faceBack}>
                        <Avatar config={row.faces[1].avatar} size={33} />
                      </View>
                      <View style={styles.faceFront}>
                        <Avatar config={row.faces[0].avatar} size={33} />
                      </View>
                    </>
                  )}
                </View>
              ) : (
                <Avatar config={row.faces[0].avatar} size={44} />
              )}
              <View style={styles.text}>
                <View style={styles.top}>
                  <Text style={styles.name} numberOfLines={1}>
                    {row.name}
                  </Text>
                  {row.isRoom && <Text style={styles.tag}>Task force</Text>}
                  {row.isHr && <Text style={styles.tag}>HR</Text>}
                  {row.role ? (
                    <Text style={[styles.tag, styles.roleTag]} numberOfLines={1}>
                      {row.role}
                    </Text>
                  ) : null}
                  <View style={{ flex: 1 }} />
                  {row.lastMessage && <Text style={styles.time}>{shortTime(row.lastMessage.createdAt)}</Text>}
                </View>
                <Text style={[styles.preview, streaming[row.id] && styles.typing]} numberOfLines={1}>
                  {previewText(row)}
                </Text>
              </View>
              {unread[row.id] ? <View style={styles.unreadDot} /> : null}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 0,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  faces: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  faceBack: { position: 'absolute', top: 0, right: 0 },
  faceFront: { position: 'absolute', bottom: 0, left: 0 },
  text: { flex: 1, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { fontFamily: fonts.label, fontSize: 15, color: colors.ink, flexShrink: 0, maxWidth: '55%' },
  tag: {
    fontFamily: fonts.label,
    fontSize: 11,
    color: colors.accentDark,
    backgroundColor: colors.accentSoft,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  roleTag: { flexShrink: 1, color: '#2a4a75', backgroundColor: '#e5edf7' },
  time: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  preview: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  typing: { fontStyle: 'italic', color: colors.green },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
  tools: { gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  search: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    backgroundColor: colors.white,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  filter: { flexDirection: 'row', gap: 4, padding: 3, borderRadius: 10, backgroundColor: colors.sand },
  filterBtn: { flex: 1, minHeight: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  filterOn: {
    backgroundColor: colors.white,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  filterText: { fontFamily: fonts.label, fontSize: 13, color: '#4a4752' },
  filterCount: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
});
