import * as SecureStore from 'expo-secure-store';

import { feedbackConfig } from './config';

const TOKEN_KEY = 'phone-dev.github-token';
const API = 'https://api.github.com';

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function saveToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token.trim());
}

export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

class GitHubError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function gh<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const body = await response.text();
    throw new GitHubError(response.status, `GitHub ${response.status} on ${path}: ${body.slice(0, 300)}`);
  }
  return (await response.json()) as T;
}

/** Create the screenshot branch from the default branch if it doesn't exist yet. */
async function ensureAssetsBranch(token: string, repo: string): Promise<void> {
  const branch = feedbackConfig.assetsBranch;
  try {
    await gh(token, `/repos/${repo}/git/ref/heads/${branch}`);
    return;
  } catch (error) {
    if (!(error instanceof GitHubError) || error.status !== 404) throw error;
  }
  const info = await gh<{ default_branch: string }>(token, `/repos/${repo}`);
  const head = await gh<{ object: { sha: string } }>(
    token,
    `/repos/${repo}/git/ref/heads/${info.default_branch}`,
  );
  await gh(token, `/repos/${repo}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: head.object.sha }),
  });
}

/** Commit a file to the assets branch and return its path in the repo. */
async function uploadAsset(token: string, repo: string, base64: string, extension: string, label: string): Promise<string> {
  await ensureAssetsBranch(token, repo);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const path = `feedback/${stamp}.${extension}`;
  await gh(token, `/repos/${repo}/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: `Feedback ${label} ${stamp}`,
      content: base64,
      branch: feedbackConfig.assetsBranch,
    }),
  });
  return path;
}

export interface FeedbackReport {
  note: string;
  screen: string;
  screenshotBase64: string | null;
  /** Voice note as base64 .m4a, when the note was recorded. */
  audioBase64?: string | null;
  device: string;
  logs: string;
}

/** Issue title and body, with {{screenshot}} and {{audio}} where the uploads go. */
function issueDraft(report: FeedbackReport) {
  const firstLine = report.note.split('\n')[0].trim();
  const title = `[${report.screen || 'app'}] ${firstLine || 'Feedback'}`.slice(0, 120);
  const body = [
    '## Note',
    report.note.trim() || '_No note._',
    ...(report.audioBase64 ? ['## Voice note', '{{audio}}'] : []),
    '## Screen',
    report.screen || '_unknown_',
    '## Screenshot',
    '{{screenshot}}',
    '## Build',
    '```',
    report.device,
    '```',
    '<details><summary>Recent logs</summary>',
    '',
    '```',
    report.logs || '(none)',
    '```',
    '',
    '</details>',
  ].join('\n\n');
  return { title, body };
}

/** True when a shared relay is configured, so the phone needs no keys. */
export function usesRelay(): boolean {
  return Boolean(feedbackConfig.relayUrl);
}

export async function relayFetch<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${feedbackConfig.relayUrl}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${feedbackConfig.relayKey}`, ...(init.headers ?? {}) },
  });
  const text = await response.text();
  let data: { error?: string } & Record<string, unknown> = {};
  try {
    data = JSON.parse(text);
  } catch {
    // Not JSON: fall through with the raw text in the error below.
  }
  if (!response.ok) throw new Error(`Relay ${response.status}: ${data.error ?? text.slice(0, 200)}`);
  return data as T;
}

/** Upload the screenshot and recording, open the issue, and return the issue's URL. */
export async function fileFeedbackIssue(report: FeedbackReport): Promise<string> {
  const repo = feedbackConfig.repo;
  if (!repo) throw new Error('EXPO_PUBLIC_FEEDBACK_REPO is not set. Publish with `npm run publish`.');
  const { title, body } = issueDraft(report);

  if (usesRelay()) {
    const result = await relayFetch<{ url: string }>('/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo,
        title,
        body,
        labels: [feedbackConfig.label],
        screenshotBase64: report.screenshotBase64,
        audioBase64: report.audioBase64,
      }),
    });
    return result.url;
  }

  const token = await getToken();
  if (!token) throw new Error('No GitHub token saved yet.');
  let filled = body;
  if (report.screenshotBase64) {
    const path = await uploadAsset(token, repo, report.screenshotBase64, 'jpg', 'screenshot');
    const url = `https://github.com/${repo}/blob/${feedbackConfig.assetsBranch}/${path}?raw=true`;
    filled = filled.replace(
      '{{screenshot}}',
      `<img src="${url}" width="320" />\n\nScreenshot path: \`${feedbackConfig.assetsBranch}:${path}\``,
    );
  }
  filled = filled.replace('{{screenshot}}', '_No screenshot._');
  if (report.audioBase64) {
    const path = await uploadAsset(token, repo, report.audioBase64, 'm4a', 'voice note');
    const url = `https://github.com/${repo}/blob/${feedbackConfig.assetsBranch}/${path}?raw=true`;
    filled = filled.replace(
      '{{audio}}',
      `[Listen to the recording](${url}). The note above includes its transcript.\n\nAudio path: \`${feedbackConfig.assetsBranch}:${path}\``,
    );
  }

  const issue = await gh<{ html_url: string }>(token, `/repos/${repo}/issues`, {
    method: 'POST',
    body: JSON.stringify({ title, body: filled, labels: [feedbackConfig.label] }),
  });
  return issue.html_url;
}
