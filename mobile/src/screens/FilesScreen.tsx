// The office's shared workspace: Markdown files that teammates write with
// their tools, and that the user can read, edit, add and delete. Mirrors the
// web app's src/components/FilesView.tsx.

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Bot } from '../../../shared/types';
import { normalizeFilePath, FILE_LIMITS, type FileEntry, type OfficeFile } from '../../../shared/tools';
import * as db from '../core/db';
import { useFeedbackScreen } from '../feedback';
import { Avatar } from '../ui/Face';
import { BackIcon, ChevronRight, FileIcon, PlusIcon, TrashIcon } from '../ui/Icons';
import { shouldFold, splitDoc } from '../../../shared/doc';
import { Markdown } from '../ui/Markdown';
import { Button, confirm, IconButton } from '../ui/controls';
import { colors, fonts, LINE, ui } from '../ui/theme';

function changedLabel(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function FilesScreen({ bots, request }: { bots: Bot[]; request?: { path: string; at: number } | null }) {
  useFeedbackScreen('Files');
  const insets = useSafeAreaInsets();
  const [files, setFiles] = useState<FileEntry[] | null>(null);
  const [query, setQuery] = useState('');
  /** The open file's path, '' for a new file, or null for the list. */
  const [openPath, setOpenPath] = useState<string | null>(null);
  const botsById = useMemo(() => new Map(bots.map((bot) => [bot.id, bot])), [bots]);

  const refresh = useCallback(() => {
    db.listFiles()
      .then(setFiles)
      .catch(() => setFiles([]));
  }, []);
  useEffect(refresh, [refresh]);
  // A chat asked to open a file.
  useEffect(() => {
    if (request) setOpenPath(request.path);
  }, [request]);

  if (openPath !== null) {
    return (
      <FilePane
        path={openPath || null}
        bots={botsById}
        onBack={() => {
          setOpenPath(null);
          refresh();
        }}
        onSaved={(path) => {
          setOpenPath(path);
          refresh();
        }}
      />
    );
  }

  const q = query.trim().toLowerCase();
  const shown = (files ?? []).filter((f) => f.path.toLowerCase().includes(q));

  return (
    <View style={[ui.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={[ui.h1, { flex: 1 }]}>Files</Text>
        <Button small label="New file" icon={<PlusIcon size={16} />} onPress={() => setOpenPath('')} />
      </View>
      <View style={styles.tools}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Find a file"
          placeholderTextColor={colors.muted}
          style={styles.search}
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel="Find a file"
        />
      </View>
      {files && files.length === 0 ? (
        <View style={styles.empty}>
          <FileIcon size={36} color={colors.muted} />
          <Text style={[ui.muted, { textAlign: 'center' }]}>
            No files yet. Ask a teammate to write something down, such as "put the plan in a file", or make one yourself.
          </Text>
        </View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(file) => file.path}
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: 24 }}
          onRefresh={refresh}
          refreshing={false}
          renderItem={({ item: file }) => {
            const author = file.updatedBy ? botsById.get(file.updatedBy) : null;
            const cut = file.path.lastIndexOf('/');
            const folder = cut >= 0 ? file.path.slice(0, cut + 1) : '';
            return (
              <Pressable
                onPress={() => setOpenPath(file.path)}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sand }]}
                accessibilityRole="button"
              >
                <View style={styles.fileIcon}>
                  <FileIcon size={18} color="#2a4a75" />
                </View>
                <View style={styles.text}>
                  <View style={styles.top}>
                    <Text style={styles.name} numberOfLines={1}>
                      {file.path.slice(folder.length)}
                    </Text>
                    <Text style={styles.time}>{changedLabel(file.updatedAt)}</Text>
                  </View>
                  <Text style={styles.preview} numberOfLines={1}>
                    {folder ? <Text style={{ color: '#2a4a75' }}>{folder} · </Text> : null}
                    {author ? `by ${author.name}` : file.updatedBy ? 'by a former teammate' : 'by you'}
                  </Text>
                </View>
                {author && <Avatar config={author.avatar} size={26} />}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

function FilePane({
  path,
  bots,
  onBack,
  onSaved,
}: {
  /** The file to show, or null to write a new one. */
  path: string | null;
  bots: Map<string, Bot>;
  onBack: () => void;
  onSaved: (path: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [file, setFile] = useState<OfficeFile | null>(null);
  const [editing, setEditing] = useState(path === null);
  const [draftPath, setDraftPath] = useState('notes/untitled.md');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (path === null) return;
    db.readFile(path).then((loaded) => {
      setFile(loaded);
      setDraft(loaded?.content ?? '');
      if (!loaded) setError('That file no longer exists.');
    });
  }, [path]);

  const save = async () => {
    try {
      const target = normalizeFilePath(path ?? draftPath);
      if (draft.length > FILE_LIMITS.content) throw new Error(`A file can hold at most ${FILE_LIMITS.content} characters.`);
      await db.writeFile(target, draft, null);
      setFile(await db.readFile(target));
      setEditing(false);
      setError(null);
      onSaved(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the file.');
    }
  };

  const remove = () => {
    if (!path) return;
    confirm(`Delete ${path}?`, 'Teammates will no longer see it. This cannot be undone.', 'Delete', () => {
      void db.deleteFile(path).then(onBack);
    });
  };

  const author = file?.updatedBy ? bots.get(file.updatedBy) : null;

  return (
    <KeyboardAvoidingView style={[ui.screen, { backgroundColor: colors.card }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.paneHeader, { paddingTop: insets.top + 6 }]}>
        <IconButton onPress={onBack} label="Back to files">
          <BackIcon />
        </IconButton>
        <View style={{ flex: 1, minWidth: 0 }}>
          {path === null ? (
            <TextInput
              value={draftPath}
              onChangeText={setDraftPath}
              style={styles.pathInput}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="File path"
            />
          ) : (
            <Text style={styles.paneTitle} numberOfLines={1}>
              {path}
            </Text>
          )}
          {file && (
            <Text style={styles.time} numberOfLines={1}>
              Changed {changedLabel(file.updatedAt)} by {author ? author.name : file.updatedBy ? 'a former teammate' : 'you'}
            </Text>
          )}
        </View>
        {editing ? (
          <>
            {path !== null && (
              <Button
                small
                label="Cancel"
                onPress={() => {
                  setDraft(file?.content ?? '');
                  setEditing(false);
                }}
              />
            )}
            <Button small kind="primary" label="Save" onPress={() => void save()} />
          </>
        ) : (
          <>
            <Button small label="Edit" onPress={() => setEditing(true)} disabled={!file} />
            <IconButton onPress={remove} label="Delete file">
              <TrashIcon size={18} />
            </IconButton>
          </>
        )}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
      {editing ? (
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          textAlignVertical="top"
          placeholder={'# Title\n\nWrite in Markdown.'}
          placeholderTextColor={colors.muted}
          style={styles.editor}
          accessibilityLabel="File content"
        />
      ) : (
        <ScrollView ref={scroller} contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40 }}>
          {file ? (
            file.content.trim() ? (
              <DocView text={file.content} onJump={(y) => scroller.current?.scrollTo({ y, animated: true })} />
            ) : (
              <Text style={ui.muted}>This file is empty.</Text>
            )
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

/**
 * A doc laid out for reading on a phone. A long file opens as its summary
 * (everything before the first ## heading) with a list of its sections, and
 * each section folds open on tap. Short files show in full.
 */
function DocView({ text, onJump }: { text: string; onJump: (y: number) => void }) {
  const parts = useMemo(() => splitDoc(text), [text]);
  const fold = shouldFold(text, parts);
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  const offsets = useRef<number[]>([]);
  const allOpen = open.size === parts.sections.length;

  if (!fold) return <Markdown text={text} />;

  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  return (
    <View style={styles.doc}>
      {parts.intro ? <Markdown text={parts.intro} /> : null}

      <View style={styles.toc}>
        <View style={styles.tocHead}>
          <Text style={styles.tocTitle}>In this doc</Text>
          <Pressable
            hitSlop={6}
            onPress={() => setOpen(allOpen ? new Set() : new Set(parts.sections.map((_, i) => i)))}
            accessibilityRole="button"
          >
            <Text style={styles.tocAll}>{allOpen ? 'Collapse all' : 'Expand all'}</Text>
          </Pressable>
        </View>
        {parts.sections.map((section, i) => (
          <Pressable
            key={i}
            onPress={() => {
              setOpen((current) => new Set(current).add(i));
              setTimeout(() => onJump(Math.max(0, (offsets.current[i] ?? 0) - 8)), 60);
            }}
            accessibilityRole="button"
          >
            <Text style={styles.tocItem} numberOfLines={2}>
              {i + 1}. {section.title}
            </Text>
          </Pressable>
        ))}
      </View>

      {parts.sections.map((section, i) => {
        const shown = open.has(i);
        return (
          <View
            key={i}
            style={styles.section}
            onLayout={(event) => {
              offsets.current[i] = event.nativeEvent.layout.y;
            }}
          >
            <Pressable
              onPress={() => toggle(i)}
              style={({ pressed }) => [styles.sectionHead, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityState={{ expanded: shown }}
            >
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <View style={{ transform: [{ rotate: shown ? '90deg' : '0deg' }] }}>
                <ChevronRight size={18} color={colors.muted} />
              </View>
            </Pressable>
            {shown && section.body ? (
              <View style={styles.sectionBody}>
                <Markdown text={section.body} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  doc: { gap: 14 },
  toc: { gap: 8, padding: 14, borderRadius: 12, backgroundColor: colors.sand },
  tocHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tocTitle: { fontFamily: fonts.label, fontSize: 13, color: colors.muted },
  tocAll: { fontFamily: fonts.label, fontSize: 13, color: colors.accent },
  tocItem: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  section: { borderTopWidth: LINE, borderTopColor: colors.border },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  sectionTitle: { flex: 1, fontFamily: fonts.labelBold, fontWeight: '700', fontSize: 17, lineHeight: 23, color: colors.ink },
  sectionBody: { paddingBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 12 },
  tools: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  search: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    backgroundColor: colors.card,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  fileIcon: {
    width: 38,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e5edf7',
  },
  text: { flex: 1, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontFamily: fonts.label, fontSize: 15, color: colors.ink },
  time: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  preview: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  paneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderBottomWidth: LINE,
    borderBottomColor: colors.border,
  },
  paneTitle: { fontFamily: fonts.label, fontSize: 15, color: colors.ink },
  pathInput: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    borderRadius: 9,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  editor: {
    flex: 1,
    margin: 14,
    padding: 12,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  error: { marginHorizontal: 16, marginTop: 10, color: '#8a1c22', fontFamily: fonts.body, fontSize: 14 },
});
