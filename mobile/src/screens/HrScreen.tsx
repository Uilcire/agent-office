// The hiring chat with Harper from HR. Ported from the web app's
// src/components/HrPane.tsx: the user describes the teammate they need, Harper
// interviews and screens a candidate, and the user hires them from the card.

import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
import { HR_AVATAR, type Hr, type HrMessage } from '../hr';
import { Avatar, characterName } from '../pixel/character';
import { LookPickers, LookPreview, SurpriseButton, shuffled } from '../ui/Look';
import { Button, Chip, IconButton, Input, Sheet } from '../ui/controls';
import { BackIcon, BroomIcon, DiceIcon, SendIcon, StopIcon } from '../ui/Icons';
import { Markdown } from '../ui/Markdown';
import { colors, fonts, LINE, ui } from '../ui/theme';

const STARTERS = ['A blunt editor for my essays', 'Someone who helps me debug Python', 'A patient Spanish tutor for a beginner'];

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

/** The candidate HR proposes, with the button that hires them. */
function CandidateCard({
  candidate,
  avatar,
  brainLabel,
  disabled,
  onShuffle,
  onLook,
  onHireCandidate,
}: {
  candidate: Candidate;
  avatar: AvatarConfig;
  brainLabel: string;
  disabled: boolean;
  onShuffle: () => void;
  onLook: (look: AvatarConfig) => void;
  onHireCandidate: () => Promise<void>;
}) {
  const [hiring, setHiring] = useState(false);
  const [styling, setStyling] = useState(false);
  const [brief, setBrief] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hireNow = async () => {
    if (hiring) return;
    setHiring(true);
    setError(null);
    try {
      await onHireCandidate();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not hire. Try again.');
      setHiring(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Avatar config={avatar} size={66} />
          <IconButton onPress={onShuffle} label="Shuffle their look">
            <DiceIcon size={16} />
          </IconButton>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.tag}>Candidate</Text>
          <Text style={styles.cardName}>{candidate.name}</Text>
          <Text style={styles.cardRole}>
            {candidate.role} · {characterName(avatar)}
          </Text>
          <Text style={styles.link} onPress={() => setStyling(true)}>
            Customise their look
          </Text>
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
      <ResumeSections resume={candidate.resume} />
      <Pressable onPress={() => setBrief(!brief)} accessibilityRole="button">
        <Text style={styles.briefToggle}>
          {brief ? '▾' : '▸'} The brief {candidate.name} will work from
        </Text>
      </Pressable>
      {brief && <Text style={styles.brief}>{candidate.personality}</Text>}
      {error && <Text style={ui.error}>{error}</Text>}
      <View style={styles.rule} />
      <Button
        kind="primary"
        label={hiring ? 'Hiring…' : `Hire ${candidate.name}`}
        disabled={hiring || disabled}
        onPress={() => void hireNow()}
      />
      <Text style={styles.hint}>
        Thinks with {brainLabel}. Want changes? Tell {HR_NAME}.
      </Text>
    </View>
  );
}

/** One of HR's messages: Harper's face and a bubble, or the typing dots while nothing is written yet. */
function HrRow({ text }: { text: string }) {
  if (!text) {
    return (
      <View style={styles.typingRow}>
        <View style={[styles.bubble, styles.botBubble, styles.typingBubble]}>
          <View style={styles.typingDot} />
          <View style={[styles.typingDot, { opacity: 0.5 }]} />
          <View style={[styles.typingDot, { opacity: 0.3 }]} />
        </View>
        <Text style={styles.typingText}>{HR_NAME} is typing</Text>
      </View>
    );
  }
  return (
    <View style={styles.botRow}>
      <Avatar config={HR_AVATAR} size={44} />
      <View style={[styles.bubble, styles.botBubble, { flex: 1 }]}>
        <Markdown text={text} />
      </View>
    </View>
  );
}

/** Which provider and model HR thinks with. */
function BrainPicker({ providers, hr }: { providers: Provider[]; hr: Hr }) {
  const provider = providers.find((p) => p.id === hr.brain.providerId);
  return (
    <View style={styles.brain}>
      <Text style={styles.brainLabel}>{HR_NAME} thinks with</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brainRow}>
        {providers.map((p) => (
          <Chip
            key={p.id}
            label={p.name}
            on={p.id === hr.brain.providerId}
            onPress={() => hr.setBrain({ providerId: p.id, model: p.kind === 'anthropic' ? CLAUDE_MODELS[0].id : '' })}
          />
        ))}
      </ScrollView>
      {provider?.kind === 'anthropic' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brainRow}>
          {CLAUDE_MODELS.map((m) => (
            <Chip key={m.id} label={m.label} on={m.id === hr.brain.model} onPress={() => hr.setBrain({ ...hr.brain, model: m.id })} />
          ))}
        </ScrollView>
      ) : (
        <Input
          value={hr.brain.model}
          placeholder="Model, e.g. deepseek-chat"
          onChangeText={(model) => hr.setBrain({ ...hr.brain, model })}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.modelInput}
        />
      )}
    </View>
  );
}

export function HrScreen({
  hr,
  providers,
  onHireCandidate,
  onUseForm,
  onClose,
  onOpenSettings,
}: {
  hr: Hr;
  providers: Provider[];
  /** Hire the candidate HR proposed, with the look picked for them. */
  onHireCandidate: (candidate: Candidate, avatar: AvatarConfig) => Promise<void>;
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

  // Only the newest candidate can be hired; earlier ones were revised.
  const lastCandidateId = [...hr.messages].reverse().find((m) => m.candidate)?.id;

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
      <View key={message.id} style={{ gap: 10 }}>
        {message.content ? <HrRow text={message.content} /> : null}
        {message.candidate && message.avatar && message.id === lastCandidateId && (
          <CandidateCard
            candidate={message.candidate}
            avatar={message.avatar}
            brainLabel={brainLabel}
            disabled={busy}
            onShuffle={() => hr.shuffleLook(message.id)}
            onLook={(look) => hr.setLook(message.id, look)}
            onHireCandidate={() => onHireCandidate(message.candidate!, message.avatar!)}
          />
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
          <Avatar config={HR_AVATAR} size={44} />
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
              {HR_NAME} needs an AI provider to interview with.{' '}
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
          {busy && <HrRow text={hr.reply ?? ''} />}
          {hr.error && <Text style={styles.error}>{hr.error}</Text>}
        </ScrollView>

        {providers.length > 0 && (
          <View style={styles.actions}>
            <Text style={styles.link} onPress={onUseForm}>
              Or fill in the hiring form yourself
            </Text>
          </View>
        )}

        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={canChat ? `Tell ${HR_NAME} about the teammate you need` : `${HR_NAME} needs an AI provider first`}
            placeholderTextColor="#a39aad"
            editable={canChat}
            multiline
          />
          {busy ? (
            <Pressable style={[styles.send, styles.stop]} onPress={hr.stop} accessibilityLabel="Stop">
              <StopIcon color={colors.white} />
            </Pressable>
          ) : (
            <Pressable
              style={[styles.send, (draft.trim() === '' || !canChat) && { opacity: 0.45 }]}
              disabled={draft.trim() === '' || !canChat}
              onPress={() => void submit(draft)}
              accessibilityLabel="Send"
            >
              <SendIcon />
            </Pressable>
          )}
        </View>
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
    borderBottomColor: colors.ink,
  },
  titleName: { fontFamily: fonts.label, fontSize: 12, color: colors.ink },
  titleSub: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  banner: { backgroundColor: colors.yellow, paddingVertical: 8, paddingHorizontal: 14, borderBottomWidth: LINE, borderBottomColor: colors.ink },
  bannerText: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  link: { fontFamily: fonts.body, fontSize: 14, color: colors.blue, textDecorationLine: 'underline' },
  brain: { gap: 6, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: colors.sand, borderBottomWidth: LINE, borderBottomColor: colors.ink },
  brainLabel: { fontFamily: fonts.label, fontSize: 11, color: colors.muted, textTransform: 'uppercase' },
  brainRow: { gap: 8 },
  modelInput: { paddingVertical: 6, fontSize: 18 },
  scroll: { padding: 14, gap: 12, flexGrow: 1 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 53 },
  userRow: { alignItems: 'flex-end', marginLeft: 44 },
  botRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginRight: 12 },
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
  userText: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink },
  typingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 4 },
  typingBubble: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 12 },
  typingDot: { width: 6, height: 6, backgroundColor: colors.ink },
  typingText: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginLeft: 53 },
  error: { color: colors.red, fontFamily: fonts.body, fontSize: 14, backgroundColor: '#fde4e1', borderWidth: 3, borderColor: colors.red, padding: 10 },
  card: {
    gap: 12,
    marginLeft: 53,
    padding: 14,
    borderWidth: LINE,
    borderColor: colors.ink,
    backgroundColor: colors.card,
    shadowColor: colors.ink,
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  cardHead: { flexDirection: 'row', gap: 12 },
  tag: { alignSelf: 'flex-start', fontFamily: fonts.label, fontSize: 11, color: colors.ink, backgroundColor: colors.yellow, paddingHorizontal: 5, paddingVertical: 2, textTransform: 'uppercase' },
  cardName: { fontFamily: fonts.label, fontSize: 15, color: colors.ink },
  cardRole: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  summary: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  sectionTitle: { fontFamily: fonts.label, fontSize: 11, color: colors.muted, textTransform: 'uppercase' },
  item: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  screening: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, padding: 8, backgroundColor: '#fff4d6', borderWidth: 3, borderColor: colors.ink },
  briefToggle: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  brief: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  rule: { borderTopWidth: 3, borderStyle: 'dashed', borderColor: colors.ink, opacity: 0.35 },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  actions: { alignItems: 'center', paddingVertical: 6 },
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
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  send: { width: 44, height: 44, borderWidth: LINE, borderColor: colors.ink, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' },
  stop: { backgroundColor: colors.ink },
});
