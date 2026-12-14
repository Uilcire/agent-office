import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Build-time values. `npm run publish` sets these, and Metro inlines
 * EXPO_PUBLIC_* variables into the bundle when it is built.
 */
export const feedbackConfig = {
  /** "owner/name" of the GitHub repo that receives feedback issues. */
  repo: process.env.EXPO_PUBLIC_FEEDBACK_REPO ?? '',
  /** Commit the running bundle was built from. */
  gitSha: process.env.EXPO_PUBLIC_GIT_SHA ?? 'local',
  /** One-line summary given at publish time. */
  updateMessage: process.env.EXPO_PUBLIC_UPDATE_MESSAGE ?? '',
  /** Branch that holds uploaded screenshots, kept off main. */
  assetsBranch: 'feedback-assets',
  /**
   * Shared feedback relay (see relay/README.md). When set, the relay holds the
   * GitHub and OpenAI keys and the phone needs no setup. EAS fills these from
   * account-wide environment variables at publish time.
   */
  relayUrl: (process.env.EXPO_PUBLIC_FEEDBACK_RELAY_URL ?? '').replace(/\/+$/, ''),
  /** Shared password for the relay. It is visible in the bundle, so it is not a real secret. */
  relayKey: process.env.EXPO_PUBLIC_FEEDBACK_RELAY_KEY ?? '',
  /** Label put on every feedback issue. */
  label: 'feedback',
};

export function deviceSummary(): string {
  const app = Constants.expoConfig;
  return [
    `App: ${app?.name ?? 'unknown'} ${app?.version ?? ''}`.trim(),
    `Commit: ${feedbackConfig.gitSha}`,
    feedbackConfig.updateMessage ? `Update: ${feedbackConfig.updateMessage}` : null,
    `Platform: ${Platform.OS} ${String(Platform.Version)}`,
    `Device: ${Constants.deviceName ?? 'unknown'}`,
    `Runtime: ${Constants.executionEnvironment}`,
  ]
    .filter(Boolean)
    .join('\n');
}
