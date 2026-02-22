"use client";

import { useState, useEffect, useRef } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ToastContainer } from "@/components/Toast";
import { useToast } from "@/hooks/useToast";
import { TitleBar } from "@/components/TitleBar";
import { StartScreen, type Participant } from "@/components/StartScreen";
import { Ticker, type TickerSpeaker } from "@/components/Ticker";
import { CanvasCard } from "@/components/CanvasCard";
import { UserCard } from "@/components/UserCard";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { CanvasInput } from "@/components/CanvasInput";
import { DropZone } from "@/components/DropZone";
import { FileChipBar } from "@/components/FileChip";
import { Flower } from "@/components/Flower";

export interface CanvasItem {
  type: "canvas" | "user";
  text: string;
  time: number;
}

const DEFAULT_PARTICIPANTS: Participant[] = [
  { name: "Micah", color: "#C17832", initials: "M" },
  { name: "Sarah", color: "#3670B5", initials: "S" },
  { name: "Dev", color: "#2D8E5C", initials: "D" },
];

export default function Home() {
  const [phase, setPhase] = useState<"start" | "live">("start");
  const [maximized, setMaximized] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [input, setInput] = useState("");
  const [canvasItems, setCanvasItems] = useState<CanvasItem[]>([]);
  const [latestSpeaker, setLatestSpeaker] = useState<TickerSpeaker | null>(null);
  const [transcriptLength, setTranscriptLength] = useState(0);
  const [isDragOver, setIsDragOver] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<{ name: string; size: number }[]>([]);
  const [participants] = useState<Participant[]>(DEFAULT_PARTICIPANTS);

  const canvasRef = useRef<HTMLDivElement>(null);
  const { toasts, addToast, removeToast } = useToast();

  // Stub: will be wired to speech/orchestrator hooks in Phase 3-4
  void addToast;
  void setThinking;
  void setHandRaised;
  void setLatestSpeaker;
  void setTranscriptLength;

  // Timer
  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // Auto-scroll canvas
  useEffect(() => {
    if (canvasRef.current) {
      canvasRef.current.scrollTop = canvasRef.current.scrollHeight;
    }
  }, [canvasItems, thinking]);

  const handleSend = () => {
    const msg = input.trim();
    if (!msg || thinking) return;
    setInput("");
    setCanvasItems((p) => [...p, { type: "user", text: msg, time: Date.now() }]);
    // Phase 4: will trigger orchestrator with direct question
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) {
      setDroppedFiles((p) => [
        ...p,
        ...files.map((f) => ({ name: f.name, size: f.size })),
      ]);
    }
  };

  const contributionCount = canvasItems.filter((i) => i.type === "canvas").length;

  return (
    <ErrorBoundary>
      <div className="flex h-screen w-screen items-center justify-center bg-backdrop">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`relative flex flex-col overflow-hidden transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            maximized
              ? "h-screen w-screen rounded-none"
              : "h-[700px] w-[520px] max-h-screen max-w-screen rounded-[10px]"
          } ${
            handRaised
              ? "animate-hand-pulse"
              : isDragOver
                ? "animate-drop-glow"
                : "shadow-[0_16px_60px_rgba(10,10,10,0.16),0_2px_6px_rgba(10,10,10,0.04)]"
          }`}
          style={{ background: "var(--bg)" }}
        >
          {/* Drop overlay */}
          {isDragOver && <DropZone maximized={maximized} />}

          {/* Title bar */}
          <TitleBar
            phase={phase}
            elapsed={elapsed}
            thinking={thinking}
            handRaised={handRaised}
            maximized={maximized}
            onToggleMaximize={() => setMaximized((v) => !v)}
          />

          {/* Start screen */}
          {phase === "start" && (
            <StartScreen
              participants={participants}
              onStart={() => setPhase("live")}
            />
          )}

          {/* Live phase */}
          {phase === "live" && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Ticker */}
              <Ticker latest={latestSpeaker} transcriptLength={transcriptLength} />

              {/* Canvas area */}
              <div ref={canvasRef} className="flex-1 overflow-y-auto px-4 py-3.5">
                {canvasItems.length === 0 && !thinking && (
                  <div className="flex h-full flex-col items-center justify-center px-5 text-center opacity-30">
                    <Flower size={18} />
                    <p className="mt-2.5 max-w-[280px] font-serif text-[13px] italic leading-relaxed text-secondary">
                      Canvas will surface insights as the conversation develops.
                      You can also type below to ask it anything.
                    </p>
                  </div>
                )}

                {canvasItems.map((item, i) =>
                  item.type === "user" ? (
                    <UserCard key={i} text={item.text} />
                  ) : (
                    <CanvasCard key={i} text={item.text} />
                  )
                )}

                {thinking && <ThinkingIndicator />}
              </div>

              {/* File chips */}
              <FileChipBar files={droppedFiles} />

              {/* Input */}
              <CanvasInput
                value={input}
                onChange={setInput}
                onSend={handleSend}
                disabled={thinking}
              />

              {/* Footer */}
              <div className="flex shrink-0 items-center justify-between bg-bg px-3.5 py-1.5">
                <div className="flex gap-[3px]">
                  {participants.map((p, i) => (
                    <div
                      key={i}
                      className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-[6px] font-bold"
                      style={{
                        background: p.color + "12",
                        border: `1px solid ${p.color}20`,
                        color: p.color,
                      }}
                    >
                      {p.initials}
                    </div>
                  ))}
                </div>
                <span className="font-mono text-[8px] text-muted">
                  {contributionCount} contribution{contributionCount !== 1 ? "s" : ""}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </ErrorBoundary>
  );
}
