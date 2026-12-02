# HAZER Mobile

HAZER Pro Ultra — Persian-first AI assistant for Android and iOS, built with Expo, React Native and TypeScript.

## Features

- OpenAI and Gemini provider selection
- Text chat and image input
- Local conversation history with SQLite
- API keys stored on-device with Expo SecureStore
- Three visual themes: Obsidian Aurora, Titanium Graphite and Arctic Platinum
- Android release APK build using GitHub Actions

## Local development

Requirements: Node.js 22.13+ and Java 17 for Android builds.

```bash
npm install
npx expo start
```

## Build Android APK on GitHub

1. Open the repository's **Actions** tab.
2. Select **HAZER Android APK**.
3. Press **Run workflow**.
4. When the workflow finishes, download the **hazer-android-apk** artifact.

The APK is unsigned for store distribution and intended for testing.

## API setup

Open HAZER settings and enter your own OpenAI or Gemini API key. Keys are stored in the device's secure storage and are not committed to this repository. API requests, including selected images, are sent to the provider you choose. Provider usage may incur charges or be subject to provider limits.

## Privacy

Chat history is stored locally in the app's SQLite database. Removing the app may remove this local data. AI prompts and attached images are sent to the selected AI provider for processing. Do not enter secrets or sensitive personal information into prompts.

## Project separation

This repository is the independent mobile application and does not modify the HAZER desktop project.
