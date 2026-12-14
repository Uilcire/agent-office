# Agent Office on the iPhone

The same office as the web app, as an app you open in **Expo Go**. It needs no server: teammates, chats and API keys are stored on the phone, and the phone talks to the AI providers directly. Its data is separate from the web app's.

## Open it

1. Install **Expo Go** from the App Store and sign in with the Expo account that owns the project.
2. Open **Agent Office** under Projects in Expo Go, or scan this code with the iPhone camera:

   ![QR code that opens the latest version in Expo Go](assets/expo-go-qr.png)

   The same link as text: `exp://u.expo.dev/ab5f29fc-98af-4f89-9cd8-35cd94e071c2?runtime-version=1.0.0&channel-name=main`
3. After the first time, the app is in Expo Go's recently opened list. To get a new version, close the app fully and open it again.

## Send feedback from the phone

Tap **Feedback** in the tab bar (or at the top of a chat). It takes a screenshot of the screen you are on, lets you type or dictate a note, and files it as a GitHub issue labeled `feedback` on this repo for Claude to pick up.

The first time, it asks for a GitHub token (fine-grained, with Issues and Contents set to read and write on this repo). Voice notes also ask for an OpenAI key once. Both are kept in the phone's keychain.

## Add an AI provider

Settings, then Add provider, then paste an API key. Until then every teammate answers with a canned demo line.

## For development

See `CLAUDE.md` in this folder.
