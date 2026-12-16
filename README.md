# Agent Office

A little pixel-art office: each desk is an AI teammate with its own name, job, personality and look (one of 24 pixel game characters, from a mustached analyst to a wizard, a robot or an alligator, worn in their signature color). Click a desk (or use the Chats tab) to talk to that teammate one-to-one, or open a meeting room, where several teammates sit around a conference table and answer in turn.

Teammates think with whichever AI provider you give them: Claude, or any provider with an OpenAI-compatible API (DeepSeek, GLM, Kimi, Grok, OpenAI, OpenRouter and others). You add a provider and its API key in Settings, then pick a provider and model for each teammate.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5180. To use it from a phone on the same Wi-Fi, open the `Network` address that the dev command prints (for example `http://192.168.x.x:5180`).

A teammate with no provider answers with a canned demo line, so the office and the meeting rooms can be tried before adding a key.

## How hiring works

New teammates join by hiring. You hire by talking to Harper from HR, who has the first desk. Describe the role, what they should be able to do, what they may and may not have access to, and the expertise it needs. Harper asks a few questions, screens the candidate like HR would, and writes up a candidate file: a name, a job title, a resume (what they can do, their skills, their qualities, their access, and HR's screening note) and the brief they will work from. Ask for changes until it fits, shuffle or pick their character if you like, then press Hire on the card. Nobody is hired until you press it. The new teammate works from the brief and the resume, and starts with the same AI provider and model as Harper. Harper needs an AI provider; without one, "fill in the hiring form yourself" still works.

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
| `src/pixel/` | The pixel art: the character sprite (`character.tsx`, drawn from `shared/heroes.ts`), furniture, and the helpers that draw them |
| `worker/` | The server: API routes (`index.ts`), database (`db.ts`), calls to providers (`llm.ts`), what each bot is told (`conversation.ts`), the HR interviewer (`hr.ts`) |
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
2. **Any provider, pixel art, meeting rooms** (done): several AI providers, pixel-art characters and office, group rooms shown as a conference room.
3. **Remote access**: sign-in, deploy to Cloudflare so it runs on a server and works from anywhere, install to the iPhone home screen.
4. **Tools and memory**: web search, working on tasks together, a separate memory for each teammate.
