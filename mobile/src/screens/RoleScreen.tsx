// A teammate's role workspace: Developer build console, PM status board,
// Designer studio, Verifier inspection and Ops status page. Each has its own
// colors and type so the user can tell whose desk they are at. The screen is
// drawn from the teammate's board file (see ../../../shared/roles.ts).
// Mirrors the web app's src/components/RoleScreen.tsx.

import { BarlowCondensed_800ExtraBold } from '@expo-google-fonts/barlow-condensed/800ExtraBold';
import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { Barlow_700Bold } from '@expo-google-fonts/barlow/700Bold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_800ExtraBold } from '@expo-google-fonts/figtree/800ExtraBold';
import { Fraunces_500Medium_Italic } from '@expo-google-fonts/fraunces/500Medium_Italic';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono/600SemiBold';
import { PublicSans_400Regular } from '@expo-google-fonts/public-sans/400Regular';
import { PublicSans_600SemiBold } from '@expo-google-fonts/public-sans/600SemiBold';
import { PublicSans_800ExtraBold } from '@expo-google-fonts/public-sans/800ExtraBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  boardPath,
  DEV_STATE,
  DEV_TONE,
  OPS_DAY,
  OPS_OVERALL,
  OPS_STATE,
  parseBoard,
  PM_GROUP_COLORS,
  PM_STATUS,
  pmProgress,
  ROLES,
  SAMPLE_BOARDS,
  type Board,
  type DesignBoard,
  type DevBoard,
  type OpsBoard,
  type PmBoard,
  type RoleKind,
  type VerifierBoard,
} from '../../../shared/roles';
import type { Bot } from '../../../shared/types';
import * as db from '../core/db';
import { useFeedbackScreen } from '../feedback';
import { confirm } from '../ui/controls';
import { BackIcon, SendIcon } from '../ui/Icons';

const F = {
  mono: 'IBMPlexMono_400Regular',
  monoBold: 'IBMPlexMono_600SemiBold',
  grotesk: 'SpaceGrotesk_700Bold',
  cond: 'BarlowCondensed_800ExtraBold',
  barlow: 'Barlow_500Medium',
  barlowSemi: 'Barlow_600SemiBold',
  barlowBold: 'Barlow_700Bold',
  fig: 'Figtree_400Regular',
  figSemi: 'Figtree_600SemiBold',
  figBold: 'Figtree_800ExtraBold',
  serif: 'Fraunces_700Bold',
  serifItalic: 'Fraunces_500Medium_Italic',
  dm: 'DMSans_400Regular',
  dmBold: 'DMSans_700Bold',
  pub: 'PublicSans_400Regular',
  pubSemi: 'PublicSans_600SemiBold',
  pubBold: 'PublicSans_800ExtraBold',
};

/** What the screen asks of the app: send a message to this teammate (the chat then shows the reply). */
interface Actions {
  send: (text: string) => void;
}

export function RoleScreen({
  bot,
  kind,
  busy,
  refreshKey,
  onBack,
  onSend,
}: {
  bot: Bot;
  kind: RoleKind;
  /** The teammate is replying right now. */
  busy: boolean;
  /** Changes whenever the chat changes, so the board is read again. */
  refreshKey: string;
  onBack: () => void;
  onSend: (text: string) => void;
}) {
  useFeedbackScreen(`Role screen: ${kind}`);
  const insets = useSafeAreaInsets();
  const [fontsLoaded, fontError] = useFonts({
    BarlowCondensed_800ExtraBold,
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
    DMSans_400Regular,
    DMSans_700Bold,
    Figtree_400Regular,
    Figtree_600SemiBold,
    Figtree_800ExtraBold,
    Fraunces_500Medium_Italic,
    Fraunces_700Bold,
    IBMPlexMono_400Regular,
    IBMPlexMono_600SemiBold,
    PublicSans_400Regular,
    PublicSans_600SemiBold,
    PublicSans_800ExtraBold,
    SpaceGrotesk_700Bold,
  });
  /** undefined while loading; null when the teammate has no board yet. */
  const [board, setBoard] = useState<Board | null | undefined>(undefined);
  const [sample, setSample] = useState(false);
  const path = boardPath(bot.name);

  useEffect(() => {
    let live = true;
    db.readFile(path)
      .then((file) => live && setBoard(file ? parseBoard(kind, file.content) : null))
      .catch(() => live && setBoard(null));
    return () => {
      live = false;
    };
  }, [path, kind, refreshKey]);

  const shown: Board | null = board ?? (sample ? SAMPLE_BOARDS[kind] : null);
  const actions: Actions = { send: onSend };
  const theme = THEMES[kind];
  const ready = fontsLoaded || fontError;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {!ready || board === undefined ? null : (
          <>
            {sample && !board && (
              <Pressable onPress={() => setSample(false)} style={[styles.sampleBar, { paddingTop: insets.top + 4 }]} accessibilityRole="button">
                <Text style={styles.sampleText}>EXAMPLE · not real work · tap to hide</Text>
              </Pressable>
            )}
            {kind === 'developer' && <DevScreen bot={bot} board={shown as DevBoardOf | null} busy={busy} top={sample && !board ? 0 : insets.top} bottom={insets.bottom} onBack={onBack} actions={actions} onSample={() => setSample(true)} />}
            {kind === 'pm' && <PmScreen bot={bot} board={shown as PmBoardOf | null} busy={busy} top={sample && !board ? 0 : insets.top} bottom={insets.bottom} onBack={onBack} actions={actions} onSample={() => setSample(true)} />}
            {kind === 'designer' && <DesignScreen bot={bot} board={shown as DesignBoardOf | null} busy={busy} top={sample && !board ? 0 : insets.top} bottom={insets.bottom} onBack={onBack} actions={actions} onSample={() => setSample(true)} />}
            {kind === 'verifier' && <VerifierScreen bot={bot} board={shown as VerifierBoardOf | null} busy={busy} top={sample && !board ? 0 : insets.top} bottom={insets.bottom} onBack={onBack} actions={actions} onSample={() => setSample(true)} />}
            {kind === 'ops' && <OpsScreen bot={bot} board={shown as OpsBoardOf | null} busy={busy} top={sample && !board ? 0 : insets.top} bottom={insets.bottom} onBack={onBack} actions={actions} onSample={() => setSample(true)} />}
          </>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

type DevBoardOf = Extract<Board, { kind: 'developer' }>;
type PmBoardOf = Extract<Board, { kind: 'pm' }>;
type DesignBoardOf = Extract<Board, { kind: 'designer' }>;
type VerifierBoardOf = Extract<Board, { kind: 'verifier' }>;
type OpsBoardOf = Extract<Board, { kind: 'ops' }>;

interface ScreenProps<B> {
  bot: Bot;
  board: B | null;
  busy: boolean;
  top: number;
  bottom: number;
  onBack: () => void;
  actions: Actions;
  onSample: () => void;
}

const THEMES: Record<RoleKind, { bg: string; dark: boolean }> = {
  developer: { bg: '#0b0f0c', dark: true },
  pm: { bg: '#f6f7fb', dark: false },
  designer: { bg: '#f4efe6', dark: false },
  verifier: { bg: '#f4f1e8', dark: false },
  ops: { bg: '#ffffff', dark: false },
};

function possessive(name: string): string {
  return name.endsWith('s') ? `${name}'` : `${name}'s`;
}

function Back({ color, onPress }: { color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Back to the chat" hitSlop={6} style={styles.back}>
      <BackIcon color={color} size={22} />
    </Pressable>
  );
}

/** A button in a role's own style. */
function Btn({ label, onPress, style, text, flex = 1 }: { label: string; onPress: () => void; style: object; text: object; flex?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.btn, { flex, opacity: pressed ? 0.75 : 1 }, style]}>
      <Text style={[styles.btnText, text]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A one-line message box in a role's own style. */
function Composer({
  placeholder,
  box,
  text,
  placeholderColor,
  sendColor,
  onSend,
  inputRef,
  extra,
}: {
  placeholder: string;
  box: object;
  text: object;
  placeholderColor: string;
  sendColor: string;
  onSend: (text: string) => void;
  inputRef?: React.RefObject<ComponentRef<typeof TextInput> | null>;
  extra?: (draft: string, clear: () => void) => ReactNode;
}) {
  const [draft, setDraft] = useState('');
  const submit = () => {
    const value = draft.trim();
    if (!value) return;
    setDraft('');
    onSend(value);
  };
  return (
    <View style={styles.composer}>
      <TextInput
        ref={inputRef}
        value={draft}
        onChangeText={setDraft}
        placeholder={placeholder}
        placeholderTextColor={placeholderColor}
        style={[styles.input, box, text]}
        returnKeyType="send"
        onSubmitEditing={submit}
        accessibilityLabel={placeholder}
      />
      {extra ? (
        extra(draft, () => setDraft(''))
      ) : (
        <Pressable onPress={submit} accessibilityRole="button" accessibilityLabel="Send" style={[styles.sendBtn, box]}>
          <SendIcon color={sendColor} size={18} />
        </Pressable>
      )}
    </View>
  );
}

// ---------- Developer: build console ----------

const DEV = { bg: '#0b0f0c', ink: '#d7e4da', muted: '#8aa392', card: '#111a14', line: '#1d3a26', green: '#00e676', yellow: '#ffc400', code: '#050806' };

function DevScreen({ bot, board, busy, top, bottom, onBack, actions, onSample }: ScreenProps<DevBoardOf>) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const b: DevBoard | undefined = board?.data;
  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.row, { paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: 10, gap: 10 }]}>
        <Back color={DEV.ink} onPress={onBack} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.grotesk, fontSize: 18, color: '#ffffff' }} numberOfLines={1}>
            {bot.name.toUpperCase()} / BUILD
          </Text>
          <Text style={{ fontFamily: F.mono, fontSize: 11, color: DEV.muted }}>developer console{b?.run ? ` · run ${b.run}` : ''}</Text>
        </View>
        <View style={[styles.row, { gap: 6 }]}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: busy ? DEV.yellow : DEV.green, shadowColor: busy ? DEV.yellow : DEV.green, shadowOpacity: 1, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } }} />
          <Text style={{ fontFamily: F.monoBold, fontSize: 11, color: busy ? DEV.yellow : DEV.green }}>{busy ? 'WORKING' : 'ONLINE'}</Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12, gap: 12 }}>
        {!b ? (
          <Empty
            title={`$ ${bot.name.toLowerCase()} status\n> no build yet`}
            body={`${bot.name} hasn't started a build. Ask for one in the chat, or see what the console looks like with work on it.`}
            titleStyle={{ fontFamily: F.mono, fontSize: 15, color: DEV.green, lineHeight: 22 }}
            bodyStyle={{ fontFamily: F.mono, fontSize: 12, color: DEV.muted, lineHeight: 18 }}
            card={{ backgroundColor: DEV.card, borderColor: DEV.line, borderWidth: 1, borderRadius: 12 }}
            link={{ fontFamily: F.monoBold, fontSize: 12, color: DEV.green }}
            onSample={onSample}
          />
        ) : (
          <>
            {b.stats.length > 0 && (
              <View style={[styles.row, { gap: 8 }]}>
                {b.stats.map((s, i) => (
                  <View key={i} style={{ flex: 1, backgroundColor: DEV.card, borderWidth: 1, borderColor: DEV.line, borderRadius: 10, padding: 10 }}>
                    <Text style={{ fontFamily: F.mono, fontSize: 10, color: DEV.muted, letterSpacing: 0.8 }}>{s.label}</Text>
                    <Text style={{ fontFamily: F.grotesk, fontSize: 22, color: DEV_TONE[s.tone] }} numberOfLines={1} adjustsFontSizeToFit>
                      {s.value}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            {b.pipeline.length > 0 && (
              <View style={{ backgroundColor: DEV.card, borderWidth: 1, borderColor: DEV.line, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14 }}>
                <Text style={{ fontFamily: F.mono, fontSize: 10, color: DEV.muted, letterSpacing: 0.8, marginBottom: 8 }}>PIPELINE</Text>
                {b.pipeline.map((s, i) => {
                  const st = DEV_STATE[s.state];
                  const last = i === b.pipeline.length - 1;
                  return (
                    <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ width: 14, alignItems: 'center' }}>
                        <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: st.color, backgroundColor: st.filled ? st.color : 'transparent', marginTop: 3 }} />
                        {!last && <View style={{ flex: 1, width: 2, minHeight: 14, backgroundColor: DEV.line }} />}
                      </View>
                      <View style={{ flex: 1, paddingBottom: last ? 0 : 10 }}>
                        <Text style={{ fontFamily: F.mono, fontSize: 13, color: '#ffffff' }}>{s.step}</Text>
                        {!!s.detail && <Text style={{ fontFamily: F.mono, fontSize: 11, color: DEV.muted }}>{s.detail}</Text>}
                      </View>
                      <Text style={{ fontFamily: F.monoBold, fontSize: 11, color: st.color }}>{st.tag}</Text>
                    </View>
                  );
                })}
              </View>
            )}
            {b.diff && (
              <View style={{ backgroundColor: DEV.code, borderWidth: 1, borderColor: DEV.line, borderRadius: 12, overflow: 'hidden' }}>
                <View style={[styles.row, { justifyContent: 'space-between', paddingVertical: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: DEV.line }]}>
                  <Text style={{ fontFamily: F.mono, fontSize: 11, color: DEV.muted }} numberOfLines={1}>
                    {b.diff.file}
                  </Text>
                  <Text style={{ fontFamily: F.mono, fontSize: 11 }}>
                    <Text style={{ color: DEV.green }}>+{b.diff.added}</Text> <Text style={{ color: '#ff6b6b' }}>−{b.diff.removed}</Text>
                  </Text>
                </View>
                <ScrollView horizontal contentContainerStyle={{ paddingVertical: 8, flexDirection: 'column', minWidth: '100%' }}>
                  {b.diff.lines.map((line, i) => {
                    const add = line.startsWith('+');
                    const del = line.startsWith('-');
                    return (
                      <Text
                        key={i}
                        style={{
                          fontFamily: F.mono,
                          fontSize: 12,
                          lineHeight: 20,
                          paddingHorizontal: 12,
                          color: add ? '#a6ffcf' : del ? '#ffb3b3' : DEV.ink,
                          backgroundColor: add ? 'rgba(0,230,118,0.10)' : del ? 'rgba(255,107,107,0.10)' : 'transparent',
                        }}
                      >
                        {line}
                      </Text>
                    );
                  })}
                </ScrollView>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(bottom, 12), gap: 8, borderTopWidth: 1, borderTopColor: DEV.line }}>
        <View style={[styles.row, { gap: 8 }]}>
          {b?.previewUrl && (
            <Btn
              label="Open preview"
              onPress={() => void Linking.openURL(b.previewUrl!)}
              style={{ minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: '#2f5a3c' }}
              text={{ fontFamily: F.monoBold, fontSize: 13, color: DEV.ink }}
            />
          )}
          <Btn
            label={b ? 'Request change' : 'Start a build'}
            onPress={() => (b ? input.current?.focus() : actions.send('Start on the next item in the spec and keep your build console up to date as you go.'))}
            style={{ minHeight: 46, borderRadius: 10, backgroundColor: DEV.green }}
            text={{ fontFamily: F.monoBold, fontSize: 13, color: '#04140a' }}
          />
        </View>
        <Composer
          inputRef={input}
          placeholder={`Message ${bot.name}…`}
          box={{ borderRadius: 10, backgroundColor: DEV.card, borderWidth: 1, borderColor: DEV.line }}
          text={{ fontFamily: F.mono, fontSize: 13, color: DEV.ink }}
          placeholderColor={DEV.muted}
          sendColor={DEV.green}
          onSend={actions.send}
        />
      </View>
    </View>
  );
}

// ---------- PM: status board ----------

const PM = { bg: '#f6f7fb', ink: '#323338', muted: '#676879', line: '#e6e9ef', blue: '#0073ea' };
const OWNER_COLORS = ['#00a9a5', '#579bfc', '#ff158a', '#fdab3d', '#a25ddc'];

function PmScreen({ bot, board, top, bottom, onBack, actions, onSample }: ScreenProps<PmBoardOf>) {
  const b: PmBoard | undefined = board?.data;
  const items = b ? b.groups.flatMap((g) => g.items) : [];
  const owners = [...new Set(items.map((i) => i.owner).filter(Boolean))].slice(0, 3);
  const progress = b ? pmProgress(b) : [];
  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: '#ffffff', paddingTop: top + 8 }}>
        <View style={[styles.row, { paddingHorizontal: 16, paddingBottom: 12, gap: 10, borderBottomWidth: 1, borderBottomColor: PM.line }]}>
          <Back color={PM.ink} onPress={onBack} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: F.figBold, fontSize: 20, color: PM.ink }} numberOfLines={1}>
              {b?.project || `${possessive(bot.name)} board`}
            </Text>
            <Text style={{ fontFamily: F.fig, fontSize: 12, color: PM.muted }}>
              Run by {bot.name} (PM){b ? ` · ${items.length} items` : ''}
            </Text>
          </View>
          <View style={styles.row}>
            {owners.map((o, i) => (
              <View key={o} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: OWNER_COLORS[i % OWNER_COLORS.length], borderWidth: 2, borderColor: '#ffffff', marginLeft: i ? -8 : 0, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.figBold, fontSize: 12, color: '#ffffff' }}>{o[0]?.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: PM.line, flexDirection: 'row' }}>
          <Text style={{ fontFamily: F.figSemi, fontSize: 14, color: PM.ink, paddingVertical: 10, borderBottomWidth: 3, borderBottomColor: PM.blue }}>Main table</Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 14, gap: 16 }}>
        {!b ? (
          <Empty
            title="No items yet"
            body={`${bot.name} hasn't set up the board. Ask for a plan in the chat, or see what a board looks like with work on it.`}
            titleStyle={{ fontFamily: F.figBold, fontSize: 18, color: PM.ink }}
            bodyStyle={{ fontFamily: F.fig, fontSize: 14, color: PM.muted, lineHeight: 20 }}
            card={{ backgroundColor: '#ffffff', borderRadius: 8, borderLeftWidth: 6, borderLeftColor: PM.blue }}
            link={{ fontFamily: F.figSemi, fontSize: 14, color: PM.blue }}
            onSample={onSample}
          />
        ) : (
          <>
            {b.groups.map((g, gi) => {
              const color = PM_GROUP_COLORS[gi % PM_GROUP_COLORS.length];
              return (
                <View key={gi}>
                  <Text style={{ fontFamily: F.figBold, fontSize: 15, color, marginHorizontal: 4, marginBottom: 6 }}>{g.name}</Text>
                  <View style={{ backgroundColor: '#ffffff', borderRadius: 8, overflow: 'hidden', borderLeftWidth: 6, borderLeftColor: color }}>
                    {g.items.map((it, ii) => {
                      const st = PM_STATUS[it.status];
                      return (
                        <View key={ii} style={{ flexDirection: 'row', minHeight: 48, borderBottomWidth: ii === g.items.length - 1 ? 0 : 1, borderBottomColor: PM.line }}>
                          <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 10, justifyContent: 'center' }}>
                            <Text style={{ fontFamily: F.figSemi, fontSize: 14, color: PM.ink }}>{it.title}</Text>
                            <Text style={{ fontFamily: F.fig, fontSize: 12, color: PM.muted }}>{[it.owner, it.due].filter(Boolean).join(' · ')}</Text>
                          </View>
                          <View style={{ width: 112, backgroundColor: st.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                            <Text style={{ fontFamily: F.figBold, fontSize: 13, color: st.fg, textAlign: 'center' }}>{st.label}</Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}
            {items.length > 0 && (
              <View style={{ backgroundColor: '#ffffff', borderRadius: 8, padding: 12, gap: 8 }}>
                <Text style={{ fontFamily: F.figBold, fontSize: 13, color: PM.ink }}>Progress</Text>
                <View style={{ flexDirection: 'row', height: 18, borderRadius: 4, overflow: 'hidden' }}>
                  {progress.map((p) => (
                    <View key={p.status} style={{ flex: p.count, backgroundColor: PM_STATUS[p.status].bg }} />
                  ))}
                </View>
                <Text style={{ fontFamily: F.fig, fontSize: 12, color: PM.muted }}>
                  {progress.map((p) => `${p.count} ${PM_STATUS[p.status].label.toLowerCase()}`).join(' · ')}
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <View style={{ backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: PM.line, paddingHorizontal: 12, paddingTop: 10, paddingBottom: Math.max(bottom, 12) }}>
        <Composer
          placeholder={`Ask ${bot.name} or add an item…`}
          box={{ borderRadius: 8, borderWidth: 1, borderColor: '#c3c6d4', backgroundColor: '#ffffff' }}
          text={{ fontFamily: F.fig, fontSize: 14, color: PM.ink }}
          placeholderColor={PM.muted}
          sendColor={PM.blue}
          onSend={actions.send}
          extra={(draft, clear) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const value = draft.trim();
                clear();
                actions.send(value ? `Add this to the board: ${value}` : 'Add a new item to the board. Ask me what it should be.');
              }}
              style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 8, backgroundColor: PM.blue, justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: F.figBold, fontSize: 14, color: '#ffffff' }}>+ New</Text>
            </Pressable>
          )}
        />
      </View>
    </View>
  );
}

// ---------- Designer: studio moodboard ----------

const DES = { bg: '#f4efe6', ink: '#2b2320', muted: '#7a6a60', card: '#fffaf2', line: '#e4d9c8', rust: '#b2472a' };

function DesignScreen({ bot, board, top, bottom, onBack, actions, onSample }: ScreenProps<DesignBoardOf>) {
  const b: DesignBoard | undefined = board?.data;
  const recommended = b ? Math.max(0, b.options.findIndex((o) => o.name === b.pick)) : 0;
  const [picked, setPicked] = useState<number | null>(null);
  const index = b && b.options.length ? Math.min(picked ?? recommended, b.options.length - 1) : -1;
  const chosen = index >= 0 ? b!.options[index] : undefined;
  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.row, { paddingTop: top + 8, paddingHorizontal: 18, paddingBottom: 8, gap: 10 }]}>
        <Back color={DES.ink} onPress={onBack} />
        <Text style={{ flex: 1, fontFamily: F.dm, fontSize: 12, letterSpacing: 1.4, color: DES.muted }}>{possessive(bot.name).toUpperCase()} STUDIO</Text>
        {b && b.options.length > 1 && (
          <Text style={{ fontFamily: F.dmBold, fontSize: 12, color: DES.rust, borderWidth: 1, borderColor: DES.rust, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 }}>Pick one</Text>
        )}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 14, gap: 14 }}>
        <Text style={{ fontFamily: F.serif, fontSize: 32, lineHeight: 34, color: DES.ink }}>{b?.title || 'A blank wall, for now'}</Text>
        {!b || b.options.length === 0 ? (
          <Empty
            title="Nothing pinned up yet"
            body={`${bot.name} hasn't shared any directions. Ask for a few moods in the chat, or see what the studio looks like with work on it.`}
            titleStyle={{ fontFamily: F.serifItalic, fontSize: 20, color: DES.rust }}
            bodyStyle={{ fontFamily: F.dm, fontSize: 14, color: DES.muted, lineHeight: 20 }}
            card={{ backgroundColor: DES.card, borderRadius: 16 }}
            link={{ fontFamily: F.dmBold, fontSize: 14, color: DES.rust }}
            onSample={onSample}
          />
        ) : (
          <>
            <View style={[styles.row, { gap: 10, alignItems: 'flex-start' }]}>
              {b.options.map((o, i) => {
                const [accent, soft, bg, ink] = o.colors;
                const on = i === index;
                return (
                  <Pressable key={i} onPress={() => setPicked(i)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, gap: 6 }}>
                    <View style={{ borderRadius: 17, borderWidth: 2, borderColor: on ? DES.rust : 'transparent', padding: 2 }}>
                      <View style={{ height: 180, borderRadius: 13, backgroundColor: bg, paddingVertical: 12, paddingHorizontal: 8, gap: 5 }}>
                        <Text style={{ fontFamily: F.serif, fontSize: 13, color: ink }}>Today</Text>
                        <View style={{ alignSelf: 'center', width: 50, height: 50, borderRadius: 25, borderWidth: 6, borderColor: soft, borderTopColor: accent, borderRightColor: accent, marginVertical: 6 }} />
                        {[0, 1, 2].map((k) => (
                          <View key={k} style={{ height: 14, borderRadius: 4, backgroundColor: soft }} />
                        ))}
                      </View>
                    </View>
                    <Text style={{ fontFamily: F.dmBold, fontSize: 13, color: DES.ink }}>{o.name}</Text>
                    {!!o.note && <Text style={{ fontFamily: F.dm, fontSize: 11, lineHeight: 14, color: DES.muted }}>{o.note}</Text>}
                  </Pressable>
                );
              })}
            </View>
            {chosen && (
              <View style={{ backgroundColor: DES.card, borderRadius: 16, padding: 14, gap: 10 }}>
                <Text style={{ fontFamily: F.dm, fontSize: 11, letterSpacing: 1.3, color: DES.muted }}>PALETTE · {chosen.name.toUpperCase()}</Text>
                <View style={[styles.row, { gap: 6 }]}>
                  {chosen.colors.map((c, i) => (
                    <View key={i} style={{ flex: 1, gap: 4 }}>
                      <View style={{ height: 44, borderRadius: 10, backgroundColor: c, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)' }} />
                      <Text style={{ fontFamily: F.dm, fontSize: 10, color: DES.muted }}>{c}</Text>
                    </View>
                  ))}
                </View>
                {b.fonts && (
                  <View style={[styles.row, { gap: 12, borderTopWidth: 1, borderTopColor: '#eadfcf', paddingTop: 10 }]}>
                    <Text style={{ fontFamily: F.serif, fontSize: 34, color: DES.ink }}>Aa</Text>
                    <Text style={{ flex: 1, fontFamily: F.dm, fontSize: 12, lineHeight: 17, color: '#5a4a40' }}>
                      {b.fonts.title} for titles{'\n'}
                      {b.fonts.body} for body
                    </Text>
                  </View>
                )}
              </View>
            )}
            {!!b.note && (
              <View style={{ backgroundColor: DES.card, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 }}>
                <Text style={{ fontFamily: F.dm, fontSize: 13, lineHeight: 19, color: DES.ink }}>
                  <Text style={{ fontFamily: F.serifItalic, color: DES.rust }}>{bot.name}: </Text>
                  {b.note}
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
      <View style={[styles.row, { gap: 8, paddingHorizontal: 18, paddingTop: 10, paddingBottom: Math.max(bottom, 12), borderTopWidth: 1, borderTopColor: DES.line }]}>
        <Btn
          label={chosen ? 'New direction' : 'Ask for moods'}
          onPress={() => actions.send(chosen ? `None of these yet. Give me a new direction for ${b?.title || 'this'}.` : 'Show me three visual directions for the app, each with a palette, and pin them up in your studio.')}
          style={{ minHeight: 48, borderRadius: 999, borderWidth: 1.5, borderColor: DES.ink }}
          text={{ fontFamily: F.dmBold, fontSize: 14, color: DES.ink }}
        />
        {chosen && (
          <Btn
            label={`Use ${chosen.name}`}
            flex={1.2}
            onPress={() => actions.send(`Let's go with ${chosen.name}.`)}
            style={{ minHeight: 48, borderRadius: 999, backgroundColor: DES.ink }}
            text={{ fontFamily: F.dmBold, fontSize: 14, color: DES.bg }}
          />
        )}
      </View>
    </View>
  );
}

// ---------- Verifier: safety inspector ----------

const VER = { bg: '#f4f1e8', ink: '#111111', yellow: '#ffd60a', red: '#b3001b', green: '#1a7f37', grey: '#77736a' };

function Hazard() {
  return (
    <View style={{ height: 12, overflow: 'hidden', flexDirection: 'row', backgroundColor: VER.yellow }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: 40 }, (_, i) => (
        <View key={i} style={{ width: 10, marginRight: 10, height: 24, marginTop: -6, backgroundColor: VER.ink, transform: [{ skewX: '-45deg' }] }} />
      ))}
    </View>
  );
}

function VerifierScreen({ bot, board, top, bottom, onBack, actions, onSample }: ScreenProps<VerifierBoardOf>) {
  const b: VerifierBoard | undefined = board?.data;
  const failed = b?.checks.filter((c) => c.result === 'fail') ?? [];
  const others = b?.checks.filter((c) => c.result !== 'fail') ?? [];
  const build = b?.build ? `build ${b.build}` : 'this build';
  const verdict = !b ? 'NO VERDICT\nYET' : b.verdict === 'fail' ? 'NOT READY\nTO SHIP' : b.verdict === 'pass' ? 'READY\nTO SHIP' : 'TESTING\nIN PROGRESS';
  const summary = b ? b.summary || (failed.length ? `${failed.length} check${failed.length === 1 ? '' : 's'} failed.` : '') : 'Nothing has been inspected.';
  const sendBack = b?.sendBackTo || 'the developer';
  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: VER.yellow, paddingTop: top + 6, paddingHorizontal: 16, paddingBottom: 16, gap: 6 }}>
        <View style={[styles.row, { gap: 8 }]}>
          <Back color={VER.ink} onPress={onBack} />
          <Text style={{ flex: 1, fontFamily: F.barlowBold, fontSize: 14, color: VER.ink }} numberOfLines={1}>
            {bot.name.toUpperCase()} · VERIFIER
          </Text>
          {!!b?.build && <Text style={{ fontFamily: F.barlowBold, fontSize: 12, backgroundColor: VER.ink, color: VER.yellow, paddingVertical: 4, paddingHorizontal: 8 }}>BUILD {b.build.toUpperCase()}</Text>}
        </View>
        <Text style={{ fontFamily: F.cond, fontSize: 46, lineHeight: 44, color: b?.verdict === 'pass' ? VER.green : VER.ink }}>{verdict}</Text>
        {!!summary && <Text style={{ fontFamily: F.barlowSemi, fontSize: 14, color: VER.ink }}>{summary}</Text>}
      </View>
      <Hazard />

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 14, gap: 10 }}>
        {!b ? (
          <Empty
            title="NO INSPECTION ON FILE"
            body={`${bot.name} hasn't checked a build yet. Hand one over in the chat, or see what an inspection looks like.`}
            titleStyle={{ fontFamily: F.cond, fontSize: 22, color: VER.ink }}
            bodyStyle={{ fontFamily: F.barlow, fontSize: 14, color: VER.ink, lineHeight: 20 }}
            card={{ backgroundColor: '#ffffff', borderWidth: 3, borderColor: VER.ink }}
            link={{ fontFamily: F.barlowBold, fontSize: 14, color: VER.ink, textDecorationLine: 'underline' }}
            onSample={onSample}
          />
        ) : (
          <>
            {b.checks.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {b.checks.map((c, i) => (
                  <View key={i} style={{ width: '18.6%', height: 54, backgroundColor: c.result === 'fail' ? VER.red : c.result === 'pass' ? VER.green : VER.grey, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.cond, fontSize: 22, lineHeight: 24, color: '#ffffff' }}>{i + 1}</Text>
                    <Text style={{ fontFamily: F.cond, fontSize: 11, color: '#ffffff' }}>{c.result === 'pending' ? 'WAIT' : c.result.toUpperCase()}</Text>
                  </View>
                ))}
              </View>
            )}
            {failed.map((c) => (
              <View key={c.name} style={{ backgroundColor: '#ffffff', borderWidth: 3, borderColor: VER.ink, paddingVertical: 12, paddingHorizontal: 14, gap: 6 }}>
                <Text style={{ fontFamily: F.cond, fontSize: 20, color: VER.red }}>CHECK {b.checks.indexOf(c) + 1} · FAILED</Text>
                <Text style={{ fontFamily: F.barlowSemi, fontSize: 15, color: VER.ink }}>{c.name}</Text>
                {!!c.found && (
                  <Text style={{ fontFamily: F.barlow, fontSize: 13, lineHeight: 19, color: VER.ink }}>
                    <Text style={{ fontFamily: F.barlowBold }}>Found: </Text>
                    {c.found}
                  </Text>
                )}
                {!!c.repro && (
                  <Text style={{ fontFamily: F.barlow, fontSize: 13, lineHeight: 19, color: VER.ink }}>
                    <Text style={{ fontFamily: F.barlowBold }}>Repro: </Text>
                    {c.repro}
                  </Text>
                )}
                {!!c.evidence?.length && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    {c.evidence.map((e) => (
                      <Text key={e} style={{ fontFamily: F.barlowBold, fontSize: 12, borderWidth: 2, borderColor: VER.ink, paddingVertical: 3, paddingHorizontal: 8, color: VER.ink }}>
                        {e.toUpperCase()}
                      </Text>
                    ))}
                  </View>
                )}
              </View>
            ))}
            {others.map((c) => (
              <View key={c.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#ffffff', paddingVertical: 10, paddingHorizontal: 12, borderLeftWidth: 6, borderLeftColor: c.result === 'pass' ? VER.green : VER.grey }}>
                <Text style={{ fontFamily: F.cond, fontSize: 16, width: 44, color: c.result === 'pass' ? VER.green : VER.grey }}>{c.result === 'pass' ? 'PASS' : 'WAIT'}</Text>
                <Text style={{ flex: 1, fontFamily: F.barlow, fontSize: 14, color: VER.ink }}>{c.name}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      <View style={[styles.row, { gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(bottom, 12), backgroundColor: VER.ink }]}>
        {!b ? (
          <Btn
            label="ASK FOR AN INSPECTION"
            onPress={() => actions.send('Inspect the latest build against the acceptance criteria and post your verdict.')}
            style={{ minHeight: 50, backgroundColor: VER.yellow }}
            text={{ fontFamily: F.barlowBold, fontSize: 15, color: VER.ink }}
          />
        ) : b.verdict === 'fail' ? (
          <>
            <Btn
              label="OVERRIDE"
              onPress={() =>
                confirm('Ship with a failed check?', `${bot.name} found ${failed.length || 'a'} failed check${failed.length === 1 ? '' : 's'} on ${build}. Overriding tells ${bot.name} you accept the risk.`, 'Override', () =>
                  actions.send(`I'm overriding the failed check${failed.length === 1 ? '' : 's'} on ${build}. I accept the risk; mark it cleared to ship.`),
                )
              }
              style={{ minHeight: 50, borderWidth: 2, borderColor: VER.yellow }}
              text={{ fontFamily: F.barlowBold, fontSize: 14, color: VER.yellow }}
            />
            <Btn
              label={`SEND BACK TO ${sendBack.toUpperCase()}`}
              flex={1.4}
              onPress={() => actions.send(`Send ${build} back to ${sendBack} with the failed checks and repro steps, and write them up in a file they can work from.`)}
              style={{ minHeight: 50, backgroundColor: VER.yellow }}
              text={{ fontFamily: F.barlowBold, fontSize: 15, color: VER.ink }}
            />
          </>
        ) : (
          <>
            <Btn
              label="RUN AGAIN"
              onPress={() => actions.send(`Run every check on ${build} again and update the verdict.`)}
              style={{ minHeight: 50, borderWidth: 2, borderColor: VER.yellow }}
              text={{ fontFamily: F.barlowBold, fontSize: 14, color: VER.yellow }}
            />
            <Btn
              label={b.verdict === 'pass' ? 'CLEAR TO SHIP' : 'WHERE ARE WE?'}
              flex={1.4}
              onPress={() => actions.send(b.verdict === 'pass' ? `Good. Mark ${build} as cleared to ship.` : `Where are you on ${build}? What's left to check?`)}
              style={{ minHeight: 50, backgroundColor: VER.yellow }}
              text={{ fontFamily: F.barlowBold, fontSize: 15, color: VER.ink }}
            />
          </>
        )}
      </View>
    </View>
  );
}

// ---------- Ops: status page ----------

const OPS = { ink: '#1b1f23', muted: '#5c6670', line: '#e6e8eb' };

function OpsScreen({ bot, board, top, bottom, onBack, actions, onSample }: ScreenProps<OpsBoardOf>) {
  const b: OpsBoard | undefined = board?.data;
  const overall = b ? OPS_OVERALL[b.overall] : null;
  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.row, { paddingTop: top + 8, paddingHorizontal: 16, paddingBottom: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: OPS.line }]}>
        <Back color={OPS.ink} onPress={onBack} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.pubBold, fontSize: 16, color: OPS.ink }} numberOfLines={1}>
            {b?.app ? `${b.app} status` : 'Status'}
          </Text>
          <Text style={{ fontFamily: F.pub, fontSize: 12, color: OPS.muted }}>{bot.name} · Release/Ops</Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 14, gap: 14 }}>
        {!b || !overall ? (
          <Empty
            title="No status yet"
            body={`${bot.name} isn't watching a release yet. Ask for a status check in the chat, or see what the status page looks like.`}
            titleStyle={{ fontFamily: F.pubBold, fontSize: 17, color: OPS.ink }}
            bodyStyle={{ fontFamily: F.pub, fontSize: 14, color: OPS.muted, lineHeight: 20 }}
            card={{ borderWidth: 1, borderColor: OPS.line, borderRadius: 10 }}
            link={{ fontFamily: F.pubSemi, fontSize: 14, color: '#0a6b3d' }}
            onSample={onSample}
          />
        ) : (
          <>
            <View style={[styles.row, { backgroundColor: overall.bg, borderWidth: 1, borderColor: overall.border, borderRadius: 10, padding: 14, gap: 12 }]}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: overall.dot, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.pubBold, fontSize: 15, color: '#ffffff' }}>{b.overall === 'normal' ? '✓' : '!'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.pubBold, fontSize: 17, color: overall.ink }}>{overall.title}</Text>
                {!!b.summary && <Text style={{ fontFamily: F.pub, fontSize: 12, color: overall.sub }}>{b.summary}</Text>}
              </View>
            </View>
            {b.stats.length > 0 && (
              <View style={[styles.row, { gap: 8 }]}>
                {b.stats.map((s, i) => (
                  <View key={i} style={{ flex: 1, borderWidth: 1, borderColor: OPS.line, borderRadius: 10, padding: 10 }}>
                    <Text style={{ fontFamily: F.pubBold, fontSize: 20, color: OPS.ink }} numberOfLines={1} adjustsFontSizeToFit>
                      {s.value}
                    </Text>
                    <Text style={{ fontFamily: F.pub, fontSize: 11, color: OPS.muted }}>{s.label}</Text>
                  </View>
                ))}
              </View>
            )}
            {b.systems.map((sys, i) => {
              const st = OPS_STATE[sys.state];
              return (
                <View key={i} style={{ gap: 6 }}>
                  <View style={[styles.row, { justifyContent: 'space-between' }]}>
                    <Text style={{ fontFamily: F.pubSemi, fontSize: 13, color: OPS.ink }}>{sys.name}</Text>
                    <Text style={{ fontFamily: F.pubSemi, fontSize: 13, color: st.color }}>{st.label}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 2, height: 26 }}>
                    {sys.days.split('').map((d, k) => (
                      <View key={k} style={{ flex: 1, borderRadius: 2, backgroundColor: OPS_DAY[d] ?? OPS_DAY['-'] }} />
                    ))}
                  </View>
                  <View style={[styles.row, { justifyContent: 'space-between' }]}>
                    <Text style={{ fontFamily: F.pub, fontSize: 11, color: OPS.muted }}>30 days ago</Text>
                    <Text style={{ fontFamily: F.pub, fontSize: 11, color: OPS.muted }}>{sys.note}</Text>
                    <Text style={{ fontFamily: F.pub, fontSize: 11, color: OPS.muted }}>Today</Text>
                  </View>
                </View>
              );
            })}
            {b.incidents.length > 0 && (
              <View style={{ borderTopWidth: 1, borderTopColor: OPS.line, paddingTop: 12, gap: 8 }}>
                <Text style={{ fontFamily: F.pubBold, fontSize: 14, color: OPS.ink }}>Past incidents</Text>
                {b.incidents.map((inc, i) => (
                  <Text key={i} style={{ fontFamily: F.pub, fontSize: 13, lineHeight: 19, color: OPS.ink }}>
                    <Text style={{ fontFamily: F.pubBold, color: /resolved/i.test(inc.status) ? '#b42318' : '#8a5a00' }}>
                      {[inc.date, inc.status].filter(Boolean).join(' · ')}
                    </Text>
                    {'\n'}
                    {inc.text}
                  </Text>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <View style={[styles.row, { gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(bottom, 12), borderTopWidth: 1, borderTopColor: OPS.line }]}>
        {!b ? (
          <Btn
            label="Run a status check"
            onPress={() => actions.send('Check how the app is doing and put the results on your status page.')}
            style={{ minHeight: 46, borderRadius: 8, backgroundColor: OPS.ink }}
            text={{ fontFamily: F.pubBold, fontSize: 13, color: '#ffffff' }}
          />
        ) : (
          <>
            <Btn
              label="Roll back"
              onPress={() => confirm('Roll back?', `${bot.name} will be asked to roll back to the last good build.`, 'Roll back', () => actions.send('Roll back to the last good build and tell me what changed.'))}
              style={{ minHeight: 46, borderRadius: 8, borderWidth: 1, borderColor: '#c9ced4' }}
              text={{ fontFamily: F.pubBold, fontSize: 13, color: OPS.ink }}
            />
            <Btn
              label="Approve App Store release"
              flex={1.5}
              onPress={() =>
                confirm('Approve the release?', `${bot.name} will be told you approve submitting the current build to the App Store.`, 'Approve', () =>
                  actions.send('Approved: submit the current build for App Store release, and keep the status page up to date.'),
                )
              }
              style={{ minHeight: 46, borderRadius: 8, backgroundColor: OPS.ink }}
              text={{ fontFamily: F.pubBold, fontSize: 13, color: '#ffffff' }}
            />
          </>
        )}
      </View>
    </View>
  );
}

// ---------- empty state ----------

function Empty({
  title,
  body,
  titleStyle,
  bodyStyle,
  card,
  link,
  onSample,
}: {
  title: string;
  body: string;
  titleStyle: object;
  bodyStyle: object;
  card: object;
  link: object;
  onSample: () => void;
}) {
  return (
    <View style={[{ padding: 16, gap: 8 }, card]}>
      <Text style={titleStyle}>{title}</Text>
      <Text style={bodyStyle}>{body}</Text>
      <Pressable onPress={onSample} accessibilityRole="button" hitSlop={6} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
        <Text style={link}>See an example →</Text>
      </Pressable>
    </View>
  );
}

/** The bar in a chat that opens the teammate's role screen. */
export function RoleBar({ bot, kind, onPress }: { bot: Bot; kind: RoleKind; onPress: () => void }) {
  const role = ROLES[kind];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.roleBar, { backgroundColor: role.color, opacity: pressed ? 0.85 : 1 }]}
    >
      <Text style={[styles.roleBarText, { color: role.ink }]} numberOfLines={1}>
        Open {possessive(bot.name)} {role.screen}
      </Text>
      <Text style={[styles.roleBarText, { color: role.ink }]}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 20 },
  row: { flexDirection: 'row', alignItems: 'center' },
  back: { width: 36, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
  btn: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  btnText: { textAlign: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minHeight: 44, paddingHorizontal: 12 },
  sendBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sampleBar: { backgroundColor: '#ff3b8a', paddingBottom: 4, alignItems: 'center' },
  sampleText: { color: '#ffffff', fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  roleBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  roleBarText: { fontFamily: 'Inter_700Bold', fontSize: 14 },
});
