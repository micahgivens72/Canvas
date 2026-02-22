"use client";

import { useState, useCallback, useRef, useEffect } from "react";

export interface SpeechRecognitionHook {
  isListening: boolean;
  isSupported: boolean;
  error: string | null;
  start: () => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
}

interface UseSpeechRecognitionOptions {
  onResult: (text: string) => void;
  onError?: (error: string) => void;
}

// Web Speech API types (not in standard TS lib)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SpeechRecognitionCtor = new () => any;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useSpeechRecognition({
  onResult,
  onError,
}: UseSpeechRecognitionOptions): SpeechRecognitionHook {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const pausedRef = useRef(false);
  const activeRef = useRef(false);

  const isSupported = typeof window !== "undefined" && getSpeechRecognition() !== null;

  // Stable refs for callbacks
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const createRecognition = useCallback(() => {
    const SpeechRec = getSpeechRecognition();
    if (!SpeechRec) return null;

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      const last = event.results[event.results.length - 1];
      if (last?.isFinal) {
        const text = last[0].transcript.trim();
        if (text) {
          onResultRef.current(text);
        }
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (event: any) => {
      const msg =
        event.error === "not-allowed"
          ? "Microphone access denied"
          : event.error === "no-speech"
            ? "No speech detected"
            : `Speech recognition error: ${event.error}`;

      // no-speech is not a fatal error — recognition continues
      if (event.error === "no-speech") return;

      setError(msg);
      setIsListening(false);
      activeRef.current = false;
      onErrorRef.current?.(msg);
    };

    recognition.onend = () => {
      // Auto-restart if we're still supposed to be listening and not paused
      if (activeRef.current && !pausedRef.current) {
        try {
          recognition.start();
        } catch {
          // Already started — ignore
        }
      } else {
        setIsListening(false);
      }
    };

    return recognition;
  }, []);

  const start = useCallback(() => {
    if (!isSupported) {
      const msg = "Speech recognition not supported in this browser";
      setError(msg);
      onErrorRef.current?.(msg);
      return;
    }

    setError(null);
    pausedRef.current = false;
    activeRef.current = true;

    const recognition = createRecognition();
    if (!recognition) return;

    recognitionRef.current = recognition;

    try {
      recognition.start();
      setIsListening(true);
    } catch {
      // Already started
    }
  }, [isSupported, createRecognition]);

  const stop = useCallback(() => {
    activeRef.current = false;
    pausedRef.current = false;
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const pause = useCallback(() => {
    pausedRef.current = true;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    setIsListening(false);
  }, []);

  const resume = useCallback(() => {
    if (!activeRef.current) return;
    pausedRef.current = false;

    const recognition = createRecognition();
    if (!recognition) return;

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      // Already started
    }
  }, [createRecognition]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      }
    };
  }, []);

  return { isListening, isSupported, error, start, stop, pause, resume };
}
