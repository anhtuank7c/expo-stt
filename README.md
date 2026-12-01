# expo-stt

**English** | [Tiếng Việt](README.vi.md)

Speech to text for Expo, with one small API that behaves the same on iOS, Android and web.

**[Documentation with live demos and copyable code →](https://anhtuank7c.github.io/expo-stt/)**

```ts
import { listen } from 'expo-stt';

const { transcript } = await listen({ locale: 'en-US' });
```

## What you see is what you get

Each demo is one file in [`example/scenes/`](example/scenes). The documentation runs that file and prints it: copy it, and you have what you saw.

<table>
  <tr>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/examples/notes/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/notes.png" width="200" alt="Voice notes"><br><b>Voice notes</b></a><br>Dictation that survives pauses: it keeps listening until you stop it.</td>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/examples/search/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/search.png" width="200" alt="Voice search"><br><b>Voice search</b></a><br>One phrase, one await: the result of listen() goes into the search field.</td>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/examples/chat/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/chat.png" width="200" alt="Hold to talk"><br><b>Hold to talk</b></a><br>Hold to speak, release to send, slide left to cancel.</td>
  </tr>
  <tr>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/examples/commands/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/commands.png" width="200" alt="Voice commands"><br><b>Voice commands</b></a><br>A smart home that tries every alternative until one makes sense.</td>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/examples/form/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/form.png" width="200" alt="Hands-free form"><br><b>Hands-free form</b></a><br>Asks one question after the other, with a plain for loop.</td>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/examples/practice/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/practice.png" width="200" alt="Pronunciation"><br><b>Pronunciation</b></a><br>Words light up while you read them, then you get a score.</td>
  </tr>
</table>

## Install

```sh
npx expo install expo-stt@next
```

`1.0.0-rc.0` is a release candidate: without `@next` you get 0.0.3, which has a different API. On iOS it compiles, but speech recognition has not been tested on a device yet.

```json
{ "expo": { "plugins": ["expo-stt"] } }
```

Expo SDK 58 or newer, in a [development build](https://docs.expo.dev/develop/development-builds/introduction/). Not in Expo Go.

## Browsers

| Browser | Speech recognition |
| --- | --- |
| Chrome, Edge | Works right away. Chrome sends the audio to Google |
| Firefox | Asks to download a language pack first, then works |
| Others | `getCapabilities().recognition` tells. Without it, `start()` and `listen()` reject with `service-unavailable` |

The page needs HTTPS or localhost.

## Use

```tsx
import { useSpeechRecognition } from 'expo-stt';

function Dictation() {
  const { transcript, isActive, toggle, error } = useSpeechRecognition({ continuous: true });

  return (
    <>
      <Text>{transcript}</Text>
      {error && <Text>{error.code}</Text>}
      <Button title={isActive ? 'Stop' : 'Speak'} onPress={() => void toggle()} />
    </>
  );
}
```

| You want | Use |
| --- | --- |
| One phrase | [`listen()`](https://anhtuank7c.github.io/expo-stt/reference/api/#listen) |
| A screen that shows what is said | [`useSpeechRecognition()`](https://anhtuank7c.github.io/expo-stt/reference/api/#usespeechrecognition) |
| A button to hold while talking | [`useHoldToTalk()`](https://anhtuank7c.github.io/expo-stt/reference/api/#useholdtotalk) |
| A waveform | [`useSpeechVolume()`](https://anhtuank7c.github.io/expo-stt/reference/api/#usespeechvolume) |
| Full control outside of React | [`start()`, `stop()`, `abort()`, `addListener()`](https://anhtuank7c.github.io/expo-stt/reference/api/#start) |

[API](https://anhtuank7c.github.io/expo-stt/reference/api/) · [Platforms](https://anhtuank7c.github.io/expo-stt/reference/platforms/) · [Migrating from 0.x](https://anhtuank7c.github.io/expo-stt/reference/migration/) · [Architecture](docs/en/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md)

## License

MIT © [Tuan Nguyen Anh](https://anhtuank7c.github.io)
