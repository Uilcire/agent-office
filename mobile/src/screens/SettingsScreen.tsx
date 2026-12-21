// Settings: AI providers and the office name.
// Ported from the web app's src/components/SettingsView.tsx.

import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LIMITS, PROVIDER_PRESETS, presetFor, type Bot, type Provider, type ProviderInput, type Settings } from '../../../shared/types';
import { ApiError } from '../core/engine';
import { feedbackConfig } from '../feedback/config';
import { useFeedbackScreen } from '../feedback';
import { Button, Chip, Field, IconButton, Input, Sheet, confirm } from '../ui/controls';
import { PencilIcon, PlusIcon, TrashIcon } from '../ui/Icons';
import { colors, fonts, ui } from '../ui/theme';

function message(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Something went wrong. Try again.';
}

/** Add a provider, or edit a saved one (its key can be left blank to keep it). */
function ProviderForm({
  provider,
  onSave,
  onClose,
}: {
  provider: Provider | null;
  onSave: (input: ProviderInput) => Promise<void>;
  onClose: () => void;
}) {
  const [presetId, setPresetId] = useState(PROVIDER_PRESETS[0].id);
  const preset = PROVIDER_PRESETS.find((p) => p.id === presetId) ?? PROVIDER_PRESETS[0];
  const kind = provider?.kind ?? preset.kind;
  const keyPreset = provider ? presetFor(provider) : preset;

  const [name, setName] = useState(provider?.name ?? 'Claude');
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? '');
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickPreset = (id: string) => {
    const next = PROVIDER_PRESETS.find((p) => p.id === id) ?? PROVIDER_PRESETS[0];
    setPresetId(next.id);
    setName(next.id === 'custom' ? '' : next.label.replace(/ \(.*\)$/, ''));
    setBaseUrl(next.baseUrl ?? '');
  };

  const ready =
    name.trim() !== '' && (kind === 'anthropic' || baseUrl.trim() !== '') && (provider !== null || apiKey.trim() !== '');

  const submit = async () => {
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        kind,
        name: name.trim(),
        baseUrl: kind === 'anthropic' ? null : baseUrl.trim(),
        apiKey: apiKey.trim() || undefined,
      });
    } catch (err) {
      setError(message(err));
      setSaving(false);
    }
  };

  return (
    <Sheet
      title={provider ? `Edit ${provider.name}` : 'Add an AI provider'}
      onClose={onClose}
      footer={
        <>
          <View style={{ flex: 1 }} />
          <Button label="Cancel" onPress={onClose} />
          <Button kind="primary" label={saving ? 'Checking the key…' : 'Save'} disabled={!ready || saving} onPress={() => void submit()} />
        </>
      }
    >
      {!provider && (
        <Field label="Provider">
          <View style={styles.chips}>
            {PROVIDER_PRESETS.map((option) => (
              <Chip key={option.id} label={option.label} on={option.id === presetId} onPress={() => pickPreset(option.id)} />
            ))}
          </View>
        </Field>
      )}

      <Field label="Name shown in the office">
        <Input value={name} maxLength={LIMITS.providerName} placeholder="e.g. DeepSeek" onChangeText={setName} autoCorrect={false} />
      </Field>

      {kind === 'openai' && (
        <Field label="API address" hint={'The provider\'s OpenAI-compatible address. Their API docs call it the "base URL".'}>
          <Input
            value={baseUrl}
            placeholder="https://api.example.com/v1"
            onChangeText={setBaseUrl}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            keyboardType="url"
          />
        </Field>
      )}

      <Field
        label={provider ? 'New API key (leave blank to keep the saved one)' : 'API key'}
        hint="The key is checked with the provider, then kept in this phone's keychain. It is only ever sent to that provider."
      >
        <Input
          value={apiKey}
          secureTextEntry
          placeholder={provider ? `Saved key ends in ${provider.keyHint}` : 'Paste the key'}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          onChangeText={setApiKey}
        />
        {keyPreset?.keyUrl ? (
          <Text
            accessibilityRole="link"
            style={styles.keyLink}
            onPress={() => void Linking.openURL(keyPreset.keyUrl).catch(() => {})}
          >
            No key yet? Get one from {keyPreset.label.replace(/ \(.*\)$/, '')}
          </Text>
        ) : null}
      </Field>

      {error && <Text style={ui.error}>{error}</Text>}
    </Sheet>
  );
}

type Dialog = { kind: 'add' } | { kind: 'edit'; provider: Provider } | null;

export function SettingsScreen({
  settings,
  providers,
  bots,
  onAddProvider,
  onUpdateProvider,
  onRemoveProvider,
  onRemoveBot,
  onSaveOfficeName,
}: {
  settings: Settings;
  providers: Provider[];
  bots: Bot[];
  onAddProvider: (input: ProviderInput) => Promise<unknown>;
  onUpdateProvider: (id: string, input: ProviderInput) => Promise<void>;
  onRemoveProvider: (id: string) => Promise<void>;
  onRemoveBot: (id: string) => Promise<void>;
  onSaveOfficeName: (name: string) => Promise<void>;
}) {
  useFeedbackScreen('Settings');
  const insets = useSafeAreaInsets();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [providerError, setProviderError] = useState<string | null>(null);

  const [officeName, setOfficeName] = useState(settings.officeName);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameNotice, setNameNotice] = useState<string | null>(null);

  const saveName = async () => {
    if (officeName.trim() === '' || nameBusy) return;
    setNameBusy(true);
    setNameError(null);
    setNameNotice(null);
    try {
      await onSaveOfficeName(officeName.trim());
      setNameNotice('Saved.');
    } catch (err) {
      setNameError(message(err));
    } finally {
      setNameBusy(false);
    }
  };

  const [clearBusy, setClearBusy] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [clearNotice, setClearNotice] = useState<string | null>(null);

  /** Let every hired teammate go at once, for a fresh start while testing. Harper (HR) stays. */
  const letEveryoneGo = () => {
    const count = bots.length;
    confirm(
      `Let all ${count} teammate${count === 1 ? '' : 's'} go?`,
      'Their one-to-one chats are deleted and their seats in rooms are emptied. Harper (HR), your providers, rooms and files stay. This cannot be undone.',
      'Let everyone go',
      () => {
        setClearBusy(true);
        setClearError(null);
        setClearNotice(null);
        (async () => {
          for (const bot of bots) await onRemoveBot(bot.id);
          setClearNotice(`Let ${count} teammate${count === 1 ? '' : 's'} go.`);
        })()
          .catch((err) => setClearError(message(err)))
          .finally(() => setClearBusy(false));
      },
    );
  };

  const usedBy = (provider: Provider) => bots.filter((bot) => bot.providerId === provider.id).length;

  const remove = (provider: Provider) => {
    const count = usedBy(provider);
    confirm(
      `Remove ${provider.name}?`,
      count === 0
        ? 'Its saved key will be deleted from this phone.'
        : `Its saved key will be deleted, and the ${count} teammate${count === 1 ? '' : 's'} using it will go back to demo mode until you pick another provider for them.`,
      'Remove',
      () => {
        setProviderError(null);
        onRemoveProvider(provider.id).catch((err) => setProviderError(message(err)));
      },
    );
  };

  return (
    <View style={ui.screen}>
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 12 }]} keyboardShouldPersistTaps="handled">
        <Text style={ui.h1}>Settings</Text>

        <View style={ui.card}>
          <Text style={ui.h2}>AI providers</Text>
          <Text style={ui.muted}>
            A provider is a company whose AI your teammates think with, reached with your own API key. Add as many as you
            like, then choose one for each teammate. Each provider bills its own usage per message.
          </Text>

          {providers.length === 0 ? (
            <View style={styles.status}>
              <View style={styles.dot} />
              <Text style={[ui.text, { flex: 1 }]}>No provider yet. Teammates give canned demo replies.</Text>
            </View>
          ) : (
            providers.map((provider) => {
              const count = usedBy(provider);
              return (
                <View key={provider.id} style={styles.status}>
                  <View style={[styles.dot, styles.dotOn]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.providerName}>{provider.name}</Text>
                    <Text style={ui.muted}>
                      {provider.kind === 'anthropic' ? 'Claude API' : provider.baseUrl} · key ending in {provider.keyHint} ·{' '}
                      {count === 0 ? 'not used yet' : `${count} teammate${count === 1 ? '' : 's'}`}
                    </Text>
                  </View>
                  <IconButton onPress={() => setDialog({ kind: 'edit', provider })} label={`Edit ${provider.name}`}>
                    <PencilIcon size={18} />
                  </IconButton>
                  <IconButton onPress={() => remove(provider)} label={`Remove ${provider.name}`}>
                    <TrashIcon size={18} />
                  </IconButton>
                </View>
              );
            })
          )}

          <Button kind="primary" label="Add provider" icon={<PlusIcon size={16} />} onPress={() => setDialog({ kind: 'add' })} style={styles.start} />
          {providerError && <Text style={ui.error}>{providerError}</Text>}
          <Text style={ui.muted}>
            Works with Claude and with any provider that offers an OpenAI-compatible API, such as DeepSeek, GLM, Kimi,
            Grok, OpenAI or OpenRouter. You create the key on the provider's own website.
          </Text>
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>Office</Text>
          <Field label="Office name">
            <Input value={officeName} maxLength={LIMITS.officeName} onChangeText={setOfficeName} />
          </Field>
          <Button
            kind="primary"
            label={nameBusy ? 'Saving…' : 'Save name'}
            disabled={officeName.trim() === '' || officeName.trim() === settings.officeName || nameBusy}
            onPress={() => void saveName()}
            style={styles.start}
          />
          {nameError && <Text style={ui.error}>{nameError}</Text>}
          {nameNotice && <Text style={ui.notice}>{nameNotice}</Text>}
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>Team</Text>
          <Text style={ui.muted}>
            {bots.length === 0
              ? 'No teammates hired. Talk to Harper to hire someone.'
              : `${bots.length} teammate${bots.length === 1 ? '' : 's'} hired. Clear them all for a fresh start; Harper stays.`}
          </Text>
          <Button
            kind="danger"
            label={clearBusy ? 'Letting go…' : 'Let everyone go'}
            disabled={bots.length === 0 || clearBusy}
            onPress={letEveryoneGo}
            style={styles.start}
          />
          {clearError && <Text style={ui.error}>{clearError}</Text>}
          {clearNotice && <Text style={ui.notice}>{clearNotice}</Text>}
        </View>

        <View style={ui.card}>
          <Text style={ui.h2}>About this app</Text>
          <Text style={ui.muted}>
            This is the phone version of Agent Office. Teammates, chats and keys are stored on this phone only, separate
            from the web app.
          </Text>
          <Text style={ui.muted}>
            Version {feedbackConfig.gitSha.slice(0, 7)}
            {feedbackConfig.updateMessage ? ` · ${feedbackConfig.updateMessage}` : ''}
          </Text>
        </View>
      </ScrollView>

      {dialog?.kind === 'add' && (
        <ProviderForm
          provider={null}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            await onAddProvider(input);
            setDialog(null);
          }}
        />
      )}

      {dialog?.kind === 'edit' && (
        <ProviderForm
          provider={dialog.provider}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            await onUpdateProvider(dialog.provider.id, input);
            setDialog(null);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 16, paddingBottom: 40 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 14, height: 14, borderWidth: 3, borderColor: colors.border, backgroundColor: colors.sand },
  dotOn: { backgroundColor: colors.teal },
  providerName: { fontFamily: fonts.label, fontSize: 11, color: colors.ink },
  start: { alignSelf: 'flex-start' },
  keyLink: { fontFamily: fonts.body, fontSize: 13, color: colors.accent, textDecorationLine: 'underline', marginTop: 6 },
});
