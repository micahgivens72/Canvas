"use client";

import { useRef } from "react";

interface CanvasInputProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
}

export function CanvasInput({
  value,
  onChange,
  onSend,
  disabled,
}: CanvasInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const canSend = value.trim() && !disabled;

  return (
    <div className="shrink-0 border-t border-faint bg-surface px-3.5 py-2.5">
      <div
        ref={containerRef}
        className="flex items-end gap-2 rounded border border-faint bg-bg px-3 py-2 transition-colors focus-within:border-accent"
      >
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder="Ask Canvas anything..."
          rows={1}
          className="max-h-20 min-h-5 flex-1 resize-none bg-transparent text-[13px] leading-snug text-ink outline-none placeholder:text-muted"
        />
        <button
          onClick={onSend}
          disabled={!canSend}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
            canSend
              ? "bg-ink cursor-pointer"
              : "bg-faint cursor-default"
          }`}
          aria-label="Send message"
        >
          <svg width={12} height={12} viewBox="0 0 12 12" fill="none">
            <path
              d="M1 11L11 6L1 1V4.5L7 6L1 7.5V11Z"
              className={canSend ? "fill-surface" : "fill-muted"}
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
