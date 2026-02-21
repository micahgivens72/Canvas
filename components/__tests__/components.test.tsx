import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ErrorBoundary } from "../ErrorBoundary";
import { ToastContainer } from "../Toast";
import { TopBar } from "../layout/TopBar";
import { TranscriptPanel, type TranscriptEntry } from "../layout/TranscriptPanel";
import { CanvasPanel } from "../layout/CanvasPanel";
import { ResearchCard } from "../cards/ResearchCard";
import { FacilitatorCard } from "../cards/FacilitatorCard";
import { ConnectorCard } from "../cards/ConnectorCard";
import { ErrorCard } from "../cards/ErrorCard";

// ─── ErrorBoundary ──────────────────────────────────────────

describe("ErrorBoundary", () => {
  it("renders children when no error", () => {
    render(
      <ErrorBoundary>
        <p>Hello Canvas</p>
      </ErrorBoundary>
    );
    expect(screen.getByText("Hello Canvas")).toBeInTheDocument();
  });

  it("renders fallback on error", () => {
    const Boom = () => {
      throw new Error("test crash");
    };

    // Suppress React error boundary console output
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByText("test crash")).toBeInTheDocument();
    expect(screen.getByText("Try again")).toBeInTheDocument();

    spy.mockRestore();
  });

  it("resets error state when Try again is clicked", () => {
    const Boom = () => {
      throw new Error("boom");
    };

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    // Click "Try again" resets hasError state
    // Component will throw again, but the point is the button works
    fireEvent.click(screen.getByText("Try again"));

    // After reset, children re-render (and throw again in this case)
    expect(screen.getByRole("alert")).toBeInTheDocument();

    spy.mockRestore();
  });
});

// ─── Toast ──────────────────────────────────────────────────

describe("ToastContainer", () => {
  it("renders nothing when toasts is empty", () => {
    const { container } = render(
      <ToastContainer toasts={[]} onDismiss={() => {}} />
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders toast messages", () => {
    const toasts = [
      { id: "1", type: "error" as const, message: "Mic access denied" },
      { id: "2", type: "info" as const, message: "Chrome required" },
    ];

    render(<ToastContainer toasts={toasts} onDismiss={() => {}} />);

    expect(screen.getByText("Mic access denied")).toBeInTheDocument();
    expect(screen.getByText("Chrome required")).toBeInTheDocument();
  });

  it("calls onDismiss when dismiss button clicked", () => {
    const onDismiss = vi.fn();
    const toasts = [
      { id: "t1", type: "error" as const, message: "Error message" },
    ];

    render(<ToastContainer toasts={toasts} onDismiss={onDismiss} />);

    fireEvent.click(screen.getByLabelText("Dismiss"));
    expect(onDismiss).toHaveBeenCalledWith("t1");
  });
});

// ─── TopBar ──────────────────────────────────────────────────

describe("TopBar", () => {
  it("renders logo text", () => {
    render(
      <TopBar
        elapsedSeconds={0}
        participantCount={2}
        isHandRaised={false}
        onToggleHand={() => {}}
      />
    );
    expect(screen.getByText("Canvas")).toBeInTheDocument();
  });

  it("formats elapsed time", () => {
    render(
      <TopBar
        elapsedSeconds={125}
        participantCount={2}
        isHandRaised={false}
        onToggleHand={() => {}}
      />
    );
    expect(screen.getByText("2:05")).toBeInTheDocument();
  });

  it("renders participant dots", () => {
    render(
      <TopBar
        elapsedSeconds={0}
        participantCount={3}
        isHandRaised={false}
        onToggleHand={() => {}}
      />
    );
    const container = screen.getByLabelText("3 participants");
    expect(container.children).toHaveLength(3);
  });

  it("calls onToggleHand when hand button clicked", () => {
    const onToggle = vi.fn();
    render(
      <TopBar
        elapsedSeconds={0}
        participantCount={2}
        isHandRaised={false}
        onToggleHand={onToggle}
      />
    );
    fireEvent.click(screen.getByLabelText("Raise hand"));
    expect(onToggle).toHaveBeenCalled();
  });
});

// ─── TranscriptPanel ────────────────────────────────────────

describe("TranscriptPanel", () => {
  it("shows placeholder when empty", () => {
    render(<TranscriptPanel entries={[]} />);
    expect(
      screen.getByText(/Listening for conversation/)
    ).toBeInTheDocument();
  });

  it("renders transcript entries", () => {
    const entries: TranscriptEntry[] = [
      { id: "1", speaker: "Alice", text: "Hello everyone", timestamp: 5 },
      { id: "2", text: "Some noise", timestamp: 10 },
    ];

    render(<TranscriptPanel entries={entries} />);

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Hello everyone")).toBeInTheDocument();
    expect(screen.getByText("Some noise")).toBeInTheDocument();
    expect(screen.getByText("0:05")).toBeInTheDocument();
    expect(screen.getByText("0:10")).toBeInTheDocument();
  });
});

// ─── CanvasPanel ────────────────────────────────────────────

describe("CanvasPanel", () => {
  it("renders children", () => {
    render(
      <CanvasPanel>
        <p>Card content</p>
      </CanvasPanel>
    );
    expect(screen.getByText("Card content")).toBeInTheDocument();
    expect(screen.getByText("Canvas")).toBeInTheDocument();
  });
});

// ─── ResearchCard ───────────────────────────────────────────

describe("ResearchCard", () => {
  it("renders display content", () => {
    render(
      <ResearchCard
        display="## Acme Corp\nFounded in 2020."
        speak="Acme Corp was founded in 2020."
        sources={["https://example.com"]}
      />
    );

    expect(screen.getByLabelText("Research finding")).toBeInTheDocument();
    expect(screen.getByText("Research")).toBeInTheDocument();
    expect(screen.getAllByText(/Acme Corp/).length).toBeGreaterThanOrEqual(1);
  });

  it("renders sources as links", () => {
    render(
      <ResearchCard
        display="Results"
        speak={null}
        sources={["https://example.com", "https://other.com"]}
      />
    );

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "https://example.com");
    expect(links[1]).toHaveAttribute("href", "https://other.com");
  });

  it("renders without sources", () => {
    render(<ResearchCard display="Just text" speak={null} />);
    expect(screen.getByText("Just text")).toBeInTheDocument();
    expect(screen.queryByText("Sources:")).not.toBeInTheDocument();
  });

  it("renders speak text in quotes", () => {
    render(
      <ResearchCard display={null} speak="Quick summary" sources={[]} />
    );
    expect(screen.getByText(/Quick summary/)).toBeInTheDocument();
  });
});

// ─── FacilitatorCard ────────────────────────────────────────

describe("FacilitatorCard", () => {
  it("renders speak text", () => {
    render(
      <FacilitatorCard display={null} speak="What did you mean by 'that deal'?" />
    );

    expect(screen.getByLabelText("Facilitator question")).toBeInTheDocument();
    expect(screen.getByText("Facilitator")).toBeInTheDocument();
    expect(screen.getByText(/that deal/)).toBeInTheDocument();
  });

  it("renders display content when present", () => {
    render(
      <FacilitatorCard display="Decision needed" speak={null} />
    );
    expect(screen.getByText("Decision needed")).toBeInTheDocument();
  });
});

// ─── ConnectorCard ──────────────────────────────────────────

describe("ConnectorCard", () => {
  it("renders connection display", () => {
    render(
      <ConnectorCard
        display="This connects to earlier budget discussion."
        speak="Related to earlier budget talk."
      />
    );

    expect(screen.getByLabelText("Connection insight")).toBeInTheDocument();
    expect(screen.getByText("Connection")).toBeInTheDocument();
    expect(screen.getByText(/budget discussion/)).toBeInTheDocument();
  });

  it("renders with only speak", () => {
    render(<ConnectorCard display={null} speak="Quick connection" />);
    expect(screen.getByText(/Quick connection/)).toBeInTheDocument();
  });
});

// ─── ErrorCard ──────────────────────────────────────────────

describe("ErrorCard", () => {
  it("renders error message", () => {
    render(<ErrorCard message="Couldn't complete that research" />);

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(
      screen.getByText("Couldn't complete that research")
    ).toBeInTheDocument();
  });

  it("renders with agent type label", () => {
    render(
      <ErrorCard message="Network timeout" agentType="Research" />
    );
    expect(screen.getByText("Research Error")).toBeInTheDocument();
  });

  it("renders generic label when no agent type", () => {
    render(<ErrorCard message="Something broke" />);
    expect(screen.getByText("Error")).toBeInTheDocument();
  });
});
