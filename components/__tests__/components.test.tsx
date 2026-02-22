import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ErrorBoundary } from "../ErrorBoundary";
import { ToastContainer } from "../Toast";
import { Flower } from "../Flower";
import { TitleBar } from "../TitleBar";
import { StartScreen } from "../StartScreen";
import { Ticker } from "../Ticker";
import { CanvasCard } from "../CanvasCard";
import { UserCard } from "../UserCard";
import { ThinkingIndicator } from "../ThinkingIndicator";
import { CanvasInput } from "../CanvasInput";
import { DropZone } from "../DropZone";
import { FileChipBar } from "../FileChip";

const MOCK_PARTICIPANTS = [
  { name: "Micah", color: "#C17832", initials: "M" },
  { name: "Sarah", color: "#3670B5", initials: "S" },
];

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
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByText("test crash")).toBeInTheDocument();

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

    fireEvent.click(screen.getByText("Try again"));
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
    render(
      <ToastContainer
        toasts={[{ id: "t1", type: "error", message: "Error" }]}
        onDismiss={onDismiss}
      />
    );
    fireEvent.click(screen.getByLabelText("Dismiss"));
    expect(onDismiss).toHaveBeenCalledWith("t1");
  });
});

// ─── Flower ─────────────────────────────────────────────────

describe("Flower", () => {
  it("renders SVG with correct size", () => {
    const { container } = render(<Flower size={20} />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("width", "20");
  });

  it("uses default size of 14", () => {
    const { container } = render(<Flower />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("width", "14");
  });
});

// ─── TitleBar ───────────────────────────────────────────────

describe("TitleBar", () => {
  it("renders Canvas label", () => {
    render(
      <TitleBar
        phase="start"
        elapsed={0}
        thinking={false}
        handRaised={false}
        maximized={false}
        onToggleMaximize={() => {}}
      />
    );
    expect(screen.getByText("Canvas")).toBeInTheDocument();
  });

  it("shows timer in live phase", () => {
    render(
      <TitleBar
        phase="live"
        elapsed={125}
        thinking={false}
        handRaised={false}
        maximized={false}
        onToggleMaximize={() => {}}
      />
    );
    expect(screen.getByText("02:05")).toBeInTheDocument();
  });

  it("shows ADDING badge when hand raised", () => {
    render(
      <TitleBar
        phase="live"
        elapsed={0}
        thinking={false}
        handRaised={true}
        maximized={false}
        onToggleMaximize={() => {}}
      />
    );
    expect(screen.getByText("ADDING")).toBeInTheDocument();
  });

  it("hides timer and status in start phase", () => {
    render(
      <TitleBar
        phase="start"
        elapsed={60}
        thinking={false}
        handRaised={false}
        maximized={false}
        onToggleMaximize={() => {}}
      />
    );
    expect(screen.queryByText("01:00")).not.toBeInTheDocument();
  });

  it("calls onToggleMaximize", () => {
    const toggle = vi.fn();
    render(
      <TitleBar
        phase="start"
        elapsed={0}
        thinking={false}
        handRaised={false}
        maximized={false}
        onToggleMaximize={toggle}
      />
    );
    fireEvent.click(screen.getByLabelText("Maximize"));
    expect(toggle).toHaveBeenCalled();
  });
});

// ─── StartScreen ────────────────────────────────────────────

describe("StartScreen", () => {
  it("renders heading and description", () => {
    render(<StartScreen participants={MOCK_PARTICIPANTS} onStart={() => {}} />);
    expect(screen.getByText("Your thinking partner is ready")).toBeInTheDocument();
  });

  it("renders participant chips", () => {
    render(<StartScreen participants={MOCK_PARTICIPANTS} onStart={() => {}} />);
    expect(screen.getByText("Micah")).toBeInTheDocument();
    expect(screen.getByText("Sarah")).toBeInTheDocument();
  });

  it("calls onStart when button clicked", () => {
    const onStart = vi.fn();
    render(<StartScreen participants={MOCK_PARTICIPANTS} onStart={onStart} />);
    fireEvent.click(screen.getByRole("button", { name: /start/i }));
    expect(onStart).toHaveBeenCalled();
  });
});

// ─── Ticker ─────────────────────────────────────────────────

describe("Ticker", () => {
  it("shows Listening when no speaker", () => {
    render(<Ticker latest={null} transcriptLength={0} />);
    expect(screen.getByText("Listening...")).toBeInTheDocument();
  });

  it("shows latest speaker text", () => {
    render(
      <Ticker
        latest={{
          text: "I think we should go mobile first",
          person: { name: "Micah", color: "#C17832", initials: "M" },
        }}
        transcriptLength={1}
      />
    );
    expect(screen.getByText(/mobile first/)).toBeInTheDocument();
  });
});

// ─── CanvasCard ─────────────────────────────────────────────

describe("CanvasCard", () => {
  it("renders canvas contribution", () => {
    render(<CanvasCard text="Here is my analysis of the situation." />);
    expect(screen.getByLabelText("Canvas contribution")).toBeInTheDocument();
    expect(screen.getByText("Canvas")).toBeInTheDocument();
    expect(screen.getByText(/analysis/)).toBeInTheDocument();
  });

  it("renders bold markdown", () => {
    render(<CanvasCard text="This is **important** context." />);
    const bold = screen.getByText("important");
    expect(bold.tagName).toBe("STRONG");
  });

  it("handles multi-line text", () => {
    render(<CanvasCard text={"Line one\n\nLine three"} />);
    expect(screen.getByText("Line one")).toBeInTheDocument();
    expect(screen.getByText("Line three")).toBeInTheDocument();
  });
});

// ─── UserCard ───────────────────────────────────────────────

describe("UserCard", () => {
  it("renders user question", () => {
    render(<UserCard text="What's the timeline?" />);
    expect(screen.getByLabelText("User question")).toBeInTheDocument();
    expect(screen.getByText("You asked")).toBeInTheDocument();
    expect(screen.getByText("What's the timeline?")).toBeInTheDocument();
  });
});

// ─── ThinkingIndicator ──────────────────────────────────────

describe("ThinkingIndicator", () => {
  it("renders with Canvas label and status role", () => {
    render(<ThinkingIndicator />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Canvas")).toBeInTheDocument();
  });
});

// ─── CanvasInput ────────────────────────────────────────────

describe("CanvasInput", () => {
  it("renders placeholder", () => {
    render(
      <CanvasInput value="" onChange={() => {}} onSend={() => {}} disabled={false} />
    );
    expect(screen.getByPlaceholderText("Ask Canvas anything...")).toBeInTheDocument();
  });

  it("calls onSend when send button clicked", () => {
    const onSend = vi.fn();
    render(
      <CanvasInput value="hello" onChange={() => {}} onSend={onSend} disabled={false} />
    );
    fireEvent.click(screen.getByLabelText("Send message"));
    expect(onSend).toHaveBeenCalled();
  });

  it("calls onSend on Enter key", () => {
    const onSend = vi.fn();
    render(
      <CanvasInput value="hello" onChange={() => {}} onSend={onSend} disabled={false} />
    );
    fireEvent.keyDown(screen.getByPlaceholderText("Ask Canvas anything..."), {
      key: "Enter",
    });
    expect(onSend).toHaveBeenCalled();
  });
});

// ─── DropZone ───────────────────────────────────────────────

describe("DropZone", () => {
  it("renders drop zone text", () => {
    render(<DropZone maximized={false} />);
    expect(screen.getByText("Drop into the conversation")).toBeInTheDocument();
    expect(screen.getByText("Canvas will weave this into context")).toBeInTheDocument();
  });
});

// ─── FileChipBar ────────────────────────────────────────────

describe("FileChipBar", () => {
  it("renders nothing when no files", () => {
    const { container } = render(<FileChipBar files={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("renders file names", () => {
    render(
      <FileChipBar files={[{ name: "notes.pdf", size: 1024 }, { name: "data.csv", size: 2048 }]} />
    );
    expect(screen.getByText("notes.pdf")).toBeInTheDocument();
    expect(screen.getByText("data.csv")).toBeInTheDocument();
  });
});
