// The office, matching the web app's src/components/Office.tsx: a card per
// teammate with their status and last message, then the meeting rooms.

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Bot, Room } from '../../../shared/types';
import { useFeedbackScreen } from '../feedback';
import { HR_BOT } from '../hr';
import { Avatar } from '../ui/Face';
import { activityWord } from '../../../shared/tools';
import { colors, fonts, RADIUS } from '../ui/theme';

type Tone = 'busy' | 'new' | 'free';

function statusOf(typing: boolean, unread: boolean, activity?: string): { label: string; tone: Tone } {
  if (typing) return { label: activityWord(activity), tone: 'busy' };
  if (unread) return { label: 'New reply', tone: 'new' };
  return { label: 'Available', tone: 'free' };
}

const PILL: Record<Tone, { backgroundColor: string; color: string }> = {
  busy: { backgroundColor: '#fff3d6', color: '#7a5300' },
  new: { backgroundColor: colors.accent, color: colors.white },
  free: { backgroundColor: colors.sand, color: '#5f5b66' },
};

function TeamCard({
  bot,
  typing,
  activity,
  unread,
  onPress,
}: {
  bot: Bot;
  typing: boolean;
  activity?: string;
  unread: boolean;
  onPress: () => void;
}) {
  const status = statusOf(typing, unread, activity);
  const isHr = bot === HR_BOT;
  const last = bot.lastMessage
    ? `${bot.lastMessage.sender === 'user' ? 'You: ' : ''}${bot.lastMessage.content}`
    : isHr
      ? 'Tell me who you need and I will bring you candidates, or a whole team.'
      : 'No messages yet. Say hello!';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isHr ? 'Hire through' : 'Chat with'} ${bot.name}, ${bot.role}, ${status.label}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View>
          <Avatar config={bot.avatar} size={46} />
          <View style={styles.presence} />
        </View>
        <View style={styles.who}>
          <Text style={styles.name} numberOfLines={1}>
            {bot.name}
          </Text>
          <Text style={styles.role} numberOfLines={1}>
            {bot.role}
          </Text>
        </View>
        <Text style={[styles.pill, { backgroundColor: PILL[status.tone].backgroundColor, color: PILL[status.tone].color }]}>
          {status.label}
        </Text>
      </View>
      <Text style={styles.last} numberOfLines={1}>
        {last}
      </Text>
    </Pressable>
  );
}

export function OfficeScreen({
  bots,
  rooms,
  typingBots,
  speaking,
  unread,
  onOpenChat,
  onHire,
  onNewRoom,
  hrBusy,
  needsKey,
  onOpenSettings,
}: {
  /** True while Harper from HR is writing in the hiring chat. */
  hrBusy: boolean;
  officeName: string;
  bots: Bot[];
  rooms: Room[];
  /** Ids of bots that are writing a reply right now, in any chat. */
  typingBots: Map<string, string>;
  /** Per chat id: the bot that is talking there right now. */
  speaking: Record<string, string | null | undefined>;
  unread: Record<string, boolean | undefined>;
  onOpenChat: (chatId: string) => void;
  onHire: () => void;
  onNewRoom: () => void;
  /** True while no AI provider is saved, so every teammate gives demo replies. */
  needsKey: boolean;
  onOpenSettings: () => void;
}) {
  useFeedbackScreen('Office');
  const insets = useSafeAreaInsets();
  const working = bots.filter((bot) => typingBots.has(bot.id)).length + (hrBusy ? 1 : 0);
  const count = bots.length + 1;

  return (
    <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
      <Text style={styles.h1}>Office</Text>
      <Text style={styles.sub}>
        {count} teammate{count === 1 ? '' : 's'}
        {working > 0 ? ` · ${working} working` : ''}
      </Text>

      {needsKey && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add your own AI key in Settings"
          onPress={onOpenSettings}
          style={({ pressed }) => [styles.keyBanner, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.keyTitle}>Bring your own AI key</Text>
          <Text style={styles.keyText}>
            Teammates think with your own Claude, DeepSeek, OpenAI or other API key. Until you add one, they give canned demo
            replies.
          </Text>
          <Text style={styles.keyAction}>Add your API key ›</Text>
        </Pressable>
      )}

      <View style={styles.list}>
        <TeamCard bot={HR_BOT} typing={hrBusy} unread={false} onPress={onHire} />
        {bots.map((bot) => (
          <TeamCard
            key={bot.id}
            bot={bot}
            typing={typingBots.has(bot.id)}
            activity={typingBots.get(bot.id)}
            unread={Boolean(unread[bot.id])}
            onPress={() => onOpenChat(bot.id)}
          />
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Hire a teammate through ${HR_BOT.name}`}
          onPress={onHire}
          style={({ pressed }) => [styles.card, styles.empty, pressed && styles.pressed]}
        >
          <View style={styles.emptyPlus}>
            <Text style={styles.emptyPlusText}>+</Text>
          </View>
          <Text style={styles.name}>Hire</Text>
        </Pressable>
      </View>

      {bots.length > 0 && (
        <View style={styles.rooms}>
          <Text style={styles.roomsTitle}>Task forces</Text>
          {rooms.map((room) => {
            const members = room.memberIds
              .map((id) => bots.find((bot) => bot.id === id))
              .filter((bot): bot is Bot => bot !== undefined);
            const speaker = members.find((bot) => bot.id === speaking[room.id]);
            const live = speaking[room.id] !== undefined;
            return (
              <Pressable
                key={room.id}
                accessibilityRole="button"
                accessibilityLabel={`Open the task force ${room.name}${live ? ', in a meeting' : unread[room.id] ? ', new messages' : ''}`}
                style={({ pressed }) => [styles.card, styles.roomCard, pressed && styles.pressed]}
                onPress={() => onOpenChat(room.id)}
              >
                <View style={styles.faces}>
                  {members.slice(0, 4).map((bot, i) => (
                    <View key={bot.id} style={[styles.faceWrap, i > 0 && { marginLeft: -10 }]}>
                      <Avatar config={bot.avatar} size={32} ring={bot === speaker ? colors.accent : undefined} />
                    </View>
                  ))}
                </View>
                <View style={styles.who}>
                  <Text style={styles.name} numberOfLines={1}>
                    {room.name}
                  </Text>
                  <Text style={[styles.role, live && { color: colors.green }]} numberOfLines={1}>
                    {speaker
                      ? `${speaker.name} is talking`
                      : live
                        ? 'Working together…'
                        : (room.lastMessage?.content ?? `${members.length} teammate${members.length === 1 ? '' : 's'}`)}
                  </Text>
                </View>
                {unread[room.id] ? <View style={styles.unreadDot} /> : null}
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            onPress={onNewRoom}
            style={({ pressed }) => [styles.card, styles.empty, styles.newRoom, pressed && styles.pressed]}
          >
            <Text style={styles.newRoomText}>+ New task force</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  h1: { fontFamily: fonts.labelBold, fontSize: 28, color: colors.ink, letterSpacing: -0.3 },
  sub: { fontFamily: fonts.body, fontSize: 14, color: colors.muted, marginTop: 2 },
  list: { gap: 10, marginTop: 16 },
  card: {
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: RADIUS + 2,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: '#faf9f7' },
  keyBanner: { marginTop: 14, padding: 14, borderRadius: RADIUS, backgroundColor: '#fff7e0', gap: 4 },
  keyTitle: { fontFamily: fonts.label, fontSize: 15, color: '#5c4300' },
  keyText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: '#5c4300' },
  keyAction: { fontFamily: fonts.label, fontSize: 14, color: colors.accent, marginTop: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  presence: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: '#2fb36b',
  },
  who: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.label, fontSize: 16, color: colors.ink },
  role: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginTop: 1 },
  pill: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    fontFamily: fonts.label,
    fontSize: 11,
  },
  last: { fontFamily: fonts.body, fontSize: 14, color: '#4a4752' },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    backgroundColor: 'transparent',
  },
  emptyPlus: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sand,
  },
  emptyPlusText: { fontFamily: fonts.body, fontSize: 24, color: '#4a4752', marginTop: -2 },
  rooms: { marginTop: 28, gap: 10 },
  roomsTitle: { fontFamily: fonts.label, fontSize: 15, color: colors.ink },
  roomCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  faces: { flexDirection: 'row' },
  faceWrap: { borderWidth: 2, borderColor: colors.white, borderRadius: 18 },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
  newRoom: { justifyContent: 'center' },
  newRoomText: { fontFamily: fonts.label, fontSize: 14, color: '#4a4752' },
});
