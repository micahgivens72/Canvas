"use client";

interface TopBarProps {
  elapsedSeconds: number;
  participantCount: number;
  isHandRaised: boolean;
  onToggleHand: () => void;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function TopBar({
  elapsedSeconds,
  participantCount,
  isHandRaised,
  onToggleHand,
}: TopBarProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface px-6">
      {/* Logo */}
      <div className="flex items-center gap-2">
        <span className="font-serif text-xl font-semibold text-foreground">
          Canvas
        </span>
      </div>

      {/* Timer */}
      <div className="font-mono text-sm text-text-muted">
        {formatTime(elapsedSeconds)}
      </div>

      {/* Right: hand raise + participant dots */}
      <div className="flex items-center gap-4">
        <button
          onClick={onToggleHand}
          className={`text-lg transition-opacity ${
            isHandRaised ? "opacity-100" : "opacity-40 hover:opacity-70"
          }`}
          aria-label={isHandRaised ? "Lower hand" : "Raise hand"}
          title={isHandRaised ? "Lower hand" : "Raise hand"}
        >
          &#9995;
        </button>

        {/* Participant dots */}
        <div className="flex items-center gap-1.5" aria-label={`${participantCount} participants`}>
          {Array.from({ length: participantCount }, (_, i) => (
            <span
              key={i}
              className="inline-block h-2.5 w-2.5 rounded-full bg-accent"
            />
          ))}
        </div>
      </div>
    </header>
  );
}
