# Changelog

## 1.0.0-rc.0

A rewrite for Expo SDK 58.

### Breaking changes

- New API. See [Migrating from 0.x](https://anhtuank7c.github.io/expo-stt/reference/migration/).
- Android uses `SpeechRecognizer` instead of Google's dialog and needs the microphone permission.
- Requires Expo SDK 58.

### Added

- Web support.
- `listen()`: one phrase, one `await`.
- `useHoldToTalk`: hold a button to talk, release to send, slide to cancel.
- `useSpeechRecognition`, `useSpeechVolume` and `useSpeechPermissions` hooks.
- Options: `locale`, `continuous`, `interimResults`, `maxAlternatives`, `silenceTimeout`,
  `contextualStrings`, `punctuation` and `requiresOnDeviceRecognition`.
- `start()` asks for permission.
- `getCapabilities()` and `getSupportedLocalesAsync()`.
- Error codes shared by all platforms.
- Interim results, `stop` and `abort` on Android.

### Fixed

- Android did not compile on the main branch.
- iOS did not request the microphone permission.
- iOS stayed stuck when the audio engine failed to start, and never restored other apps' audio.
- iOS forced on-device recognition, even for languages that do not support it.
- A late callback of a previous session could end the current one.

### Known limitations

- iOS compiles, but speech recognition has not been tested on a device yet.
