"use client";

export interface TickerSpeaker {
  text: string;
  person: {
    name: string;
    color: string;
    initials: string;
  };
}

interface TickerProps {
  latest: TickerSpeaker | null;
  transcriptLength: number;
}

export function Ticker({ latest, transcriptLength }: TickerProps) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 overflow-hidden border-b border-faint bg-surface px-3.5">
      {latest ? (
        <div
          key={transcriptLength}
          className="flex min-w-0 flex-1 items-center gap-1.5 animate-ticker-slide"
        >
          <div
            className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[6px] font-bold"
            style={{
              background: latest.person.color + "15",
              border: `1px solid ${latest.person.color}30`,
              color: latest.person.color,
            }}
          >
            {latest.person.initials}
          </div>
          <span className="truncate text-[11px] italic text-secondary">
            &ldquo;{latest.text}&rdquo;
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <div className="h-1.5 w-1.5 rounded-full bg-green animate-pulse-status" />
          <span className="font-mono text-[9px] text-muted">
            Listening...
          </span>
        </div>
      )}
    </div>
  );
}
