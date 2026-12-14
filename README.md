# Agent Office

A little pixel-art office where each desk is an AI teammate with its own name, job, personality and pixel portrait. Click a desk (or use the Chats tab) to talk to that teammate one-to-one, or open a meeting room, where several teammates sit around a conference table and answer in turn.

Teammates think with whichever AI provider you give them: Claude, or any provider with an OpenAI-compatible API (DeepSeek, GLM, Kimi, Grok, OpenAI, OpenRouter and others). You add a provider and its API key in Settings, then pick a provider and model for each teammate.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5180. To use it from a phone on the same Wi-Fi, open the `Network` address that the dev command prints (for example `http://192.168.x.x:5180`).

### From a phone, with no computer

The repo opens in GitHub Codespaces, a computer in the cloud that runs the app for you:

1. On github.com, open this repo, pick the branch to test, then tap **Code**, the **Codespaces** tab, and **Create codespace**.
2. Wait a few minutes the first time while it installs. The app then starts on its own.
3. Open the **Ports** tab and tap the globe next to port 5180, or open `https://<codespace-name>-5180.app.github.dev`. The link only works for your GitHub account.

Stop the codespace when you're done (github.com/codespaces), so it doesn't use up free hours. Keys and chats saved there stay in that codespace only.

A teammate with no provider answers with a canned demo line, so the office and the meeting rooms can be tried before adding a key.

## How a meeting room works

A room is a group chat. When you send a message, the teammates answer one after another in seat order, and each one sees what the ones before it said. Writing `@name` asks only that teammate. A teammate with nothing to add stays quiet. "Let them keep talking" runs one more round without a new message from you.

## Where things live

| Path | What it is |
| --- | --- |
| `src/` | The web app (React): the office floor, chat, forms, settings |
| `src/pixel/` | The pixel art: characters, furniture, and the helpers that draw them |
| `worker/` | The server: API routes (`index.ts`), database (`db.ts`), calls to providers (`llm.ts`), what each bot is told (`conversation.ts`) |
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
