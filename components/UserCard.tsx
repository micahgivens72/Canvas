"use client";

interface UserCardProps {
  text: string;
}

export function UserCard({ text }: UserCardProps) {
  return (
    <div
      className="mb-3 rounded-sm border border-faint bg-surface p-2.5 px-3 animate-fade-up-fast"
      role="article"
      aria-label="User question"
    >
      <div className="mb-1 font-mono text-[9px] uppercase tracking-wide text-muted">
        You asked
      </div>
      <div className="text-[13px] text-ink">{text}</div>
    </div>
  );
}
