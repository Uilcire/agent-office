#!/usr/bin/env node
// Publish the current commit as an EAS Update that Expo Go can open.
// Usage: npm run publish -- "Short summary of the change" [--all-platforms] [--allow-dirty]
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

import { feedbackRepo, sh } from './lib.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const message = args.filter((a) => !a.startsWith('--')).join(' ') || sh('git', ['log', '-1', '--pretty=%s']);

if (!flags.has('--allow-dirty') && sh('git', ['status', '--porcelain'])) {
  console.error('Uncommitted changes. Commit first so the feedback issue can name the exact commit, or pass --allow-dirty.');
  process.exit(1);
}
if (!process.env.EXPO_TOKEN) {
  console.error('EXPO_TOKEN is not set. Add it to the environment secrets.');
  process.exit(1);
}

const sha = sh('git', ['rev-parse', 'HEAD']);
const repo = feedbackRepo();
const app = JSON.parse(readFileSync('app.json', 'utf8')).expo;
const projectId = app?.extra?.eas?.projectId;
if (!projectId) {
  console.error('No EAS project ID in app.json. Run once: npx eas-cli@latest init && npx eas-cli@latest update:configure');
  process.exit(1);
}

const easArgs = [
  '-y', 'eas-cli@latest', 'update',
  '--branch', 'main',
  '--environment', 'preview',
  '--message', message,
  '--non-interactive',
  '--json',
];
if (!flags.has('--all-platforms')) easArgs.push('--platform', 'ios');

if (!process.env.FEEDBACK_RELAY_URL) {
  console.error('Note: FEEDBACK_RELAY_URL is not set, so the app will ask for GitHub and OpenAI keys on the phone.');
}
console.error(`Publishing ${sha.slice(0, 7)} "${message}" for ${repo}…`);
const result = spawnSync('npx', easArgs, {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
  env: {
    ...process.env,
    EXPO_PUBLIC_GIT_SHA: sha,
    EXPO_PUBLIC_UPDATE_MESSAGE: message,
    EXPO_PUBLIC_FEEDBACK_REPO: repo,
    // Shared feedback relay (relay/README.md). Set both as environment secrets; without
    // them the app falls back to asking for keys on the phone.
    EXPO_PUBLIC_FEEDBACK_RELAY_URL: process.env.FEEDBACK_RELAY_URL ?? '',
    EXPO_PUBLIC_FEEDBACK_RELAY_KEY: process.env.FEEDBACK_RELAY_KEY ?? '',
  },
});
if (result.status !== 0) process.exit(result.status ?? 1);

const updates = JSON.parse(result.stdout.slice(result.stdout.indexOf('[')));
const group = updates[0].group;
console.log(JSON.stringify({
  commit: sha,
  message,
  group,
  runtimeVersion: updates[0].runtimeVersion,
  // This exact update. Pass it to Eric so he sees this change and nothing newer.
  expoGoLink: `exp://u.expo.dev/${projectId}/group/${group}`,
  // Always the newest update on the main channel: one bookmark/QR that keeps working.
  latestLink: `exp://u.expo.dev/${projectId}?runtime-version=${encodeURIComponent(updates[0].runtimeVersion)}&channel-name=main`,
  manifest: updates[0].manifestPermalink,
}, null, 2));
