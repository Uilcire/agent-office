# Agent Office

A calm little office app: each card is an AI teammate with its own name, job, personality and look (one of 24 character avatars, from a mustached analyst to a wizard, a robot or an alligator, in their signature color). Click a card (or use the Chats tab) to talk to that teammate one-to-one, or open a task force, a small group chat about one project where several teammates answer in turn.

Teammates think with whichever AI provider you give them: Claude, or any provider with an OpenAI-compatible API (DeepSeek, GLM, Kimi, Grok, OpenAI, OpenRouter and others). You add a provider and its API key in Settings, then pick a provider and model for each teammate.

## Run it on your own computer

Agent Office is meant to run locally: each person runs their own copy on localhost, with their own API keys. There is no shared public site to sign up on.

You need [Node.js](https://nodejs.org) 22.12 or newer (20.19+ also works) and git.

```bash
git clone https://github.com/Uilcire/agent-office.git
```

```bash
cd agent-office
```

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5180 and add your API key (see below). Your teammates, chats and keys are saved in a local database under `.cloudflare/state/`, on your computer only. To use it from a phone on the same Wi-Fi, open the `Network` address that the dev command prints (for example `http://192.168.x.x:5180`).

A teammate with no provider answers with a canned demo line, so the office and the task forces can be tried before adding a key.

## Bring your own API key

Agent Office ships with no AI key of its own. Each person who runs it adds their own key in **Settings > AI providers**: pick a provider from the list (Claude, DeepSeek, GLM, OpenAI, Kimi, Grok, OpenRouter, or any other OpenAI-compatible API), paste the key, and save. The form links to the provider's own key page, and the key is checked with the provider before it is saved. Until a key is added, the office shows a reminder and teammates give canned demo replies.

- **Web app on localhost:** keys are stored in your local database and are never sent back to the browser page.
- **If you deploy it yourself:** one deployment is one shared office, so anyone who can open it uses its saved keys. Keep a deployment private to yourself (for example behind Cloudflare Access); don't share it as a public site.
- **Phone app:** keys stay in the phone's keychain and are sent only to that provider.
- Usage is billed by each provider to the key's owner.

## How hiring works

New teammates join by hiring. You hire by talking to Harper from HR, who has the first desk. Say who you need in a sentence or two. Harper does not interview you first: the reply already carries candidates, and where your request left something open, each candidate makes a different choice, so picking one answers the question. Harper may add a closing offer ("if you want a gentler tone, say so"), which you can ignore.

- **One teammate:** Harper proposes two or three alternatives. Each card shows what sets that candidate apart, and opens to the full file: a resume (what they can do, their skills, their qualities, their access, and HR's screening note) and the brief they will work from. Press Hire on the one you want.
- **A team:** describe a project, or ask for a team, and Harper proposes the people who would work on it together, with a Verifier to check the work. "Hire all" hires everyone and puts them in a task force named for the project. You can also hire them one at a time; the task force is made when the second one joins. Once the whole team is hired, Harper opens the task force with a brief ("the boss wants ..., done means ..., @Priya please start with ..."), which you can read under the team's cards before hiring, and the teammate best placed to start answers it: the one Harper names, otherwise whoever the task force's usual who-speaks-next call picks.

Ask for changes until it fits; only Harper's newest proposal can be hired. Nobody is hired until you press a Hire button. New teammates start with the same AI provider and model as Harper. Harper needs an AI provider; without one, "fill in the hiring form yourself" still works.

The hiring chat is kept in the browser, not on the server, and is cleared once you hire.

## How a meeting room works

A room is a group chat that runs like a real meeting. Everyone sees the whole conversation. When you send a message, the most relevant teammate answers first, then whoever is most relevant to what was just said, and so on until nobody has more to add. Not everyone has to speak.

- A quick, cheap model call picks each next speaker (Claude Haiku when the room has a Claude provider, otherwise the first seated teammate's own model). Without any provider, teammates go in seat order.
- Writing `@name` gives that teammate the floor first. A teammate can bring in another the same way, by writing `@name` in their reply.
- A teammate with nothing to add replies `[pass]` (or nothing), and the chat hides it.
- A round stops after at most twice as many turns as there are teammates (between 4 and 12). "Let them keep talking" starts another one without a new message from you.

## Dictation

The microphone next to the chat input turns speech into text. Tap it, talk, tap again, and the words land in the message box for you to edit and send. It uses the key of a saved DeepSeek provider with DeepSeek's speech-to-text API (up to two minutes per recording; the language is detected automatically). Other speech APIs can be added in `shared/speech.ts`.

## Where things live

| Path | What it is |
| --- | --- |
| `src/` | The web app (React): the office floor, chat, forms, settings |
| `src/components/Face.tsx` | A teammate's avatar, drawn from the vector heads in `shared/faces.ts` |
| `worker/` | The server: API routes (`index.ts`), database (`db.ts`), calls to providers (`llm.ts`), what each bot is told (`conversation.ts`), HR, who proposes candidates and teams (`hr.ts`) |
| `shared/types.ts` | Types and constants used by both sides, and by the phone app |
| `shared/speech.ts` | Dictation: which speech-to-text APIs exist and which saved provider each one uses |
| `mobile/` | The iPhone app for Expo Go: the same office, with the server's job done on the phone |
| `cloudflare.config.ts` | Server config: entry point, static assets, the database binding |
| `.cloudflare/` | Local data and build output. Not in git. The local database, including saved API keys, is under `.cloudflare/state/` |

The server runs on the Cloudflare Workers runtime, locally through the Cloudflare Vite plugin. Bots, rooms, messages and settings are stored in a D1 (SQLite) database. API keys are kept on the server and are never sent back to the browser.

## Phone app (Expo Go)

`mobile/` is an iPhone version of the office that runs in the Expo Go app, with no server: teammates, chats and API keys are stored on the phone, and the phone calls the AI providers directly. Its data is separate from the web app's.

To open it: install **Expo Go** from the App Store, sign in with the Expo account that owns the project, and open **Agent Office** under Projects (or scan the QR code in `mobile/README.md`). New versions are published from `mobile/` with `npm run publish -- "summary"`; see `mobile/CLAUDE.md`.

## Other commands

```bash
npm run typecheck
```

```bash
npm run build
```

## Milestones

1. **Office, bots and chat, running locally** (done): hire, edit and remove teammates, one-to-one streaming chat, phone layout.
2. **Any provider, characters, meeting rooms** (done): several AI providers, character avatars (pixel art at first, smooth vector heads since December 2026), group rooms.
3. **Remote access**: sign-in, deploy to Cloudflare so it runs on a server and works from anywhere, install to the iPhone home screen.
4. **Tools and memory**: web search, working on tasks together, a separate memory for each teammate.

## License

MIT. See [LICENSE](LICENSE).
