// The "hire a teammate" form, also used to edit an existing one.
// Ported from the web app's src/components/BotForm.tsx.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  CLAUDE_MODELS,
  DEFAULT_CLAUDE_MODEL,
  EFFORTS,
  LIMITS,
  PROVIDER_PRESETS,
  type AvatarConfig,
  type Bot,
  type BotInput,
  type Effort,
  type Provider,
} from '../../../shared/types';
import { randomAvatar } from '../core/avatar';
import { ApiError, api } from '../core/engine';
import { LookPickers, LookPreview, SurpriseButton, shuffled } from '../ui/Look';
import { Button, Chip, Field, Input, OptionList, Segmented, Sheet } from '../ui/controls';
import { colors, fonts, ui } from '../ui/theme';

const PRESETS: { label: string; name: string; role: string; personality: string }[] = [
  {
    label: 'Blunt Editor',
    name: 'Mira',
    role: 'Blunt Editor',
    personality:
      'You are a blunt, sharp-eyed editor. Give direct feedback on writing. Start with the weakest part, say exactly why it fails, and show a rewritten version. No flattery and no padding.',
  },
  {
    label: 'Patient Tutor',
    name: 'Theo',
    role: 'Patient Tutor',
    personality:
      'You are a patient tutor. Explain one idea at a time, with a small worked example before the general rule. Check understanding with a quick question before moving on.',
  },
  {
    label: "Devil's Advocate",
    name: 'Vex',
    role: "Devil's Advocate",
    personality:
      'You argue the other side. Whatever I propose, find the strongest objections and the assumptions I have not tested. Stay respectful, but do not agree just to be nice.',
  },
  {
    label: 'Hype Coach',
    name: 'Sunny',
    role: 'Hype Coach',
    personality:
      'You are an upbeat coach. Help me break goals into small next steps, celebrate progress, and hold me to what I said I would do. Keep the energy high and the replies short.',
  },
  {
    label: 'Research Analyst',
    name: 'Ada',
    role: 'Research Analyst',
    personality:
      'You are a careful analyst. Lay out what is known, what is uncertain, and what would change the conclusion. Prefer numbers and concrete comparisons, and say clearly when you are guessing.',
  },
  {
    label: 'Debugging Buddy',
    name: 'Quill',
    role: 'Debugging Buddy',
    personality:
      'You are a calm senior engineer. Help me debug by asking what I expected and what actually happened, then narrow down the cause step by step. Show code when it helps.',
  },
];

export function BotForm({
  bot,
  providers,
  onSave,
  onDelete,
  onClose,
  onOpenSettings,
}: {
  /** The teammate being edited, or null when hiring a new one. */
  bot: Bot | null;
  providers: Provider[];
  onSave: (input: BotInput) => Promise<void>;
  onDelete?: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  const [name, setName] = useState(bot?.name ?? '');
  const [role, setRole] = useState(bot?.role ?? '');
  const [personality, setPersonality] = useState(bot?.personality ?? '');
  const [avatar, setAvatar] = useState<AvatarConfig>(() => bot?.avatar ?? randomAvatar());
  // A new hire gets the first provider; with none saved they start in demo mode.
  const [providerId, setProviderId] = useState<string | null>(() => (bot ? bot.providerId : (providers[0]?.id ?? null)));
  const [model, setModel] = useState(() => (bot ? bot.model : providers[0]?.kind === 'anthropic' ? DEFAULT_CLAUDE_MODEL : ''));
  const [effort, setEffort] = useState<Effort>(bot?.effort ?? 'low');
  /** Model ids the chosen provider offers; null while they are being fetched. */
  const [offered, setOffered] = useState<string[] | null>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const provider = providers.find((p) => p.id === providerId) ?? null;
  const usesClaude = provider?.kind === 'anthropic';
  const modelExample = PROVIDER_PRESETS.find((preset) => preset.baseUrl === provider?.baseUrl)?.modelExample ?? 'model-id';

  // Other providers publish their own model lists; fetch the chosen one's.
  useEffect(() => {
    if (!provider || provider.kind === 'anthropic') {
      setOffered([]);
      return;
    }
    let current = true;
    setOffered(null);
    api
      .providerModels(provider.id)
      .then((result) => current && setOffered(result.models))
      .catch(() => current && setOffered([]));
    return () => {
      current = false;
    };
  }, [provider?.id, provider?.kind]);

  const pickProvider = (id: string) => {
    const next = providers.find((p) => p.id === id) ?? null;
    setProviderId(next?.id ?? null);
    const isClaudeModel = CLAUDE_MODELS.some((option) => option.id === model);
    if (next?.kind === 'anthropic') {
      if (!isClaudeModel) setModel(DEFAULT_CLAUDE_MODEL);
    } else if (isClaudeModel) {
      setModel('');
    }
  };

  const ready = name.trim() !== '' && role.trim() !== '' && (provider === null || model.trim() !== '');

  const submit = async () => {
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        role: role.trim(),
        personality: personality.trim(),
        avatar,
        providerId: provider?.id ?? null,
        model: model.trim(),
        effort,
        resume: bot?.resume ?? null,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save. Try again.');
      setSaving(false);
    }
  };

  const claudeOptions = [
    ...(model !== '' && !CLAUDE_MODELS.some((option) => option.id === model) ? [{ id: model, label: model }] : []),
    ...CLAUDE_MODELS.map((option) => ({ id: option.id, label: option.label, detail: option.blurb })),
  ];
  const suggestions = (offered ?? []).filter((id) => id.toLowerCase().includes(model.trim().toLowerCase())).slice(0, 12);

  return (
    <Sheet
      title={bot ? `Edit ${bot.name}` : 'Hire a teammate'}
      onClose={onClose}
      footer={
        <>
          {bot && onDelete && <Button kind="danger" label="Let go" onPress={onDelete} />}
          <View style={{ flex: 1 }} />
          <Button label="Cancel" onPress={onClose} />
          <Button kind="primary" label={saving ? 'Saving…' : bot ? 'Save' : 'Hire'} disabled={!ready || saving} onPress={() => void submit()} />
        </>
      }
    >
      <LookPreview look={avatar} name={name.trim()} role={role.trim()} sign={bot ? 'On the team' : 'Now hiring'} />
      <SurpriseButton onShuffle={() => setAvatar((current) => shuffled(current))} />
      <LookPickers look={avatar} onChange={setAvatar} />
      <View style={styles.rule} />

      {!bot && (
        <Field label="Start from a template (optional)">
          <View style={styles.chips}>
            {PRESETS.map((preset) => (
              <Chip
                key={preset.label}
                label={preset.label}
                on={role === preset.role && personality === preset.personality}
                onPress={() => {
                  setRole(preset.role);
                  setPersonality(preset.personality);
                  setName((current) => (current.trim() === '' || PRESETS.some((p) => p.name === current) ? preset.name : current));
                }}
              />
            ))}
          </View>
        </Field>
      )}

      <Field label="Name">
        <Input value={name} maxLength={LIMITS.name} placeholder="e.g. Mira" onChangeText={setName} autoCorrect={false} />
      </Field>
      <Field label="Job title">
        <Input value={role} maxLength={LIMITS.role} placeholder="e.g. Blunt Editor" onChangeText={setRole} />
      </Field>
      <Field label="Personality and instructions">
        <Input
          value={personality}
          multiline
          maxLength={LIMITS.personality}
          placeholder="How should this teammate think, talk and help? Write it the way you would brief a new colleague."
          onChangeText={setPersonality}
        />
      </Field>

      <Field label="Brain (AI provider)">
        <OptionList
          value={provider?.id ?? ''}
          onChange={pickProvider}
          options={[
            { id: '', label: 'Demo mode', detail: 'Canned replies, no AI' },
            ...providers.map((option) => ({ id: option.id, label: option.name })),
          ]}
        />
        {providers.length === 0 && (
          <Text style={ui.muted}>
            No AI provider yet, so this teammate will give canned demo replies.{' '}
            <Text style={styles.link} onPress={onOpenSettings}>
              Add one in Settings
            </Text>{' '}
            (Claude, DeepSeek, GLM and others), then pick it here.
          </Text>
        )}
      </Field>

      {usesClaude && (
        <Field label="Model">
          <OptionList value={model} onChange={setModel} options={claudeOptions} />
        </Field>
      )}

      {provider && !usesClaude && (
        <Field label="Model">
          <Input
            value={model}
            maxLength={LIMITS.model}
            placeholder={offered === null ? 'Loading models…' : `e.g. ${modelExample}`}
            onChangeText={setModel}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
          />
          {suggestions.length > 0 && !(suggestions.length === 1 && suggestions[0] === model.trim()) && (
            <View style={styles.chips}>
              {suggestions.map((id) => (
                <Chip key={id} label={id} on={id === model.trim()} onPress={() => setModel(id)} />
              ))}
            </View>
          )}
        </Field>
      )}

      {usesClaude && (
        <Field label="Thinking" hint={EFFORTS.find((option) => option.id === effort)?.blurb}>
          <Segmented options={EFFORTS.map((option) => ({ id: option.id, label: option.label }))} value={effort} onChange={setEffort} />
        </Field>
      )}

      {error && <Text style={ui.error}>{error}</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rule: { borderTopWidth: 3, borderStyle: 'dashed', borderColor: colors.border, opacity: 0.35 },
  link: { color: colors.blue, fontWeight: '800', textDecorationLine: 'underline' },
});
