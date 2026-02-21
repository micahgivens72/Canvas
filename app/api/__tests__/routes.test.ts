import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the Anthropic SDK
const mockCreate = vi.fn();
vi.mock("@anthropic-ai/sdk", () => ({
  default: class MockAnthropic {
    messages = { create: mockCreate };
  },
}));

// Mock env to always return a key
vi.mock("@/lib/env", () => ({
  getAnthropicApiKey: () => "test-api-key",
}));

// Helper to create a mock NextRequest
function mockRequest(body: unknown) {
  return new Request("http://localhost:3000/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as import("next/server").NextRequest;
}

// Helper to set mock Claude response
function mockClaudeResponse(text: string) {
  mockCreate.mockResolvedValueOnce({
    content: [{ type: "text", text }],
  });
}

describe("API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/triage", () => {
    let POST: typeof import("../triage/route").POST;

    beforeEach(async () => {
      ({ POST } = await import("../triage/route"));
    });

    it("returns parsed triage actions", async () => {
      mockClaudeResponse(
        JSON.stringify({
          actions: [{ agent: "researcher", context: "look up Acme Corp" }],
        })
      );

      const res = await POST(
        mockRequest({ turns: [{ speaker: "Alice", text: "What is Acme Corp?" }] })
      );
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.actions).toHaveLength(1);
      expect(data.actions[0].agent).toBe("researcher");
    });

    it("returns empty actions for silent response", async () => {
      mockClaudeResponse(JSON.stringify({ actions: [] }));

      const res = await POST(
        mockRequest({ turns: [{ text: "Nice weather today" }] })
      );
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.actions).toHaveLength(0);
    });

    it("returns 400 for missing turns", async () => {
      const res = await POST(mockRequest({}));
      expect(res.status).toBe(400);
    });

    it("returns 400 for empty turns", async () => {
      const res = await POST(mockRequest({ turns: [] }));
      expect(res.status).toBe(400);
    });

    it("returns 502 for unparseable Claude response", async () => {
      mockClaudeResponse("I'm not sure what to do here.");

      const res = await POST(
        mockRequest({ turns: [{ text: "hello" }] })
      );
      expect(res.status).toBe(502);
    });

    it("uses claude-sonnet-4-6 model", async () => {
      mockClaudeResponse(JSON.stringify({ actions: [] }));

      await POST(mockRequest({ turns: [{ text: "hi" }] }));

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ model: "claude-sonnet-4-6" })
      );
    });

    it("only sends last 5 turns", async () => {
      mockClaudeResponse(JSON.stringify({ actions: [] }));

      const turns = Array.from({ length: 10 }, (_, i) => ({
        speaker: "User",
        text: `Turn ${i}`,
      }));

      await POST(mockRequest({ turns }));

      const callArgs = mockCreate.mock.calls[0][0];
      const content = callArgs.messages[0].content;
      expect(content).not.toContain("Turn 0");
      expect(content).toContain("Turn 9");
    });
  });

  describe("POST /api/research", () => {
    let POST: typeof import("../research/route").POST;

    beforeEach(async () => {
      ({ POST } = await import("../research/route"));
    });

    it("returns research findings", async () => {
      mockClaudeResponse(
        JSON.stringify({
          display: "## Acme Corp\nFounded in 2020.",
          speak: "Acme Corp was founded in 2020.",
          sources: ["https://example.com"],
        })
      );

      const res = await POST(
        mockRequest({
          context: "look up Acme Corp",
          turns: [{ speaker: "Alice", text: "What is Acme Corp?" }],
        })
      );
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.display).toContain("Acme Corp");
      expect(data.sources).toHaveLength(1);
    });

    it("returns 400 for missing context", async () => {
      const res = await POST(mockRequest({ turns: [] }));
      expect(res.status).toBe(400);
    });

    it("uses claude-opus-4-6 with web_search tool", async () => {
      mockClaudeResponse(
        JSON.stringify({ display: "results", speak: null, sources: [] })
      );

      await POST(mockRequest({ context: "test", turns: [] }));

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          model: "claude-opus-4-6",
          tools: [{ type: "web_search_20250305", name: "web_search" }],
        })
      );
    });

    it("handles empty text response gracefully", async () => {
      mockCreate.mockResolvedValueOnce({
        content: [{ type: "tool_use", id: "1", name: "web_search", input: {} }],
      });

      const res = await POST(mockRequest({ context: "test", turns: [] }));
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.display).toContain("couldn't find anything");
    });
  });

  describe("POST /api/facilitate", () => {
    let POST: typeof import("../facilitate/route").POST;

    beforeEach(async () => {
      ({ POST } = await import("../facilitate/route"));
    });

    it("returns facilitator question", async () => {
      mockClaudeResponse(
        JSON.stringify({
          display: null,
          speak: "What did you mean by 'that deal'?",
        })
      );

      const res = await POST(
        mockRequest({
          context: "ambiguous reference to 'that deal'",
          turns: [{ speaker: "Bob", text: "What about that deal?" }],
        })
      );
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.speak).toContain("that deal");
    });

    it("returns 400 for missing context", async () => {
      const res = await POST(mockRequest({}));
      expect(res.status).toBe(400);
    });

    it("uses claude-sonnet-4-6", async () => {
      mockClaudeResponse(
        JSON.stringify({ display: null, speak: "Question?" })
      );

      await POST(mockRequest({ context: "test", turns: [] }));

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ model: "claude-sonnet-4-6" })
      );
    });
  });

  describe("POST /api/connect", () => {
    let POST: typeof import("../connect/route").POST;

    beforeEach(async () => {
      ({ POST } = await import("../connect/route"));
    });

    it("returns connection insight", async () => {
      mockClaudeResponse(
        JSON.stringify({
          display: "Earlier you discussed budget constraints, which connects to this pricing discussion.",
          speak: "This connects to your earlier budget discussion.",
        })
      );

      const turns = Array.from({ length: 12 }, (_, i) => ({
        speaker: i % 2 === 0 ? "Alice" : "Bob",
        text: `Turn ${i} content`,
      }));

      const res = await POST(
        mockRequest({ context: "pricing discussion", turns })
      );
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.display).toContain("budget");
    });

    it("returns 400 for fewer than 10 turns", async () => {
      const turns = Array.from({ length: 5 }, (_, i) => ({
        text: `Turn ${i}`,
      }));

      const res = await POST(
        mockRequest({ context: "test", turns })
      );
      expect(res.status).toBe(400);
    });

    it("returns 400 for missing context", async () => {
      const res = await POST(mockRequest({ turns: [] }));
      expect(res.status).toBe(400);
    });

    it("uses claude-opus-4-6", async () => {
      mockClaudeResponse(
        JSON.stringify({ display: "connection", speak: null })
      );

      const turns = Array.from({ length: 12 }, (_, i) => ({
        text: `Turn ${i}`,
      }));

      await POST(mockRequest({ context: "test", turns }));

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ model: "claude-opus-4-6" })
      );
    });

    it("sends last 20 turns max", async () => {
      mockClaudeResponse(
        JSON.stringify({ display: "connection", speak: null })
      );

      const turns = Array.from({ length: 30 }, (_, i) => ({
        speaker: "User",
        text: `Turn ${i}`,
      }));

      await POST(mockRequest({ context: "test", turns }));

      const callArgs = mockCreate.mock.calls[0][0];
      const content = callArgs.messages[0].content;
      expect(content).not.toContain("Turn 0");
      expect(content).toContain("Turn 29");
    });
  });
});
