"use client";

import { useState, useCallback, useRef, useEffect } from "react";

const POST_SPEECH_DELAY_MS = 500;

export interface TTSHook {
  speak: (text: string) => void;
  isSpeaking: boolean;
  queueLength: number;
  cancel: () => void;
}

interface UseTTSOptions {
  onSpeakStart?: () => void;
  onSpeakEnd?: () => void;
}

export function useTTS({ onSpeakStart, onSpeakEnd }: UseTTSOptions = {}): TTSHook {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [queueLength, setQueueLength] = useState(0);
  const queueRef = useRef<string[]>([]);
  const processingRef = useRef(false);
  const cancelledRef = useRef(false);

  // Stable refs for callbacks
  const onSpeakStartRef = useRef(onSpeakStart);
  onSpeakStartRef.current = onSpeakStart;
  const onSpeakEndRef = useRef(onSpeakEnd);
  onSpeakEndRef.current = onSpeakEnd;

  const processQueue = useCallback(() => {
    if (processingRef.current || queueRef.current.length === 0 || cancelledRef.current) {
      return;
    }

    processingRef.current = true;
    const text = queueRef.current.shift()!;
    setQueueLength(queueRef.current.length);
    setIsSpeaking(true);
    onSpeakStartRef.current?.();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.pitch = 1;

    utterance.onend = () => {
      processingRef.current = false;
      // Wait 500ms after speech ends before signaling done
      setTimeout(() => {
        if (cancelledRef.current) return;
        if (queueRef.current.length > 0) {
          processQueue();
        } else {
          setIsSpeaking(false);
          onSpeakEndRef.current?.();
        }
      }, POST_SPEECH_DELAY_MS);
    };

    utterance.onerror = () => {
      processingRef.current = false;
      if (queueRef.current.length > 0) {
        processQueue();
      } else {
        setIsSpeaking(false);
        onSpeakEndRef.current?.();
      }
    };

    speechSynthesis.speak(utterance);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      cancelledRef.current = false;
      queueRef.current.push(text);
      setQueueLength(queueRef.current.length);
      processQueue();
    },
    [processQueue]
  );

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    queueRef.current = [];
    setQueueLength(0);
    processingRef.current = false;
    speechSynthesis.cancel();
    setIsSpeaking(false);
    onSpeakEndRef.current?.();
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      speechSynthesis.cancel();
    };
  }, []);

  return { speak, isSpeaking, queueLength, cancel };
}
