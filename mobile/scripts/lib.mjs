import { execFileSync } from 'node:child_process';

export function sh(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', ...opts }).trim();
}

/** "owner/name" from FEEDBACK_REPO, or from the origin remote. */
export function feedbackRepo() {
  if (process.env.FEEDBACK_REPO) return process.env.FEEDBACK_REPO;
  const url = sh('git', ['remote', 'get-url', 'origin']);
  const match = url.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/);
  if (!match) throw new Error(`Can't read a GitHub repo from origin (${url}). Set FEEDBACK_REPO=owner/name.`);
  return match[1];
}
