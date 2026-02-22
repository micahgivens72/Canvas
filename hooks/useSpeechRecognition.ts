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
  onPartialResult?: (text: string) => void;
  onError?: (error: string) => void;
}

// Detect if we're running inside Tauri
function isTauri(): boolean {
  if (typeof window === "undefined") return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return !!(window as any).__TAURI_INTERNALS__;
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

// ── Tauri native speech recognition ─────────────────────
function useTauriSpeechRecognition({
  onResult,
  onPartialResult,
  onError,
}: UseSpeechRecognitionOptions): SpeechRecognitionHook {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const unlistenRef = useRef<(() => void) | null>(null);
  const lastTextRef = useRef("");

  // Stable refs
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const onPartialResultRef = useRef(onPartialResult);
  onPartialResultRef.current = onPartialResult;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const start = useCallback(async () => {
    setError(null);
    pausedRef.current = false;
    activeRef.current = true;
    lastTextRef.current = "";

    try {
      // Dynamic import to avoid SSR issues
      const { invoke } = await import("@tauri-apps/api/core");
      const { listen } = await import("@tauri-apps/api/event");

      // Request speech recognition permission — triggers macOS dialog
      const permStatus = await invoke<string>("request_speech_permission");

      if (permStatus === "denied") {
        throw new Error(
          "Speech recognition denied — open System Settings → Privacy & Security → Speech Recognition and enable Canvas"
        );
      }
      if (permStatus === "restricted") {
        throw new Error("Speech recognition is restricted on this device");
      }

      // Listen for speech results from Rust backend
      const unlisten = await listen<{ text: string; is_final: boolean }>(
        "speech-result",
        (event) => {
          if (pausedRef.current) return;

          const fullText = event.payload.text.trim();
          if (!fullText) return;

          if (event.payload.is_final) {
            // Extract only the NEW text since last final result
            // SFSpeechRecognizer accumulates text across the session
            const newText = fullText.startsWith(lastTextRef.current)
              ? fullText.slice(lastTextRef.current.length).trim()
              : fullText;
            lastTextRef.current = fullText;
            if (newText) {
              onResultRef.current(newText);
            }
          } else {
            // Partial result — show in ticker for live feedback
            // Extract the current partial beyond what was already finalized
            const partial = fullText.startsWith(lastTextRef.current)
              ? fullText.slice(lastTextRef.current.length).trim()
              : fullText;
            if (partial) {
              onPartialResultRef.current?.(partial);
            }
          }
        }
      );

      unlistenRef.current = unlisten;

      // Start native speech recognition + microphone (triggers mic dialog)
      await invoke("start_listening");
      setIsListening(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Speech recognition error: ${err}`;
      setError(msg);
      setIsListening(false);
      activeRef.current = false;
      onErrorRef.current?.(msg);
    }
  }, []);

  const stop = useCallback(async () => {
    activeRef.current = false;
    pausedRef.current = false;

    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("stop_listening");
    } catch {
      // Ignore errors on stop
    }

    if (unlistenRef.current) {
      unlistenRef.current();
      unlistenRef.current = null;
    }

    setIsListening(false);
  }, []);

  const pause = useCallback(async () => {
    pausedRef.current = true;

    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("stop_listening");
    } catch {
      // Ignore
    }

    setIsListening(false);
  }, []);

  const resume = useCallback(async () => {
    if (!activeRef.current) return;
    pausedRef.current = false;

    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("start_listening");
      setIsListening(true);
    } catch {
      // Ignore
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (unlistenRef.current) {
        unlistenRef.current();
      }
      import("@tauri-apps/api/core")
        .then(({ invoke }) => invoke("stop_listening"))
        .catch(() => {});
    };
  }, []);

  return { isListening, isSupported: true, error, start, stop, pause, resume };
}

// ── Web Speech API recognition (Chrome only) ───────────
function useWebSpeechRecognition({
  onResult,
  onError,
}: UseSpeechRecognitionOptions): SpeechRecognitionHook {
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const pausedRef = useRef(false);
  const activeRef = useRef(false);

  const isSupported =
    typeof window !== "undefined" && getSpeechRecognition() !== null;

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

      if (event.error === "no-speech") return;

      setError(msg);
      setIsListening(false);
      activeRef.current = false;
      onErrorRef.current?.(msg);
    };

    recognition.onend = () => {
      if (activeRef.current && !pausedRef.current) {
        try {
          recognition.start();
        } catch {
          // Already started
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

// ── Main export: auto-detect Tauri vs web ───────────────
export function useSpeechRecognition(
  options: UseSpeechRecognitionOptions
): SpeechRecognitionHook {
  // In Tauri, use native macOS speech recognition
  // In browser, use Web Speech API (Chrome only)
  if (isTauri()) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useTauriSpeechRecognition(options);
  }
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useWebSpeechRecognition(options);
}
