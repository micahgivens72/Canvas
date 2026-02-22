"use client";

import { Flower } from "./Flower";

interface DropZoneProps {
  maximized: boolean;
}

export function DropZone({ maximized }: DropZoneProps) {
  return (
    <div
      className={`absolute inset-0 z-50 flex flex-col items-center justify-center bg-bg/95 ${
        maximized ? "rounded-none" : "rounded-[10px]"
      }`}
      role="region"
      aria-label="Drop zone"
    >
      <Flower size={28} />
      <p className="mt-3.5 font-serif text-base text-ink">
        Drop into the conversation
      </p>
      <p className="mt-1 text-[11px] text-secondary">
        Canvas will weave this into context
      </p>
    </div>
  );
}
