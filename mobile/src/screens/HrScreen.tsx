// The hiring chat with Harper from HR. Ported from the web app's
// src/components/HrPane.tsx: the user says who they need, Harper comes back
// with a few candidates or a whole team, and the user hires from the cards.

import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CLAUDE_MODELS,
  HR_GREETING,
  HR_NAME,
  type AvatarConfig,
  type Candidate,
  type Provider,
  type Resume,
} from '../../../shared/types';
import { ApiError } from '../core/engine';
import { useFeedbackScreen } from '../feedback';
import { HR_AVATAR, type Hr, type HrMessage, type HrSaid } from '../hr';
import { Avatar, characterName } from '../ui/Face';
import { LookPickers, LookPreview, SurpriseButton, shuffled } from '../ui/Look';
import { Button, Chip, IconButton, Sheet } from '../ui/controls';
import { ModelPicker } from '../ui/ModelPicker';
import { BackIcon, BroomIcon, DiceIcon } from '../ui/Icons';
import { Markdown } from '../ui/Markdown';
import { ChatComposer } from '../ui/ChatComposer';
import { colors, fonts, LINE, ui } from '../ui/theme';

const STARTERS = ['A blunt editor for my essays', 'Someone who helps me debug Python', 'A team to build an iPhone habit tracker'];

/** The sections of a resume. */
export function ResumeSections({ resume }: { resume: Resume }) {
  const sections: [string, string[]][] = [
    ['Can do', resume.capabilities],
    ['Skills', resume.skills],
    ['Qualities', resume.qualities],
    ['Access', resume.access ?? []],
  ];
  return (
    <View style={{ gap: 8 }}>
      {resume.summary ? <Text style={styles.summary}>{resume.summary}</Text> : null}
      {sections.map(
        ([title, list]) =>
          list.length > 0 && (
            <View key={title} style={{ gap: 2 }}>
              <Text style={styles.sectionTitle}>{title}</Text>
              {list.map((item) => (
                <Text key={item} style={styles.item}>
                  • {item}
                </Text>
              ))}
            </View>
          ),
      )}
      {resume.screening ? (
        <View style={{ gap: 4 }}>
          <Text style={styles.sectionTitle}>HR screening</Text>
          <Text style={styles.screening}>{resume.screening}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Pick a candidate's look by hand. */
function LookSheet({
  name,
  role,
  look,
  onDone,
  onClose,
}: {
  name: string;
  role: string;
  look: AvatarConfig;
  onDone: (look: AvatarConfig) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(look);
  return (
    <Sheet
      title={`${name}'s look`}
      onClose={onClose}
      footer={
        <>
          <View style={{ flex: 1 }} />
          <Button label="Cancel" onPress={onClose} />
          <Button kind="primary" label="Done" onPress={() => onDone(draft)} />
        </>
      }
    >
      <LookPreview look={draft} name={name} role={role} sign="Now hiring" />
      <SurpriseButton onShuffle={() => setDraft((current) => shuffled(current))} />
      <LookPickers look={draft} onChange={setDraft} />
    </Sheet>
  );
}

/** A candidate HR proposes, with the button that hires them. */
function CandidateCard({
  candidate,
  avatar,
  tag,
  folded,
  hired,
  disabled,
  onShuffle,
  onLook,
  onHireCandidate,
  onOpen,
}: {
  candidate: Candidate;
  avatar: AvatarConfig;
  /** The small label above the name, such as "Option 2 of 3". */
  tag: string;
  /** True when the card sits beside others: the full file then starts folded away. */
  folded: boolean;
  /** True once this candidate has been hired. */
  hired: boolean;
  disabled: boolean;
  onShuffle: () => void;
  onLook: (look: AvatarConfig) => void;
  onHireCandidate: () => Promise<void>;
  /** Open the chat with this candidate once they are hired. */
  onOpen: () => void;
}) {
  const [hiring, setHiring] = useState(false);
  const [styling, setStyling] = useState(false);
  const [brief, setBrief] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hireNow = async () => {
    if (hiring) return;
    setHiring(true);
    setError(null);
    try {
      await onHireCandidate();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not hire. Try again.');
    }
    // The card is still there after a hire when the candidate is one of a team.
    setHiring(false);
  };

  const showFile = !folded || open;

  return (
    <View style={[styles.card, hired && styles.cardHired]}>
      <View style={styles.cardHead}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Avatar config={avatar} size={folded ? 52 : 66} />
          {!hired && !folded && (
            <IconButton onPress={onShuffle} label="Shuffle their look">
              <DiceIcon size={16} />
            </IconButton>
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.tag}>{tag}</Text>
          <Text style={styles.cardName}>{candidate.name}</Text>
          <Text style={styles.cardRole}>{folded ? candidate.role : `${candidate.role} · ${characterName(avatar)}`}</Text>
          {!hired && showFile && (
            <Text style={styles.link} onPress={() => setStyling(true)}>
              Customise their look
            </Text>
          )}
        </View>
      </View>
      {styling && (
        <LookSheet
          name={candidate.name}
          role={candidate.role}
          look={avatar}
          onDone={(look) => {
            onLook(look);
            setStyling(false);
          }}
          onClose={() => setStyling(false)}
        />
      )}
      {candidate.angle ? <Text style={styles.angle}>{candidate.angle}</Text> : null}
      {candidate.resume.summary ? <Text style={styles.summary}>{candidate.resume.summary}</Text> : null}
      {folded && (
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button">
          <Text style={styles.briefToggle}>
            {open ? '▾' : '▸'} See {candidate.name}'s full file
          </Text>
        </Pressable>
      )}
      {showFile && (
        <>
          <ResumeSections resume={{ ...candidate.resume, summary: '' }} />
          <Pressable onPress={() => setBrief(!brief)} accessibilityRole="button">
            <Text style={styles.briefToggle}>
              {brief ? '▾' : '▸'} The brief {candidate.name} will work from
            </Text>
          </Pressable>
          {brief && <Text style={styles.brief}>{candidate.personality}</Text>}
        </>
      )}
      {error && <Text style={ui.error}>{error}</Text>}
      <View style={styles.rule} />
      {hired ? (
        <View style={styles.hiredRow}>
          <Text style={styles.hired}>✓ Hired</Text>
          <Button label={`Chat with ${candidate.name}`} onPress={onOpen} />
        </View>
      ) : (
        <Button
          kind="primary"
          label={hiring ? 'Hiring…' : `Hire ${candidate.name}`}
          disabled={hiring || disabled}
          onPress={() => void hireNow()}
        />
      )}
    </View>
  );
}

/** Under a team's cards: hire everyone at once, then open their task force. */
function TeamBar({
  name,
  brief,
  size,
  left,
  ready,
  disabled,
  onHireTeam,
  onOpen,
}: {
  /** The task force's name. */
  name: string;
  /** What HR will tell the team when the task force opens; '' if HR wrote nothing of its own. */
  brief: string;
  size: number;
  /** How many of the team are not hired yet. */
  left: number;
  /** True once the task force exists. */
  ready: boolean;
  disabled: boolean;
  onHireTeam: () => Promise<void>;
  onOpen: () => void;
}) {
  const [hiring, setHiring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hireNow = async () => {
    if (hiring) return;
    setHiring(true);
    setError(null);
    try {
      await onHireTeam();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not hire everyone. Try again.');
    }
    setHiring(false);
  };

  return (
    <View style={styles.teamBar}>
      <Text style={styles.cardName}>{name}</Text>
      <Text style={styles.hint}>
        {left === 0
          ? 'Everyone is hired and in this task force.'
          : ready
            ? `${size - left} of ${size} hired and in this task force.`
            : `A team of ${size}. Hire them and I will brief them in a task force, where whoever is best placed starts the work.`}
      </Text>
      {brief && left > 0 ? (
        <View style={styles.teamBrief}>
          <Text style={styles.teamBriefTitle}>My brief to the team</Text>
          <Text style={styles.hint}>{brief}</Text>
        </View>
      ) : null}
      {error && <Text style={ui.error}>{error}</Text>}
      {left > 0 && (
        <Button
          kind="primary"
          label={hiring ? 'Hiring…' : left === size ? `Hire all ${size}` : `Hire the other ${left}`}
          disabled={hiring || disabled}
          onPress={() => void hireNow()}
        />
      )}
      {ready && <Button kind={left === 0 ? 'primary' : undefined} label="Open task force" onPress={onOpen} />}
    </View>
  );
}

/** The dots shown while HR is writing. */
function TypingRow({ label }: { label: string }) {
  return (
    <View style={styles.typingRow}>
      <View style={[styles.bubble, styles.botBubble, styles.typingBubble]}>
        <View style={styles.typingDot} />
        <View style={[styles.typingDot, { opacity: 0.5 }]} />
        <View style={[styles.typingDot, { opacity: 0.3 }]} />
      </View>
      <Text style={styles.typingText}>{label}</Text>
    </View>
  );
}

/** One of HR's messages: Harper's face and a bubble. */
function HrRow({ text }: { text: string }) {
  return (
    <View style={styles.botRow}>
      <Avatar config={HR_AVATAR} size={32} />
      <View style={[styles.bubble, styles.botBubble, { flex: 1 }]}>
        <Markdown text={text} />
      </View>
    </View>
  );
}

/** Which provider and model HR thinks with. */
function BrainPicker({ providers, hr }: { providers: Provider[]; hr: Hr }) {
  const provider = providers.find((p) => p.id === hr.brain.providerId);
  // The latest brain, so that a model picked just after a change of provider lands on the new provider.
  const latest = useRef(hr.brain);
  latest.current = hr.brain;
  const { setBrain } = hr;
  const pickModel = useCallback((model: string) => setBrain({ providerId: latest.current.providerId, model }), [setBrain]);
  return (
    <View style={styles.brain}>
      <Text style={styles.brainLabel}>{HR_NAME} thinks with</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brainRow}>
        {providers.map((p) => (
          <Chip
            key={p.id}
            label={p.name}
            on={p.id === hr.brain.providerId}
            onPress={() => p.id !== hr.brain.providerId && hr.setBrain({ providerId: p.id, model: p.kind === 'anthropic' ? CLAUDE_MODELS[0].id : '' })}
          />
        ))}
      </ScrollView>
      {provider && <ModelPicker provider={provider} model={hr.brain.model} onChange={pickModel} />}
    </View>
  );
}

export function HrScreen({
  hr,
  providers,
  onHireCandidate,
  onHireTeam,
  onOpenChat,
  onUseForm,
  onClose,
  onOpenSettings,
}: {
  hr: Hr;
  providers: Provider[];
  /** Hire one candidate from a message, with the look picked for them. */
  onHireCandidate: (messageId: string, index: number) => Promise<void>;
  /** Hire everyone in the team a message proposes. */
  onHireTeam: (messageId: string) => Promise<void>;
  /** Open the chat with a teammate or a task force. */
  onOpenChat: (chatId: string) => void;
  /** Open the hiring form for filling in by hand instead. */
  onUseForm: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  useFeedbackScreen('Hiring chat');
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const stickToBottom = useRef(true);
  const busy = hr.reply !== undefined;
  const provider = providers.find((p) => p.id === hr.brain.providerId);
  const canChat = provider !== undefined && hr.brain.model.trim() !== '';
  const modelLabel = CLAUDE_MODELS.find((m) => m.id === hr.brain.model)?.label ?? hr.brain.model;
  const brainLabel = provider ? `${provider.name} · ${modelLabel}` : 'no provider';

  useEffect(() => {
    if (stickToBottom.current) scroller.current?.scrollToEnd({ animated: false });
  }, [hr.messages.length]);

  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || busy || !canChat) return;
    stickToBottom.current = true;
    setDraft('');
    const reached = await hr.send(trimmed);
    if (!reached) setDraft((current) => current || trimmed);
  };

  // Only the newest proposal can be hired; earlier ones were revised.
  const newest = [...hr.messages].reverse().find((m) => m.options.length > 0)?.id;

  // A finished proposal is read from its top: show its first card, not the end of its last one.
  const last = hr.messages[hr.messages.length - 1];
  const proposalId = last && last.options.length > 1 ? last.id : null;
  const shown = useRef(proposalId);
  const tops = useRef<Record<string, number>>({});
  const showProposal = (id: string) => {
    if (id !== proposalId || shown.current === id) return;
    shown.current = id;
    stickToBottom.current = false;
    scroller.current?.scrollTo({ y: Math.max(0, tops.current[id] - 8), animated: true });
  };

  /** The candidates in a message, the bar that hires a whole team, and the closing text. `message` is null while HR is still writing. */
  const said = (part: HrSaid, message: HrMessage | null) => {
    const { options, team } = part;
    const several = options.length > 1;
    const left = options.filter((option) => !option.hiredId).length;
    return (
      <>
        {options.map((option, index) => (
          <CandidateCard
            key={index}
            candidate={option.candidate}
            avatar={option.avatar}
            tag={team !== null ? 'On the team' : several ? `Option ${index + 1} of ${options.length}` : 'Candidate'}
            folded={several || (message === null && team !== null)}
            hired={option.hiredId !== null}
            disabled={busy || !canChat || message === null}
            onShuffle={() => message && hr.shuffleLook(message.id, index)}
            onLook={(look) => message && hr.setLook(message.id, index, look)}
            onHireCandidate={() => (message ? onHireCandidate(message.id, index) : Promise.resolve())}
            onOpen={() => option.hiredId && onOpenChat(option.hiredId)}
          />
        ))}
        {message && team !== null && (
          <TeamBar
            name={team}
            brief={part.brief}
            size={options.length}
            left={left}
            ready={message.roomId !== null}
            disabled={busy || !canChat}
            onHireTeam={() => onHireTeam(message.id)}
            onOpen={() => message.roomId && onOpenChat(message.roomId)}
          />
        )}
        {part.closing ? <HrRow text={part.closing} /> : null}
        {message && options.length > 0 && left > 0 && (
          <Text style={[styles.hint, styles.cardHint]}>
            New hires think with {brainLabel}. Want someone different? Tell {HR_NAME} what to change.
          </Text>
        )}
      </>
    );
  };

  const renderMessage = (message: HrMessage) => {
    if (message.role === 'user') {
      return (
        <View key={message.id} style={styles.userRow}>
          <View style={[styles.bubble, styles.userBubble]}>
            <Text selectable style={styles.userText}>
              {message.content}
            </Text>
          </View>
        </View>
      );
    }
    return (
      <View
        key={message.id}
        style={{ gap: 10 }}
        onLayout={({ nativeEvent }) => {
          tops.current[message.id] = nativeEvent.layout.y;
          showProposal(message.id);
        }}
      >
        {message.content ? <HrRow text={message.content} /> : null}
        {message.id === newest || message.options.length === 0 ? (
          said(message, message)
        ) : (
          <>
            <Text style={styles.old}>
              Earlier proposal: {message.options.map(({ candidate }) => `${candidate.name}, ${candidate.role}`).join(' · ')}
            </Text>
            {message.closing ? <HrRow text={message.closing} /> : null}
          </>
        )}
        {message.note === 'truncated' && <Text style={styles.meta}>Cut off at the length limit</Text>}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
          <IconButton onPress={onClose} label="Back">
            <BackIcon />
          </IconButton>
          <Avatar config={HR_AVATAR} size={36} />
          <View style={{ flex: 1, marginLeft: 4 }}>
            <Text style={styles.titleName}>{HR_NAME}</Text>
            <Text style={styles.titleSub}>HR · Hiring</Text>
          </View>
          {hr.messages.length > 0 && (
            <IconButton onPress={hr.reset} label="Start the hiring chat over">
              <BroomIcon size={19} />
            </IconButton>
          )}
        </View>

        {providers.length === 0 ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>
              {HR_NAME} needs an AI provider to think with.{' '}
              <Text style={styles.link} onPress={onOpenSettings}>
                Add one in Settings
              </Text>
              , or{' '}
              <Text style={styles.link} onPress={onUseForm}>
                hire with the form
              </Text>{' '}
              to try a demo teammate.
            </Text>
          </View>
        ) : (
          <BrainPicker providers={providers} hr={hr} />
        )}

        <ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          scrollEventThrottle={32}
          onScroll={({ nativeEvent: e }) => {
            stickToBottom.current = e.contentSize.height - e.contentOffset.y - e.layoutMeasurement.height < 60;
          }}
          onContentSizeChange={() => {
            if (stickToBottom.current) scroller.current?.scrollToEnd({ animated: false });
          }}
        >
          <HrRow text={HR_GREETING} />
          {hr.messages.length === 0 && !busy && canChat && (
            <View style={styles.starters}>
              {STARTERS.map((starter) => (
                <Chip key={starter} label={starter} onPress={() => void submit(starter)} />
              ))}
            </View>
          )}
          {hr.messages.map(renderMessage)}
          {hr.reply && (hr.reply.content || hr.reply.options.length > 0) ? (
            <View style={{ gap: 10 }}>
              {hr.reply.content ? <HrRow text={hr.reply.content} /> : null}
              {said(hr.reply, null)}
            </View>
          ) : null}
          {hr.reply && (
            <TypingRow
              label={hr.reply.content || hr.reply.options.length > 0 ? `${HR_NAME} is still writing…` : `${HR_NAME} is lining up candidates…`}
            />
          )}
          {hr.error && <Text style={styles.error}>{hr.error}</Text>}
        </ScrollView>

        {providers.length > 0 && (
          <View style={styles.actions}>
            <Text style={styles.link} onPress={onUseForm}>
              Or fill in the hiring form yourself
            </Text>
          </View>
        )}

        <ChatComposer
          draft={draft}
          onChangeDraft={setDraft}
          onSubmit={(text) => void submit(text)}
          busy={busy}
          onStop={hr.stop}
          disabled={!canChat}
          placeholder={
            canChat
              ? hr.messages.length > 0
                ? `Tell ${HR_NAME} what to change`
                : `Tell ${HR_NAME} who you need`
              : provider
                ? `Pick a model for ${HR_NAME} above`
                : `${HR_NAME} needs an AI provider first`
          }
          providers={providers}
          bottomInset={insets.bottom}
        />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 10, backgroundColor: colors.paper },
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
  titleName: { fontFamily: fonts.labelBold, fontSize: 16, color: colors.ink },
  titleSub: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  banner: { backgroundColor: '#fff7e0', paddingVertical: 8, paddingHorizontal: 14, borderBottomWidth: LINE, borderBottomColor: colors.border },
  bannerText: { fontFamily: fonts.body, fontSize: 14, color: '#5c4300' },
  link: { fontFamily: fonts.body, fontSize: 14, color: colors.blue, textDecorationLine: 'underline' },
  brain: { gap: 6, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: colors.sand, borderBottomWidth: LINE, borderBottomColor: colors.border },
  brainLabel: { fontFamily: fonts.label, fontSize: 11, color: colors.muted, textTransform: 'uppercase' },
  brainRow: { gap: 8 },
  scroll: { padding: 14, gap: 12, flexGrow: 1 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 53 },
  userRow: { alignItems: 'flex-end', marginLeft: 44 },
  botRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginRight: 12 },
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
  typingText: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginLeft: 53 },
  error: { color: colors.red, fontFamily: fonts.body, fontSize: 14, backgroundColor: '#fde4e1', borderWidth: 3, borderColor: colors.red, padding: 10 },
  card: {
    gap: 12,
    marginLeft: 53,
    padding: 14,
    borderWidth: LINE,
    borderColor: colors.border,
    backgroundColor: colors.card,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  cardHead: { flexDirection: 'row', gap: 12 },
  tag: { alignSelf: 'flex-start', fontFamily: fonts.label, fontSize: 11, color: colors.ink, backgroundColor: colors.yellow, paddingHorizontal: 5, paddingVertical: 2, textTransform: 'uppercase' },
  cardName: { fontFamily: fonts.label, fontSize: 15, color: colors.ink },
  cardRole: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  summary: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  sectionTitle: { fontFamily: fonts.label, fontSize: 11, color: colors.muted, textTransform: 'uppercase' },
  item: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  screening: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, padding: 8, backgroundColor: '#fff4d6', borderWidth: 3, borderColor: colors.border },
  briefToggle: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  brief: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  rule: { borderTopWidth: 3, borderStyle: 'dashed', borderColor: colors.border, opacity: 0.35 },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  teamBrief: { gap: 3, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: colors.accent },
  teamBriefTitle: { fontFamily: fonts.labelBold, fontSize: 13, color: colors.ink },
  cardHint: { marginLeft: 53 },
  actions: { alignItems: 'center', paddingVertical: 6 },
  cardHired: { backgroundColor: '#f3faf5' },
  angle: { fontFamily: fonts.label, fontSize: 15, color: colors.accentDark },
  hiredRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  hired: { fontFamily: fonts.label, fontSize: 15, color: colors.green },
  teamBar: { gap: 8, marginLeft: 53, padding: 14, borderWidth: LINE, borderColor: colors.accent, backgroundColor: colors.card, borderRadius: 12 },
  old: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginLeft: 53, textDecorationLine: 'line-through' },
});
