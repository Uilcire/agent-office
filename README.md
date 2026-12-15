# Agent Office

A little pixel-art office staffed by cats: each desk is an AI teammate with its own name, job, personality and look (one of twelve cat breeds, with a coat, eye color, signature collar and an extra such as glasses or a bell). Click a desk (or use the Chats tab) to talk to that teammate one-to-one, or open a meeting room, where several teammates sit around a conference table and answer in turn.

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

## How adoption works

Every teammate is a cat, and new ones join by adoption. You adopt by talking to Harper, the HR cat, who has the first desk. Describe the role, what the cat should be able to do, what it may and may not have access to, and the expertise it needs. Harper asks a few questions, screens the candidate like HR would, and writes up an adoption file: a name, a job title, a resume (what they can do, their skills, their qualities, their access, and HR's screening note) and the brief they will work from. Ask for changes until it fits, shuffle or customise the cat's look if you like, then press Adopt on the card. Nobody is adopted until you press it. The new teammate works from the brief and the resume, and starts with the same AI provider and model as Harper. Harper needs an AI provider; without one, "fill in the adoption form yourself" still works.

The adoption chat is kept in the browser, not on the server, and is cleared once you adopt.

## How a meeting room works

A room is a group chat. When you send a message, the teammates answer one after another in seat order, and each one sees what the ones before it said. Writing `@name` asks only that teammate. A teammate with nothing to add stays quiet. "Let them keep talking" runs one more round without a new message from you.

## Where things live

| Path | What it is |
| --- | --- |
| `src/` | The web app (React): the office floor, chat, forms, settings |
| `src/pixel/` | The pixel art: the cat sprite (`character.tsx`), furniture, and the helpers that draw them |
| `worker/` | The server: API routes (`index.ts`), database (`db.ts`), calls to providers (`llm.ts`), what each bot is told (`conversation.ts`), the HR interviewer (`hr.ts`) |
| `shared/types.ts` | Types and constants used by both sides |
| `cloudflare.config.ts` | Server config: entry point, static assets, the database binding |
| `.cloudflare/` | Local data and build output. Not in git. The local database, including saved API keys, is under `.cloudflare/state/` |

The server runs on the Cloudflare Workers runtime, locally through the Cloudflare Vite plugin. Bots, rooms, messages and settings are stored in a D1 (SQLite) database. API keys are kept on the server and are never sent back to the browser.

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
