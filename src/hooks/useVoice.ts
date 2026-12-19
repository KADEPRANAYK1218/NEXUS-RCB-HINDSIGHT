import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function mapLanguageCode(language: string): string {
  const lower = language.toLowerCase();
  if (lower.includes('hindi')) return 'hi-IN';
  if (lower.includes('spanish')) return 'es-ES';
  if (lower.includes('french')) return 'fr-FR';
  if (lower.includes('german')) return 'de-DE';
  return 'en-US';
}

export function useVoice(options: {
  language: string;
  onFinalTranscript: (text: string) => void;
  onListeningEnd?: () => void;
}) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const keepListeningRef = useRef(false);
  const onFinalRef = useRef(options.onFinalTranscript);
  onFinalRef.current = options.onFinalTranscript;
  const onEndRef = useRef(options.onListeningEnd);
  onEndRef.current = options.onListeningEnd;

  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopListening = useCallback(() => {
    keepListeningRef.current = false;
    setIsListening(false);
    setInterimTranscript('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  const startListening = useCallback(
    async (continuousLoop = false) => {
      setVoiceError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError(
          'Speech recognition is not supported in this browser. Please use Google Chrome or Microsoft Edge.'
        );
        return false;
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setVoiceError('Microphone access is unavailable in this browser context.');
        return false;
      }

      try {
        // Explicitly request microphone permission first so denial is surfaced accurately
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (err) {
        const msg =
          err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
            ? 'Microphone permission was denied. Please allow microphone access in your browser settings.'
            : 'Unable to access microphone. Check that a microphone is connected and permitted.';
        setVoiceError(msg);
        setIsListening(false);
        keepListeningRef.current = false;
        return false;
      }

      // Stop any ongoing TTS before listening
      if (ttsSupported) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
      }

      keepListeningRef.current = continuousLoop;

      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = mapLanguageCode(options.language);

      let gotFinal = false;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const transcript = res[0]?.transcript || '';
          if (res.isFinal) {
            finalText += transcript;
          } else {
            interim += transcript;
          }
        }
        setInterimTranscript(interim.trim());
        if (finalText.trim()) {
          gotFinal = true;
          setInterimTranscript('');
          setIsListening(false);
          onFinalRef.current(finalText.trim());
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('Microphone permission denied. Please enable microphone access and try again.');
          keepListeningRef.current = false;
          setIsListening(false);
          onEndRef.current?.();
        } else if (event.error === 'no-speech') {
          setVoiceError('No speech detected. Speak clearly closer to your microphone.');
          setIsListening(false);
        } else if (event.error === 'network') {
          setVoiceError('Speech recognition requires an active internet connection.');
          keepListeningRef.current = false;
          setIsListening(false);
          onEndRef.current?.();
        } else if (event.error !== 'aborted') {
          setVoiceError(`Voice recognition error: ${event.error}`);
          setIsListening(false);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        if (!gotFinal) {
          onEndRef.current?.();
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
        setIsListening(true);
        return true;
      } catch {
        setVoiceError('Could not start voice recognition. Please try again.');
        setIsListening(false);
        return false;
      }
    },
    [options.language, ttsSupported]
  );

  const stopSpeaking = useCallback(() => {
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [ttsSupported]);

  const speakText = useCallback(
    (rawText: string, onDone?: () => void) => {
      if (!ttsSupported) {
        onDone?.();
        return;
      }
      window.speechSynthesis.cancel();
      // Strip markdown & memory citation brackets like [1] for natural spoken delivery
      const clean = rawText
        .replace(/\[\d+\]/g, '')
        .replace(/[*_`#]/g, '')
        .replace(/\n+/g, '. ')
        .trim();

      if (!clean) {
        onDone?.();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = mapLanguageCode(options.language);
      utterance.rate = 1.02;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => {
        setIsSpeaking(false);
        onDone?.();
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        onDone?.();
      };
      window.speechSynthesis.speak(utterance);
    },
    [options.language, ttsSupported]
  );

  useEffect(() => {
    return () => {
      stopListening();
      if (ttsSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopListening, ttsSupported]);

  return {
    speechSupported,
    ttsSupported,
    isListening,
    isSpeaking,
    interimTranscript,
    voiceError,
    setVoiceError,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  };
}
