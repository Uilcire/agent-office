# Agent Office, phone app

This folder is the iPhone version of Agent Office, an Expo app that Eric tests in **Expo Go** (App Store build, no custom native code). Run every command below from `mobile/`.

## How it relates to the web app

The web app (`../src`, `../worker`) needs a server. The phone app does not: the server's job runs on the phone.

| Web | Phone | Notes |
| --- | --- | --- |
| `worker/db.ts` (D1) | `src/core/db.ts` (expo-sqlite) | Same tables. API keys go to the keychain (expo-secure-store), not the database. |
| `worker/llm.ts` (Anthropic SDK) | `src/core/llm.ts` (`expo/fetch`, streaming) | Calls providers straight from the phone. |
| `worker/index.ts` + `src/api.ts` | `src/core/engine.ts` | Same checks, same stream events. |
| `worker/speech.ts` + `src/components/DictationButton.tsx` | `src/core/speech.ts` + `src/ui/DictationButton.tsx` | Dictation. Speech backends are listed in `../shared/speech.ts`. The phone records WAV with expo-audio (iOS only). |
| `worker/conversation.ts`, `src/avatar.ts` | `src/core/conversation.ts`, `src/core/avatar.ts` | Copies. Keep them in step. |
| `src/store.ts` | `src/store.ts` | Same hook, imports the engine. |
| `worker/hr.ts`, `src/hr.ts`, `src/components/HrPane.tsx` | `src/core/hr.ts`, `src/hr.ts`, `src/screens/HrScreen.tsx` | Hiring through Harper from HR, who answers with a few alternative candidates or a whole team (hired into a task force, which Harper opens with a brief that the most relevant teammate answers). `core/hr.ts` is a copy of `worker/hr.ts`; the chat is kept in the settings table instead of localStorage. |
| `src/components/*` | `src/ui/*`, `src/screens/*` | Screens rebuilt with React Native views. Teammates are smooth vector heads drawn from `../shared/faces.ts` (`src/components/Face.tsx` on the web, `src/ui/Face.tsx` here); old person and cat avatars are converted by `../shared/avatar.ts`. |
| `shared/tools.ts` used by `worker/llm.ts`, `src/components/FilesView.tsx` | `shared/tools.ts` used by `src/core/llm.ts`, `src/screens/FilesScreen.tsx` | Teammates' tools: free web search (Keenable keyless tier), reading web pages, and the shared Markdown file workspace (`files` table). The Files tab shows and edits it. |
| `src/components/Look.tsx` | `src/ui/Look.tsx` | The look preview, Shuffle look and pickers on the hire sheet. |
| Inter from @fontsource-variable | `fonts` in `src/ui/theme.ts`, loaded with `useFonts` in `App.tsx` | Inter everywhere. Calm office look: white cards on warm grey, 1pt borders, rounded corners, one indigo accent (`colors.accent`). |

`../shared/types.ts` is imported by both (see `metro.config.js`). When a feature changes in the web app, make the same change here, and the other way round.

The phone's data (teammates, chats, keys) lives only on the phone and is separate from the web app's database.

## Phone-first loop

1. Edit, then `npm run typecheck`. Commit and push.
2. `EXPO_NO_TELEMETRY=1 npm run publish -- "one-line summary"`. It refuses uncommitted changes, unpushed commits, and a branch that lacks another branch's phone changes (see "One channel, one app" below). It bakes the commit SHA into the bundle, and prints `expoGoLink` (this exact update) and `latestLink` (always the newest update on the `main` channel).
3. Reply to Eric with the one-line summary. He keeps `latestLink` in Expo Go's Recents, so tell him to close and reopen the app; send `expoGoLink` only when he needs that exact version.
4. Feedback arrives as GitHub issues labeled `feedback` on `Uilcire/agent-office`: `npm run feedback` lists them, `npm run feedback -- <n>` shows one and saves its screenshot to `/tmp/feedback-<n>.jpg` (open it with the Read tool).
5. After the fix is published, `npm run feedback -- close <n> <sha>`.

The EAS project is `@uilcires-team/agent-office`. Publishing needs `EXPO_TOKEN` and network access to expo.dev, api.expo.dev and u.expo.dev.

## One channel, one app

Every publish replaces the whole app on the single `main` channel that Eric opens. It does not add to what is there. So a publish from a branch that lacks another branch's changes makes those changes vanish from his phone. This happened on 2026-12-14: publishing the edge swipe removed the dictation mic that another branch had just published.

- **Before publishing, your branch must contain every change to `mobile/` on every other branch on GitHub**, open pull requests and `main` included. Merge them in (`git fetch origin <branch> && git merge FETCH_HEAD`), run `npm run typecheck`, push, then publish.
- `npm run publish` enforces this with `scripts/check-branches.mjs`, which also requires your commits to be pushed so other branches can pick them up. `npm run check-branches` runs the check alone.
- Always publish with `npm run publish`. Never call `scripts/publish.mjs` or `eas update` directly, and never weaken or skip the check to get a publish out.
- If the check names a branch you can't merge (conflicts you can't resolve safely, or work that is not ready for Eric to see), stop and tell Eric instead of publishing. `PUBLISH_IGNORE_BRANCHES` is only for a branch Eric has said is abandoned.
- After publishing, tell Eric which features the published version contains if more than one branch went into it.

## Rules

- **Expo Go only.** Before adding a dependency, check it is in `node_modules/expo/bundledNativeModules.json` (install that exact version) or is pure JavaScript. If it needs native code that Expo Go lacks, stop and tell Eric instead of adding it.
- Install with `npx expo install <pkg>`.
- Expo changes between SDK releases. Check the installed package's types in `node_modules` before using an Expo or React Native API from memory.
- The Feedback entry points are the tab bar's Feedback button and the one in the chat header (`<FeedbackProvider showButton={false}>` hides the floating one, which would cover the composer). Call `useFeedbackScreen('<Screen name>')` in every screen.
- Don't change `src/feedback/`, `scripts/publish.mjs`, `scripts/feedback.mjs` or `scripts/lib.mjs` unless asked; they come from `Uilcire/phone-dev-template` and are shared across projects. `scripts/check-branches.mjs` is this repo's own.
- Navigation is plain state in `App.tsx` (tab + open chat). Keep it that way unless the app grows enough to need Expo Router.
- To look at a screen without a phone: copy `mobile/` and `shared/` to a scratch folder, `npx expo install react-dom react-native-web` there, add `wasm` to Metro's `assetExts` and COOP/COEP headers (expo-sqlite's web build needs both), then `npx expo start --web` and take screenshots with Playwright. Don't commit those changes.
