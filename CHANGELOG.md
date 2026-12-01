# Changelog

## 1.0.0-rc.0

A rewrite for Expo SDK 58. See "Migrating from 0.x" in the README.

### Breaking changes

- New API: `start`, `stop`, `abort`, `addListener` and permission functions. The 0.x functions are gone.
- Android uses `SpeechRecognizer` instead of Google's dialog and needs the microphone permission.
- Requires Expo SDK 58.

### Added

- Web support.
- `locale`, `interimResults`, `maxAlternatives` and `requiresOnDeviceRecognition` options.
- `useSpeechRecognition` and `usePermissions` hooks.
- Error codes shared by all platforms.
- Interim results, `stop` and `abort` on Android.

### Fixed

- Android did not compile on the main branch.
- iOS did not request the microphone permission.
- iOS stayed stuck when the audio engine failed to start, and never restored other apps' audio.
- iOS forced on-device recognition, even for languages that do not support it.
- A late callback of a previous session could end the current one.
