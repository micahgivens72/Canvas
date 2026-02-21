"use client";

interface ErrorCardProps {
  message: string;
  agentType?: string;
}

export function ErrorCard({ message, agentType }: ErrorCardProps) {
  return (
    <article
      className="rounded-lg border-l-4 border-l-error bg-surface p-4 shadow-sm"
      role="alert"
      aria-label="Agent error"
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="font-sans text-xs font-semibold uppercase tracking-wide text-error">
          {agentType ? `${agentType} Error` : "Error"}
        </span>
      </div>

      <p className="font-sans text-sm text-foreground">{message}</p>
    </article>
  );
}
