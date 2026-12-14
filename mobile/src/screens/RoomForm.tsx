// The "new room" sheet, also used to rename a room or change who is in it.
// Ported from the web app's src/components/RoomForm.tsx.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LIMITS, type Bot, type Room, type RoomInput } from '../../../shared/types';
import { ApiError } from '../core/engine';
import { Avatar } from '../pixel/character';
import { Button, Chip, Field, Input, Sheet } from '../ui/controls';
import { colors, LINE, ui } from '../ui/theme';

const NAME_IDEAS = ['War Room', 'Brainstorm', 'Stand-up', 'Think Tank', "Writers' Room", 'Lab'];

export function RoomForm({
  room,
  bots,
  onSave,
  onDelete,
  onClose,
}: {
  /** The room being edited, or null when making a new one. */
  room: Room | null;
  bots: Bot[];
  onSave: (input: RoomInput) => Promise<void>;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(room?.name ?? '');
  // Kept in the order people were picked, which becomes the seat order.
  const [memberIds, setMemberIds] = useState<string[]>(() =>
    room ? room.memberIds.filter((id) => bots.some((bot) => bot.id === id)) : [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const full = memberIds.length >= LIMITS.roomMembers;
  const ready = name.trim() !== '' && memberIds.length > 0;

  const toggle = (id: string) =>
    setMemberIds((current) => (current.includes(id) ? current.filter((member) => member !== id) : [...current, id]));

  const submit = async () => {
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), memberIds });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save. Try again.');
      setSaving(false);
    }
  };

  return (
    <Sheet
      title={room ? `Edit ${room.name}` : 'New meeting room'}
      onClose={onClose}
      footer={
        <>
          {room && onDelete && <Button kind="danger" label="Delete room" onPress={onDelete} />}
          <View style={{ flex: 1 }} />
          <Button label="Cancel" onPress={onClose} />
          <Button
            kind="primary"
            label={saving ? 'Saving…' : room ? 'Save' : 'Open room'}
            disabled={!ready || saving}
            onPress={() => void submit()}
          />
        </>
      }
    >
      <Field label="Room name">
        <Input value={name} maxLength={LIMITS.roomName} placeholder="e.g. War Room" onChangeText={setName} />
        {!room && (
          <View style={styles.chips}>
            {NAME_IDEAS.map((idea) => (
              <Chip key={idea} label={idea} on={name === idea} onPress={() => setName(idea)} />
            ))}
          </View>
        )}
      </Field>

      <Field
        label={`Who is in the room (${memberIds.length} of up to ${LIMITS.roomMembers})`}
        hint="The numbers are the speaking order: teammates answer one after another, each hearing the ones before."
      >
        <View style={styles.members}>
          {bots.map((bot) => {
            const seat = memberIds.indexOf(bot.id);
            const on = seat !== -1;
            return (
              <Pressable
                key={bot.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                disabled={!on && full}
                onPress={() => toggle(bot.id)}
                style={[styles.member, on && styles.memberOn, !on && full && { opacity: 0.45 }]}
              >
                <Avatar config={bot.avatar} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName} numberOfLines={1}>
                    {bot.name}
                  </Text>
                  <Text style={ui.muted} numberOfLines={1}>
                    {bot.role}
                  </Text>
                </View>
                {on && (
                  <View style={styles.seat}>
                    <Text style={styles.seatText}>{seat + 1}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </Field>

      {error && <Text style={ui.error}>{error}</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  members: { gap: 8 },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    borderWidth: LINE,
    borderColor: colors.ink,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  memberOn: { backgroundColor: '#fff4d6' },
  memberName: { fontSize: 15.5, fontWeight: '800', color: colors.ink },
  seat: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatText: { fontWeight: '900', color: colors.ink },
});
