// The phone app: four tabs (Office, Chats, Files, Settings), one open chat on top of
// them, and sheets for hiring teammates and setting up rooms. It mirrors the
// web app's src/App.tsx.

import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Bot, BotInput, RoomInput } from '../shared/types';
import { FeedbackProvider, useFeedback } from './src/feedback';
import { useHr } from './src/hr';
import { BotForm } from './src/screens/BotForm';
import { ChatListScreen } from './src/screens/ChatListScreen';
import { ChatScreen, type OpenChat } from './src/screens/ChatScreen';
import { FilesScreen } from './src/screens/FilesScreen';
import { HrScreen } from './src/screens/HrScreen';
import { OfficeScreen } from './src/screens/OfficeScreen';
import { RoleScreen } from './src/screens/RoleScreen';
import { RoomForm } from './src/screens/RoomForm';
import { roleKindOf } from '../shared/roles';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { useOffice } from './src/store';
import { Button, confirm } from './src/ui/controls';
import { ChatIcon, FileIcon, GearIcon, OfficeIcon, PencilIcon } from './src/ui/Icons';
import { OpenFileContext } from './src/ui/Markdown';
import { colors, fonts, LINE, ui } from './src/ui/theme';

type Tab = 'office' | 'chats' | 'files' | 'settings';

type Dialog = { kind: 'hire' } | { kind: 'edit-bot'; id: string } | { kind: 'new-room' } | { kind: 'edit-room'; id: string } | null;

const TABS: { tab: Tab; label: string; icon: typeof OfficeIcon }[] = [
  { tab: 'office', label: 'Office', icon: OfficeIcon },
  { tab: 'chats', label: 'Chats', icon: ChatIcon },
  { tab: 'files', label: 'Files', icon: FileIcon },
  { tab: 'settings', label: 'Settings', icon: GearIcon },
];

function Main() {
  const office = useOffice();
  const hr = useHr(office);
  const [hrOpen, setHrOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const { openFeedback, setScreen } = useFeedback();
  const [tab, setTab] = useState<Tab>('office');
  /** A file to open in the Files tab, asked for by a link or card in a chat. */
  const [fileRequest, setFileRequest] = useState<{ path: string; at: number } | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  /** The teammate whose role screen is open on top of their chat. */
  const [roleOpen, setRoleOpen] = useState<string | null>(null);

  const { bots, rooms, setOpenChat } = office;

  let open: OpenChat | null = null;
  const openBot = chatId ? bots.find((bot) => bot.id === chatId) : undefined;
  const openRoom = chatId && !openBot ? rooms.find((room) => room.id === chatId) : undefined;
  if (openBot) {
    open = { kind: 'dm', bot: openBot };
  } else if (openRoom) {
    const members = openRoom.memberIds.map((id) => bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => bot !== undefined);
    open = { kind: 'room', room: openRoom, members };
  }
  const openId = open ? chatId : null;

  // A role screen belongs to the chat it was opened from.
  useEffect(() => {
    if (roleOpen && roleOpen !== openId) setRoleOpen(null);
  }, [openId, roleOpen]);

  useEffect(() => {
    setOpenChat(openId);
  }, [openId, setOpenChat]);

  // A tab stays mounted under an open chat, so tell Feedback which screen is
  // showing again when the chat closes.
  useEffect(() => {
    if (!openId) setScreen(TABS.find((entry) => entry.tab === tab)?.label ?? '');
  }, [openId, tab, setScreen]);

  if (office.status !== 'ready') {
    return (
      <View style={[ui.screen, styles.splash]}>
        <OfficeIcon size={40} />
        {office.status === 'loading' ? (
          <Text style={ui.text}>Opening the office…</Text>
        ) : (
          <>
            <Text style={[ui.text, { textAlign: 'center' }]}>{office.loadError}</Text>
            <Button kind="primary" label="Try again" onPress={() => void office.reload()} />
          </>
        )}
      </View>
    );
  }

  const anyUnread = [...bots, ...rooms].some((chat) => office.unread[chat.id]);
  const closeDialog = () => setDialog(null);
  const dialogBot = dialog?.kind === 'edit-bot' ? bots.find((bot) => bot.id === dialog.id) : undefined;
  const dialogRoom = dialog?.kind === 'edit-room' ? rooms.find((room) => room.id === dialog.id) : undefined;

  const saveBot = async (input: BotInput) => {
    if (dialog?.kind === 'edit-bot') {
      await office.updateBot(dialog.id, input);
    } else {
      const bot = await office.hire(input);
      setHrOpen(false);
      setChatId(bot.id);
    }
    closeDialog();
  };

  const saveRoom = async (input: RoomInput) => {
    if (dialog?.kind === 'edit-room') {
      await office.updateRoom(dialog.id, input);
    } else {
      const room = await office.createRoom(input);
      setChatId(room.id);
    }
    closeDialog();
  };

  const clearChat = () => {
    if (!open || !openId) return;
    const name = open.kind === 'dm' ? open.bot.name : open.room.name;
    confirm(
      'Clear this chat?',
      open.kind === 'room'
        ? `Every message in ${name} will be deleted. The task force itself stays. This cannot be undone.`
        : `Every message with ${name} will be deleted. ${name} stays in the office. This cannot be undone.`,
      'Clear chat',
      () => void office.clearChat(openId),
    );
  };

  /** Per chat id, who is talking there right now. */
  const speaking: Record<string, string | null | undefined> = {};
  for (const [id, turn] of Object.entries(office.streaming)) if (turn) speaking[id] = turn.authorId;

  /** Hiring starts with a chat with Harper from HR, who screens a candidate for the user to confirm. */
  const hire = () => setHrOpen(true);
  /** Open a team's task force. With a brief, HR opens the work there and the teammate best placed to start answers. */
  const startTeam = (roomId: string, brief: string | null) => {
    hr.reset();
    setHrOpen(false);
    setChatId(roomId);
    if (brief) void office.send(roomId, brief, 'hr');
  };
  /**
   * Hire one of HR's candidates. An alternative ends the hiring chat. A team
   * member stays on their card until the last of the team is hired, which
   * starts the team in its task force.
   */
  const hireCandidate = async (messageId: string, index: number) => {
    const hired = await hr.hire(messageId, index);
    if (hired.team) {
      if (hired.roomId && hired.brief) startTeam(hired.roomId, hired.brief);
      return;
    }
    hr.reset();
    setHrOpen(false);
    setChatId(hired.botId);
  };
  /** Hire the whole team HR proposed and start them in the task force made for them. */
  const hireTeam = async (messageId: string) => {
    const team = await hr.hireTeam(messageId);
    if (team) startTeam(team.roomId, team.brief);
  };
  const newRoom = () => setDialog({ kind: 'new-room' });
  const openFile = (path: string) => {
    setChatId(null);
    setHrOpen(false);
    setTab('files');
    setFileRequest({ path, at: Date.now() });
  };

  return (
    <OpenFileContext.Provider value={openFile}>
    <View style={ui.screen}>
      <StatusBar style="dark" />
      {/* The open chat covers the tabs, which stay underneath so they show as it slides away. */}
      {hrOpen && !openId && (
        <HrScreen
          hr={hr}
          providers={office.providers}
          onHireCandidate={hireCandidate}
          onHireTeam={hireTeam}
          onOpenChat={setChatId}
          onUseForm={() => setDialog({ kind: 'hire' })}
          onClose={() => setHrOpen(false)}
          onOpenSettings={() => {
            setHrOpen(false);
            setTab('settings');
          }}
        />
      )}
      {open && openId && (
        <ChatScreen
          chat={open}
          bots={bots}
          providers={office.providers}
          entries={office.messages[openId]}
          turn={office.streaming[openId]}
          error={office.chatErrors[openId]}
          onSend={(content) => office.send(openId, content)}
          onStop={() => office.stop(openId)}
          onClose={() => setChatId(null)}
          onEdit={() => setDialog(open.kind === 'dm' ? { kind: 'edit-bot', id: openId } : { kind: 'edit-room', id: openId })}
          onClear={clearChat}
          onOpenSettings={() => {
            setChatId(null);
            setTab('settings');
          }}
          onOpenRole={open.kind === 'dm' ? () => setRoleOpen(open.bot.id) : undefined}
        />
      )}
      {open?.kind === 'dm' && openId && roleOpen === openId && roleKindOf(open.bot.role) && (
        <RoleScreen
          bot={open.bot}
          kind={roleKindOf(open.bot.role)!}
          busy={office.streaming[openId] !== undefined}
          refreshKey={`${office.messages[openId]?.length ?? 0}:${office.streaming[openId] ? 1 : 0}`}
          onBack={() => setRoleOpen(null)}
          onSend={(content) => {
            setRoleOpen(null);
            void office.send(openId, content);
          }}
        />
      )}
      <View style={{ flex: 1 }} accessibilityElementsHidden={openId !== null} importantForAccessibility={openId ? 'no-hide-descendants' : 'auto'}>
        <>
          <View style={{ flex: 1 }}>
            {tab === 'office' && (
              <OfficeScreen
                officeName={office.settings.officeName}
                bots={bots}
                rooms={rooms}
                typingBots={office.typingBots}
                speaking={speaking}
                unread={office.unread}
                onOpenChat={setChatId}
                onHire={hire}
                onNewRoom={newRoom}
                hrBusy={hr.reply !== undefined}
                needsKey={office.providers.length === 0}
                onOpenSettings={() => setTab('settings')}
              />
            )}
            {tab === 'chats' && (
              <ChatListScreen
                bots={bots}
                rooms={rooms}
                streaming={office.streaming}
                unread={office.unread}
                onOpenChat={setChatId}
                onHire={hire}
                onNewRoom={newRoom}
                hrBusy={hr.reply !== undefined}
              />
            )}
            {tab === 'files' && <FilesScreen bots={bots} request={fileRequest} />}
            {tab === 'settings' && (
              <SettingsScreen
                settings={office.settings}
                providers={office.providers}
                bots={bots}
                onAddProvider={office.addProvider}
                onUpdateProvider={office.updateProvider}
                onRemoveProvider={office.removeProvider}
                onRemoveBot={office.removeBot}
                onSaveOfficeName={office.saveOfficeName}
              />
            )}
          </View>

          <View style={[styles.tabbar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
            {TABS.map(({ tab: target, label, icon: IconFor }) => (
              <Pressable key={target} style={styles.tab} onPress={() => setTab(target)} accessibilityRole="tab">
                <View style={[styles.tabIcon, tab === target && styles.tabIconOn]}>
                  <IconFor color={tab === target ? colors.accent : colors.muted} />
                  {target === 'chats' && anyUnread && <View style={styles.tabDot} />}
                </View>
                <Text style={[styles.tabLabel, tab === target && styles.tabLabelOn]}>{label}</Text>
              </Pressable>
            ))}
            {/* Sends a note and a screenshot of this screen to Claude as a GitHub issue. */}
            <Pressable style={styles.tab} onPress={() => void openFeedback()} accessibilityRole="button">
              <View style={styles.tabIcon}>
                <PencilIcon />
              </View>
              <Text style={styles.tabLabel}>Feedback</Text>
            </Pressable>
          </View>
        </>
      </View>

      {(dialog?.kind === 'hire' || (dialog?.kind === 'edit-bot' && dialogBot)) && (
        <BotForm
          bot={dialogBot ?? null}
          providers={office.providers}
          onSave={saveBot}
          onDelete={
            dialogBot
              ? () =>
                  confirm(
                    `Let ${dialogBot.name} go?`,
                    `${dialogBot.name} and your one-to-one conversation with them will be deleted, and they will leave every task force. This cannot be undone.`,
                    'Let go',
                    () => {
                      closeDialog();
                      setChatId((current) => (current === dialogBot.id ? null : current));
                      void office.removeBot(dialogBot.id);
                    },
                  )
              : undefined
          }
          onClose={closeDialog}
          onOpenSettings={() => {
            closeDialog();
            setChatId(null);
            setTab('settings');
          }}
        />
      )}

      {(dialog?.kind === 'new-room' || (dialog?.kind === 'edit-room' && dialogRoom)) && (
        <RoomForm
          room={dialogRoom ?? null}
          bots={bots}
          onSave={saveRoom}
          onDelete={
            dialogRoom
              ? () =>
                  confirm(
                    `Delete ${dialogRoom.name}?`,
                    'The task force and every message in it will be deleted. The teammates stay in the office. This cannot be undone.',
                    'Delete task force',
                    () => {
                      closeDialog();
                      setChatId((current) => (current === dialogRoom.id ? null : current));
                      void office.removeRoom(dialogRoom.id);
                    },
                  )
              : undefined
          }
          onClose={closeDialog}
        />
      )}
    </View>
    </OpenFileContext.Provider>
  );
}

export default function App() {
  // The pixel fonts. Wait for them so the first screen doesn't flash in the system font.
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold });
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: colors.paper }} />;
  return (
    <SafeAreaProvider>
      <FeedbackProvider showButton={false}>
        <Main />
      </FeedbackProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  tabbar: {
    flexDirection: 'row',
    paddingTop: 8,
    backgroundColor: colors.card,
    borderTopWidth: LINE,
    borderTopColor: colors.border,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  tabIcon: { paddingHorizontal: 16, paddingVertical: 4 },
  tabIconOn: {},
  tabLabel: { fontFamily: fonts.label, fontSize: 11, color: colors.muted },
  tabLabelOn: { color: colors.accent },
  tabDot: {
    position: 'absolute',
    top: 2,
    right: 10,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.card,
    backgroundColor: colors.accent,
  },
});
