import {useCallback, useEffect, useRef, useState} from 'react';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: {transcript: string; confidence?: number};
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

export function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

export function isVoiceLogSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function mapSpeechErrorToHint(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was blocked. Allow mic access in your browser settings to use Voice Log.';
    case 'no-speech':
      return 'No speech detected. Tap the mic and speak clearly, e.g. "245 pickup coffee".';
    case 'audio-capture':
      return 'No microphone was found on this device.';
    case 'network':
      return 'Voice recognition needs an active connection right now. You can still type normally.';
    case 'aborted':
      return '';
    default:
      return 'Voice capture stopped. Tap the mic to try again or type your entry.';
  }
}

export type VoiceLogStatus = 'idle' | 'listening' | 'error';

export interface UseVoiceLogOptions {
  /** Called continuously with interim or final transcript; never auto-saves. */
  onTranscript: (transcript: string, isFinal: boolean) => void;
  /** Optional preferred BCP-47 language (defaults to en-PH with en-US fallback). */
  lang?: string;
}

export interface UseVoiceLogResult {
  supported: boolean;
  status: VoiceLogStatus;
  isListening: boolean;
  errorHint: string;
  start: () => boolean;
  stop: () => void;
  clearError: () => void;
}

/**
 * Browser-native Web Speech API wrapper with WebKit / Android Chrome hardening:
 * - Strict feature detection (hide UI cleanly when unsupported)
 * - Fresh SpeechRecognition instance per tap
 * - Automatic listener cleanup on stop/unmount
 * - Never auto-saves; feeds transcript into Stakd's parser for user verification
 */
export function useVoiceLog({onTranscript, lang = 'en-PH'}: UseVoiceLogOptions): UseVoiceLogResult {
  const supported = isVoiceLogSupported();
  const [status, setStatus] = useState<VoiceLogStatus>('idle');
  const [errorHint, setErrorHint] = useState('');

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const fallbackAttemptedRef = useRef(false);

  const cleanupInstance = useCallback((mode: 'stop' | 'abort' = 'abort') => {
    const inst = recognitionRef.current;
    if (!inst) return;
    recognitionRef.current = null;
    inst.onstart = null;
    inst.onresult = null;
    inst.onerror = null;
    inst.onend = null;
    try {
      if (mode === 'stop') inst.stop();
      else inst.abort();
    } catch {
      // Ignore already-stopped WebKit/Chromium states
    }
  }, []);

  const startWithLang = useCallback(
    (activeLang: string): boolean => {
      const Ctor = getSpeechRecognitionConstructor();
      if (!Ctor) return false;

      cleanupInstance('abort');
      setErrorHint('');

      try {
        const recognition = new Ctor();
        recognition.lang = activeLang;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
          setStatus('listening');
          setErrorHint('');
        };

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let combined = '';
          let hasFinal = false;
          for (let i = 0; i < event.results.length; i += 1) {
            const res = event.results[i];
            if (res?.[0]?.transcript) {
              combined += res[0].transcript;
            }
            if (res?.isFinal) hasFinal = true;
          }
          const clean = combined.trim();
          if (clean) {
            onTranscriptRef.current(clean, hasFinal);
          }
        };

        recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
          const code = event?.error ?? 'unknown';
          if (code === 'language-not-supported' && activeLang !== 'en-US' && !fallbackAttemptedRef.current) {
            fallbackAttemptedRef.current = true;
            startWithLang('en-US');
            return;
          }
          cleanupInstance('abort');
          const hint = mapSpeechErrorToHint(code);
          if (hint) {
            setStatus('error');
            setErrorHint(hint);
          } else {
            setStatus('idle');
          }
        };

        recognition.onend = () => {
          if (recognitionRef.current === recognition) {
            recognitionRef.current = null;
          }
          setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
        };

        recognitionRef.current = recognition;
        recognition.start();
        setStatus('listening');
        return true;
      } catch {
        cleanupInstance('abort');
        setStatus('error');
        setErrorHint('Tap the microphone icon to start voice capture.');
        return false;
      }
    },
    [cleanupInstance]
  );

  const start = useCallback((): boolean => {
    fallbackAttemptedRef.current = false;
    return startWithLang(lang);
  }, [lang, startWithLang]);

  const stop = useCallback(() => {
    cleanupInstance('stop');
    setStatus('idle');
  }, [cleanupInstance]);

  const clearError = useCallback(() => {
    setErrorHint('');
    setStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  useEffect(() => {
    return () => {
      cleanupInstance('abort');
    };
  }, [cleanupInstance]);

  return {
    supported,
    status,
    isListening: status === 'listening',
    errorHint,
    start,
    stop,
    clearError,
  };
}
