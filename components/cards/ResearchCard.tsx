"use client";

interface ResearchCardProps {
  display: string | null;
  speak: string | null;
  sources?: string[];
}

export function ResearchCard({ display, speak, sources }: ResearchCardProps) {
  return (
    <article
      className="rounded-lg border-l-4 border-l-research bg-surface p-4 shadow-sm"
      role="article"
      aria-label="Research finding"
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="font-sans text-xs font-semibold uppercase tracking-wide text-research">
          Research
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

      {sources && sources.length > 0 && (
        <div className="mt-3 border-t border-border pt-2">
          <span className="font-sans text-xs text-text-muted">Sources: </span>
          {sources.map((url, i) => (
            <a
              key={i}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="mr-2 font-mono text-xs text-research underline hover:opacity-80"
            >
              [{i + 1}]
            </a>
          ))}
        </div>
      )}
    </article>
  );
}
