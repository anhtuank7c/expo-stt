/**
 * The demo apps: what each one is, how it works and what it uses. The example pages, the gallery,
 * the sidebar and the README tables all come from this list. Texts are [English, Vietnamese].
 */
export const SCENES = [
  {
    id: 'notes',
    title: ['Voice notes', 'Ghi chú bằng giọng nói'],
    summary: [
      'Dictation that survives pauses: it keeps listening until you stop it.',
      'Đọc chính tả không sợ ngắt quãng: nghe liên tục cho tới khi bạn dừng.',
    ],
    steps: [
      [
        '`continuous: true` starts the next phrase by itself, so a pause to think does not end the note.',
        '`finalTranscript` will not change anymore, `interimTranscript` may: it is drawn lighter.',
        '`toggle()` is all the microphone button needs. It also asks for permission the first time.',
        'The waveform reads `useSpeechVolume()` in its own component, so only the bars render 15 times per second.',
      ],
      [
        '`continuous: true` tự bắt đầu câu kế tiếp, nên dừng lại suy nghĩ không làm kết thúc ghi chú.',
        '`finalTranscript` không đổi nữa, `interimTranscript` thì còn có thể đổi nên được vẽ nhạt hơn.',
        'Nút micro chỉ cần `toggle()`. Lần đầu nó cũng tự xin quyền.',
        'Sóng âm đọc `useSpeechVolume()` trong component riêng, nên chỉ các cột render 15 lần mỗi giây.',
      ],
    ],
    uses: ['useSpeechRecognition', 'continuous', 'useSpeechVolume'],
  },
  {
    id: 'search',
    title: ['Voice search', 'Tìm kiếm bằng giọng nói'],
    summary: [
      'One phrase, one `await`: the result of `listen()` goes into the search field.',
      'Một câu, một `await`: kết quả của `listen()` được đưa vào ô tìm kiếm.',
    ],
    steps: [
      [
        '`listen()` resolves when the user stops talking. No events, no state machine.',
        '`onInterim` fills the field while the user is speaking, so the list filters live.',
        '`contextualStrings` tells the recognizer which names can be found.',
        'Failures arrive in `catch`, with a `code` to translate into words.',
      ],
      [
        '`listen()` trả kết quả khi người dùng nói xong. Không event, không state machine.',
        '`onInterim` điền vào ô ngay khi đang nói, nên danh sách lọc trực tiếp.',
        '`contextualStrings` cho bộ nhận dạng biết những tên có thể tìm.',
        'Lỗi đi vào `catch`, kèm `code` để chuyển thành câu thông báo.',
      ],
    ],
    uses: ['listen', 'contextualStrings', 'punctuation', 'SpeechError'],
  },
  {
    id: 'chat',
    title: ['Hold to talk', 'Giữ để nói'],
    summary: [
      'Hold to speak, release to send, slide left to cancel.',
      'Giữ để nói, thả để gửi, trượt sang trái để huỷ.',
    ],
    steps: [
      [
        'Spread `holdProps` on any `View`: the hook brings the gesture and the session, you bring the looks.',
        '`onSend` gets the whole message. Pauses do not cut it, and it keeps listening for a moment after the release, so the last word is not lost.',
        '`isCancelling` is true once the finger is far enough: turn the button red. Sliding back undoes it.',
        '`onCancel` says why there is nothing to send, so a short tap can explain itself.',
        'The space and enter keys hold the button on web. Screen readers tap to start and tap again to send.',
      ],
      [
        'Spread `holdProps` vào một `View` bất kỳ: hook lo cử chỉ và phiên nghe, bạn lo giao diện.',
        '`onSend` nhận trọn tin nhắn. Khoảng lặng không cắt ngang, và nó nghe thêm một chút sau khi thả tay nên không mất chữ cuối.',
        '`isCancelling` là true khi ngón tay đã trượt đủ xa: đổi nút sang đỏ. Trượt về thì hết huỷ.',
        '`onCancel` cho biết vì sao không có gì để gửi, nên chạm quá nhanh cũng có lời giải thích.',
        'Trên web, phím cách và Enter giữ được nút. Trình đọc màn hình chạm để bắt đầu và chạm lần nữa để gửi.',
      ],
    ],
    uses: ['useHoldToTalk', 'onSend', 'onCancel', 'cancelDirection'],
  },
  {
    id: 'commands',
    title: ['Voice commands', 'Ra lệnh bằng giọng nói'],
    summary: [
      'A smart home that tries every alternative until one makes sense.',
      'Nhà thông minh: thử lần lượt các phương án cho tới khi có một câu lệnh hợp lệ.',
    ],
    steps: [
      [
        '`maxAlternatives: 5` returns what the recognizer considered. The first one that parses wins.',
        '`silenceTimeout: 800` answers quickly, because a command has no pauses.',
        '`continuous` takes one command after the other: `onResult` runs once per phrase.',
        '`contextualStrings` favors the words of the grammar.',
      ],
      [
        '`maxAlternatives: 5` trả về các phương án mà bộ nhận dạng cân nhắc. Phương án đầu tiên hợp lệ được chọn.',
        '`silenceTimeout: 800` để phản hồi nhanh, vì câu lệnh không có khoảng ngắt.',
        '`continuous` nhận hết lệnh này tới lệnh khác: `onResult` chạy một lần mỗi câu.',
        '`contextualStrings` ưu tiên các từ trong bộ lệnh.',
      ],
    ],
    uses: ['useSpeechRecognition', 'maxAlternatives', 'silenceTimeout', 'onResult'],
  },
  {
    id: 'form',
    title: ['Hands-free form', 'Điền form rảnh tay'],
    summary: [
      'Asks one question after the other, with a plain `for` loop.',
      'Hỏi lần lượt từng câu, chỉ bằng một vòng `for`.',
    ],
    steps: [
      [
        'Each field is one `await listen()`. The loop moves on when the user stops talking.',
        'An `AbortController` cancels the whole sequence: pass its `signal`.',
        'Leaving the screen aborts the same controller, so the microphone never stays open.',
      ],
      [
        'Mỗi ô là một `await listen()`. Vòng lặp đi tiếp khi người dùng nói xong.',
        'Một `AbortController` huỷ cả chuỗi: chỉ cần truyền `signal` của nó.',
        'Rời màn hình cũng abort controller đó, nên micro không bao giờ bị mở quên.',
      ],
    ],
    uses: ['listen', 'signal', 'silenceTimeout', 'SpeechError'],
  },
  {
    id: 'practice',
    title: ['Pronunciation', 'Luyện phát âm'],
    summary: [
      'Words light up while you read them, then you get a score.',
      'Từng từ sáng lên khi bạn đọc, sau đó chấm điểm.',
    ],
    steps: [
      [
        '`interimTranscript` is compared with the sentence on every render: that is the live highlight.',
        'When the phrase is final, the alternative that fits best counts.',
        '`punctuation: false` leaves only words to compare.',
      ],
      [
        '`interimTranscript` được so với câu mẫu mỗi lần render: đó là phần tô sáng trực tiếp.',
        'Khi câu đã chốt, phương án khớp nhất được tính điểm.',
        '`punctuation: false` để chỉ còn lại các từ cần so sánh.',
      ],
    ],
    uses: ['useSpeechRecognition', 'maxAlternatives', 'punctuation'],
  },
  {
    id: 'playground',
    title: ['Playground', 'Playground'],
    summary: [
      'Every option and every event, to see what a device really does.',
      'Mọi tuỳ chọn và mọi event, để xem thiết bị thực sự làm gì.',
    ],
    steps: [
      [
        '`addListener` logs the raw events, in order.',
        '`getCapabilities()` tells in advance which options have an effect.',
        'Use it to test a device, and to attach a log to a bug report.',
      ],
      [
        '`addListener` ghi lại event thô theo đúng thứ tự.',
        '`getCapabilities()` cho biết trước tuỳ chọn nào có tác dụng.',
        'Dùng để thử thiết bị, hoặc đính kèm log khi báo lỗi.',
      ],
    ],
    uses: ['addListener', 'getCapabilities', 'getSupportedLocalesAsync', 'useSpeechPermissions'],
  },
];
