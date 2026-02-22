"use client";

import { Flower } from "./Flower";

interface CanvasCardProps {
  text: string;
}

function renderMarkdown(text: string) {
  const lines = text.split("\n");
  return lines.map((line, i) => {
    const parts = line.split(/\*\*(.*?)\*\*/g);
    const rendered = parts.map((part, j) =>
      j % 2 === 1 ? (
        <strong key={j} className="font-semibold text-ink">
          {part}
        </strong>
      ) : (
        part
      )
    );

    const isListItem = /^\d+[\.\)]/.test(line.trim());
    const isEmpty = line.trim() === "";

    if (isEmpty) return <div key={i} className="h-2" />;

    return (
      <div
        key={i}
        className={isListItem ? "mb-0.5 pl-1" : "mb-0.5"}
        style={{ lineHeight: 1.55 }}
      >
        {rendered}
      </div>
    );
  });
}

export function CanvasCard({ text }: CanvasCardProps) {
  return (
    <div
      className="mb-3.5 rounded-sm border border-accent/[0.07] border-l-[3px] border-l-accent bg-accent-light p-3.5 pl-4 animate-fade-up"
      role="article"
      aria-label="Canvas contribution"
    >
      <div className="mb-2 flex items-center gap-1.5">
        <Flower size={10} />
        <span className="font-mono text-[9px] font-semibold uppercase tracking-wide text-accent">
          Canvas
        </span>
      </div>
      <div className="font-serif text-[13px] leading-relaxed text-ink">
        {renderMarkdown(text)}
      </div>
    </div>
  );
}
