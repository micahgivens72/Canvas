"use client";

interface ConnectorCardProps {
  display: string | null;
  speak: string | null;
}

export function ConnectorCard({ display, speak }: ConnectorCardProps) {
  return (
    <article
      className="rounded-lg border-l-4 border-l-connector bg-surface p-4 shadow-sm"
      role="article"
      aria-label="Connection insight"
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="font-sans text-xs font-semibold uppercase tracking-wide text-connector">
          Connection
        </span>
      </div>

      {display && (
        <div className="prose prose-sm max-w-none font-sans text-foreground">
          {display}
        </div>
      )}

      {speak && (
        <p className="mt-2 font-serif text-sm italic text-text-muted">
          &ldquo;{speak}&rdquo;
        </p>
      )}
    </article>
  );
}
