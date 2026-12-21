// One open chat: a teammate, or a room with its conference table on top.
// Ported from the web app's src/components/ChatPane.tsx.

import { useContext, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  LayoutAnimation,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HR_CHAT_ID, HR_ROOM_NAME, type Bot, type Message, type Provider, type Room } from '../../../shared/types';
import { HR_BOT } from '../hr';
import { useFeedback, useFeedbackScreen } from '../feedback';
import { Avatar, characterName } from '../ui/Face';
import { isNotice, type ChatEntry, type Turn } from '../store';
import { Chip, IconButton } from '../ui/controls';
import { BackIcon, BroomIcon, ChevronRight, PencilIcon, PlayIcon } from '../ui/Icons';
import { Markdown, OpenFileContext } from '../ui/Markdown';
import { filesMentioned } from '../../../shared/tools';
import * as db from '../core/db';
import { FileIcon } from '../ui/Icons';
import { ChatComposer } from '../ui/ChatComposer';
import { RoomScene } from '../ui/RoomScene';
import { RecapView } from '../ui/RecapView';
import { colors, fonts, LINE, ui } from '../ui/theme';
import { roleKindOf } from '../../../shared/roles';
import { RoleBar } from './RoleScreen';

const NOTE_LABELS: Record<NonNullable<Message['note']>, string> = {
  stopped: 'Stopped early',
  truncated: 'Cut off at the length limit',
  refused: 'The model declined to continue',
  demo: 'Demo reply',
};

const DM_STARTERS = ['Introduce yourself', 'What can you help me with?', 'What should I ask you first?'];
/** Quick replies offered under a conversation that has started. */
const DM_QUICK = ['Shorter', 'Tell me more', 'Why does that work?'];
const ROOM_STARTERS = [
  'Everyone, introduce yourselves in one line',
  'What should we work on today?',
  'Debate: is a hot dog a sandwich?',
];

/** How close to the left edge, in points, a swipe has to start to count as "go back". */
const EDGE_WIDTH = 32;

/** Whether the picture of the meeting room is wanted, remembered from room to room while the app is open. */
let roomSceneWanted = true;

/** The chat that is open: one teammate, or a room with its members in seat order. */
export type OpenChat = { kind: 'dm'; bot: Bot } | { kind: 'room'; room: Room; members: Bot[] };

function timeLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** A reply, finished or still being written. In a room it carries the author's name. */
/** Three pixel dots that light up in turn. */
function TypingDots() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((current) => (current + 1) % 3), 300);
    return () => clearInterval(timer);
  }, []);
  return (
    <View style={[styles.bubble, styles.botBubble, styles.typingBubble]}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.typingDot, i !== step && { opacity: 0.3 }]} />
      ))}
    </View>
  );
}

/** Cards for the workspace files a reply wrote or mentions; each opens its file. */
function FileCards({ paths }: { paths: string[] }) {
  const openFile = useContext(OpenFileContext);
  if (paths.length === 0 || !openFile) return null;
  return (
    <View style={styles.fileCards}>
      {paths.map((path) => {
        const cut = path.lastIndexOf('/');
        return (
          <Pressable
            key={path}
            onPress={() => openFile(path)}
            style={({ pressed }) => [styles.fileCard, pressed && { backgroundColor: colors.sand }]}
            accessibilityRole="button"
            accessibilityLabel={`Open ${path}`}
          >
            <View style={styles.fileCardIcon}>
              <FileIcon size={18} color="#2a4a75" />
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.fileCardName} numberOfLines={1}>
                {path.slice(cut + 1)}
              </Text>
              <Text style={styles.fileCardHint} numberOfLines={1}>
                {cut >= 0 ? `${path.slice(0, cut + 1)} · ` : ''}Open in Files
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** HR as the author of a brief in a task force. */
const HR_SPEAKER: Bot = { ...HR_BOT, name: HR_ROOM_NAME };

function BotRow({
  author,
  showName,
  text,
  message,
  activity,
  files = [],
}: {
  /** Workspace paths, to show a card for each file the reply mentions. */
  files?: string[];
  author: Bot | null;
  showName: boolean;
  /** What the author is doing with a tool, shown while they work. */
  activity?: string;
  /** The text so far; empty while the author has not written anything yet. */
  text: string;
  /** The saved message, once the reply is finished. */
  message: Message | null;
}) {
  const name = author?.name ?? 'A teammate';
  const typing = (
    <View style={styles.typingRow} accessibilityRole="text">
      <TypingDots />
      <Text style={styles.typingText}>{`${name} is ${activity ?? 'working'}…`}</Text>
    </View>
  );
  // Nothing written yet: a typing indicator rather than an empty bubble.
  if (!text && !message) return typing;
  return (
    <>
    <View style={styles.botRow}>
      {author ? <Avatar config={author.avatar} size={32} /> : <View style={styles.goneAvatar} />}
      <View style={styles.botBody}>
        {showName && <Text style={styles.author}>{author?.name ?? 'Former teammate'}</Text>}
        <View style={[styles.bubble, styles.botBubble]}>
          <Markdown text={text} />
        </View>
        {message && <FileCards paths={filesMentioned(text, files)} />}
        {message && (
          <Text style={styles.meta}>
            {timeLabel(message.createdAt)}
            {message.note ? `  ·  ${NOTE_LABELS[message.note]}` : ''}
          </Text>
        )}
      </View>
    </View>
    {activity ? typing : null}
    </>
  );
}

export function ChatScreen({
  chat,
  bots,
  providers,
  entries,
  turn,
  error,
  onSend,
  onStop,
  onClose,
  onEdit,
  onClear,
  onOpenSettings,
  onOpenRole,
}: {
  chat: OpenChat;
  /** Everyone in the office, to put names and faces on room messages. */
  bots: Bot[];
  providers: Provider[];
  entries: ChatEntry[] | undefined;
  /** The reply in progress; undefined when nobody is replying. */
  turn: Turn | undefined;
  error: string | undefined;
  onSend: (content: string | null) => Promise<boolean>;
  onStop: () => void;
  onClose: () => void;
  onEdit: () => void;
  onClear: () => void;
  onOpenSettings: () => void;
  /** Opens the teammate's role screen; only for a teammate whose job has one. */
  onOpenRole?: () => void;
}) {
  const isRoom = chat.kind === 'room';
  useFeedbackScreen(isRoom ? 'Task force chat' : 'Teammate chat');
  const { openFeedback } = useFeedback();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const stickToBottom = useRef(true);

  // Whether the on-screen keyboard is up. While it is, space is short, so the
  // room picture and the demo banner make way for the messages.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const keyboardOpenRef = useRef(false);
  keyboardOpenRef.current = keyboardOpen;
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardOpen(true));
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      setKeyboardOpen(false);
      setScenePeek(false);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  // The room picture: shown or hidden with the bar under it. It hides itself
  // while typing, unless it is asked for with the bar during that time.
  const [sceneWanted, setSceneWanted] = useState(roomSceneWanted);
  const [scenePeek, setScenePeek] = useState(false);
  const sceneShown = keyboardOpen ? scenePeek : sceneWanted;
  const toggleScene = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (keyboardOpen) {
      setScenePeek(!scenePeek);
    } else {
      roomSceneWanted = !sceneWanted;
      setSceneWanted(roomSceneWanted);
    }
  };

  // The chat slides in from the right, and slides back out when it is closed
  // with the back arrow or by swiping right from the left edge of the screen,
  // like the standard iOS back gesture.
  const slide = useRef(new Animated.Value(width)).current;
  const widthRef = useRef(width);
  widthRef.current = width;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const leaving = useRef(false);

  useEffect(() => {
    Animated.timing(slide, { toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [slide]);

  const leave = useRef(() => {
    if (leaving.current) return;
    leaving.current = true;
    Keyboard.dismiss();
    Animated.timing(slide, {
      toValue: widthRef.current,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onCloseRef.current());
  }).current;

  const backSwipe = useMemo(
    () =>
      PanResponder.create({
        // Taps and vertical scrolling pass through. Only a sideways drag that
        // starts at the left edge is taken over, even from the message list.
        // (moveX - dx is where the finger went down; x0 is not set until the gesture is taken.)
        onMoveShouldSetPanResponderCapture: (_event, g) => {
          // A downward swipe anywhere on the chat puts the keyboard away. The
          // touch is not taken over, so the message list still scrolls with it.
          if (keyboardOpenRef.current && g.dy > 24 && g.dy > Math.abs(g.dx) * 1.5) Keyboard.dismiss();
          return !leaving.current && g.moveX - g.dx <= EDGE_WIDTH && g.dx > 8 && g.dx > Math.abs(g.dy) * 1.5;
        },
        onPanResponderGrant: () => Keyboard.dismiss(),
        onPanResponderMove: (_event, g) => slide.setValue(Math.max(0, g.dx)),
        onPanResponderRelease: (_event, g) => {
          if (g.dx > widthRef.current / 3 || g.vx > 0.5) leave();
          else Animated.spring(slide, { toValue: 0, bounciness: 0, useNativeDriver: true }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(slide, { toValue: 0, bounciness: 0, useNativeDriver: true }).start();
        },
      }),
    [slide, leave],
  );

  const chatId = isRoom ? chat.room.id : chat.bot.id;

  // The workspace's paths, so replies that mention a file get a card for it.
  // Teammates write files as they reply, so look again whenever a message lands.
  const messageCount = entries?.length ?? 0;
  useEffect(() => {
    let live = true;
    db.listFiles()
      .then((list) => live && setFiles(list.map((f) => f.path)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [chatId, messageCount]);
  const title = isRoom ? chat.room.name : chat.bot.name;
  const members = isRoom ? chat.members : [chat.bot];
  const busy = turn !== undefined;
  const speaker = turn?.authorId ? (bots.find((bot) => bot.id === turn.authorId) ?? null) : null;
  const demoCount = members.filter((bot) => bot.providerId === null).length;

  const subtitle = isRoom
    ? members.length === 0
      ? 'Nobody here yet'
      : members.map((bot) => bot.name).join(', ')
    : `${chat.bot.role} · ${characterName(chat.bot.avatar)}`;

  // Start each chat with an empty draft, at the bottom of the history.
  useEffect(() => {
    setDraft('');
    stickToBottom.current = true;
  }, [chatId]);

  // A task force has two views: the Recap (who said what to whom) and the full chat.
  // It opens on the Recap when the team said 3 or more things since the user last wrote.
  const [view, setView] = useState<'chat' | 'recap'>('chat');
  const viewChosen = useRef<string | null>(null);
  const savedMessages = useMemo(() => (entries ?? []).filter((entry): entry is Message => !isNotice(entry)), [entries]);
  useEffect(() => {
    if (entries === undefined || viewChosen.current === chatId) return;
    viewChosen.current = chatId;
    let lastUser = -1;
    savedMessages.forEach((m, i) => {
      if (m.sender === 'user') lastUser = i;
    });
    const unseen = savedMessages.slice(lastUser + 1).filter((m) => m.sender === 'bot').length;
    setView(isRoom && !busy && unseen >= 3 ? 'recap' : 'chat');
  }, [chatId, entries, savedMessages, isRoom, busy]);

  // "Read it in the chat": switch to the chat, bring that message to the middle and flash it.
  const rowY = useRef(new Map<string, number>());
  const [flashId, setFlashId] = useState<string | null>(null);
  const openMessage = (id: string) => {
    stickToBottom.current = false;
    setView('chat');
    setFlashId(id);
  };
  useEffect(() => {
    if (!flashId) return;
    const scroll = setTimeout(() => {
      const y = rowY.current.get(flashId);
      if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, y - 160), animated: true });
    }, 250);
    const clear = setTimeout(() => setFlashId(null), 1850);
    return () => {
      clearTimeout(scroll);
      clearTimeout(clear);
    };
  }, [flashId]);
  const showRecap = isRoom && view === 'recap';


  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    setDraft('');
    stickToBottom.current = true;
    setView('chat');
    const reached = await onSend(trimmed);
    if (!reached) setDraft((current) => (current === '' ? trimmed : current));
  };

  const keepGoing = () => {
    if (busy) return;
    stickToBottom.current = true;
    setView('chat');
    void onSend(null);
  };

  const mention = (bot: Bot) => {
    setDraft((current) => `${current}${current === '' || current.endsWith(' ') ? '' : ' '}@${bot.name} `);
    input.current?.focus();
  };

  const hasMessages = entries?.some((entry) => !isNotice(entry)) ?? false;
  const empty = entries !== undefined && entries.length === 0 && !busy;
  const placeholder = busy
    ? isRoom
      ? 'Steer the task force while they work'
      : `Steer ${title} while they work`
    : isRoom
      ? 'Message the task force, or @name'
      : `Message ${title}`;
  return (
    <Animated.View style={[styles.root, { transform: [{ translateX: slide }] }]} {...backSwipe.panHandlers}>
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <IconButton onPress={leave} label="Back">
          <BackIcon />
        </IconButton>
        {!isRoom && <Avatar config={chat.bot.avatar} size={36} />}
        <View style={styles.title}>
          <Text style={styles.titleName} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.titleSub} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <IconButton onPress={onEdit} label={`Edit ${title}`}>
          <PencilIcon size={19} />
        </IconButton>
        <IconButton onPress={onClear} label="Clear this chat">
          <BroomIcon size={19} />
        </IconButton>
        <Pressable onPress={() => void openFeedback()} style={styles.feedback} hitSlop={6}>
          <Text style={styles.feedbackText}>Feedback</Text>
        </Pressable>
      </View>

      {!isRoom && onOpenRole && roleKindOf(chat.bot.role) && (
        <RoleBar bot={chat.bot} kind={roleKindOf(chat.bot.role)!} onPress={onOpenRole} />
      )}
      {isRoom && sceneShown && !showRecap && (
        <View style={styles.stage}>
          <RoomScene members={members} speakingId={turn?.authorId ?? null} onPick={mention} />
        </View>
      )}
      {isRoom && !showRecap && (
        <Pressable
          style={styles.stageBar}
          onPress={toggleScene}
          accessibilityRole="button"
          accessibilityLabel={sceneShown ? 'Hide the task force picture' : 'Show the task force picture'}
        >
          <View style={{ transform: [{ rotate: sceneShown ? '-90deg' : '90deg' }] }}>
            <ChevronRight size={14} color={colors.muted} />
          </View>
          <Text style={styles.stageBarText}>{sceneShown ? 'Hide the team' : 'Show the team'}</Text>
        </Pressable>
      )}

      {isRoom && hasMessages && (
        <View style={styles.tabs} accessibilityRole="tablist">
          {(['recap', 'chat'] as const).map((tab) => (
            <Pressable
              key={tab}
              style={[styles.tab, view === tab && styles.tabOn]}
              onPress={() => setView(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === tab }}
            >
              <Text style={[styles.tabText, view === tab && styles.tabTextOn]}>{tab === 'recap' ? 'Recap' : 'Full chat'}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {showRecap && isRoom && (
        <RecapView
          roomId={chat.room.id}
          members={chat.members}
          bots={bots}
          messages={savedMessages}
          busy={busy}
          onOpenMessage={openMessage}
        />
      )}

      {demoCount > 0 && !keyboardOpen && !showRecap && (
        <Pressable style={styles.banner} onPress={onOpenSettings}>
          <Text style={styles.bannerText}>
            {isRoom
              ? `${demoCount === members.length ? 'Everyone here is' : `${demoCount} of ${members.length} here ${demoCount === 1 ? 'is' : 'are'}`} in demo mode, with canned replies. `
              : 'Demo mode: replies are canned until this teammate has an AI provider. '}
            <Text style={{ textDecorationLine: 'underline' }}>Open Settings</Text>
          </Text>
        </Pressable>
      )}

      {!showRecap && (
      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollEventThrottle={32}
        onScroll={({ nativeEvent: e }) => {
          // Follow new text while the reader is at the bottom; leave them alone if they scrolled up.
          stickToBottom.current = e.contentSize.height - e.contentOffset.y - e.layoutMeasurement.height < 60;
        }}
        onContentSizeChange={() => {
          if (stickToBottom.current) scroller.current?.scrollToEnd({ animated: false });
        }}
        onLayout={() => {
          if (stickToBottom.current) scroller.current?.scrollToEnd({ animated: false });
        }}
      >
        {entries === undefined && !error && <Text style={styles.status}>Loading the conversation…</Text>}

        {empty && (
          <View style={styles.empty}>
            {!isRoom && <Avatar config={chat.bot.avatar} size={88} />}
            <Text style={ui.h2}>{isRoom ? 'The task force is ready' : `Say hi to ${title}`}</Text>
            <Text style={[ui.muted, { textAlign: 'center' }]}>
              {isRoom
                ? 'Whoever is most relevant answers first, and the others join in only if they have something to add. Write @name, or tap someone at the table, to ask someone directly.'
                : chat.bot.role}
            </Text>
            {members.length > 0 && (
              <View style={styles.starters}>
                {(isRoom ? ROOM_STARTERS : DM_STARTERS).map((starter) => (
                  <Chip key={starter} label={starter} onPress={() => void submit(starter)} />
                ))}
              </View>
            )}
          </View>
        )}

        {entries?.map((entry) => {
          if (isNotice(entry)) {
            return (
              <Text key={entry.id} style={[styles.notice, entry.tone === 'error' && { color: colors.red }]}>
                {entry.notice}
              </Text>
            );
          }
          const place = {
            onLayout: (e: LayoutChangeEvent) => rowY.current.set(entry.id, e.nativeEvent.layout.y),
            style: [styles.place, flashId === entry.id && styles.flash],
          };
          if (entry.sender === 'user') {
            return (
              <View key={entry.id} {...place}>
              <View style={styles.userRow}>
                <View style={[styles.bubble, styles.userBubble]}>
                  <Text selectable style={styles.userText}>
                    {entry.content}
                  </Text>
                </View>
                <Text style={styles.meta}>{timeLabel(entry.createdAt)}</Text>
              </View>
              </View>
            );
          }
          // HR speaks in a task force only to brief a team it has just hired.
          const author = entry.authorId === HR_CHAT_ID ? HR_SPEAKER : (bots.find((bot) => bot.id === entry.authorId) ?? null);
          return (
            <View key={entry.id} {...place}>
              <BotRow author={author} showName={isRoom} text={entry.content} message={entry} files={files} />
            </View>
          );
        })}

        {busy && speaker && <BotRow author={speaker} showName={isRoom} text={turn.text} message={null} activity={turn.activity} />}

        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>
      )}

      {hasMessages && !busy && members.length > 0 && (
        <View style={styles.actions}>
          {isRoom ? (
            <Chip label="Let them keep talking" icon={<PlayIcon size={14} />} onPress={keepGoing} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick}>
              {DM_QUICK.map((reply) => (
                <Chip key={reply} label={reply} onPress={() => void submit(reply)} />
              ))}
            </ScrollView>
          )}
        </View>
      )}

      <ChatComposer
        key={chatId}
        draft={draft}
        onChangeDraft={setDraft}
        onSubmit={(text) => void submit(text)}
        busy={busy}
        onStop={onStop}
        placeholder={placeholder}
        providers={providers}
        bottomInset={insets.bottom}
        inputRef={input}
      />
    </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Covers the tabs underneath, which show through while the chat slides away.
  root: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: colors.paper,
    shadowColor: colors.ink,
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  tabs: {
    flexDirection: 'row',
    gap: 4,
    margin: 10,
    marginBottom: 4,
    padding: 3,
    borderRadius: 12,
    backgroundColor: colors.sand,
  },
  tab: { flex: 1, minHeight: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.card, shadowColor: colors.ink, shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  tabText: { fontFamily: fonts.label, fontSize: 14, color: colors.muted },
  tabTextOn: { color: colors.ink },
  place: { borderRadius: 12 },
  flash: { backgroundColor: colors.accentSoft },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingBottom: 8,
    backgroundColor: colors.card,
    borderBottomWidth: LINE,
    borderBottomColor: colors.border,
  },
  title: { flex: 1, marginLeft: 4 },
  titleName: { fontFamily: fonts.labelBold, fontSize: 16, color: colors.ink },
  titleSub: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  feedback: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    marginLeft: 2,
    marginRight: 4,
  },
  feedbackText: { color: colors.ink, fontFamily: fonts.label, fontSize: 12 },
  stage: { paddingVertical: 6, backgroundColor: '#fbfaf8', borderBottomWidth: LINE, borderBottomColor: colors.border },
  stageBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    backgroundColor: colors.sand,
    borderBottomWidth: LINE,
    borderBottomColor: colors.border,
  },
  stageBarText: { fontFamily: fonts.label, fontSize: 11, color: colors.muted },
  banner: { backgroundColor: '#fff7e0', paddingVertical: 8, paddingHorizontal: 14, borderBottomWidth: LINE, borderBottomColor: colors.border },
  bannerText: { fontFamily: fonts.body, fontSize: 14, color: '#5c4300' },
  scroll: { padding: 14, gap: 12, flexGrow: 1 },
  status: { textAlign: 'center', color: colors.muted, marginTop: 20 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 24, paddingHorizontal: 12 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 },
  notice: { textAlign: 'center', fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  userRow: { alignItems: 'flex-end', gap: 3, marginLeft: 44 },
  botRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginRight: 24 },
  botBody: { flex: 1, alignItems: 'flex-start', gap: 3 },
  fileCards: { gap: 6, marginTop: 4, alignSelf: 'stretch' },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 14,
    borderWidth: LINE,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
  },
  fileCardIcon: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e5edf7' },
  fileCardName: { fontFamily: fonts.label, fontSize: 14, color: colors.ink },
  fileCardHint: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  author: { fontFamily: fonts.label, fontSize: 11, color: colors.ink },
  goneAvatar: { width: 44, height: 44, borderWidth: 3, borderColor: colors.border, backgroundColor: colors.sand },
  bubble: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    maxWidth: '100%',
  },
  botBubble: { backgroundColor: colors.bubble, borderTopLeftRadius: 4 },
  userBubble: { backgroundColor: colors.accent, borderBottomRightRadius: 4 },
  userText: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.white },
  typingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 4 },
  typingBubble: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 12 },
  typingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#8a8690' },
  typingText: { flexShrink: 1, fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  error: {
    color: colors.red,
    fontFamily: fonts.body, fontSize: 14,
    backgroundColor: '#fde4e1',
    borderWidth: 3,
    borderColor: colors.red,
    padding: 10,
    overflow: 'hidden',
  },
  actions: { alignItems: 'center', paddingVertical: 8 },
  quick: { gap: 8, paddingHorizontal: 12 },
});
