// The messenger-style list of conversations, rooms and teammates together,
// most recent first. Ported from the web app's src/components/ChatList.tsx.

import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Bot, MessagePreview, Room } from '../../../shared/types';
import { HR_BOT } from '../hr';
import { useFeedbackScreen } from '../feedback';
import { Avatar } from '../pixel/character';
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
  /** Harper, the HR cat, who opens the adoption chat. */
  isHr?: boolean;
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
  /** True while HR is writing in the adoption chat. */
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
  const nameOf = (botId: string | null) => bots.find((bot) => bot.id === botId)?.name ?? 'Someone';

  const rows: Row[] = [
    ...rooms.map((room) => {
      const members = room.memberIds.map((id) => bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => bot !== undefined);
      return {
        id: room.id,
        name: room.name,
        fallback: members.length === 0 ? 'Empty room' : members.map((bot) => bot.name).join(', '),
        faces: members.slice(0, 2),
        isRoom: true,
        lastMessage: room.lastMessage,
        sortAt: room.lastMessage?.createdAt ?? room.createdAt,
      };
    }),
    ...bots.map((bot) => ({
      id: bot.id,
      name: bot.name,
      fallback: bot.role,
      faces: [bot],
      isRoom: false,
      lastMessage: bot.lastMessage,
      sortAt: bot.lastMessage?.createdAt ?? bot.createdAt,
    })),
  ].sort((a, b) => b.sortAt - a.sortAt);
  // Harper, the HR cat, is always at the top.
  rows.unshift({ id: HR_BOT.id, name: HR_BOT.name, fallback: 'HR cat · Adopt a new teammate', faces: [HR_BOT], isRoom: false, isHr: true, lastMessage: null, sortAt: 0 });

  const previewText = (row: Row): string => {
    if (row.isHr) return hrBusy ? 'typing…' : row.fallback;
    const turn = streaming[row.id];
    if (turn) return row.isRoom && turn.authorId ? `${nameOf(turn.authorId)} is typing…` : 'typing…';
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
        {bots.length > 0 && <Button small label="Room" icon={<TeamIcon size={16} />} onPress={onNewRoom} />}
        <Button small label="Adopt" icon={<PlusIcon size={16} />} onPress={onHire} />
      </View>

      {(
        <FlatList
          data={rows}
          keyExtractor={(row) => row.id}
          contentContainerStyle={{ paddingBottom: 24 }}
          ListFooterComponent={
            bots.length === 0 ? (
              <View style={styles.empty}>
                <Text style={ui.text}>No teammates yet.</Text>
                <Button kind="primary" label={`Ask ${HR_BOT.name} to adopt your first`} onPress={onHire} />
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
                  {row.isRoom && <Text style={styles.tag}>Room</Text>}
                  {row.isHr && <Text style={styles.tag}>HR</Text>}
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
    paddingBottom: 14,
    borderBottomWidth: LINE,
    borderBottomColor: colors.ink,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.sand,
  },
  faces: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  faceBack: { position: 'absolute', top: 0, right: 0 },
  faceFront: { position: 'absolute', bottom: 0, left: 0 },
  text: { flex: 1, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { fontFamily: fonts.label, fontSize: 12, color: colors.ink, flexShrink: 1 },
  tag: {
    fontFamily: fonts.label, fontSize: 8,
    color: colors.ink,
    backgroundColor: colors.yellow,
    borderWidth: 3,
    borderColor: colors.ink,
    paddingHorizontal: 5,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  time: { fontFamily: fonts.body, fontSize: 16, color: colors.muted },
  preview: { fontFamily: fonts.body, fontSize: 18, color: colors.muted },
  typing: { fontStyle: 'italic', color: colors.teal },
  unreadDot: {
    width: 14,
    height: 14,
    borderWidth: 3,
    borderColor: colors.ink,
    backgroundColor: colors.coral,
  },
});
