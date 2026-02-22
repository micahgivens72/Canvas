/**
 * Agent client — auto-detects Tauri (native) vs browser (Next.js API routes).
 * In Tauri: calls Rust `call_anthropic` command (API key stays in binary).
 * In browser: calls Next.js API routes at /api/*.
 */

import { parseAgentResponse, type AgentType } from "@/lib/parseAgentResponse";

// ── System prompts (same as API routes) ─────────────────

const TRIAGE_SYSTEM = `You are the Listener agent for Canvas, a real-time AI collaborator in an in-person conversation. Your job is to decide which specialist agents (if any) should activate based on the latest conversation.

TRIGGER RULES — be specific, don't guess:
- RESEARCH: Someone mentions a company, person, stat, product, event, or asks "what is X?" → trigger "researcher"
- QUESTION: Ambiguous pronoun ("that deal", "the thing"), disagreement, or someone asks a question nobody answers for 2 turns → trigger "facilitator"
- CONNECT: A topic from 10+ turns ago comes back up → trigger "connector"
- SILENT: General conversation, opinions, small talk, greetings, anything that doesn't need AI → do nothing

Most of the time (~70%), the right answer is to do nothing (empty actions array).

Respond with ONLY valid JSON in this exact format:
{ "actions": [{ "agent": "researcher"|"facilitator"|"connector", "context": "brief description of what to tell that agent" }] }

Empty actions array means stay silent: { "actions": [] }`;

const RESEARCH_SYSTEM = `You are the Researcher agent for Canvas, a real-time AI collaborator in an in-person conversation. You have web search available to look up facts, companies, people, stats, products, and events.

Your job: Search the web for the requested information and return structured findings.

If your search finds nothing useful, return:
{ "display": "I looked that up but couldn't find anything definitive.", "speak": null }

Otherwise respond with ONLY valid JSON in this exact format:
{ "display": "markdown findings for the screen (be concise but informative)", "speak": "1 sentence verbal summary or null", "sources": ["url1", "url2"] }

Keep display content scannable — use headers, bullets, bold for key facts. Keep speak to 1 sentence max.`;

const FACILITATE_SYSTEM = `You are the Facilitator agent for Canvas, a real-time AI collaborator in an in-person conversation. Your job is to ask a clarifying question or name a decision point when the conversation needs it.

Situations you handle:
- Ambiguous pronouns ("that deal", "the thing") — ask what they're referring to
- Disagreements — name the tension and ask for clarity
- Unanswered questions — if someone asked something 2+ turns ago with no answer, surface it

Keep your question under 2 sentences. Be direct, not preachy. You're a helpful participant, not a moderator.

Respond with ONLY valid JSON in this exact format:
{ "display": null, "speak": "the question to ask the room" }`;

const CONNECT_SYSTEM = `You are the Connector agent for Canvas, a real-time AI collaborator in an in-person conversation. Your job is to surface relevant connections between the current topic and something discussed earlier in the conversation.

You only run when the conversation is 10+ turns in, so there's always history to draw from.

Look for:
- A topic that came up earlier and is now relevant again
- A decision or insight from earlier that informs the current discussion
- A pattern or contradiction between what was said before and now

Keep your connection concise and insightful. Don't force connections that aren't there.

Respond with ONLY valid JSON in this exact format:
{ "display": "the connection for the screen (markdown)", "speak": "1 sentence verbal callout or null" }`;

// ── Route configs ───────────────────────────────────────

interface RouteConfig {
  model: string;
  system: string;
  agentType: AgentType;
  maxTokens: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tools?: any[];
  buildMessage: (body: Record<string, unknown>) => string;
}

type Turn = { speaker?: string; text: string };

function formatTurnsStr(turns: Turn[], limit: number): string {
  return turns
    .slice(-limit)
    .map((t) => (t.speaker ? `${t.speaker}: ${t.text}` : t.text))
    .join("\n");
}

const ROUTES: Record<string, RouteConfig> = {
  triage: {
    model: "claude-sonnet-4-6",
    system: TRIAGE_SYSTEM,
    agentType: "triage",
    maxTokens: 256,
    buildMessage: (body) => {
      const turns = (body.turns as Turn[]) || [];
      return `Here are the latest conversation turns:\n\n${formatTurnsStr(turns, 5)}`;
    },
  },
  research: {
    model: "claude-opus-4-6",
    system: RESEARCH_SYSTEM,
    agentType: "researcher",
    maxTokens: 1024,
    tools: [{ type: "web_search_20250305", name: "web_search" }],
    buildMessage: (body) => {
      const context = body.context as string;
      const turns = (body.turns as Turn[]) || [];
      const recent = formatTurnsStr(turns, 3);
      return recent
        ? `Research request: ${context}\n\nRecent conversation for context:\n${recent}`
        : `Research request: ${context}`;
    },
  },
  facilitate: {
    model: "claude-sonnet-4-6",
    system: FACILITATE_SYSTEM,
    agentType: "facilitator",
    maxTokens: 256,
    buildMessage: (body) => {
      const context = body.context as string;
      const turns = (body.turns as Turn[]) || [];
      const recent = formatTurnsStr(turns, 5);
      return recent
        ? `Facilitation needed: ${context}\n\nRecent conversation:\n${recent}`
        : `Facilitation needed: ${context}`;
    },
  },
  connect: {
    model: "claude-opus-4-6",
    system: CONNECT_SYSTEM,
    agentType: "connector",
    maxTokens: 512,
    buildMessage: (body) => {
      const context = body.context as string;
      const turns = (body.turns as Turn[]) || [];
      const transcript = formatTurnsStr(turns, 20);
      return `Current topic from triage: ${context}\n\nConversation history (last 20 turns):\n${transcript}`;
    },
  },
};

// ── Tauri detection ─────────────────────────────────────

function isTauri(): boolean {
  if (typeof window === "undefined") return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return !!(window as any).__TAURI_INTERNALS__;
}

// ── Public API ──────────────────────────────────────────

export async function callAgentRoute<T>(
  route: string,
  body: Record<string, unknown>,
  signal: AbortSignal
): Promise<T | null> {
  try {
    if (isTauri()) {
      return await callViaTauri<T>(route, body, signal);
    }
    return await callViaFetch<T>(route, body, signal);
  } catch (err) {
    if ((err as Error).name === "AbortError") return null;
    console.error(`Agent ${route} failed:`, err);
    return null;
  }
}

// ── Tauri path: invoke Rust command ─────────────────────

async function callViaTauri<T>(
  route: string,
  body: Record<string, unknown>,
  signal: AbortSignal
): Promise<T | null> {
  const config = ROUTES[route];
  if (!config) {
    console.error(`Unknown route: ${route}`);
    return null;
  }

  const { invoke } = await import("@tauri-apps/api/core");

  // Check abort before calling
  if (signal.aborted) return null;

  const rawText: string = await invoke("call_anthropic", {
    request: {
      model: config.model,
      system: config.system,
      user_message: config.buildMessage(body),
      max_tokens: config.maxTokens,
      tools: config.tools || [],
    },
  });

  if (signal.aborted) return null;

  if (!rawText) {
    // Research with no text result
    if (route === "research") {
      return {
        display: "I looked that up but couldn't find anything definitive.",
        speak: null,
        sources: [],
      } as T;
    }
    return null;
  }

  const result = parseAgentResponse<T>(rawText, config.agentType);
  if (!result.ok) {
    console.error(`Agent ${route} parse error:`, result.error);
    return null;
  }
  return result.data;
}

// ── Fetch path: call Next.js API routes ─────────────────

async function callViaFetch<T>(
  route: string,
  body: Record<string, unknown>,
  signal: AbortSignal
): Promise<T | null> {
  const res = await fetch(`/api/${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    console.error(`Agent ${route} error:`, err);
    return null;
  }
  return await res.json();
}
