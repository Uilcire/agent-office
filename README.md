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

A teammate with no provider answers with a canned demo line, so the office and the meeting rooms can be tried before adding a key.

## Deploy (use it from anywhere)

Every push to `main` deploys the office to Cloudflare through `.github/workflows/deploy.yml`. The first deploy also creates the `agent-office` D1 database. Once deployed, the server refuses every `/api` request that Cloudflare Access has not signed in, so the office stays locked until Access is on.

One-time setup:

1. **Cloudflare account**: sign up at dash.cloudflare.com (free plan).
2. **Account ID**: on the Workers & Pages page, copy the Account ID.
3. **API token**: My Profile, API Tokens, Create Token, template "Edit Cloudflare Workers". Add the permission Account, D1, Edit. Create it and copy it.
4. **GitHub secrets**: in this repo, Settings, Secrets and variables, Actions. Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
5. **First deploy**: Actions tab, Deploy, Run workflow (or push to `main`). The log ends with the `https://agent-office.<you>.workers.dev` address.
6. **Lock it**: in Cloudflare, Workers & Pages, agent-office, Access tab, Protect this Worker behind Access, All traffic, policy "Cloudflare account", Apply Access. Sign-in is then a one-time code sent to your Cloudflare email.

**Phone home screen**: open the address in Safari, sign in, tap Share, Add to Home Screen. On Android, Chrome's menu, Add to Home screen.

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
3. **Remote access** (in progress): deploy to Cloudflare behind Cloudflare Access sign-in, install to the phone home screen.
4. **Tools and memory**: web search, working on tasks together, a separate memory for each teammate.
