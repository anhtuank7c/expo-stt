import { setSpeechRecognitionInfoPlist } from '../withSpeechRecognition';

describe(setSpeechRecognitionInfoPlist, () => {
  it('adds defaults', () => {
    expect(setSpeechRecognitionInfoPlist({}, {})).toStrictEqual({
      NSMicrophoneUsageDescription: 'Allow $(PRODUCT_NAME) to access your microphone',
      NSSpeechRecognitionUsageDescription: 'Allow $(PRODUCT_NAME) to use speech recognition',
    });
  });

  it('prefers the option, then the existing value', () => {
    expect(
      setSpeechRecognitionInfoPlist(
        { NSMicrophoneUsageDescription: 'old', NSSpeechRecognitionUsageDescription: 'kept' },
        { microphonePermission: 'new' },
      ),
    ).toStrictEqual({
      NSMicrophoneUsageDescription: 'new',
      NSSpeechRecognitionUsageDescription: 'kept',
    });
  });

  it('removes keys set to false', () => {
    expect(
      setSpeechRecognitionInfoPlist(
        { NSMicrophoneUsageDescription: 'a', NSSpeechRecognitionUsageDescription: 'b' },
        { microphonePermission: false, speechRecognitionPermission: false },
      ),
    ).toStrictEqual({});
  });
});
