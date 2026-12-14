// The office floor, ported from the web app's src/components/Office.tsx: a
// wall, some furniture, a desk per teammate, and the meeting rooms.

import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Bot, Room } from '../../../shared/types';
import { useFeedbackScreen } from '../feedback';
import { Character } from '../pixel/character';
import {
  BookcaseArt,
  CoffeeArt,
  CoolerArt,
  DeskItemArt,
  LaptopArt,
  PlantArt,
  TalkBubbleArt,
  WindowArt,
} from '../pixel/props';
import { Box, INK, PixelCanvas, Px } from '../pixel/sprite';
import { PlusIcon } from '../ui/Icons';
import { ROOM_SCENE_WIDTH, RoomScene } from '../ui/RoomScene';
import { colors } from '../ui/theme';

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

const DESK_W = 34;
const DESK_H = 32;

function DeskArt({ bot, busy, scale }: { bot: Bot | null; busy: boolean; scale: number }) {
  return (
    <PixelCanvas width={DESK_W} height={DESK_H} scale={scale}>
      <Px x={3} y={31} w={28} h={1} fill={INK} opacity={0.16} />
      {/* chair */}
      <Box x={8} y={10} w={18} h={9} fill={bot ? '#7a6f8a' : '#b3abbf'} />
      {bot ? (
        <Character config={bot.avatar} x={9} y={0} seated />
      ) : (
        <>
          <Box x={13} y={3} w={8} h={8} fill="#fffaf0" />
          <Px x={16} y={5} w={2} h={4} fill={INK} />
          <Px x={15} y={6} w={4} h={2} fill={INK} />
        </>
      )}
      {bot && <LaptopArt x={22} y={12} busy={busy} />}
      {bot && <DeskItemArt x={2} y={11} variant={hash(bot.id)} />}
      {bot && busy && <TalkBubbleArt x={21} y={0} />}
      {/* desk */}
      <Box x={2} y={21} w={30} h={10} fill="#9c6534" />
      <Box x={1} y={18} w={32} h={4} fill="#e9b97a" />
      <Px x={2} y={19} w={30} h={1} fill="#f6d6a4" />
    </PixelCanvas>
  );
}

function Desk({
  bot,
  scale,
  busy = false,
  bubble = null,
  name,
  role,
  onPress,
}: {
  bot: Bot | null;
  scale: number;
  busy?: boolean;
  bubble?: string | null;
  name: string;
  role: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={bot ? `Chat with ${name}, ${role}` : 'Hire a teammate'}
      style={({ pressed }) => [{ width: DESK_W * scale, height: DESK_H * scale }, pressed && { transform: [{ translateY: 2 }] }]}
    >
      <DeskArt bot={bot} busy={busy} scale={scale} />
      {bubble ? (
        <View style={styles.bubble}>
          <Text style={styles.bubbleText} numberOfLines={3}>
            {bubble}
          </Text>
        </View>
      ) : null}
      {/* The nameplate sits on the front of the desk. */}
      <View style={[styles.plate, { top: 22 * scale, height: 8 * scale, left: 3 * scale, right: 3 * scale }]}>
        <Text style={styles.plateName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.plateRole} numberOfLines={1}>
          {role}
        </Text>
      </View>
    </Pressable>
  );
}

export function OfficeScreen({
  officeName,
  bots,
  rooms,
  typingBots,
  speaking,
  unread,
  onOpenChat,
  onHire,
  onNewRoom,
}: {
  officeName: string;
  bots: Bot[];
  rooms: Room[];
  /** Ids of bots that are writing a reply right now, in any chat. */
  typingBots: Set<string>;
  /** Per chat id: the bot that is talking there right now. */
  speaking: Record<string, string | null | undefined>;
  unread: Record<string, boolean | undefined>;
  onOpenChat: (chatId: string) => void;
  onHire: () => void;
  onNewRoom: () => void;
}) {
  useFeedbackScreen('Office');
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const hour = now.getHours();
  const clock = `${String(hour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  // Two desks to a row on a phone, more on a wider screen, in whole pixels.
  const deskScale = width >= 700 ? 5 : width >= 372 ? 4 : 3;
  const wallScale = width >= 372 ? 3 : 2;
  const roomScale = 2;

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
      <View style={[styles.wall, { paddingTop: insets.top + 14 }]}>
        <View style={styles.wallStripes} pointerEvents="none">
          {Array.from({ length: Math.ceil(width / 64) }, (_, i) => (
            <View key={i} style={styles.wallStripe} />
          ))}
        </View>
        <View style={styles.wallRow}>
          <PixelCanvas width={30} height={24} scale={wallScale}>
            <WindowArt hour={hour} />
          </PixelCanvas>
          <View style={styles.board}>
            <Text style={styles.boardTitle} numberOfLines={2}>
              {officeName}
            </Text>
            <Text style={styles.boardSub}>
              {bots.length === 0 ? 'Now hiring' : `${bots.length} teammate${bots.length === 1 ? '' : 's'}`} · {clock}
            </Text>
          </View>
          <PixelCanvas width={30} height={24} scale={wallScale}>
            <WindowArt hour={hour} flip />
          </PixelCanvas>
        </View>
      </View>
      <View style={styles.baseboard} />

      <View style={styles.floor}>
        <View style={styles.furniture} pointerEvents="none">
          <PixelCanvas width={16} height={26} scale={3}>
            <PlantArt />
          </PixelCanvas>
          <PixelCanvas width={22} height={28} scale={3}>
            <BookcaseArt />
          </PixelCanvas>
          <PixelCanvas width={26} height={24} scale={3}>
            <CoffeeArt />
          </PixelCanvas>
          <PixelCanvas width={14} height={28} scale={3}>
            <CoolerArt />
          </PixelCanvas>
        </View>

        <View style={styles.rug}>
          {bots.map((bot) => {
            const typing = typingBots.has(bot.id);
            const fresh = Boolean(unread[bot.id]) && bot.lastMessage?.sender === 'bot';
            return (
              <Desk
                key={bot.id}
                bot={bot}
                scale={deskScale}
                busy={typing}
                bubble={!typing && fresh ? (bot.lastMessage?.content ?? null) : null}
                name={bot.name}
                role={bot.role}
                onPress={() => onOpenChat(bot.id)}
              />
            );
          })}
          <Desk
            bot={null}
            scale={deskScale}
            bubble={bots.length === 0 ? 'This desk is free. Hire your first teammate!' : null}
            name="Hire"
            role="Add a teammate"
            onPress={onHire}
          />
        </View>

        {bots.length > 0 && (
          <View style={styles.rooms}>
            <Text style={styles.roomsTitle}>Meeting rooms</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roomsRow}>
              {rooms.map((room) => {
                const members = room.memberIds
                  .map((id) => bots.find((bot) => bot.id === id))
                  .filter((bot): bot is Bot => bot !== undefined);
                const live = speaking[room.id] !== undefined;
                return (
                  <Pressable key={room.id} style={styles.roomCard} onPress={() => onOpenChat(room.id)}>
                    <View style={styles.roomThumb}>
                      <RoomScene name={room.name} members={members} speakingId={speaking[room.id] ?? null} scale={roomScale} thumb />
                    </View>
                    <View style={styles.roomPlate}>
                      <Text style={styles.roomName} numberOfLines={1}>
                        {room.name}
                      </Text>
                      <Text style={styles.roomSub}>
                        {live ? 'In a meeting…' : `${members.length} teammate${members.length === 1 ? '' : 's'}`}
                      </Text>
                    </View>
                    {unread[room.id] ? <View style={styles.unreadDot} /> : null}
                  </Pressable>
                );
              })}
              <Pressable style={[styles.roomCard, styles.roomCardNew]} onPress={onNewRoom}>
                <View style={[styles.roomThumb, styles.roomPlus]}>
                  <PlusIcon size={28} />
                </View>
                <View style={styles.roomPlate}>
                  <Text style={styles.roomName}>New room</Text>
                  <Text style={styles.roomSub}>Start a group chat</Text>
                </View>
              </Pressable>
            </ScrollView>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.floor },
  wall: {
    paddingHorizontal: 12,
    paddingBottom: 14,
    backgroundColor: colors.wall,
    overflow: 'hidden',
  },
  wallRow: { zIndex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', gap: 10 },
  wallStripes: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' },
  wallStripe: { width: 32, marginLeft: 32, backgroundColor: colors.wallStripe },
  board: {
    flex: 1,
    maxWidth: 220,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderWidth: 4,
    borderColor: colors.ink,
    backgroundColor: '#fffdf8',
  },
  boardTitle: { fontSize: 16, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  boardSub: { fontSize: 11.5, fontWeight: '700', color: colors.muted },
  baseboard: {
    height: 16,
    backgroundColor: colors.baseboard,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderColor: colors.ink,
  },
  floor: { flexGrow: 1, backgroundColor: colors.floor, paddingBottom: 40 },
  furniture: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-evenly', marginTop: -30 },
  rug: {
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 12,
    rowGap: 26,
    marginTop: 24,
    marginHorizontal: 12,
    paddingTop: 34,
    paddingBottom: 20,
    paddingHorizontal: 12,
    borderWidth: 4,
    borderColor: colors.ink,
    backgroundColor: colors.rug,
  },
  plate: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  plateName: { color: '#fffaf0', fontSize: 12, fontWeight: '900' },
  plateRole: { color: '#f6d6a4', fontSize: 9.5, fontWeight: '700' },
  bubble: {
    position: 'absolute',
    top: -14,
    right: -6,
    maxWidth: '80%',
    paddingVertical: 4,
    paddingHorizontal: 7,
    borderWidth: 3,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    zIndex: 2,
  },
  bubbleText: { fontSize: 11, fontWeight: '700', color: colors.ink, lineHeight: 14 },
  rooms: { marginTop: 30 },
  roomsTitle: { fontSize: 15, fontWeight: '900', color: colors.ink, marginLeft: 16, marginBottom: 10 },
  roomsRow: { gap: 14, paddingHorizontal: 16, paddingBottom: 8 },
  roomCard: { borderWidth: 4, borderColor: colors.ink, backgroundColor: colors.card, width: ROOM_SCENE_WIDTH * 2 + 8 },
  roomCardNew: { backgroundColor: '#f6ecd8' },
  roomThumb: { height: 106, overflow: 'hidden', backgroundColor: '#a9bfd6' },
  roomPlus: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  roomPlate: { paddingVertical: 7, paddingHorizontal: 9, borderTopWidth: 4, borderTopColor: colors.ink },
  roomName: { fontSize: 14, fontWeight: '900', color: colors.ink },
  roomSub: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  unreadDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: colors.ink,
    backgroundColor: colors.coral,
  },
});
