import { describe, it, expect } from "vitest";
import {
  parseAgentResponse,
  TriageResponse,
  ResearchResponse,
  FacilitatorResponse,
  ConnectorResponse,
} from "./parseAgentResponse";

describe("parseAgentResponse", () => {
  describe("extractJSON", () => {
    it("parses clean JSON", () => {
      const raw = '{ "actions": [] }';
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.actions).toEqual([]);
      }
    });

    it("strips markdown code fences", () => {
      const raw = '```json\n{ "actions": [] }\n```';
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(true);
    });

    it("strips preamble text before JSON", () => {
      const raw =
        'Here is the response:\n\n{ "actions": [{ "agent": "researcher", "context": "look up X" }] }';
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.actions).toHaveLength(1);
        expect(result.data.actions[0].agent).toBe("researcher");
      }
    });

    it("strips trailing text after JSON", () => {
      const raw =
        '{ "display": "findings", "speak": "summary" }\n\nHope that helps!';
      const result = parseAgentResponse<ResearchResponse>(raw, "researcher");
      expect(result.ok).toBe(true);
    });

    it("handles fences + preamble + trailing text", () => {
      const raw =
        'Sure!\n```json\n{ "display": null, "speak": "What did you mean?" }\n```\nLet me know.';
      const result = parseAgentResponse<FacilitatorResponse>(
        raw,
        "facilitator"
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.speak).toBe("What did you mean?");
      }
    });

    it("returns error for no JSON", () => {
      const raw = "I have no structured response to give.";
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain("No JSON object found");
        expect(result.raw).toBe(raw);
      }
    });

    it("returns error for malformed JSON", () => {
      const raw = '{ "actions": [}';
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(false);
    });
  });

  describe("triage validation", () => {
    it("validates correct triage response with actions", () => {
      const raw = JSON.stringify({
        actions: [
          { agent: "researcher", context: "look up company X" },
          { agent: "facilitator", context: "clarify the question" },
        ],
      });
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.actions).toHaveLength(2);
      }
    });

    it("validates empty actions (silent)", () => {
      const raw = JSON.stringify({ actions: [] });
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.actions).toHaveLength(0);
      }
    });

    it("rejects triage with invalid agent name", () => {
      const raw = JSON.stringify({
        actions: [{ agent: "invalid_agent", context: "test" }],
      });
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(false);
    });

    it("rejects triage without actions array", () => {
      const raw = JSON.stringify({ response: "something" });
      const result = parseAgentResponse<TriageResponse>(raw, "triage");
      expect(result.ok).toBe(false);
    });
  });

  describe("researcher validation", () => {
    it("validates full research response", () => {
      const raw = JSON.stringify({
        display: "# Findings\nSome research",
        speak: "Here's what I found.",
        sources: ["https://example.com"],
      });
      const result = parseAgentResponse<ResearchResponse>(raw, "researcher");
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.display).toContain("Findings");
        expect(result.data.sources).toHaveLength(1);
      }
    });

    it("validates research with null speak", () => {
      const raw = JSON.stringify({
        display: "Could not find anything definitive.",
        speak: null,
      });
      const result = parseAgentResponse<ResearchResponse>(raw, "researcher");
      expect(result.ok).toBe(true);
    });

    it("rejects research missing display field", () => {
      const raw = JSON.stringify({ speak: "something" });
      const result = parseAgentResponse<ResearchResponse>(raw, "researcher");
      expect(result.ok).toBe(false);
    });
  });

  describe("facilitator validation", () => {
    it("validates facilitator with speak only", () => {
      const raw = JSON.stringify({
        display: null,
        speak: "What do you mean by that?",
      });
      const result = parseAgentResponse<FacilitatorResponse>(
        raw,
        "facilitator"
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.speak).toBe("What do you mean by that?");
      }
    });
  });

  describe("connector validation", () => {
    it("validates connector response", () => {
      const raw = JSON.stringify({
        display: "Earlier you discussed X, which connects to Y.",
        speak: "This connects to what you said earlier.",
      });
      const result = parseAgentResponse<ConnectorResponse>(raw, "connector");
      expect(result.ok).toBe(true);
    });

    it("validates connector with only display", () => {
      const raw = JSON.stringify({
        display: "Connection found.",
      });
      const result = parseAgentResponse<ConnectorResponse>(raw, "connector");
      expect(result.ok).toBe(true);
    });
  });
});
