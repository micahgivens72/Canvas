import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTranscript } from "../useTranscript";
import { useSpeechRecognition } from "../useSpeechRecognition";
import { useTTS } from "../useTTS";

// ─── Mock SpeechRecognition ─────────────────────────────────

class MockSpeechRecognition {
  continuous = false;
  interimResults = false;
  lang = "";
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onend: (() => void) | null = null;

  start = vi.fn(() => {
    // Simulate async start
  });
  stop = vi.fn(() => {
    // Trigger onend when stopped
    this.onend?.();
  });
  abort = vi.fn();
}

let mockRecognitionInstance: MockSpeechRecognition;

class SpeechRecognitionConstructor {
  constructor() {
    // Return the shared mock instance so tests can inspect it
    mockRecognitionInstance = new MockSpeechRecognition();
    return mockRecognitionInstance;
  }
}

// ─── Mock SpeechSynthesis ───────────────────────────────────

let mockUtteranceHandlers: Record<string, ((e?: unknown) => void) | null> = {};

class MockSpeechSynthesisUtterance {
  text: string;
  rate = 1;
  pitch = 1;

  constructor(text: string) {
    this.text = text;
    mockUtteranceHandlers = {};
  }

  set onend(fn: ((e?: unknown) => void) | null) {
    mockUtteranceHandlers["end"] = fn;
  }
  get onend() {
    return mockUtteranceHandlers["end"] ?? null;
  }

  set onerror(fn: ((e?: unknown) => void) | null) {
    mockUtteranceHandlers["error"] = fn;
  }
  get onerror() {
    return mockUtteranceHandlers["error"] ?? null;
  }
}

// ─── Setup / Teardown ───────────────────────────────────────

beforeEach(() => {
  vi.useFakeTimers();

  mockRecognitionInstance = new MockSpeechRecognition();

  Object.defineProperty(globalThis, "SpeechRecognition", {
    value: SpeechRecognitionConstructor,
    writable: true,
    configurable: true,
  });

  Object.defineProperty(globalThis, "webkitSpeechRecognition", {
    value: undefined,
    writable: true,
    configurable: true,
  });

  Object.defineProperty(globalThis, "SpeechSynthesisUtterance", {
    value: MockSpeechSynthesisUtterance,
    writable: true,
    configurable: true,
  });

  Object.defineProperty(globalThis, "speechSynthesis", {
    value: {
      speak: vi.fn(),
      cancel: vi.fn(),
    },
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

// ─── useTranscript ──────────────────────────────────────────

describe("useTranscript", () => {
  const speaker = { name: "Micah", color: "#C17832", initials: "M" };

  it("starts with empty entries", () => {
    const { result } = renderHook(() => useTranscript());
    expect(result.current.entries).toEqual([]);
    expect(result.current.latestSpeaker).toBeNull();
    expect(result.current.transcriptLength).toBe(0);
  });

  it("adds an entry and updates latest speaker", () => {
    const { result } = renderHook(() => useTranscript());

    act(() => {
      result.current.add(speaker, "Hello everyone");
    });

    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0].text).toBe("Hello everyone");
    expect(result.current.entries[0].speaker).toBe(speaker);
    expect(result.current.transcriptLength).toBe(1);
    expect(result.current.latestSpeaker).toEqual({
      text: "Hello everyone",
      person: speaker,
    });
  });

  it("tracks multiple entries", () => {
    const speaker2 = { name: "Sarah", color: "#3670B5", initials: "S" };
    const { result } = renderHook(() => useTranscript());

    act(() => {
      result.current.add(speaker, "First point");
      result.current.add(speaker2, "I agree");
      result.current.add(speaker, "Let's move on");
    });

    expect(result.current.entries).toHaveLength(3);
    expect(result.current.transcriptLength).toBe(3);
    expect(result.current.latestSpeaker?.text).toBe("Let's move on");
  });

  it("lastN returns last N entries", () => {
    const { result } = renderHook(() => useTranscript());

    act(() => {
      result.current.add(speaker, "One");
      result.current.add(speaker, "Two");
      result.current.add(speaker, "Three");
      result.current.add(speaker, "Four");
      result.current.add(speaker, "Five");
    });

    const last3 = result.current.lastN(3);
    expect(last3).toHaveLength(3);
    expect(last3[0].text).toBe("Three");
    expect(last3[2].text).toBe("Five");
  });

  it("lastN returns all if fewer than N entries", () => {
    const { result } = renderHook(() => useTranscript());

    act(() => {
      result.current.add(speaker, "Only one");
    });

    const last5 = result.current.lastN(5);
    expect(last5).toHaveLength(1);
  });
});

// ─── useSpeechRecognition ───────────────────────────────────

describe("useSpeechRecognition", () => {
  it("reports isSupported when SpeechRecognition exists", () => {
    const { result } = renderHook(() =>
      useSpeechRecognition({ onResult: vi.fn() })
    );
    expect(result.current.isSupported).toBe(true);
  });

  it("reports not supported when SpeechRecognition missing", () => {
    Object.defineProperty(globalThis, "SpeechRecognition", {
      value: undefined,
      writable: true,
      configurable: true,
    });

    const { result } = renderHook(() =>
      useSpeechRecognition({ onResult: vi.fn() })
    );
    expect(result.current.isSupported).toBe(false);
  });

  it("starts listening", () => {
    const { result } = renderHook(() =>
      useSpeechRecognition({ onResult: vi.fn() })
    );

    act(() => {
      result.current.start();
    });

    expect(result.current.isListening).toBe(true);
    expect(mockRecognitionInstance.start).toHaveBeenCalled();
    expect(mockRecognitionInstance.continuous).toBe(true);
  });

  it("stops listening", () => {
    const { result } = renderHook(() =>
      useSpeechRecognition({ onResult: vi.fn() })
    );

    act(() => {
      result.current.start();
    });
    act(() => {
      result.current.stop();
    });

    expect(result.current.isListening).toBe(false);
  });

  it("calls onResult with final transcript text", () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ onResult }));

    act(() => {
      result.current.start();
    });

    // Reach into the mock instance and trigger a result
    act(() => {
      mockRecognitionInstance.onresult?.({
        results: [
          {
            isFinal: true,
            0: { transcript: "  Hello world  " },
            length: 1,
          },
        ],
      });
    });

    expect(onResult).toHaveBeenCalledWith("Hello world");
  });

  it("ignores non-final results", () => {
    const onResult = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ onResult }));

    act(() => {
      result.current.start();
    });

    act(() => {
      mockRecognitionInstance.onresult?.({
        results: [
          {
            isFinal: false,
            0: { transcript: "partial" },
            length: 1,
          },
        ],
      });
    });

    expect(onResult).not.toHaveBeenCalled();
  });

  it("handles not-allowed error", () => {
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useSpeechRecognition({ onResult: vi.fn(), onError })
    );

    act(() => {
      result.current.start();
    });

    act(() => {
      mockRecognitionInstance.onerror?.({ error: "not-allowed" });
    });

    expect(result.current.error).toBe("Microphone access denied");
    expect(result.current.isListening).toBe(false);
    expect(onError).toHaveBeenCalledWith("Microphone access denied");
  });

  it("sets error when not supported and start is called", () => {
    Object.defineProperty(globalThis, "SpeechRecognition", {
      value: undefined,
      writable: true,
      configurable: true,
    });

    const onError = vi.fn();
    const { result } = renderHook(() =>
      useSpeechRecognition({ onResult: vi.fn(), onError })
    );

    act(() => {
      result.current.start();
    });

    expect(result.current.error).toBe(
      "Speech recognition not supported in this browser"
    );
    expect(onError).toHaveBeenCalled();
  });

  it("pauses and resumes", () => {
    const { result } = renderHook(() =>
      useSpeechRecognition({ onResult: vi.fn() })
    );

    act(() => {
      result.current.start();
    });
    expect(result.current.isListening).toBe(true);

    act(() => {
      result.current.pause();
    });
    expect(result.current.isListening).toBe(false);

    act(() => {
      result.current.resume();
    });
    expect(result.current.isListening).toBe(true);
  });
});

// ─── useTTS ─────────────────────────────────────────────────

describe("useTTS", () => {
  it("starts not speaking with empty queue", () => {
    const { result } = renderHook(() => useTTS());
    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.queueLength).toBe(0);
  });

  it("calls speechSynthesis.speak when speak() is called", () => {
    const { result } = renderHook(() => useTTS());

    act(() => {
      result.current.speak("Hello from Canvas");
    });

    expect(speechSynthesis.speak).toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(true);
  });

  it("calls onSpeakStart callback", () => {
    const onSpeakStart = vi.fn();
    const { result } = renderHook(() => useTTS({ onSpeakStart }));

    act(() => {
      result.current.speak("Test");
    });

    expect(onSpeakStart).toHaveBeenCalled();
  });

  it("calls onSpeakEnd after speech ends + 500ms delay", () => {
    const onSpeakEnd = vi.fn();
    const { result } = renderHook(() => useTTS({ onSpeakEnd }));

    act(() => {
      result.current.speak("Test speech");
    });

    expect(result.current.isSpeaking).toBe(true);

    // Simulate utterance end
    act(() => {
      mockUtteranceHandlers["end"]?.();
    });

    // Should still be speaking during the 500ms delay
    expect(onSpeakEnd).not.toHaveBeenCalled();

    // Advance past 500ms delay
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(onSpeakEnd).toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(false);
  });

  it("ignores empty text", () => {
    const { result } = renderHook(() => useTTS());

    act(() => {
      result.current.speak("   ");
    });

    expect(speechSynthesis.speak).not.toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(false);
  });

  it("cancels all speech", () => {
    const onSpeakEnd = vi.fn();
    const { result } = renderHook(() => useTTS({ onSpeakEnd }));

    act(() => {
      result.current.speak("First");
    });

    act(() => {
      result.current.cancel();
    });

    expect(speechSynthesis.cancel).toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.queueLength).toBe(0);
    expect(onSpeakEnd).toHaveBeenCalled();
  });

  it("processes queued items after utterance error", () => {
    const { result } = renderHook(() => useTTS());

    act(() => {
      result.current.speak("Will fail");
    });

    expect(result.current.isSpeaking).toBe(true);

    // Simulate utterance error
    act(() => {
      mockUtteranceHandlers["error"]?.();
    });

    // After error with empty queue, should stop speaking
    expect(result.current.isSpeaking).toBe(false);
  });
});
