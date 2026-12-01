import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';

import type { SpeechOptions } from './ExpoStt.types';
import type { SpeechError } from './SpeechError';
import { useSpeechRecognition, type SpeechRecognition } from './useSpeechRecognition';

export type HoldCancelReason =
  /** The finger slid away, or the system took over the gesture. */
  | 'cancelled'
  /** Released before `minDuration`: tell the user to hold. */
  | 'too-short'
  /** Released before the microphone was open, for instance to answer the permission dialog. */
  | 'not-ready'
  /** Nothing was said. */
  | 'empty';

export type UseHoldToTalkOptions = Omit<SpeechOptions, 'continuous'> & {
  /** The button was released, and this is what was said. */
  onSend: (transcript: string) => void;
  /** The button was released, and there is nothing to send. */
  onCancel?: (reason: HoldCancelReason) => void;
  onError?: (error: SpeechError) => void;
  /** Which way to slide to cancel. @default 'left' */
  cancelDirection?: 'left' | 'right' | 'up' | 'none';
  /** How far to slide to cancel. @default 90 */
  cancelDistance?: number;
  /** Shorter presses are accidents, in milliseconds. @default 300 */
  minDuration?: number;
  /** Sends by itself after this time, in milliseconds. @default 60000 */
  maxDuration?: number;
  /** People release while finishing the last word: keep listening this long. @default 250 */
  releaseDelay?: number;
  /** Ignores the button. Releases it first if it is held. @default false */
  disabled?: boolean;
};

export type HoldToTalk = Pick<
  SpeechRecognition,
  'status' | 'isActive' | 'transcript' | 'finalTranscript' | 'interimTranscript' | 'error'
> & {
  /** The button is down. */
  isHolding: boolean;
  /** Releasing now cancels. */
  isCancelling: boolean;
  /** Spread these on the `View` that is the button. */
  holdProps: HoldProps;
  /** Drops what was said so far. */
  cancel: () => void;
};

type KeyEvent = { key: string; repeat?: boolean; preventDefault(): void };

type HoldProps = {
  accessible: true;
  accessibilityRole: 'button';
  accessibilityState: { busy: boolean; disabled: boolean };
  tabIndex: 0;
  onAccessibilityTap: () => void;
  onStartShouldSetResponder: () => boolean;
  onResponderTerminationRequest: () => boolean;
  onResponderGrant: (event: GestureResponderEvent) => void;
  onResponderMove: (event: GestureResponderEvent) => void;
  onResponderRelease: () => void;
  onResponderTerminate: () => void;
};

/** One press of the button, from the touch until the session is over. */
type Gesture = {
  startedAt: number;
  x: number;
  y: number;
  isListening: boolean;
  isReleased: boolean;
  isCancelling: boolean;
  outcome: HoldCancelReason | null;
  phrases: string[];
  timer?: ReturnType<typeof setTimeout>;
};

/**
 * Hold a button to talk, release it to send, slide away to cancel. Brings the gesture and the
 * session, not the looks. On web the space and enter keys hold the button too. Screen readers
 * cannot hold: they tap to start and tap again to send.
 */
export function useHoldToTalk(options: UseHoldToTalkOptions): HoldToTalk {
  const {
    onSend: _onSend,
    onCancel: _onCancel,
    onError,
    cancelDirection: _direction,
    cancelDistance: _distance,
    minDuration: _min,
    maxDuration: _max,
    releaseDelay: _delay,
    disabled = false,
    ...speechOptions
  } = options;
  const latest = useRef(options);
  const gesture = useRef<Gesture | null>(null);
  const [isHolding, setIsHolding] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    latest.current = options;
  });

  /** The press is over. Without a reason to cancel, it sends what was said if it `isComplete`. */
  const settle = useCallback((isComplete: boolean) => {
    const current = gesture.current;
    if (!current) return;
    clearTimeout(current.timer);
    gesture.current = null;
    setIsHolding(false);
    setIsCancelling(false);
    const { onSend, onCancel } = latest.current;
    const transcript = current.phrases.join(' ');
    if (current.outcome) onCancel?.(current.outcome);
    else if (isComplete && transcript) onSend(transcript);
    else if (isComplete) onCancel?.('empty');
  }, []);

  const speech = useSpeechRecognition({
    ...speechOptions,
    // The finger says when it is over, not a pause.
    continuous: true,
    onResult: ({ transcript }) => gesture.current?.phrases.push(transcript),
    onError,
    onEnd: (reason) => settle(reason === 'completed'),
  });
  const { start, stop, abort } = speech;

  useEffect(
    () => () => {
      clearTimeout(gesture.current?.timer);
      gesture.current = null;
    },
    [],
  );

  const drop = useCallback(
    (reason: HoldCancelReason) => {
      const current = gesture.current;
      if (!current || current.outcome) return;
      clearTimeout(current.timer);
      current.isReleased = true;
      current.outcome = reason;
      setIsHolding(false);
      setIsCancelling(false);
      void abort();
    },
    [abort],
  );

  const release = useCallback(() => {
    const current = gesture.current;
    if (!current || current.isReleased) return;
    const { minDuration = 300, releaseDelay = 250 } = latest.current;
    if (current.isCancelling) {
      drop('cancelled');
    } else if (Date.now() - current.startedAt < minDuration) {
      drop('too-short');
    } else if (!current.isListening) {
      drop('not-ready');
    } else {
      current.isReleased = true;
      setIsHolding(false);
      clearTimeout(current.timer);
      current.timer = setTimeout(() => void stop(), releaseDelay);
    }
  }, [drop, stop]);

  const press = useCallback(
    async (x: number, y: number) => {
      // A previous press may still be waiting for its last words.
      if (gesture.current || latest.current.disabled) return;
      const current: Gesture = {
        startedAt: Date.now(),
        x,
        y,
        isListening: false,
        isReleased: false,
        isCancelling: false,
        outcome: null,
        phrases: [],
      };
      gesture.current = current;
      setIsHolding(true);
      const isListening = await start();
      if (gesture.current !== current) return;
      if (!isListening) {
        settle(false);
      } else if (!current.isReleased) {
        current.isListening = true;
        current.timer = setTimeout(release, latest.current.maxDuration ?? 60_000);
      }
    },
    [release, settle, start],
  );

  const move = useCallback((x: number, y: number) => {
    const current = gesture.current;
    if (!current || current.isReleased) return;
    const { cancelDirection = 'left', cancelDistance = 90 } = latest.current;
    const distance = {
      left: current.x - x,
      right: x - current.x,
      up: current.y - y,
      none: -Infinity,
    }[cancelDirection];
    current.isCancelling = distance > cancelDistance;
    setIsCancelling(current.isCancelling);
  }, []);

  useEffect(() => {
    if (disabled) release();
  }, [disabled, release]);

  const holdProps = useMemo(() => {
    const props: HoldProps = {
      accessible: true,
      accessibilityRole: 'button',
      accessibilityState: { busy: isHolding, disabled },
      tabIndex: 0,
      onAccessibilityTap: () => (gesture.current ? release() : void press(0, 0)),
      onStartShouldSetResponder: () => true,
      // A list around the button must not steal the gesture.
      onResponderTerminationRequest: () => false,
      onResponderGrant: ({ nativeEvent }) => void press(nativeEvent.pageX, nativeEvent.pageY),
      onResponderMove: ({ nativeEvent }) => move(nativeEvent.pageX, nativeEvent.pageY),
      onResponderRelease: release,
      onResponderTerminate: () => drop('cancelled'),
    };
    // React Native ignores these, react-native-web passes them to the DOM.
    const webProps = {
      onKeyDown: (event: KeyEvent) => {
        if (event.key === 'Escape') drop('cancelled');
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) void press(0, 0);
      },
      onKeyUp: ({ key }: KeyEvent) => {
        if (key === ' ' || key === 'Enter') release();
      },
      // The key is released elsewhere when the focus moves away.
      onBlur: () => {
        if (gesture.current && !gesture.current.isReleased) drop('cancelled');
      },
      // A long press opens it on phones.
      onContextMenu: (event: KeyEvent) => event.preventDefault(),
    };
    return process.env.EXPO_OS === 'web' ? { ...props, ...webProps } : props;
  }, [disabled, drop, isHolding, move, press, release]);

  const cancel = useCallback(() => drop('cancelled'), [drop]);

  const { status, isActive, transcript, finalTranscript, interimTranscript, error } = speech;
  return {
    status,
    isActive,
    transcript,
    finalTranscript,
    interimTranscript,
    error,
    isHolding,
    isCancelling,
    holdProps,
    cancel,
  };
}
