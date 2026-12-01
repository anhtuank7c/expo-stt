# expo-stt

Speech-to-text for Expo, with one small API that behaves the same on iOS, Android and web.

![Demo of the previous version](demo.png)

> This is an unofficial module. It contains native code, so it does not run in Expo Go: use a
> [development build](https://docs.expo.dev/develop/development-builds/introduction/).

## Requirements

Expo SDK 58 or newer: iOS 16.4+, Android 7+.

## Installation

```sh
npx expo install expo-stt
```

Add the config plugin to `app.json`. Both options are optional.

```json
{
  "expo": {
    "plugins": [
      [
        "expo-stt",
        {
          "microphonePermission": "Allow $(PRODUCT_NAME) to access your microphone",
          "speechRecognitionPermission": "Allow $(PRODUCT_NAME) to use speech recognition"
        }
      ]
    ]
  }
}
```

Then rebuild the app with `npx expo run:ios` or `npx expo run:android`.

In a bare React Native project, [install Expo modules](https://docs.expo.dev/bare/installing-expo-modules/),
add `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription` to `Info.plist`, and
run `npx pod-install`. Android needs no configuration.

## Usage

```tsx
import { usePermissions, useSpeechRecognition } from 'expo-stt';

function Dictation() {
  const [permission, requestPermission] = usePermissions();
  const { status, transcript, error, start, stop } = useSpeechRecognition({ locale: 'vi-VN' });

  const onPress = async () => {
    if (status === 'listening') return stop();
    const { granted } = permission?.granted ? permission : await requestPermission();
    if (granted) await start();
  };

  return (
    <>
      <Button title={status === 'listening' ? 'Stop' : 'Speak'} onPress={onPress} />
      <Text>{transcript}</Text>
      {error && <Text>{error.code}</Text>}
    </>
  );
}
```

Outside of React, use the functions and events directly:

```ts
import * as ExpoStt from 'expo-stt';

const subscription = ExpoStt.addListener('result', ({ transcript, isFinal }) => {});
try {
  await ExpoStt.start({ locale: 'en-US' });
} catch (error) {
  console.warn(error.code); // a SpeechErrorCode
}
```

## API

| Function                     | Description                                                               |
| ---------------------------- | ------------------------------------------------------------------------- |
| `start(options?)`            | Resolves once listening. Rejects with a `SpeechErrorCode`.                |
| `stop()`                     | Stops listening and delivers the final result.                            |
| `abort()`                    | Stops listening and drops the result.                                     |
| `isAvailable()`              | Whether there is a speech recognizer.                                     |
| `getSupportedLocalesAsync()` | Locales the recognizer reports. Empty when the platform cannot tell.      |
| `getPermissionsAsync()`      | Microphone and, on iOS, speech recognition permission.                    |
| `requestPermissionsAsync()`  | Asks for them.                                                            |
| `usePermissions()`           | The same as a hook.                                                       |
| `useSpeechRecognition()`     | Drives a session from a component, and aborts it on unmount.              |
| `addListener(name, fn)`      | Listens to an event.                                                      |

### Options

| Option                        | Default       | Description                                       |
| ----------------------------- | ------------- | ------------------------------------------------- |
| `locale`                      | device locale | BCP-47 tag such as `vi-VN`.                       |
| `interimResults`              | `true`        | Emit results while the user is speaking.          |
| `maxAlternatives`             | `1`           | Upper bound for `alternatives`.                   |
| `requiresOnDeviceRecognition` | `false`       | Reject instead of sending audio to a server.      |

### Events

| Event    | Payload                                 |
| -------- | --------------------------------------- |
| `start`  |                                         |
| `result` | `{ transcript, alternatives, isFinal }` |
| `error`  | `{ code, message }`                     |
| `end`    | `{ reason }`                            |

- A session that emits `start` emits exactly one `end`, whose reason is `completed`, `aborted` or
  `error`. An `error` event comes right before it.
- A session that fails before `start` emits nothing: `start()` rejects.
- A session covers one utterance. It ends by itself when the user stops talking.
- Going to the background ends the session on iOS and Android, with the error `interrupted`.

### Error codes

`not-allowed`, `language-not-supported`, `no-speech`, `network`, `audio-capture`, `busy`,
`interrupted`, `service-unavailable`, `aborted` and `unknown`.

### Platform notes

- **Android**: on-device recognition requires Android 12, listing locales Android 13. Recognition is
  done by a service on the device, usually Google's, whose quality and languages vary.
- **iOS**: audio may be sent to Apple unless `requiresOnDeviceRecognition` is set.
- **Web**: needs a browser with the
  [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) and a secure
  context. Chrome sends the audio to Google. Locales cannot be listed.

## Migrating from 0.x

| 0.x                                                | 1.0                                                 |
| -------------------------------------------------- | --------------------------------------------------- |
| `startSpeech(): boolean`                           | `start(options): Promise<void>`                     |
| `stopSpeech()`                                     | `stop()`                                            |
| `cancelSpeech()`, `destroySpeech()`                | `abort()`                                           |
| `checkRecognitionPermission()`                     | `getPermissionsAsync()`                             |
| `requestRecognitionPermission()`                   | `requestPermissionsAsync()`                         |
| `addOnSpeechResultListener(({ value }) => …)`      | `addListener('result', ({ transcript }) => …)`      |
| `addOnSpeechErrorListener(({ cause }) => …)`       | `addListener('error', ({ code, message }) => …)`    |
| `addOnSpeechCancelledListener`                     | `addListener('end', ({ reason }) => …)`             |

Android no longer shows Google's dialog. Your app draws its own UI and **must request the microphone
permission**.

## Contributing

```sh
npm install
npm run lint && npm run typecheck && npm test
cd example && npm install && npx expo run:android
```

The session rules are implemented in `SpeechSession.ts`, `.kt` and `.swift`. Change all three,
together with their tests.

## Author

Tuan Nguyen Anh — https://anhtuank7c.github.io
