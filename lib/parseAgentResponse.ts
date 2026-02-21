// Agent response types

export interface TriageAction {
  agent: "researcher" | "facilitator" | "connector";
  context: string;
}

export interface TriageResponse {
  actions: TriageAction[];
}

export interface ResearchResponse {
  display: string | null;
  speak: string | null;
  sources?: string[];
}

export interface FacilitatorResponse {
  display: string | null;
  speak: string | null;
}

export interface ConnectorResponse {
  display: string | null;
  speak: string | null;
}

export type AgentType = "triage" | "researcher" | "facilitator" | "connector";

export interface ParseSuccess<T> {
  ok: true;
  data: T;
}

export interface ParseError {
  ok: false;
  error: string;
  raw: string;
}

export type ParseResult<T> = ParseSuccess<T> | ParseError;

/**
 * Extract JSON from Claude's response text.
 * Handles: markdown fences, preamble text, trailing text.
 */
function extractJSON(raw: string): string {
  let text = raw.trim();

  // Strip markdown code fences
  text = text.replace(/```json\s*/gi, "").replace(/```\s*/g, "");

  // Find the first { and last }
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("No JSON object found in response");
  }

  return text.slice(firstBrace, lastBrace + 1);
}

function validateTriage(data: unknown): data is TriageResponse {
  if (typeof data !== "object" || data === null) return false;
  const obj = data as Record<string, unknown>;
  if (!Array.isArray(obj.actions)) return false;
  return obj.actions.every(
    (a: unknown) =>
      typeof a === "object" &&
      a !== null &&
      typeof (a as Record<string, unknown>).agent === "string" &&
      ["researcher", "facilitator", "connector"].includes(
        (a as Record<string, unknown>).agent as string
      ) &&
      typeof (a as Record<string, unknown>).context === "string"
  );
}

function validateResearch(data: unknown): data is ResearchResponse {
  if (typeof data !== "object" || data === null) return false;
  const obj = data as Record<string, unknown>;
  return "display" in obj && "speak" in obj;
}

function validateFacilitator(data: unknown): data is FacilitatorResponse {
  if (typeof data !== "object" || data === null) return false;
  const obj = data as Record<string, unknown>;
  return "display" in obj || "speak" in obj;
}

function validateConnector(data: unknown): data is ConnectorResponse {
  if (typeof data !== "object" || data === null) return false;
  const obj = data as Record<string, unknown>;
  return "display" in obj || "speak" in obj;
}

const validators: Record<AgentType, (data: unknown) => boolean> = {
  triage: validateTriage,
  researcher: validateResearch,
  facilitator: validateFacilitator,
  connector: validateConnector,
};

/**
 * Parse an agent response from Claude.
 * Strips markdown fences, finds JSON, validates shape.
 */
export function parseAgentResponse<T>(
  raw: string,
  agentType: AgentType
): ParseResult<T> {
  try {
    const jsonStr = extractJSON(raw);
    const parsed = JSON.parse(jsonStr);
    const validate = validators[agentType];

    if (!validate(parsed)) {
      return {
        ok: false,
        error: `Invalid ${agentType} response shape`,
        raw,
      };
    }

    return { ok: true, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unknown parse error",
      raw,
    };
  }
}
