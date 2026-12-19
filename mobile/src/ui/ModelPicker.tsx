// Picks a model for a provider from the models that provider offers. The
// phone's version of the web app's src/components/ModelPicker.tsx: a box
// that shows the chosen model and opens a list to pick another from.

import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { defaultModel, modelExample, modelLabel, modelListKey } from '../../../shared/models';
import { CLAUDE_MODELS, LIMITS, type Provider } from '../../../shared/types';
import { api } from '../core/engine';
import { Input, OptionList } from './controls';
import { colors, fonts, LINE } from './theme';

/** Model lists already fetched, so reopening a picker does not wait again. */
const fetched = new Map<string, string[]>();

/**
 * The model ids a provider offers: null while they are being fetched, and
 * an empty list if the provider has none to give or could not be reached.
 * Claude's models are fixed, so its list is always empty here.
 */
export function useProviderModels(provider: Provider | null): string[] | null {
  const key = provider && provider.kind !== 'anthropic' ? modelListKey(provider) : null;
  const [lists, setLists] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!provider || !key || fetched.has(key)) return;
    let current = true;
    api
      .providerModels(provider.id)
      .then((result) => result.models)
      .catch(() => [] as string[])
      .then((models) => {
        // An empty answer is not kept, so a provider that was briefly unreachable is asked again next time.
        if (models.length > 0) fetched.set(key, models);
        if (current) setLists((all) => ({ ...all, [key]: models }));
      });
    return () => {
      current = false;
    };
  }, [key, provider?.id]);

  if (!key) return [];
  return fetched.get(key) ?? lists[key] ?? null;
}

/** The most models listed at once; the search box narrows a longer list. */
const SHOWN = 40;

export function ModelPicker({ provider, model, onChange }: { provider: Provider; model: string; onChange: (model: string) => void }) {
  const offered = useProviderModels(provider);
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [search, setSearch] = useState('');
  const usesClaude = provider.kind === 'anthropic';

  // A change of provider starts again from the closed list.
  useEffect(() => {
    setOpen(false);
    setTyping(false);
    setSearch('');
  }, [provider.id]);

  // With nothing picked yet, start on the provider's usual model, so nobody has to choose before they can chat.
  useEffect(() => {
    if (usesClaude || typing || model.trim() !== '' || !offered || offered.length === 0) return;
    onChange(defaultModel(provider, offered));
  }, [usesClaude, typing, model, offered, provider, onChange]);

  if (!usesClaude && offered === null) {
    return (
      <View style={[styles.box, styles.boxOff]}>
        <Text style={styles.waiting}>Loading {provider.name}'s models…</Text>
      </View>
    );
  }

  const ids = usesClaude ? CLAUDE_MODELS.map((option) => option.id) : (offered ?? []);

  if (!usesClaude && (typing || ids.length === 0)) {
    return (
      <View style={{ gap: 6 }}>
        <Input
          value={model}
          maxLength={LIMITS.model}
          placeholder={`Model name, e.g. ${modelExample(provider)}`}
          onChangeText={onChange}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoFocus={typing}
          accessibilityLabel="Model"
        />
        {ids.length > 0 ? (
          <Text
            style={styles.link}
            onPress={() => {
              setTyping(false);
              if (!ids.includes(model.trim())) onChange(defaultModel(provider, ids));
            }}
          >
            Pick from the list
          </Text>
        ) : (
          <Text style={styles.hint}>{provider.name} did not send a list of its models, so type the model's name.</Text>
        )}
      </View>
    );
  }

  const all = model !== '' && !ids.includes(model) ? [model, ...ids] : ids;
  const wanted = search.trim().toLowerCase();
  const matches = wanted ? all.filter((id) => id.toLowerCase().includes(wanted)) : all;
  const options = matches.slice(0, SHOWN).map((id) => ({
    id,
    label: modelLabel(id),
    detail: CLAUDE_MODELS.find((option) => option.id === id)?.blurb,
  }));

  return (
    <View style={{ gap: 6 }}>
      <Pressable
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.box, pressed && styles.boxPressed]}
        accessibilityRole="button"
        accessibilityLabel={`Model: ${model ? modelLabel(model) : 'none picked'}. Tap to change.`}
      >
        <Text style={[styles.value, !model && styles.waiting]} numberOfLines={1}>
          {model ? modelLabel(model) : 'Pick a model'}
        </Text>
        <Text style={styles.caret}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && (
        <View style={{ gap: 6 }}>
          {all.length > 8 && (
            <Input
              value={search}
              placeholder={`Search ${all.length} models`}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              style={styles.search}
            />
          )}
          <ScrollView style={styles.list} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {options.length > 0 ? (
              <OptionList
                value={model}
                options={options}
                onChange={(id) => {
                  onChange(id);
                  setOpen(false);
                  setSearch('');
                }}
              />
            ) : (
              <Text style={styles.hint}>No model matches "{search.trim()}".</Text>
            )}
            {matches.length > SHOWN && <Text style={styles.hint}>Showing the first {SHOWN}. Search to narrow the list.</Text>}
          </ScrollView>
          {!usesClaude && (
            <Text
              style={styles.link}
              onPress={() => {
                setOpen(false);
                setSearch('');
                setTyping(true);
                onChange('');
              }}
            >
              Another model… (type its name)
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  boxOff: { backgroundColor: colors.sand },
  boxPressed: { backgroundColor: colors.accentSoft },
  value: { flex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.ink },
  waiting: { color: colors.muted, fontFamily: fonts.body, fontSize: 16 },
  caret: { fontSize: 14, color: colors.muted },
  search: { paddingVertical: 8 },
  list: { maxHeight: 264 },
  link: { fontFamily: fonts.body, fontSize: 14, color: colors.blue, textDecorationLine: 'underline' },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, lineHeight: 17, paddingVertical: 4 },
});
