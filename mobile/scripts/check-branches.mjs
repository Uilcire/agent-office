#!/usr/bin/env node
// Runs before every publish (see "publish" in package.json) and refuses when
// publishing would drop someone else's phone work.
//
// Why: every publish replaces the whole app on the one `main` channel that
// Eric opens in Expo Go. A publish from a branch that lacks another branch's
// changes to mobile/ makes those changes disappear from his phone.
//
// The rule: the commit being published must be pushed, and it must already
// contain every change to mobile/ that exists on any other branch on GitHub.
// If a branch is listed as missing, merge it in first:
//   git fetch origin <branch> && git merge FETCH_HEAD
//
// For a branch that is abandoned on purpose, delete it on GitHub, or name it:
//   PUBLISH_IGNORE_BRANCHES="branch-a,branch-b" npm run publish -- "summary"
import { execFileSync } from 'node:child_process';

function git(args, { allowFail = false } = {}) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    if (allowFail) return null;
    throw err;
  }
}

function refuse(lines) {
  console.error(['', 'Publish refused.', ...lines, ''].join('\n'));
  process.exit(1);
}

const root = git(['rev-parse', '--show-toplevel']);
const inRoot = (args, opts) => git(['-C', root, ...args], opts);
/** This app's folder from the repo root: "mobile" here, "" when the app is the whole repo. */
const appDir = git(['rev-parse', '--show-prefix']).replace(/\/$/, '');
const ignored = new Set(
  (process.env.PUBLISH_IGNORE_BRANCHES ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean),
);

// 1. See what is on GitHub right now. Without this the check would be blind.
if (inRoot(['fetch', '--prune', '--quiet', 'origin', '+refs/heads/*:refs/remotes/origin/*'], { allowFail: true }) === null) {
  refuse(['Could not fetch from origin, so other branches cannot be checked. Fix the connection and try again.']);
}

// 2. The commit being published must be on GitHub, so that the next publish
//    from another branch can see it and include it.
const branch = inRoot(['rev-parse', '--abbrev-ref', 'HEAD']);
if (branch === 'HEAD') refuse(['You are not on a branch. Check out the branch you are publishing from.']);
const head = inRoot(['rev-parse', 'HEAD']);
const pushed = inRoot(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`], { allowFail: true });
if (!pushed || inRoot(['merge-base', '--is-ancestor', head, pushed], { allowFail: true }) === null) {
  refuse([`Branch ${branch} has commits that are not pushed. Run: git push -u origin ${branch}`]);
}

// 3. No other branch may hold changes to the app that this commit lacks.
/** The tree of the app's folder in a commit or tree, or "" if it has none. */
const appTree = (treeish) =>
  appDir ? (inRoot(['rev-parse', '--verify', '--quiet', `${treeish}:${appDir}`], { allowFail: true }) ?? '') : inRoot(['rev-parse', `${treeish}^{tree}`]);

const ours = appTree(head);
const missing = [];
const skipped = [];
const refs = inRoot(['for-each-ref', '--format=%(refname:strip=3)', 'refs/remotes/origin']).split('\n').filter(Boolean);
for (const name of refs) {
  if (name === 'HEAD' || name === branch) continue;
  const ref = `refs/remotes/origin/${name}`;
  // Already fully included.
  if (inRoot(['merge-base', '--is-ancestor', ref, head], { allowFail: true }) !== null) continue;
  // Would merging it change the app? Try the merge in memory, touching no files.
  const merged = inRoot(['merge-tree', '--write-tree', head, ref], { allowFail: true });
  let changesApp;
  if (merged !== null) {
    changesApp = appTree(merged.split('\n')[0]) !== ours;
  } else {
    // The merge has conflicts (or the histories are unrelated). Fall back to a
    // plain question: has that branch changed the app since it split from this one?
    const base = inRoot(['merge-base', head, ref], { allowFail: true });
    changesApp = !base || inRoot(['diff', '--quiet', base, ref, '--', appDir || '.'], { allowFail: true }) === null;
  }
  if (!changesApp) continue;
  if (ignored.has(name)) skipped.push(name);
  else missing.push(name);
}

if (skipped.length) console.error(`Branch check: ignoring ${skipped.join(', ')} because PUBLISH_IGNORE_BRANCHES names them.`);
if (missing.length) {
  refuse([
    `Publishing from ${branch} would remove phone changes that are on ${missing.length === 1 ? 'this branch' : 'these branches'}:`,
    ...missing.map((name) => `  - ${name}`),
    'Merge each one into this branch, push, and publish again:',
    ...missing.map((name) => `  git fetch origin ${name} && git merge FETCH_HEAD`),
    'Only if a branch is abandoned on purpose: delete it on GitHub, or set PUBLISH_IGNORE_BRANCHES to its name.',
  ]);
}
console.error(`Branch check passed: ${branch} contains the phone changes from all ${refs.length - 1} other branches.`);
