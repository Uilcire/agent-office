// The office floor, ported from the web app's src/components/Office.tsx: a
// wall, some furniture, a desk per teammate, and the meeting rooms.

import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Bot, Room } from '../../../shared/types';
import { useFeedbackScreen } from '../feedback';
import { HR_BOT } from '../hr';
import { Cat, CatSprite, type CatMood } from '../pixel/character';
import {
  CatBedArt,
  CatGrassArt,
  CatTreeArt,
  DeskItemArt,
  LaptopArt,
  FoodBowlsArt,
  ScratchPostArt,
  TalkBubbleArt,
  WindowArt,
} from '../pixel/props';
import { Box, INK, PixelCanvas, Px } from '../pixel/sprite';
import { colors, fonts, LINE } from '../ui/theme';

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

const DESK_W = 40;
const DESK_H = 40;

/** Happy while typing, asleep late at night, awake otherwise. */
export function moodFor(typing: boolean, hour: number): CatMood {
  if (typing) return 'happy';
  if (hour >= 23 || hour < 6) return 'asleep';
  return 'awake';
}

/** One desk, 40x40 pixels: chair, a seated cat, desk, laptop. Exported for the chat strip and hire preview. */
export function DeskArt({
  bot,
  busy,
  scale,
  mood = 'awake',
}: {
  bot: Pick<Bot, 'id' | 'avatar'> | null;
  busy: boolean;
  scale: number;
  mood?: CatMood;
}) {
  return (
    <PixelCanvas width={DESK_W} height={DESK_H} scale={scale}>
      {/* chair */}
      <Box x={8} y={13} w={24} h={12} fill={bot ? '#7a6f8a' : '#b3abbf'} />
      {bot ? (
        <Cat config={bot.avatar} crop="seated" mood={mood} x={6} y={0} idle />
      ) : (
        <>
          <Box x={16} y={8} w={8} h={8} fill="#fffaf0" />
          <Px x={19} y={10} w={2} h={4} fill={INK} />
          <Px x={18} y={11} w={4} h={2} fill={INK} />
        </>
      )}
      <Px x={3} y={39} w={34} h={1} fill={INK} opacity={0.16} />
      {/* desk */}
      <Box x={2} y={28} w={36} h={11} fill="#8f5a2c" />
      <Box x={1} y={25} w={38} h={4} fill="#e9b97a" />
      <Px x={2} y={26} w={36} h={1} fill="#f6d6a4" />
      {bot && <LaptopArt x={2} y={18} busy={busy} />}
      {bot && <DeskItemArt x={33} y={18} variant={hash(bot.id)} />}
      {bot && busy && <TalkBubbleArt x={29} y={0} />}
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
  mood = 'awake',
  label,
}: {
  /** What a screen reader says for the desk; a chat with the teammate by default. */
  label?: string;
  bot: Bot | null;
  scale: number;
  busy?: boolean;
  mood?: CatMood;
  bubble?: string | null;
  name: string;
  role: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ?? (bot ? `Chat with ${name}, ${role}` : 'Adopt a teammate')}
      style={({ pressed }) => [{ width: DESK_W * scale, height: DESK_H * scale }, pressed && { transform: [{ translateY: 2 }] }]}
    >
      <DeskArt bot={bot} busy={busy} scale={scale} mood={mood} />
      {bubble ? (
        <View style={styles.bubble}>
          <Text style={styles.bubbleText} numberOfLines={3}>
            {bubble}
          </Text>
        </View>
      ) : null}
      {/* The nameplate sits on the front of the desk. */}
      <View style={[styles.plate, { top: 29 * scale, height: 9 * scale, left: 3 * scale, right: 3 * scale }]}>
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
  hrBusy,
}: {
  /** True while Harper, the HR cat, is writing in the adoption chat. */
  hrBusy: boolean;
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
  const deskScale = width >= 700 ? 5 : width >= 388 ? 4 : 3;
  const wallScale = width >= 372 ? 3 : 2;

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
              {bots.length === 0 ? 'Now adopting' : `${bots.length} teammate${bots.length === 1 ? '' : 's'}`} · {clock}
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
            <CatGrassArt />
          </PixelCanvas>
          <PixelCanvas width={22} height={28} scale={3}>
            <CatTreeArt />
          </PixelCanvas>
          <PixelCanvas width={24} height={12} scale={3}>
            <CatBedArt />
          </PixelCanvas>
          <PixelCanvas width={26} height={24} scale={3}>
            <FoodBowlsArt />
          </PixelCanvas>
          <PixelCanvas width={14} height={28} scale={3}>
            <ScratchPostArt />
          </PixelCanvas>
        </View>

        <View style={styles.rug}>
          {/* Harper, the HR cat, has the first desk and runs adoptions. */}
          <Desk
            bot={HR_BOT}
            scale={deskScale}
            busy={hrBusy}
            mood={moodFor(hrBusy, hour)}
            name={HR_BOT.name}
            role={HR_BOT.role}
            label={`Adopt through ${HR_BOT.name}, the HR cat`}
            onPress={onHire}
          />
          {bots.map((bot) => {
            const typing = typingBots.has(bot.id);
            const fresh = Boolean(unread[bot.id]) && bot.lastMessage?.sender === 'bot';
            return (
              <Desk
                key={bot.id}
                bot={bot}
                scale={deskScale}
                busy={typing}
                mood={moodFor(typing, hour)}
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
            bubble={bots.length === 0 ? `This desk is free. Ask ${HR_BOT.name} to find a cat for it!` : null}
            name="Adopt"
            role="Ask HR for a cat"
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
                const speaker = members.find((bot) => bot.id === speaking[room.id]);
                const live = speaking[room.id] !== undefined;
                return (
                  <Pressable key={room.id} style={styles.roomCard} onPress={() => onOpenChat(room.id)}>
                    <View style={styles.roomWall}>
                      {Array.from({ length: 4 }, (_, i) => (
                        <View key={i} style={[styles.roomWallStripe, { left: i * 64 + 32 }]} />
                      ))}
                      {members.slice(0, 4).map((bot) => (
                        // In a View so the faces stack above the absolutely placed wall stripes.
                        <View key={bot.id}>
                          <CatSprite config={bot.avatar} crop="face" px={2} mood={bot === speaker ? 'happy' : 'awake'} />
                        </View>
                      ))}
                    </View>
                    <View style={styles.roomLedge} />
                    <View style={styles.roomPlate}>
                      <Text style={styles.roomName} numberOfLines={1}>
                        {room.name}
                      </Text>
                      <Text style={[styles.roomSub, live && styles.roomSubLive]} numberOfLines={1}>
                        {speaker
                          ? `${speaker.name} is talking`
                          : live
                            ? 'In a meeting…'
                            : `${members.length} teammate${members.length === 1 ? '' : 's'}`}
                      </Text>
                    </View>
                    {unread[room.id] ? <View style={styles.unreadDot} /> : null}
                  </Pressable>
                );
              })}
              <Pressable style={[styles.roomCard, styles.roomCardNew]} onPress={onNewRoom}>
                <Text style={styles.roomPlus}>+</Text>
                <Text style={styles.roomName}>New room</Text>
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
  boardTitle: { fontFamily: fonts.label, fontSize: 12, color: colors.ink, textAlign: 'center' },
  boardSub: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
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
  plateName: { color: '#fffaf0', fontFamily: fonts.label, fontSize: 9, },
  plateRole: { color: '#f6d6a4', fontFamily: fonts.body, fontSize: 12, },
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
  bubbleText: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, lineHeight: 16 },
  rooms: { marginTop: 30 },
  roomsTitle: { fontFamily: fonts.label, fontSize: 11, color: colors.ink, marginLeft: 16, marginBottom: 10 },
  roomsRow: { gap: 14, paddingHorizontal: 16, paddingBottom: 8 },
  roomCard: {
    width: 200,
    backgroundColor: colors.card,
    borderWidth: LINE,
    borderColor: colors.ink,
    shadowColor: colors.ink,
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  roomCardNew: { minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.yellow },
  roomWall: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
    backgroundColor: colors.wall,
  },
  roomWallStripe: { position: 'absolute', top: 0, bottom: 0, width: 32, backgroundColor: colors.wallStripe },
  roomLedge: { height: 12, backgroundColor: '#e9b97a', borderTopWidth: 4, borderBottomWidth: 4, borderColor: colors.ink },
  roomPlate: { paddingVertical: 8, paddingHorizontal: 10 },
  roomPlus: { fontFamily: fonts.label, fontSize: 28, lineHeight: 32, color: colors.ink },
  roomName: { fontFamily: fonts.label, fontSize: 12, color: colors.ink },
  roomSub: { fontFamily: fonts.body, fontSize: 18, color: colors.muted },
  roomSubLive: { color: '#1f6b45' },
  unreadDot: {
    position: 'absolute',
    top: -7,
    right: -7,
    width: 14,
    height: 14,
    borderWidth: 3,
    borderColor: colors.ink,
    backgroundColor: colors.coral,
  },
});
