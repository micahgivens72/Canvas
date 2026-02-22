"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ToastContainer } from "@/components/Toast";
import { useToast } from "@/hooks/useToast";
import { useTranscript } from "@/hooks/useTranscript";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useTTS } from "@/hooks/useTTS";
import { useOrchestrator } from "@/hooks/useOrchestrator";
import { TitleBar } from "@/components/TitleBar";
import { StartScreen, type Participant } from "@/components/StartScreen";
import { Ticker } from "@/components/Ticker";
import { CanvasCard } from "@/components/CanvasCard";
import { UserCard } from "@/components/UserCard";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { CanvasInput } from "@/components/CanvasInput";
import { DropZone } from "@/components/DropZone";
import { FileChipBar } from "@/components/FileChip";
import { useFileContext } from "@/hooks/useFileContext";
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

  const [elapsed, setElapsed] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [input, setInput] = useState("");
  const [canvasItems, setCanvasItems] = useState<CanvasItem[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [participants] = useState<Participant[]>(DEFAULT_PARTICIPANTS);
  const fileContext = useFileContext();

  const canvasRef = useRef<HTMLDivElement>(null);
  const { toasts, addToast, removeToast } = useToast();

  // ── Canvas item helper ──────────────────────────────
  const addCanvasItem = useCallback((text: string) => {
    setCanvasItems((p) => [...p, { type: "canvas", text, time: Date.now() }]);
  }, []);

  // ── Speech hooks ──────────────────────────────────
  const transcript = useTranscript();

  const speechRecognition = useSpeechRecognition({
    onResult: useCallback(
      (text: string) => {
        transcript.add(participants[0], text);
      },
      [transcript, participants]
    ),
    onPartialResult: useCallback(
      (text: string) => {
        // Show live partial text in ticker without adding to transcript
        transcript.setPartial(participants[0], text);
      },
      [transcript, participants]
    ),
    onError: useCallback(
      (error: string) => {
        addToast("error", error);
      },
      [addToast]
    ),
  });

  const tts = useTTS({
    onSpeakStart: useCallback(() => {
      speechRecognition.pause();
    }, [speechRecognition]),
    onSpeakEnd: useCallback(() => {
      speechRecognition.resume();
    }, [speechRecognition]),
  });

  // ── Orchestrator ─────────────────────────────────────
  const orchestrator = useOrchestrator({
    getLastN: transcript.lastN,
    transcriptLength: transcript.transcriptLength,
    speak: tts.speak,
    addCanvasItem,
    setThinking,
    setHandRaised,
    addToast: useCallback(
      (type: "error" | "success", msg: string) => addToast(type, msg),
      [addToast]
    ),
    active: phase === "live",
  });

  // ── Start session ─────────────────────────────────
  const handleStart = useCallback(() => {
    setPhase("live");

    if (!speechRecognition.isSupported) {
      addToast("error", "Speech recognition not supported — use Chrome for mic input");
      return;
    }

    // This triggers the browser permission prompt
    speechRecognition.start();
  }, [speechRecognition, addToast]);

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
    orchestrator.askDirectly(msg);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) {
      const errors = await fileContext.addFiles(files);
      for (const err of errors) {
        addToast("error", err);
      }
    }
  };

  const contributionCount = canvasItems.filter((i) => i.type === "canvas").length;

  return (
    <ErrorBoundary>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`relative flex min-h-screen flex-col overflow-hidden bg-bg ${
          handRaised
            ? "animate-hand-pulse"
            : isDragOver
              ? "animate-drop-glow"
              : ""
        }`}
      >
        {/* Drop overlay */}
        {isDragOver && <DropZone />}

        {/* Title bar */}
        <TitleBar
          phase={phase}
          elapsed={elapsed}
          thinking={thinking}
          handRaised={handRaised}
        />

        {/* Start screen */}
        {phase === "start" && (
          <StartScreen
            participants={participants}
            onStart={handleStart}
          />
        )}

        {/* Live phase */}
        {phase === "live" && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Ticker */}
            <Ticker latest={transcript.latestSpeaker} transcriptLength={transcript.transcriptLength} />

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
            <FileChipBar files={fileContext.files} />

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

      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </ErrorBoundary>
  );
}
