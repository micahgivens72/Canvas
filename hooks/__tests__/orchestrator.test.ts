import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useOrchestrator } from "../useOrchestrator";

// ─── Fetch mock helpers ─────────────────────────────────

type FetchHandler = (url: string, init?: RequestInit) => Promise<Response>;

let fetchHandler: FetchHandler;

function mockFetchRoute(responses: Record<string, unknown>) {
  fetchHandler = async (url: string) => {
    const route = url.replace("/api/", "");
    const body = responses[route];
    if (body === undefined) {
      return new Response(JSON.stringify({ error: "not found" }), {
        status: 404,
      });
    }
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
}

// ─── Defaults ───────────────────────────────────────────

const mockSpeak = vi.fn();
const mockAddCanvasItem = vi.fn();
const mockSetThinking = vi.fn();
const mockSetHandRaised = vi.fn();
const mockAddToast = vi.fn();

const speaker = { name: "Micah", color: "#C17832", initials: "M" };

function makeEntries(texts: string[]) {
  return texts.map((text, i) => ({
    speaker,
    text,
    time: Date.now() + i * 1000,
  }));
}

function makeOptions(overrides: Record<string, unknown> = {}) {
  const entries = makeEntries(["Hello", "What about Stripe?", "Tell me more"]);

  return {
    getLastN: vi.fn((n: number) => entries.slice(-n)),
    transcriptLength: entries.length,
    speak: mockSpeak,
    addCanvasItem: mockAddCanvasItem,
    setThinking: mockSetThinking,
    setHandRaised: mockSetHandRaised,
    addToast: mockAddToast,
    active: true,
    ...overrides,
  };
}

// ─── Setup / Teardown ───────────────────────────────────

beforeEach(() => {
  vi.useFakeTimers();

  mockSpeak.mockClear();
  mockAddCanvasItem.mockClear();
  mockSetThinking.mockClear();
  mockSetHandRaised.mockClear();
  mockAddToast.mockClear();

  // Default: triage returns no actions (silent)
  mockFetchRoute({
    triage: { actions: [] },
  });

  // Install mock fetch
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => fetchHandler(url, init))
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ─── Tests ──────────────────────────────────────────────

describe("useOrchestrator", () => {
  describe("silence detection", () => {
    it("triggers triage after 2s of silence", async () => {
      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      // Simulate a new transcript entry
      options.transcriptLength = 1;
      rerender(options);

      // Advance 2s for silence trigger
      await act(async () => {
        vi.advanceTimersByTime(2000);
      });

      // Triage should have been called
      expect(fetch).toHaveBeenCalledWith(
        "/api/triage",
        expect.objectContaining({
          method: "POST",
        })
      );
    });

    it("does not trigger triage before 2s", async () => {
      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      options.transcriptLength = 1;
      rerender(options);

      await act(async () => {
        vi.advanceTimersByTime(1500);
      });

      expect(fetch).not.toHaveBeenCalled();
    });

    it("resets silence timer on new transcript entry", async () => {
      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      // First entry
      options.transcriptLength = 1;
      rerender(options);

      await act(async () => {
        vi.advanceTimersByTime(1500);
      });

      // Second entry before 2s — should reset timer
      options.transcriptLength = 2;
      rerender(options);

      await act(async () => {
        vi.advanceTimersByTime(1500);
      });

      // Should NOT have triggered yet (only 1.5s since last entry)
      expect(fetch).not.toHaveBeenCalled();

      // Now pass the full 2s from second entry
      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      expect(fetch).toHaveBeenCalled();
    });
  });

  describe("turn counter", () => {
    it("triggers triage every 3 turns", async () => {
      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      // Add 3 turns rapidly
      options.transcriptLength = 1;
      rerender(options);
      options.transcriptLength = 2;
      rerender(options);
      options.transcriptLength = 3;
      rerender(options);

      // Should trigger immediately on 3rd turn (no wait for silence)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      expect(fetch).toHaveBeenCalledWith(
        "/api/triage",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  describe("inactive state", () => {
    it("does not trigger when active is false", async () => {
      const options = makeOptions({ transcriptLength: 0, active: false });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      options.transcriptLength = 3;
      rerender(options);

      await act(async () => {
        vi.advanceTimersByTime(3000);
      });

      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe("hand-raise flow", () => {
    it("sets handRaised then thinking when triage returns actions", async () => {
      mockFetchRoute({
        triage: {
          actions: [{ agent: "researcher", context: "Look up Stripe" }],
        },
        research: {
          display: "Stripe is a payments company",
          speak: "Stripe processes payments",
          sources: ["https://stripe.com"],
        },
      });

      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      // Trigger via turn count
      options.transcriptLength = 1;
      rerender(options);
      options.transcriptLength = 2;
      rerender(options);
      options.transcriptLength = 3;
      rerender(options);

      // Let triage resolve
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      // Hand raised should be set
      expect(mockSetHandRaised).toHaveBeenCalledWith(true);

      // Advance through hand-raise delay (1.5s)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });

      // Hand raised off, thinking on
      expect(mockSetHandRaised).toHaveBeenCalledWith(false);
      expect(mockSetThinking).toHaveBeenCalledWith(true);

      // Let research resolve
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      // Thinking off, results delivered
      expect(mockSetThinking).toHaveBeenCalledWith(false);
      expect(mockAddCanvasItem).toHaveBeenCalledWith(
        "Stripe is a payments company"
      );
      expect(mockSpeak).toHaveBeenCalledWith("Stripe processes payments");
    });
  });

  describe("result ordering", () => {
    it("delivers facilitator before researcher before connector", async () => {
      mockFetchRoute({
        triage: {
          actions: [
            { agent: "researcher", context: "Look up X" },
            { agent: "facilitator", context: "Clarify Y" },
          ],
        },
        research: {
          display: "Research result",
          speak: null,
        },
        facilitate: {
          display: null,
          speak: "What did you mean by Y?",
        },
      });

      const callOrder: string[] = [];
      mockSpeak.mockImplementation((text: string) => {
        callOrder.push(`speak:${text}`);
      });
      mockAddCanvasItem.mockImplementation((text: string) => {
        callOrder.push(`display:${text}`);
      });

      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      // Single new entry → silence timer path
      options.transcriptLength = 1;
      rerender(options);

      // Silence timer (2s) → triage resolves
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });

      // Hand-raise delay (1.5s) → thinking → agents dispatch
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });

      // Flush agent fetch resolutions
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });

      // Facilitator speak comes before researcher display
      const speakIdx = callOrder.findIndex((c) =>
        c.startsWith("speak:")
      );
      const displayIdx = callOrder.findIndex((c) =>
        c.startsWith("display:")
      );
      expect(speakIdx).toBeGreaterThanOrEqual(0);
      expect(displayIdx).toBeGreaterThanOrEqual(0);
      expect(speakIdx).toBeLessThan(displayIdx);
    });
  });

  describe("askDirectly", () => {
    it("skips triage and goes straight to research", async () => {
      mockFetchRoute({
        research: {
          display: "Direct answer",
          speak: "Here's what I found",
        },
      });

      const options = makeOptions();
      const { result } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      await act(async () => {
        result.current.askDirectly("What is Stripe?");
      });

      // Hand-raise first
      expect(mockSetHandRaised).toHaveBeenCalledWith(true);

      // Advance past hand-raise delay
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });

      expect(mockSetHandRaised).toHaveBeenCalledWith(false);
      expect(mockSetThinking).toHaveBeenCalledWith(true);

      // Let research resolve
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      expect(mockSetThinking).toHaveBeenCalledWith(false);
      expect(mockAddCanvasItem).toHaveBeenCalledWith("Direct answer");
      expect(mockSpeak).toHaveBeenCalledWith("Here's what I found");

      // Triage should NOT have been called
      const triageCalls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(
        (c: unknown[]) => (c[0] as string).includes("triage")
      );
      expect(triageCalls).toHaveLength(0);
    });
  });

  describe("rate limiting", () => {
    it("delays delivery if within 15s of last contribution", async () => {
      mockFetchRoute({
        triage: {
          actions: [{ agent: "facilitator", context: "Ask question" }],
        },
        facilitate: {
          display: null,
          speak: "First question",
        },
      });

      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      // First cycle via silence timer
      options.transcriptLength = 1;
      rerender(options);

      // Silence (2s) + hand-raise (1.5s) + flush
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });

      expect(mockSpeak).toHaveBeenCalledWith("First question");
      mockSpeak.mockClear();

      // Setup second cycle
      mockFetchRoute({
        triage: {
          actions: [{ agent: "facilitator", context: "Another question" }],
        },
        facilitate: {
          display: null,
          speak: "Second question",
        },
      });

      // Second cycle shortly after (within 15s of first delivery)
      options.transcriptLength = 2;
      rerender(options);

      // Silence (2s) + hand-raise (1.5s) + flush
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });

      // Should NOT have delivered yet (rate limited)
      expect(mockSpeak).not.toHaveBeenCalledWith("Second question");

      // Advance past remaining rate limit window
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });

      expect(mockSpeak).toHaveBeenCalledWith("Second question");
    });
  });

  describe("abort on new cycle", () => {
    it("aborts previous cycle when new transcript arrives", async () => {
      let triageCallCount = 0;

      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
          if ((url as string).includes("triage")) {
            triageCallCount++;
            if (triageCallCount === 1) {
              // First triage: slow response (10s)
              await new Promise((resolve, reject) => {
                const timeout = setTimeout(resolve, 10000);
                init?.signal?.addEventListener("abort", () => {
                  clearTimeout(timeout);
                  reject(new DOMException("Aborted", "AbortError"));
                });
              });
            }
          }
          return new Response(
            JSON.stringify({ actions: [] }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        })
      );

      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      // Entry 1 → silence timer set
      options.transcriptLength = 1;
      rerender(options);

      // Advance 2s → silence timer fires → first triage call (slow)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(triageCallCount).toBe(1);

      // New entry while first triage is in-flight
      options.transcriptLength = 2;
      rerender(options);

      // Advance 2s → second silence timer fires → aborts first, starts second
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });

      expect(triageCallCount).toBe(2);
    });
  });

  describe("error handling", () => {
    it("shows toast on triage failure", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          throw new Error("Network error");
        })
      );

      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      // Trigger via silence timer
      options.transcriptLength = 1;
      rerender(options);

      // Silence timer (2s) → triage fetch → throws → toast
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });

      // Now shows the real error message, not a generic one
      expect(mockAddToast).toHaveBeenCalledWith("error", expect.any(String));
    });

    it("handles agent returning null gracefully", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          if ((url as string).includes("triage")) {
            return new Response(
              JSON.stringify({
                actions: [{ agent: "researcher", context: "Look up X" }],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          // Research returns 500
          return new Response(
            JSON.stringify({ error: "internal" }),
            { status: 500 }
          );
        })
      );

      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      options.transcriptLength = 1;
      rerender(options);

      // Silence (2s) + triage resolves
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });

      // Hand-raise (1.5s)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });

      // Agent fetch resolves (500 → null)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });

      // Should not crash, thinking should be turned off
      expect(mockSetThinking).toHaveBeenCalledWith(false);
      // Should not deliver any results
      expect(mockAddCanvasItem).not.toHaveBeenCalled();
    });
  });

  describe("connector gate", () => {
    it("skips connector when fewer than 10 turns", async () => {
      mockFetchRoute({
        triage: {
          actions: [{ agent: "connector", context: "Connect topics" }],
        },
      });

      // Only 3 entries available
      const options = makeOptions({ transcriptLength: 0 });
      const { rerender } = renderHook(
        (props) => useOrchestrator(props),
        { initialProps: options }
      );

      options.transcriptLength = 3;
      rerender(options);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });

      // Connect route should NOT have been called
      const connectCalls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(
        (c: unknown[]) => (c[0] as string).includes("connect")
      );
      expect(connectCalls).toHaveLength(0);
    });
  });
});
