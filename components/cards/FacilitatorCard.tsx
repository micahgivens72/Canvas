"use client";

interface FacilitatorCardProps {
  display: string | null;
  speak: string | null;
}

export function FacilitatorCard({ display, speak }: FacilitatorCardProps) {
  return (
    <article
      className="rounded-lg border-l-4 border-l-facilitator bg-surface p-4 shadow-sm"
      role="article"
      aria-label="Facilitator question"
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="font-sans text-xs font-semibold uppercase tracking-wide text-facilitator">
          Facilitator
        </span>
      </div>

      {display && (
        <div className="prose prose-sm max-w-none font-sans text-foreground">
          {display}
        </div>
      )}

      {speak && (
        <p className="font-serif text-base text-foreground">
          &ldquo;{speak}&rdquo;
        </p>
      )}
    </article>
  );
}
