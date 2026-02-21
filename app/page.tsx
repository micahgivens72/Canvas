"use client";

import { useState } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ToastContainer } from "@/components/Toast";
import { useToast } from "@/hooks/useToast";
import { TopBar } from "@/components/layout/TopBar";
import { TranscriptPanel } from "@/components/layout/TranscriptPanel";
import { CanvasPanel } from "@/components/layout/CanvasPanel";

export default function Home() {
  const [elapsedSeconds] = useState(0);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const { toasts, addToast, removeToast } = useToast();

  // Stub: will be wired to speech hooks in Phase 3
  void addToast;

  return (
    <ErrorBoundary>
      <div className="flex h-screen flex-col overflow-hidden">
        <TopBar
          elapsedSeconds={elapsedSeconds}
          participantCount={2}
          isHandRaised={isHandRaised}
          onToggleHand={() => setIsHandRaised((v) => !v)}
        />

        <div className="flex min-h-0 flex-1">
          {/* Left panel: 40% — transcript */}
          <div className="w-2/5">
            <TranscriptPanel entries={[]} />
          </div>

          {/* Right panel: 60% — canvas */}
          <div className="w-3/5">
            <CanvasPanel>
              <p className="py-12 text-center text-sm text-text-muted">
                Canvas is ready. Start talking to begin.
              </p>
            </CanvasPanel>
          </div>
        </div>
      </div>

      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </ErrorBoundary>
  );
}
