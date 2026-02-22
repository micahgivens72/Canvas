"use client";

import { Flower } from "./Flower";

export interface Participant {
  name: string;
  color: string;
  initials: string;
}

interface StartScreenProps {
  participants: Participant[];
  onStart: () => void;
}

export function StartScreen({ participants, onStart }: StartScreenProps) {
  return (
    <div className="flex flex-1 flex-col justify-center px-6 py-8">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="mb-5 opacity-70">
          <Flower size={24} />
        </div>
        <h1 className="mb-1.5 font-serif text-[22px] font-normal text-ink">
          Your thinking partner is ready
        </h1>
        <p className="max-w-[300px] text-xs leading-relaxed text-secondary">
          Canvas listens to the room, surfaces structure, and answers questions.
          Just start talking.
        </p>
      </div>

      <div className="mb-4">
        <div className="mb-2.5 font-mono text-[9px] uppercase tracking-widest text-muted">
          Who&apos;s here
        </div>
        <div className="flex flex-wrap gap-1.5">
          {participants.map((p, i) => (
            <div
              key={i}
              className="flex items-center gap-1.5 rounded-full border border-faint bg-surface px-2.5 py-1"
            >
              <div
                className="flex h-4 w-4 items-center justify-center rounded-full text-[7px] font-bold"
                style={{
                  background: p.color + "15",
                  border: `1px solid ${p.color}25`,
                  color: p.color,
                }}
              >
                {p.initials}
              </div>
              <span className="text-[11px] text-secondary">{p.name}</span>
            </div>
          ))}
          <button className="flex items-center gap-1 rounded-full border border-dashed border-faint px-2.5 py-1 transition-colors hover:border-muted">
            <span className="text-xs text-muted">+</span>
            <span className="text-[10px] text-muted">Add</span>
          </button>
        </div>
      </div>

      <button
        onClick={onStart}
        className="w-full rounded-sm bg-ink py-3 text-xs font-semibold text-surface transition-opacity hover:opacity-85"
      >
        Start &rarr;
      </button>
    </div>
  );
}
