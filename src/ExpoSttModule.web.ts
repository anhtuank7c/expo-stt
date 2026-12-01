import { NativeModule, PermissionStatus, registerWebModule, type PermissionResponse } from 'expo';

import type { SpeechCapabilities, SpeechEvents, SpeechOptions } from './ExpoStt.types';
import { SpeechError } from './SpeechError';
import { SpeechSession } from './SpeechSession';
import { startVolumeMeter } from './volumeMeter';
import { getWebSpeechRecognition, toCandidates, toErrorCode, type WebSpeechRecognition } from './webSpeech';

const STOP_TIMEOUT_MS = 5000;
// Browsers that end a phrase at once would otherwise restart in a busy loop.
const RESTART_DELAY_MS = 150;
const DEFAULT_SILENCE_MS = 2000;

type Running = {
  session: SpeechSession;
  /** Ends the phrase. */
  endSegment(): void;
};

function permission(status: PermissionStatus): PermissionResponse {
  return {
    status,
    granted: status === PermissionStatus.GRANTED,
    canAskAgain: status !== PermissionStatus.DENIED,
    expires: 'never',
  };
}

class ExpoSttModule extends NativeModule<SpeechEvents> {
  private running: Running | null = null;

  async start(options: SpeechOptions = {}): Promise<void> {
    if (this.running) {
      throw new SpeechError('busy', 'A speech recognition session is already running.');
    }
    if (!getWebSpeechRecognition()) {
      throw new SpeechError('service-unavailable', 'This browser cannot recognize speech.');
    }
    if (options.requiresOnDeviceRecognition && !this.getCapabilities().onDevice) {
      throw new SpeechError('service-unavailable', 'This browser cannot recognize speech on-device.');
    }
    return new Promise((resolve, reject) => {
      this.run(options, resolve, reject);
    });
  }

  async stop(): Promise<void> {
    if (this.running?.session.requestStop()) this.running.endSegment();
  }

  async abort(): Promise<void> {
    this.running?.session.abort();
  }

  getCapabilities(): SpeechCapabilities {
    const Recognition = getWebSpeechRecognition();
    return {
      recognition: Recognition !== null,
      onDevice: Recognition !== null && 'processLocally' in Recognition.prototype,
      contextualStrings: false,
      punctuation: false,
    };
  }

  async getSupportedLocalesAsync(): Promise<string[]> {
    return [];
  }

  async getPermissionsAsync(): Promise<PermissionResponse> {
    try {
      const { state } = await navigator.permissions.query({ name: 'microphone' });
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
      const isDenied = (error as Error | undefined)?.name === 'NotAllowedError';
      return isDenied ? permission(PermissionStatus.DENIED) : this.getPermissionsAsync();
    }
  }

  private run(options: SpeechOptions, resolve: () => void, reject: (error: SpeechError) => void) {
    const maxAlternatives = Math.max(1, Math.floor(options.maxAlternatives ?? 1));
    const silenceTimeout = Math.max(0, options.silenceTimeout ?? DEFAULT_SILENCE_MS);
    let recognition: WebSpeechRecognition | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopMeter: (() => void) | undefined;

    const schedule = (delay: number, action: () => void) => {
      clearTimeout(timer);
      timer = setTimeout(action, delay);
    };

    const detach = () => {
      clearTimeout(timer);
      const old = recognition;
      recognition = null;
      if (!old) return;
      old.onstart = old.onresult = old.onerror = old.onend = null;
      try {
        old.abort();
      } catch {
        // It never started.
      }
    };

    const endSegment = () => {
      if (!recognition) {
        // Between two phrases there is nothing to wait for.
        session.finish();
        return;
      }
      schedule(STOP_TIMEOUT_MS, () => session.finish());
      recognition.stop();
    };

    const startSegment = () => {
      const Recognition = getWebSpeechRecognition();
      if (!Recognition) return;
      const current = new Recognition();
      recognition = current;
      current.lang = options.locale ?? globalThis.navigator?.language ?? '';
      current.continuous = false;
      current.interimResults = true;
      current.maxAlternatives = maxAlternatives;
      if (options.requiresOnDeviceRecognition) current.processLocally = true;

      current.onstart = () => session.started();
      // Browsers may finalize part of a phrase, so the phrase is only over on `end`.
      current.onresult = ({ results }) => {
        session.result(toCandidates(results, maxAlternatives), false);
        if (recognition === current && !isStopping) schedule(silenceTimeout, endSegment);
      };
      current.onerror = ({ error, message }) =>
        session.fail(toErrorCode(error), message || `Speech recognition failed: ${error}.`);
      current.onend = () => session.finish();

      try {
        current.start();
      } catch (error) {
        session.fail('unknown', error instanceof Error ? error.message : String(error));
      }
    };

    let isStopping = false;
    const session = new SpeechSession(options.interimResults ?? true, options.continuous ?? false, {
      emit: (name, ...args) => this.emit(name, ...args),
      onStarted: () => {
        if (this.listenerCount('volume') > 0) {
          stopMeter = startVolumeMeter((level) => this.emit('volume', { level }));
        }
        resolve();
      },
      onStartFailed: reject,
      onNextSegment: () => {
        detach();
        schedule(RESTART_DELAY_MS, startSegment);
      },
      onClosed: () => {
        this.running = null;
        detach();
        stopMeter?.();
      },
    });
    this.running = {
      session,
      endSegment: () => {
        isStopping = true;
        endSegment();
      },
    };
    startSegment();
  }
}

export default registerWebModule(ExpoSttModule, 'ExpoStt');
