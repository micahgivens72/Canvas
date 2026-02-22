"use client";

import { Flower } from "./Flower";

export function ThinkingIndicator() {
  return (
    <div
      className="mb-3.5 rounded-sm border border-accent/[0.07] border-l-[3px] border-l-accent bg-accent-light p-3.5 pl-4 animate-fade-up-fast"
      role="status"
      aria-label="Canvas is thinking"
    >
      <div className="flex items-center gap-1.5">
        <Flower size={10} />
        <span className="font-mono text-[9px] font-semibold uppercase tracking-wide text-accent">
          Canvas
        </span>
        <div className="ml-1 flex gap-[3px]">
          {[0, 1, 2].map((d) => (
            <div
              key={d}
              className="h-[3px] w-[3px] rounded-full bg-accent animate-dot-pulse"
              style={{ animationDelay: `${d * 0.2}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
