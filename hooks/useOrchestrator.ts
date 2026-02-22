"use client";

import { useCallback, useRef, useEffect } from "react";
import type { TranscriptEntry } from "@/hooks/useTranscript";
import type { TriageResponse } from "@/lib/parseAgentResponse";

const SILENCE_MS = 2000;
const TURN_TRIGGER = 3;
const RATE_LIMIT_MS = 15000;
const HAND_RAISE_MS = 1500;

interface AgentResult {
  display: string | null;
  speak: string | null;
  sources?: string[];
}

interface UseOrchestratorOptions {
  getLastN: (n: number) => TranscriptEntry[];
  transcriptLength: number;
  speak: (text: string) => void;
  addCanvasItem: (text: string) => void;
  setThinking: (v: boolean) => void;
  setHandRaised: (v: boolean) => void;
  addToast: (type: "error" | "success", msg: string) => void;
  active: boolean;
}

export function useOrchestrator({
  getLastN,
  transcriptLength,
  speak,
  addCanvasItem,
  setThinking,
  setHandRaised,
  addToast,
  active,
}: UseOrchestratorOptions) {
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnsSinceTriageRef = useRef(0);
  const lastContributionTimeRef = useRef(0);
  const prevTranscriptLengthRef = useRef(0);
  const cycleAbortRef = useRef<AbortController | null>(null);
  const researchAbortRef = useRef<AbortController | null>(null);
  const deliveryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Stable refs for callbacks that change every render
  const speakRef = useRef(speak);
  speakRef.current = speak;
  const addCanvasItemRef = useRef(addCanvasItem);
  addCanvasItemRef.current = addCanvasItem;
  const setThinkingRef = useRef(setThinking);
  setThinkingRef.current = setThinking;
  const setHandRaisedRef = useRef(setHandRaised);
  setHandRaisedRef.current = setHandRaised;
  const addToastRef = useRef(addToast);
  addToastRef.current = addToast;
  const getLastNRef = useRef(getLastN);
  getLastNRef.current = getLastN;

  // ── Format transcript entries for API routes ──
  const formatTurns = useCallback((entries: TranscriptEntry[]) => {
    return entries.map((e) => ({ speaker: e.speaker.name, text: e.text }));
  }, []);

  // ── Call an agent API route ──
  const callAgent = useCallback(
    async <T = AgentResult>(
      route: string,
      body: Record<string, unknown>,
      signal: AbortSignal
    ): Promise<T | null> => {
      try {
        const res = await fetch(`/api/${route}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          console.error(`Agent ${route} error:`, err);
          return null;
        }
        return await res.json();
      } catch (err) {
        if ((err as Error).name === "AbortError") return null;
        console.error(`Agent ${route} failed:`, err);
        return null;
      }
    },
    []
  );

  // ── Deliver results (rate-limited for triage cycles) ──
  const deliverResults = useCallback(
    (results: AgentResult[], rateLimit: boolean) => {
      const deliver = () => {
        for (const result of results) {
          if (result.speak) {
            speakRef.current(result.speak);
          }
          if (result.display) {
            addCanvasItemRef.current(result.display);
          }
        }
        lastContributionTimeRef.current = Date.now();
      };

      if (!rateLimit) {
        deliver();
        return;
      }

      const elapsed = Date.now() - lastContributionTimeRef.current;
      if (elapsed >= RATE_LIMIT_MS) {
        deliver();
      } else {
        if (deliveryTimerRef.current) clearTimeout(deliveryTimerRef.current);
        deliveryTimerRef.current = setTimeout(deliver, RATE_LIMIT_MS - elapsed);
      }
    },
    []
  );

  // ── Run a full triage cycle ──
  const runTriageCycle = useCallback(async () => {
    const turns = getLastNRef.current(5);
    if (turns.length === 0) return;

    // Abort previous in-flight cycle
    cycleAbortRef.current?.abort();
    const abort = new AbortController();
    cycleAbortRef.current = abort;

    try {
      // Step 1: Triage
      const triageResult = await callAgent<TriageResponse>(
        "triage",
        { turns: formatTurns(turns) },
        abort.signal
      );

      if (abort.signal.aborted) return;
      if (!triageResult) {
        addToastRef.current(
          "error",
          "Canvas encountered an error — try again"
        );
        return;
      }
      if (!triageResult.actions || triageResult.actions.length === 0) return;

      // Step 2: Hand-raise (1.5s amber pulse)
      setHandRaisedRef.current(true);
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, HAND_RAISE_MS);
        abort.signal.addEventListener("abort", () => {
          clearTimeout(t);
          resolve();
        });
      });

      if (abort.signal.aborted) {
        setHandRaisedRef.current(false);
        return;
      }

      setHandRaisedRef.current(false);
      setThinkingRef.current(true);

      // Step 3: Dispatch triggered agents in parallel
      const dispatches: Promise<{
        type: string;
        result: AgentResult | null;
      }>[] = [];

      for (const action of triageResult.actions) {
        switch (action.agent) {
          case "researcher": {
            // Max 1 research at a time — cancel previous
            researchAbortRef.current?.abort();
            const researchAbort = new AbortController();
            researchAbortRef.current = researchAbort;
            abort.signal.addEventListener("abort", () => researchAbort.abort());

            dispatches.push(
              callAgent<AgentResult>(
                "research",
                {
                  context: action.context,
                  turns: formatTurns(getLastNRef.current(3)),
                },
                researchAbort.signal
              ).then((result) => ({ type: "researcher", result }))
            );
            break;
          }
          case "facilitator":
            dispatches.push(
              callAgent<AgentResult>(
                "facilitate",
                {
                  context: action.context,
                  turns: formatTurns(getLastNRef.current(5)),
                },
                abort.signal
              ).then((result) => ({ type: "facilitator", result }))
            );
            break;
          case "connector": {
            const allTurns = getLastNRef.current(20);
            if (allTurns.length >= 10) {
              dispatches.push(
                callAgent<AgentResult>(
                  "connect",
                  {
                    context: action.context,
                    turns: formatTurns(allTurns),
                  },
                  abort.signal
                ).then((result) => ({ type: "connector", result }))
              );
            }
            break;
          }
        }
      }

      const settled = await Promise.allSettled(dispatches);

      if (abort.signal.aborted) {
        setThinkingRef.current(false);
        return;
      }

      // Step 4: Collect and sort — facilitator → researcher → connector
      const order: Record<string, number> = {
        facilitator: 0,
        researcher: 1,
        connector: 2,
      };
      const results: AgentResult[] = [];

      const typed = settled
        .filter(
          (s): s is PromiseFulfilledResult<{ type: string; result: AgentResult | null }> =>
            s.status === "fulfilled" && s.value.result !== null
        )
        .map((s) => s.value)
        .sort((a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9));

      for (const t of typed) {
        if (t.result) results.push(t.result);
      }

      setThinkingRef.current(false);

      if (results.length > 0) {
        deliverResults(results, true);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        console.error("Triage cycle failed:", err);
        addToastRef.current(
          "error",
          "Canvas encountered an error — try again"
        );
      }
      setThinkingRef.current(false);
      setHandRaisedRef.current(false);
    }
  }, [callAgent, formatTurns, deliverResults]);

  // ── Ask directly (user typed a question) — skip triage ──
  const askDirectly = useCallback(
    async (question: string) => {
      // Abort any in-flight cycle
      cycleAbortRef.current?.abort();
      const abort = new AbortController();
      cycleAbortRef.current = abort;

      // Hand-raise
      setHandRaisedRef.current(true);
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, HAND_RAISE_MS);
        abort.signal.addEventListener("abort", () => {
          clearTimeout(t);
          resolve();
        });
      });

      if (abort.signal.aborted) {
        setHandRaisedRef.current(false);
        return;
      }

      setHandRaisedRef.current(false);
      setThinkingRef.current(true);

      // Go straight to research
      researchAbortRef.current?.abort();
      const researchAbort = new AbortController();
      researchAbortRef.current = researchAbort;
      abort.signal.addEventListener("abort", () => researchAbort.abort());

      const result = await callAgent<AgentResult>(
        "research",
        {
          context: question,
          turns: formatTurns(getLastNRef.current(3)),
        },
        researchAbort.signal
      );

      setThinkingRef.current(false);

      if (abort.signal.aborted) return;

      if (result) {
        deliverResults([result], false);
      } else {
        addToastRef.current(
          "error",
          "Canvas couldn't process that — check your connection"
        );
      }
    },
    [callAgent, formatTurns, deliverResults]
  );

  // ── Watch transcript for silence (2s) and turn (every 3) triggers ──
  useEffect(() => {
    if (!active || transcriptLength === 0) return;

    if (transcriptLength > prevTranscriptLengthRef.current) {
      prevTranscriptLengthRef.current = transcriptLength;
      turnsSinceTriageRef.current++;

      // Clear silence timer
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      // Turn trigger: every 3 turns
      if (turnsSinceTriageRef.current >= TURN_TRIGGER) {
        turnsSinceTriageRef.current = 0;
        runTriageCycle();
        return;
      }

      // Silence trigger: 2s after last turn
      silenceTimerRef.current = setTimeout(() => {
        turnsSinceTriageRef.current = 0;
        runTriageCycle();
      }, SILENCE_MS);
    }
  }, [active, transcriptLength, runTriageCycle]);

  // ── Cleanup ──
  useEffect(() => {
    return () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (deliveryTimerRef.current) clearTimeout(deliveryTimerRef.current);
      cycleAbortRef.current?.abort();
      researchAbortRef.current?.abort();
    };
  }, []);

  return { askDirectly };
}
