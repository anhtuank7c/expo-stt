# expo-stt

[English](README.md) | **Tiếng Việt**

Chuyển giọng nói thành văn bản cho Expo, với một API nhỏ chạy giống nhau trên iOS, Android và web.

**[Tài liệu với demo chạy thật và code để copy →](https://anhtuank7c.github.io/expo-stt/vi/)**

```ts
import { listen } from 'expo-stt';

const { transcript } = await listen({ locale: 'vi-VN' });
```

## Thấy gì được nấy

Mỗi demo là một file trong [`example/scenes/`](example/scenes). Trang tài liệu chạy chính file đó và in nó ra: copy về là có đúng thứ bạn vừa thấy.

<table>
  <tr>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/vi/examples/notes/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/notes.png" width="200" alt="Ghi chú bằng giọng nói"><br><b>Ghi chú bằng giọng nói</b></a><br>Đọc chính tả không sợ ngắt quãng: nghe liên tục cho tới khi bạn dừng.</td>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/vi/examples/search/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/search.png" width="200" alt="Tìm kiếm bằng giọng nói"><br><b>Tìm kiếm bằng giọng nói</b></a><br>Một câu, một await: kết quả của listen() được đưa vào ô tìm kiếm.</td>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/vi/examples/chat/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/chat.png" width="200" alt="Giữ để nói"><br><b>Giữ để nói</b></a><br>Giữ để nói, thả để gửi, trượt sang trái để huỷ.</td>
  </tr>
  <tr>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/vi/examples/commands/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/commands.png" width="200" alt="Ra lệnh bằng giọng nói"><br><b>Ra lệnh bằng giọng nói</b></a><br>Nhà thông minh: thử lần lượt các phương án cho tới khi có một câu lệnh hợp lệ.</td>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/vi/examples/form/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/form.png" width="200" alt="Điền form rảnh tay"><br><b>Điền form rảnh tay</b></a><br>Hỏi lần lượt từng câu, chỉ bằng một vòng for.</td>
    <td align="center" width="240"><a href="https://anhtuank7c.github.io/expo-stt/vi/examples/practice/"><img src="https://raw.githubusercontent.com/anhtuank7c/expo-stt/main/docs/demo/practice.png" width="200" alt="Luyện phát âm"><br><b>Luyện phát âm</b></a><br>Từng từ sáng lên khi bạn đọc, sau đó chấm điểm.</td>
  </tr>
</table>

## Cài đặt

```sh
npx expo install expo-stt@next
```

`1.0.0-rc.0` là bản thử nghiệm: thiếu `@next` sẽ cài 0.0.3, có API khác. Trên iOS code đã biên dịch được, nhưng phần nhận dạng giọng nói chưa được thử trên máy thật.

```json
{ "expo": { "plugins": ["expo-stt"] } }
```

Expo SDK 58 trở lên, trong [development build](https://docs.expo.dev/develop/development-builds/introduction/). Không chạy trong Expo Go.

## Trình duyệt

| Trình duyệt | Nhận dạng giọng nói |
| --- | --- |
| Chrome, Edge | Dùng được ngay. Chrome gửi âm thanh tới Google |
| Firefox | Yêu cầu tải thêm gói ngôn ngữ, sau đó dùng được |
| Khác | Kiểm tra bằng `getCapabilities().recognition`. Nếu không có, `start()` và `listen()` reject với `service-unavailable` |

Trang web cần HTTPS hoặc localhost.

## Sử dụng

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

| Bạn muốn | Dùng |
| --- | --- |
| Một câu | [`listen()`](https://anhtuank7c.github.io/expo-stt/vi/reference/api/#listen) |
| Màn hình hiển thị lời đang nói | [`useSpeechRecognition()`](https://anhtuank7c.github.io/expo-stt/vi/reference/api/#usespeechrecognition) |
| Nút giữ để nói | [`useHoldToTalk()`](https://anhtuank7c.github.io/expo-stt/vi/reference/api/#useholdtotalk) |
| Sóng âm | [`useSpeechVolume()`](https://anhtuank7c.github.io/expo-stt/vi/reference/api/#usespeechvolume) |
| Toàn quyền kiểm soát ngoài React | [`start()`, `stop()`, `abort()`, `addListener()`](https://anhtuank7c.github.io/expo-stt/vi/reference/api/#start) |

[API](https://anhtuank7c.github.io/expo-stt/vi/reference/api/) · [Nền tảng](https://anhtuank7c.github.io/expo-stt/vi/reference/platforms/) · [Nâng cấp từ 0.x](https://anhtuank7c.github.io/expo-stt/vi/reference/migration/) · [Kiến trúc](docs/vi/ARCHITECTURE.md) · [Đóng góp](CONTRIBUTING.md)

## Giấy phép

MIT © [Tuan Nguyen Anh](https://anhtuank7c.github.io)
