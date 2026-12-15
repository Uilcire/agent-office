// One open chat: a teammate, or a room with its conference table on top.
// Ported from the web app's src/components/ChatPane.tsx.

import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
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

import { type Bot, type Message, type Provider, type Room } from '../../../shared/types';
import { useFeedback, useFeedbackScreen } from '../feedback';
import { Avatar, breedName } from '../pixel/character';
import { CatTreeArt, WindowArt } from '../pixel/props';
import { PixelCanvas } from '../pixel/sprite';
import { DeskArt, moodFor } from './OfficeScreen';
import { isNotice, type ChatEntry, type Turn } from '../store';
import { Chip, IconButton } from '../ui/controls';
import { BackIcon, BroomIcon, ChevronRight, PencilIcon, PlayIcon, SendIcon, StopIcon } from '../ui/Icons';
import { Markdown } from '../ui/Markdown';
import { DictationButton, type DictationNote } from '../ui/DictationButton';
import { RoomScene, roomSceneWidth } from '../ui/RoomScene';
import { colors, fonts, LINE, ui } from '../ui/theme';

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

function BotRow({
  author,
  showName,
  text,
  message,
}: {
  author: Bot | null;
  showName: boolean;
  /** The text so far; empty while the author has not written anything yet. */
  text: string;
  /** The saved message, once the reply is finished. */
  message: Message | null;
}) {
  if (!text && !message) {
    // Nothing written yet: a typing indicator rather than an empty bubble.
    return (
      <View style={styles.typingRow} accessibilityRole="text">
        <TypingDots />
        <Text style={styles.typingText}>{author?.name ?? 'A teammate'} is typing</Text>
      </View>
    );
  }
  return (
    <View style={styles.botRow}>
      {author ? <Avatar config={author.avatar} size={44} /> : <View style={styles.goneAvatar} />}
      <View style={styles.botBody}>
        {showName && <Text style={styles.author}>{author?.name ?? 'Former teammate'}</Text>}
        <View style={[styles.bubble, styles.botBubble]}>
          <Markdown text={text} />
        </View>
        {message && (
          <Text style={styles.meta}>
            {timeLabel(message.createdAt)}
            {message.note ? `  ·  ${NOTE_LABELS[message.note]}` : ''}
          </Text>
        )}
      </View>
    </View>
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
}) {
  const isRoom = chat.kind === 'room';
  useFeedbackScreen(isRoom ? 'Room chat' : 'Teammate chat');
  const { openFeedback } = useFeedback();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [draft, setDraft] = useState('');
  const [dictationNote, setDictationNote] = useState<DictationNote>(null);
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
  const title = isRoom ? chat.room.name : chat.bot.name;
  const members = isRoom ? chat.members : [chat.bot];
  const busy = turn !== undefined;
  const speaker = turn?.authorId ? (bots.find((bot) => bot.id === turn.authorId) ?? null) : null;
  const demoCount = members.filter((bot) => bot.providerId === null).length;

  const subtitle = isRoom
    ? members.length === 0
      ? 'Nobody here yet'
      : members.map((bot) => bot.name).join(', ')
    : `${chat.bot.role} · ${breedName(chat.bot.avatar.breed)}`;

  // Start each chat with an empty draft, at the bottom of the history.
  useEffect(() => {
    setDraft('');
    setDictationNote(null);
    stickToBottom.current = true;
  }, [chatId]);

  const addDictation = (text: string) => {
    setDraft((current) => (current.trim() === '' ? text : `${current.replace(/\s+$/, '')} ${text}`));
  };

  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || busy) return;
    setDraft('');
    stickToBottom.current = true;
    const reached = await onSend(trimmed);
    if (!reached) setDraft((current) => (current === '' ? trimmed : current));
  };

  const keepGoing = () => {
    if (busy) return;
    stickToBottom.current = true;
    void onSend(null);
  };

  const mention = (bot: Bot) => {
    setDraft((current) => `${current}${current === '' || current.endsWith(' ') ? '' : ' '}@${bot.name} `);
    input.current?.focus();
  };

  const hasMessages = entries?.some((entry) => !isNotice(entry)) ?? false;
  const empty = entries !== undefined && entries.length === 0 && !busy;
  const placeholder = isRoom ? 'Message the room, or @name' : `Message ${title}`;
  // The table scene, in whole points per pixel. It stays narrower than a phone
  // screen so that it leaves most of the height to the messages.
  const sceneScale = Math.max(1, Math.min(3, Math.floor(width / roomSceneWidth(members.length))));

  return (
    <Animated.View style={[styles.root, { transform: [{ translateX: slide }] }]} {...backSwipe.panHandlers}>
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <IconButton onPress={leave} label="Back">
          <BackIcon />
        </IconButton>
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

      {!isRoom && !keyboardOpen && (
        <View style={styles.strip} pointerEvents="none">
          <View style={styles.stripWall}>
            {Array.from({ length: Math.ceil(width / 64) }, (_, i) => (
              <View key={i} style={styles.stripStripe} />
            ))}
          </View>
          <View style={styles.stripLedge} />
          <View style={styles.stripWindow}>
            <PixelCanvas width={30} height={24} scale={2}>
              <WindowArt hour={new Date().getHours()} />
            </PixelCanvas>
          </View>
          <View style={styles.stripPlant}>
            <PixelCanvas width={22} height={28} scale={2}>
              <CatTreeArt />
            </PixelCanvas>
          </View>
          <View style={styles.stripDesk}>
            <DeskArt bot={chat.bot} busy={busy} scale={3} mood={busy ? 'happy' : moodFor(false, new Date().getHours())} />
          </View>
        </View>
      )}

      {isRoom && sceneShown && (
        <View style={styles.stage}>
          {/* The room's wall and skirting board carry on to the screen edges, beside the picture. */}
          <View style={styles.stageWall} pointerEvents="none">
            <View style={{ height: 26 * sceneScale, backgroundColor: '#efe2c6' }} />
            <View style={{ height: 4 * sceneScale, backgroundColor: '#b8733e', borderColor: colors.ink, borderTopWidth: sceneScale, borderBottomWidth: sceneScale }} />
          </View>
          <View>
            <RoomScene
              name={chat.room.name}
              members={members}
              speakingId={turn?.authorId ?? null}
              onPick={mention}
              scale={sceneScale}
            />
          </View>
        </View>
      )}
      {isRoom && (
        <Pressable
          style={styles.stageBar}
          onPress={toggleScene}
          accessibilityRole="button"
          accessibilityLabel={sceneShown ? 'Hide the room picture' : 'Show the room picture'}
        >
          <View style={{ transform: [{ rotate: sceneShown ? '-90deg' : '90deg' }] }}>
            <ChevronRight size={14} color={colors.muted} />
          </View>
          <Text style={styles.stageBarText}>{sceneShown ? 'Hide the room' : 'Show the room'}</Text>
        </Pressable>
      )}

      {demoCount > 0 && !keyboardOpen && (
        <Pressable style={styles.banner} onPress={onOpenSettings}>
          <Text style={styles.bannerText}>
            {isRoom
              ? `${demoCount === members.length ? 'Everyone here is' : `${demoCount} of ${members.length} here ${demoCount === 1 ? 'is' : 'are'}`} in demo mode, with canned replies. `
              : 'Demo mode: replies are canned until this teammate has an AI provider. '}
            <Text style={{ textDecorationLine: 'underline' }}>Open Settings</Text>
          </Text>
        </Pressable>
      )}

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
            <Text style={ui.h2}>{isRoom ? 'The room is ready' : `Say hi to ${title}`}</Text>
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
          if (entry.sender === 'user') {
            return (
              <View key={entry.id} style={styles.userRow}>
                <View style={[styles.bubble, styles.userBubble]}>
                  <Text selectable style={styles.userText}>
                    {entry.content}
                  </Text>
                </View>
                <Text style={styles.meta}>{timeLabel(entry.createdAt)}</Text>
              </View>
            );
          }
          const author = bots.find((bot) => bot.id === entry.authorId) ?? null;
          return <BotRow key={entry.id} author={author} showName={isRoom} text={entry.content} message={entry} />;
        })}

        {busy && speaker && <BotRow author={speaker} showName={isRoom} text={turn.text} message={null} />}

        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>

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

      {dictationNote && (
        <Text style={[styles.dictationNote, dictationNote.error && { color: colors.red }]}>{dictationNote.text}</Text>
      )}

      <View style={[styles.composer, dictationNote && { borderTopWidth: 0 }, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <TextInput
          ref={input}
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor="#a39aad"
          multiline
        />
        <DictationButton key={chatId} providers={providers} onText={addDictation} onNote={setDictationNote} />
        {busy ? (
          <Pressable style={[styles.send, styles.stop]} onPress={onStop} accessibilityLabel="Stop the replies">
            <StopIcon color={colors.white} />
          </Pressable>
        ) : (
          <Pressable
            style={[styles.send, draft.trim() === '' && { opacity: 0.45 }]}
            disabled={draft.trim() === ''}
            onPress={() => void submit(draft)}
            accessibilityLabel="Send"
          >
            <SendIcon />
          </Pressable>
        )}
      </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingBottom: 8,
    backgroundColor: colors.card,
    borderBottomWidth: LINE,
    borderBottomColor: colors.ink,
  },
  title: { flex: 1, marginLeft: 4 },
  titleName: { fontFamily: fonts.label, fontSize: 12, color: colors.ink },
  titleSub: { fontFamily: fonts.body, fontSize: 16, color: colors.muted },
  feedback: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    backgroundColor: colors.ink,
    marginLeft: 2,
    marginRight: 4,
  },
  feedbackText: { color: colors.white, fontFamily: fonts.body, fontSize: 16, },
  stage: { alignItems: 'center', backgroundColor: '#a9bfd6', borderBottomWidth: LINE, borderBottomColor: colors.ink },
  stageWall: { position: 'absolute', top: 0, left: 0, right: 0 },
  stageBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    backgroundColor: colors.sand,
    borderBottomWidth: LINE,
    borderBottomColor: colors.ink,
  },
  stageBarText: { fontFamily: fonts.label, fontSize: 9, color: colors.muted },
  banner: { backgroundColor: colors.yellow, paddingVertical: 8, paddingHorizontal: 14, borderBottomWidth: 2, borderBottomColor: colors.ink },
  bannerText: { fontFamily: fonts.body, fontSize: 17, color: colors.ink },
  scroll: { padding: 14, gap: 12, flexGrow: 1 },
  status: { textAlign: 'center', color: colors.muted, marginTop: 20 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 24, paddingHorizontal: 12 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 },
  notice: { textAlign: 'center', fontFamily: fonts.body, fontSize: 17, color: colors.muted },
  userRow: { alignItems: 'flex-end', gap: 3, marginLeft: 44 },
  botRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginRight: 24 },
  botBody: { flex: 1, alignItems: 'flex-start', gap: 3 },
  author: { fontFamily: fonts.label, fontSize: 9, color: colors.ink },
  goneAvatar: { width: 44, height: 44, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.sand },
  bubble: {
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderWidth: LINE,
    borderColor: colors.ink,
    maxWidth: '100%',
    shadowColor: colors.ink,
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  botBubble: { backgroundColor: colors.white },
  userBubble: { backgroundColor: colors.coralSoft },
  userText: { fontFamily: fonts.body, fontSize: 20, lineHeight: 23, color: colors.ink },
  typingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 4 },
  typingBubble: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 12 },
  typingDot: { width: 6, height: 6, backgroundColor: colors.ink },
  typingText: { fontFamily: fonts.body, fontSize: 19, color: colors.muted },
  strip: { height: 104, overflow: 'hidden', backgroundColor: colors.floor, borderBottomWidth: LINE, borderBottomColor: colors.ink },
  stripWall: { position: 'absolute', top: 0, left: 0, right: 0, height: 56, flexDirection: 'row', backgroundColor: colors.wall },
  stripStripe: { width: 32, marginLeft: 32, backgroundColor: colors.wallStripe },
  stripLedge: { position: 'absolute', top: 56, left: 0, right: 0, height: 20, backgroundColor: colors.baseboard, borderTopWidth: 4, borderBottomWidth: 4, borderColor: colors.ink },
  stripWindow: { position: 'absolute', left: 16, top: -6 },
  stripPlant: { position: 'absolute', right: 20, bottom: 4 },
  stripDesk: { position: 'absolute', left: '50%', bottom: -22, marginLeft: -60 },
  meta: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  error: {
    color: colors.red,
    fontFamily: fonts.body, fontSize: 18,
    backgroundColor: '#fde4e1',
    borderWidth: 3,
    borderColor: colors.red,
    padding: 10,
    overflow: 'hidden',
  },
  actions: { alignItems: 'center', paddingVertical: 8 },
  quick: { gap: 8, paddingHorizontal: 12 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    backgroundColor: colors.card,
    borderTopWidth: LINE,
    borderTopColor: colors.ink,
  },
  input: {
    flex: 1,
    maxHeight: 150,
    minHeight: 44,
    borderWidth: LINE,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    fontFamily: fonts.body, fontSize: 21,
    color: colors.ink,
  },
  send: {
    width: 44,
    height: 44,
    borderWidth: LINE,
    borderColor: colors.ink,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stop: { backgroundColor: colors.ink },
  dictationNote: {
    paddingHorizontal: 14,
    paddingTop: 6,
    backgroundColor: colors.card,
    borderTopWidth: LINE,
    borderTopColor: colors.ink,
    color: colors.muted,
    fontFamily: fonts.body, fontSize: 17,
  },
});
