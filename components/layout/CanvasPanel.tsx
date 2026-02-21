"use client";

import type { ReactNode } from "react";

interface CanvasPanelProps {
  children: ReactNode;
}

export function CanvasPanel({ children }: CanvasPanelProps) {
  return (
    <main className="flex h-full w-full flex-col bg-background">
      <div className="border-b border-border px-4 py-3">
        <h2 className="font-sans text-sm font-semibold uppercase tracking-wide text-text-muted">
          Canvas
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-4">{children}</div>
      </div>
    </main>
  );
}
