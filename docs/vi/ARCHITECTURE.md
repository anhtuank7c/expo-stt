# Kiến trúc

[English](../en/ARCHITECTURE.md) | **Tiếng Việt** <!-- langs -->

Các bộ nhận dạng giọng nói rất khác nhau: về thread, về lỗi, về việc ai quyết định khi nào hết câu. Tài liệu này mô tả cách `expo-stt` làm cho chúng hoạt động giống nhau, và lý do của từng lựa chọn.

Nguồn sơ đồ: [`expo-stt.vi.drawio`](../diagrams/expo-stt.vi.drawio). Mở được bằng [app.diagrams.net](https://app.diagrams.net), draw.io desktop, hoặc extension Draw.io của VS Code.

## Các lớp

![Kiến trúc](../diagrams/svg/vi/1-architecture.svg)

| Lớp | Trách nhiệm | Không biết gì về |
| --- | --- | --- |
| `useHoldToTalk` | Cử chỉ: nhấn, trượt, thả | Bộ nhận dạng |
| `useSpeechRecognition`, `listen` | Biến event thành state của React, hoặc thành một promise | Nền tảng |
| `controller` | Giữ phiên duy nhất, xin quyền, chuyển event tới đúng chủ | Âm thanh |
| `ExpoSttModule` | Cầu nối với JavaScript, quyền, vòng đời app | Luật của phiên |
| `SpeechSession` | Luật: trạng thái, thứ tự event, ý nghĩa của lỗi | Âm thanh, nền tảng |
| `SpeechEngine` | Điều khiển bộ nhận dạng và micro, giữ các đồng hồ | JavaScript |

Trên web, engine nằm trong `ExpoSttModule.web.ts`.

## Luật của một phiên

Mọi thứ khác đều suy ra từ các luật này, đúng trên mọi nền tảng:

1. Phiên đã phát `start` sẽ phát đúng một `end`.
2. `error` đứng ngay trước `end` có lý do `error`.
3. Phiên lỗi trước `start` không phát event nào: `start()` bị reject.
4. Phiên đã kết thúc bỏ qua mọi thứ.
5. Bộ nhận dạng được giải phóng trước khi phát các event cuối, nên listener có thể start lại ngay trong `end`.

![Trạng thái của một phiên](../diagrams/svg/vi/2-states.svg)

`SpeechSession` cài đặt các luật đó mà không dùng API nào của nền tảng. Nó có ba bản, TypeScript, Kotlin và Swift, với cùng bộ test. Muốn dùng chung thì phải viết C++ cho khoảng 150 dòng: lặp lại rẻ hơn, miễn là bộ test luôn giống nhau.

Im lặng là ví dụ rõ nhất. Cùng một khoảng im lặng nghĩa là `no-speech` nếu bộ nhận dạng tự bỏ cuộc, là `completed` sau `stop()`, và không là gì cả trong phiên liên tục.

## Một câu

![listen()](../diagrams/svg/vi/3-listen.svg)

`listen()` là một phiên có chủ riêng. `controller` so chủ đó với chủ của phiên đang chạy, nên `listen()` không bao giờ thấy event của một hook, và hai hook không thấy event của nhau.

Mỗi event chỉ có một subscription tới module native, nằm trong `controller`. Nó xoá phiên *trước khi* chuyển `end`. Nếu mỗi listener tự subscribe, thứ tự sẽ phụ thuộc ai đăng ký trước, và start lại trong `end` sẽ có lúc lỗi `busy`.

## Phiên liên tục

![Phiên liên tục](../diagrams/svg/vi/4-continuous.svg)

Bộ nhận dạng kết thúc sau mỗi câu. Phiên liên tục tự mở câu kế tiếp, và với JavaScript đó vẫn là một phiên, có một `start` và một `end`.

| | Giữa hai câu |
| --- | --- |
| iOS | Micro vẫn mở, request mới thay request cũ |
| Android | Một `SpeechRecognizer` mới. Nếu dịch vụ còn bận, thử thêm tối đa 3 lần |
| Web | Một `SpeechRecognition` mới |

Khoảng nghỉ 150 ms tránh vòng lặp dồn dập khi bộ nhận dạng kết thúc ngay lập tức.

Hai đồng hồ bù cho những bộ nhận dạng không tự quyết định hoặc không trả lời. `silenceTimeout` đếm lại sau mỗi kết quả tạm và kết thúc câu. Sau đó bộ nhận dạng có 5 giây để đưa kết quả cuối: quá hạn thì kết quả tạm gần nhất trở thành kết quả cuối.

## Giữ để nói

![Giữ để nói](../diagrams/svg/vi/5-hold-to-talk.svg)

Mỗi lần nhấn là một đối tượng riêng, từ lúc chạm cho tới khi phiên kết thúc. Nó cố ý sống lâu hơn cú chạm: sau khi thả vẫn còn chữ sắp tới (`releaseDelay`), rồi mới tới kết quả cuối. Lần nhấn mới trong lúc đó bị bỏ qua.

Lý do của `onCancel` được xét theo thứ tự: đã trượt ra, ngắn hơn `minDuration`, micro chưa mở. Chạm nhanh luôn là `too-short`, kể cả khi micro chưa kịp mở, vì đó là điều người dùng có thể sửa.

## Lỗi và tranh chấp

![Lỗi và tranh chấp](../diagrams/svg/vi/6-failures.svg)

Mọi lỗi của bộ nhận dạng được quy về một trong mười mã, trong `SpeechEngine` hoặc `webSpeech.ts`. App xử lý được mà không cần biết đang chạy trên nền tảng nào.

Hộp thoại quyền là tranh chấp khó nhất: nó có thể mở nhiều phút, trong khi người dùng đã rời màn hình. Khi phiên native chưa tồn tại, `stop()` và `abort()` chỉ đánh dấu phiên là đã huỷ.

## Nền tảng

### Thread

| | Session và engine | Thread khác |
| --- | --- | --- |
| iOS | Main queue | Audio thread chỉ chạm vào `AudioSink`, có khoá |
| Android | Main thread, theo yêu cầu của `SpeechRecognizer` | Không |
| Web | Thread duy nhất | Không |

### iOS

- `AudioSessionManager` lưu category, mode và options của audio session trong app, rồi trả lại như cũ. Tắt session giúp app khác phát lại âm thanh.
- Định dạng của micro được kiểm tra trước khi gắn tap. Định dạng sai gây exception của Objective-C mà Swift không bắt được.
- iOS nghe mãi không dừng: engine kết thúc câu không có lời nói sau 8 giây.
- Micro và nhận dạng giọng nói là một quyền duy nhất đối với JavaScript, có requester riêng để không ghi đè requester micro của module khác.

### Android

- Việc nhận dạng diễn ra ở một tiến trình khác, có thể không bao giờ trả lời: start quá 10 giây sẽ lỗi `service-unavailable`.
- Mã lỗi được viết bằng số trong source, vì một số hằng số mới hơn SDK tối thiểu.
- Quyền và mục `<queries>` nằm trong manifest của thư viện, nên Android không cần config plugin.

### Web

- `volumeMeter.ts` đo âm lượng từ luồng thứ hai, chỉ khi có nơi đang nghe, và không đo trên điện thoại vì không chia sẻ được micro.
- Chrome và Edge dùng được ngay. Firefox yêu cầu tải thêm gói ngôn ngữ trước.

## Kiểm thử

| Nội dung | Ở đâu |
| --- | --- |
| Luật của phiên | `SpeechSession-test.ts`, `SpeechSessionTest.kt`, `SpeechSessionTests.swift` |
| Engine web, với bộ nhận dạng giả | `ExpoSttModule.web-test.ts` |
| Controller, `listen`, `useSpeechRecognition` | `useSpeechRecognition-test.tsx` |
| Cử chỉ | `useHoldToTalk-test.tsx` |
| Config plugin | `withSpeechRecognition-test.ts` |
| Demo trong trình duyệt | `website/scripts/screenshots.mjs` |

Engine native không có test tự động vì cần bộ nhận dạng và micro thật. CI biên dịch chúng. Test Swift chưa được chạy trong CI.

## Các phương án đã cân nhắc

| Phương án | Vì sao không chọn |
| --- | --- |
| Hộp thoại của Google trên Android (`ACTION_RECOGNIZE_SPEECH`), như bản 0.x | Không có kết quả tạm, không `stop` được, không tự vẽ UI được |
| `SpeechAnalyzer` trên iOS | Mới hơn phiên bản iOS tối thiểu. Có thể là engine thứ hai, sau cùng một session |
| Nhiều phiên cùng lúc | Chỉ có một micro, và bộ nhận dạng từ chối client thứ hai |
| Chỉ trả về transcript | App phải tự đoán khi không có: im lặng, lỗi, hay đã huỷ |

## Hạn chế đã biết

- Android: từ nói đúng lúc chuyển câu có thể bị mất, và một số dịch vụ phát tiếng mỗi lần bắt đầu.
- Android: cuộc gọi chỉ được nhận ra khi nó đẩy app xuống nền.
- iOS: một số mã lỗi không có trong tài liệu và có thể thay đổi. Mã lạ trở thành `unknown`.
- Web: luồng thứ hai để đo âm lượng có thể tranh micro với bộ nhận dạng trên một số hệ thống.
- Đổi ngôn ngữ nhận dạng cần một phiên mới.
