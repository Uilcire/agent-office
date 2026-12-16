// Who is in a meeting room, matching the web app's src/components/RoomScene.tsx:
// each member's face and name in a row. The one talking gets a ring and a
// "Talking…" label. Tapping a member mentions them in the message box.

import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import type { Bot } from '../../../shared/types';
import { Avatar } from './Face';
import { colors, fonts } from './theme';

export function RoomScene({
  members,
  speakingId,
  onPick,
}: {
  members: Bot[];
  /** The member who is talking right now, if any. */
  speakingId: string | null;
  /** Called when a member is tapped. */
  onPick?: (bot: Bot) => void;
}) {
  if (members.length === 0) return <Text style={styles.empty}>Nobody is in this room yet.</Text>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {members.map((bot) => {
        const speaking = bot.id === speakingId;
        return (
          <Pressable
            key={bot.id}
            accessibilityRole="button"
            accessibilityLabel={`Mention ${bot.name}`}
            onPress={onPick ? () => onPick(bot) : undefined}
            style={({ pressed }) => [styles.seat, pressed && { backgroundColor: colors.sand }]}
          >
            <Avatar config={bot.avatar} size={40} ring={speaking ? colors.accent : undefined} />
            <Text style={styles.name} numberOfLines={1}>
              {bot.name}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {speaking ? 'Talking…' : bot.role}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 4, paddingHorizontal: 10 },
  seat: { width: 76, alignItems: 'center', paddingVertical: 6, borderRadius: 10 },
  name: { marginTop: 4, fontFamily: fonts.label, fontSize: 12, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  empty: { padding: 12, fontFamily: fonts.body, fontSize: 14, color: colors.muted, textAlign: 'center' },
});
