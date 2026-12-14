// The "hire a teammate" sheet, also used to edit an existing one.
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
import { ACCESSORIES, HAIR_COLORS, HAIR_STYLES, SHIRT_COLORS, SKIN_TONES, randomAvatar } from '../core/avatar';
import { ApiError, api } from '../core/engine';
import { Avatar } from '../pixel/character';
import { Button, Chip, Field, IconButton, Input, OptionList, Segmented, Sheet } from '../ui/controls';
import { ChevronLeft, ChevronRight, DiceIcon } from '../ui/Icons';
import { colors, ui } from '../ui/theme';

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

function Swatches({ label, list, value, onChange }: { label: string; list: string[]; value: number; onChange: (index: number) => void }) {
  return (
    <View style={styles.lookRow}>
      <Text style={styles.lookLabel}>{label}</Text>
      <View style={styles.swatches}>
        {list.map((color, index) => (
          <Pressable
            key={color}
            accessibilityLabel={`${label} ${index + 1}`}
            onPress={() => onChange(index)}
            hitSlop={3}
            style={[styles.swatch, { backgroundColor: color }, index === value && styles.swatchOn]}
          />
        ))}
      </View>
    </View>
  );
}

function Stepper({ label, options, value, onChange }: { label: string; options: string[]; value: number; onChange: (index: number) => void }) {
  const step = (by: number) => onChange((value + by + options.length) % options.length);
  return (
    <View style={styles.lookRow}>
      <Text style={styles.lookLabel}>{label}</Text>
      <View style={styles.stepper}>
        <IconButton onPress={() => step(-1)} label={`Previous ${label.toLowerCase()}`}>
          <ChevronLeft size={18} />
        </IconButton>
        <Text style={styles.stepperText}>{options[value % options.length]}</Text>
        <IconButton onPress={() => step(1)} label={`Next ${label.toLowerCase()}`}>
          <ChevronRight size={18} />
        </IconButton>
      </View>
    </View>
  );
}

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

  const look = (part: Partial<AvatarConfig>) => setAvatar((current) => ({ ...current, ...part }));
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

      <View style={styles.look}>
        <View style={styles.lookPreview}>
          <Avatar config={avatar} size={96} />
          <Button small label="Shuffle" icon={<DiceIcon size={16} />} onPress={() => setAvatar(randomAvatar())} />
        </View>
        <View style={styles.lookControls}>
          <Swatches label="Skin" list={SKIN_TONES} value={avatar.skin} onChange={(skin) => look({ skin })} />
          <Stepper label="Hair" options={HAIR_STYLES} value={avatar.hairStyle} onChange={(hairStyle) => look({ hairStyle })} />
          <Swatches label="Hair color" list={HAIR_COLORS} value={avatar.hairColor} onChange={(hairColor) => look({ hairColor })} />
          <Swatches label="Shirt" list={SHIRT_COLORS} value={avatar.shirt} onChange={(shirt) => look({ shirt })} />
          <Stepper label="Extra" options={ACCESSORIES} value={avatar.accessory} onChange={(accessory) => look({ accessory })} />
        </View>
      </View>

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
  look: {
    flexDirection: 'row',
    gap: 14,
    padding: 12,
    borderWidth: 2.5,
    borderColor: colors.ink,
    borderRadius: 16,
    backgroundColor: colors.card,
  },
  lookPreview: { alignItems: 'center', gap: 12 },
  lookControls: { flex: 1, gap: 8 },
  lookRow: { gap: 4 },
  lookLabel: { fontSize: 12, fontWeight: '800', color: colors.muted },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  swatch: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.ink },
  swatchOn: { borderWidth: 4, transform: [{ scale: 1.12 }] },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepperText: { flex: 1, textAlign: 'center', fontWeight: '800', color: colors.ink },
  link: { color: colors.blue, fontWeight: '800', textDecorationLine: 'underline' },
});
