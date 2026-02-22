"use client";

import { Flower } from "./Flower";

interface TitleBarProps {
  phase: "start" | "live";
  elapsed: number;
  thinking: boolean;
  handRaised: boolean;
  maximized: boolean;
  onToggleMaximize: () => void;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = (totalSeconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

export function TitleBar({
  phase,
  elapsed,
  thinking,
  handRaised,
  maximized,
  onToggleMaximize,
}: TitleBarProps) {
  return (
    <div className="flex h-10 shrink-0 items-center border-b border-faint bg-surface px-3.5">
      <Flower size={12} />
      <span className="ml-1.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-ink">
        Canvas
      </span>

      {phase === "live" && (
        <>
          <div className="mx-2.5 h-3 w-px bg-faint" />
          <div
            className={`h-1.5 w-1.5 rounded-full animate-pulse-status ${
              thinking ? "bg-accent" : "bg-green"
            }`}
          />
          <span className="ml-1.5 font-mono text-[9px] text-muted">
            {formatTime(elapsed)}
          </span>
        </>
      )}

      <div className="flex-1" />

      {handRaised && (
        <div className="mr-2 flex items-center gap-1 animate-fade-up">
          <span className="text-[11px]">&#9995;</span>
          <span className="font-mono text-[9px] font-semibold text-accent">
            ADDING
          </span>
        </div>
      )}

      <button
        onClick={onToggleMaximize}
        className="h-3 w-3 rounded-full border-[1.5px] border-faint bg-transparent transition-colors hover:border-accent"
        aria-label={maximized ? "Restore size" : "Maximize"}
      />
    </div>
  );
}
