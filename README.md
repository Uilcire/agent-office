# Agent Office

A little illustrated office where each desk is an AI teammate with its own name, job and personality. Click a desk (or use the Chats tab) to talk to that teammate. Replies come from Claude, using an Anthropic API key you paste into Settings.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5180. To use it from a phone on the same Wi-Fi, open the `Network` address that the dev command prints (for example `http://192.168.x.x:5180`).

Without an API key the teammates answer with a canned demo line, so the office can be tried before adding one.

## Where things live

| Path | What it is |
| --- | --- |
| `src/` | The web app (React): the office scene, chat, hire form, settings |
| `worker/` | The server: API routes, database access, calls to Claude |
| `shared/types.ts` | Types and constants used by both sides |
| `cloudflare.config.ts` | Server config: entry point, static assets, the database binding |
| `.cloudflare/` | Local data and build output. Not in git. The local database, including the saved API key, is under `.cloudflare/state/` |

The server runs on the Cloudflare Workers runtime, locally through the Cloudflare Vite plugin. Bots, messages and settings are stored in a D1 (SQLite) database. The API key is kept on the server and is never sent back to the browser.

## Other commands

```bash
npm run typecheck
```

```bash
npm run build
```

## Milestones

1. **Office, bots and chat, running locally** (done): hire, edit and remove teammates, one-to-one streaming chat, phone layout, API key in Settings.
2. **Remote access**: sign-in, deploy to Cloudflare so it works from anywhere, install to the iPhone home screen.
3. **Group rooms**: a meeting room where several teammates answer in one conversation.
