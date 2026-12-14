#!/usr/bin/env node
// Read feedback issues filed from the phone.
//   npm run feedback                 list open feedback issues
//   npm run feedback -- 12           show issue 12 and save its screenshot to /tmp/feedback-12.jpg
//   npm run feedback -- close 12 abc123   close issue 12, naming the fixing commit
import { writeFileSync } from 'node:fs';

import { feedbackRepo, sh } from './lib.mjs';

const repo = feedbackRepo();
const gh = (...a) => sh('gh', ['api', ...a], { maxBuffer: 64 * 1024 * 1024 });
const [first, second, third] = process.argv.slice(2);

if (!first) {
  const issues = JSON.parse(gh(`repos/${repo}/issues?labels=feedback&state=open&per_page=100`));
  if (!issues.length) console.log('No open feedback.');
  for (const i of issues) {
    const commit = i.body?.match(/Commit: (\w+)/)?.[1]?.slice(0, 7) ?? '?';
    console.log(`#${i.number}  ${i.created_at.slice(0, 16)}  commit ${commit}  ${i.title}`);
  }
} else if (first === 'close') {
  const body = third ? `Fixed in ${third}.` : 'Closed.';
  gh('-X', 'POST', `repos/${repo}/issues/${second}/comments`, '-f', `body=${body}`);
  gh('-X', 'PATCH', `repos/${repo}/issues/${second}`, '-f', 'state=closed');
  console.log(`Closed #${second}.`);
} else {
  const issue = JSON.parse(gh(`repos/${repo}/issues/${first}`));
  console.log(`#${issue.number} ${issue.title}\n\n${issue.body}`);
  const path = issue.body?.match(/Screenshot path: `([^:`]+):([^`]+)`/);
  if (path) {
    const json = JSON.parse(gh(`repos/${repo}/contents/${path[2]}?ref=${path[1]}`));
    const file = `/tmp/feedback-${issue.number}.jpg`;
    writeFileSync(file, Buffer.from(json.content, 'base64'));
    console.log(`\nScreenshot saved to ${file}`);
  }
}
