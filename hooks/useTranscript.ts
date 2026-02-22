"use client";

import { useState, useCallback, useRef } from "react";
import type { Participant } from "@/components/StartScreen";
import type { TickerSpeaker } from "@/components/Ticker";

export interface TranscriptEntry {
  speaker: Participant;
  text: string;
  time: number;
}

export function useTranscript() {
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [latestSpeaker, setLatestSpeaker] = useState<TickerSpeaker | null>(null);
  const entriesRef = useRef<TranscriptEntry[]>([]);

  const add = useCallback((speaker: Participant, text: string) => {
    const entry: TranscriptEntry = { speaker, text, time: Date.now() };
    setEntries((prev) => {
      const next = [...prev, entry];
      entriesRef.current = next;
      return next;
    });
    setLatestSpeaker({ text, person: speaker });
  }, []);

  const lastN = useCallback(
    (n: number): TranscriptEntry[] => {
      return entriesRef.current.slice(-n);
    },
    []
  );

  // Show partial/live text in ticker without committing to transcript
  const setPartial = useCallback((speaker: Participant, text: string) => {
    setLatestSpeaker({ text, person: speaker });
  }, []);

  return {
    entries,
    latestSpeaker,
    transcriptLength: entries.length,
    add,
    lastN,
    setPartial,
  };
}
