import { NativeModule, PermissionStatus, registerWebModule, type PermissionResponse } from 'expo';

import type { ExpoSttEvents, SpeechOptions } from './ExpoStt.types';
import { SpeechError, SpeechSession } from './SpeechSession';
import { getWebSpeechRecognition, toCandidates, toErrorCode } from './webSpeech';
import type { WebSpeechRecognition } from './webSpeech';

const STOP_TIMEOUT_MS = 5000;

function permission(status: PermissionStatus): PermissionResponse {
  return {
    status,
    granted: status === PermissionStatus.GRANTED,
    canAskAgain: status !== PermissionStatus.DENIED,
    expires: 'never',
  };
}

class ExpoSttModule extends NativeModule<ExpoSttEvents> {
  private session: SpeechSession | null = null;
  private recognition: WebSpeechRecognition | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | undefined;

  async start(options: SpeechOptions = {}): Promise<void> {
    if (this.session) {
      throw new SpeechError('busy', 'A speech recognition session is already running.');
    }
    const Recognition = getWebSpeechRecognition();
    if (!Recognition) {
      throw new SpeechError('service-unavailable', 'This browser cannot recognize speech.');
    }
    const recognition = new Recognition();
    if (options.requiresOnDeviceRecognition) {
      if (!('processLocally' in recognition)) {
        throw new SpeechError(
          'service-unavailable',
          'This browser does not support on-device speech recognition.'
        );
      }
      recognition.processLocally = true;
    }
    const maxAlternatives = Math.max(1, Math.floor(options.maxAlternatives ?? 1));
    recognition.lang = options.locale ?? globalThis.navigator?.language ?? '';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = maxAlternatives;

    return new Promise((resolve, reject) => {
      const session = new SpeechSession(options.interimResults ?? true, {
        emit: (name, ...args) => this.emit(name, ...args),
        onStarted: resolve,
        onStartFailed: reject,
        onClosed: () => this.release(),
      });
      this.session = session;
      this.recognition = recognition;

      recognition.onstart = () => session.started();
      // Browsers may finalize one phrase at a time, so the session only completes on `end`.
      recognition.onresult = ({ results }) =>
        session.result(toCandidates(results, maxAlternatives), false);
      recognition.onerror = ({ error, message }) =>
        session.fail(toErrorCode(error), message || `Speech recognition failed: ${error}.`);
      recognition.onend = () => session.finish();

      try {
        recognition.start();
      } catch (error) {
        session.fail('unknown', error instanceof Error ? error.message : String(error));
      }
    });
  }

  async stop(): Promise<void> {
    const { session, recognition } = this;
    if (!session?.requestStop()) return;
    this.stopTimer = setTimeout(() => session.finish(), STOP_TIMEOUT_MS);
    recognition?.stop();
  }

  async abort(): Promise<void> {
    this.session?.abort();
  }

  isAvailable(): boolean {
    return getWebSpeechRecognition() !== null;
  }

  async getSupportedLocalesAsync(): Promise<string[]> {
    return [];
  }

  async getPermissionsAsync(): Promise<PermissionResponse> {
    try {
      const { state } = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (state === 'granted') return permission(PermissionStatus.GRANTED);
      if (state === 'denied') return permission(PermissionStatus.DENIED);
    } catch {
      // Not every browser can query the microphone permission.
    }
    return permission(PermissionStatus.UNDETERMINED);
  }

  async requestPermissionsAsync(): Promise<PermissionResponse> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return permission(PermissionStatus.GRANTED);
    } catch (error) {
      // Other failures, such as a missing microphone, say nothing about the permission.
      const denied = (error as Error | undefined)?.name === 'NotAllowedError';
      return denied ? permission(PermissionStatus.DENIED) : this.getPermissionsAsync();
    }
  }

  private release() {
    clearTimeout(this.stopTimer);
    const { recognition } = this;
    this.session = null;
    this.recognition = null;
    if (!recognition) return;
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try {
      recognition.abort();
    } catch {
      // It never started.
    }
  }
}

export default registerWebModule(ExpoSttModule, 'ExpoStt');
