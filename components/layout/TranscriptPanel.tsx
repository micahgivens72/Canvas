"use client";

import { useEffect, useRef } from "react";

export interface TranscriptEntry {
  id: string;
  speaker?: string;
  text: string;
  timestamp: number; // elapsed seconds
}

interface TranscriptPanelProps {
  entries: TranscriptEntry[];
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function TranscriptPanel({ entries }: TranscriptPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries.length]);

  return (
    <aside className="flex h-full w-full flex-col border-r border-border bg-surface">
      <div className="border-b border-border px-4 py-3">
        <h2 className="font-sans text-sm font-semibold uppercase tracking-wide text-text-muted">
          Transcript
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-muted">
            Listening for conversation&hellip;
          </p>
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <li key={entry.id} className="flex gap-3">
                <span className="shrink-0 pt-0.5 font-mono text-xs text-text-muted">
                  {formatTimestamp(entry.timestamp)}
                </span>
                <div className="min-w-0">
                  {entry.speaker && (
                    <span className="mr-1.5 font-sans text-xs font-semibold text-accent">
                      {entry.speaker}
                    </span>
                  )}
                  <span className="font-sans text-sm text-foreground">
                    {entry.text}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div ref={bottomRef} />
      </div>
    </aside>
  );
}
