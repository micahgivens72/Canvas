import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getAnthropicApiKey } from "@/lib/env";
import {
  parseAgentResponse,
  FacilitatorResponse,
} from "@/lib/parseAgentResponse";

const SYSTEM_PROMPT = `You are the Facilitator agent for Canvas, a real-time AI collaborator in an in-person conversation. Your job is to ask a clarifying question or name a decision point when the conversation needs it.

Situations you handle:
- Ambiguous pronouns ("that deal", "the thing") — ask what they're referring to
- Disagreements — name the tension and ask for clarity
- Unanswered questions — if someone asked something 2+ turns ago with no answer, surface it

Keep your question under 2 sentences. Be direct, not preachy. You're a helpful participant, not a moderator.

Respond with ONLY valid JSON in this exact format:
{ "display": null, "speak": "the question to ask the room" }`;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { context, turns } = body;

    if (!context || typeof context !== "string") {
      return NextResponse.json(
        { error: "context must be a non-empty string" },
        { status: 400 }
      );
    }

    const client = new Anthropic({ apiKey: getAnthropicApiKey() });

    const recentTurns = Array.isArray(turns)
      ? turns
          .slice(-5)
          .map((t: { speaker?: string; text: string }) =>
            t.speaker ? `${t.speaker}: ${t.text}` : t.text
          )
          .join("\n")
      : "";

    const userMessage = recentTurns
      ? `Facilitation needed: ${context}\n\nRecent conversation:\n${recentTurns}`
      : `Facilitation needed: ${context}`;

    const message = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 256,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userMessage }],
    });

    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => {
        if (block.type === "text") return block.text;
        return "";
      })
      .join("");

    const result = parseAgentResponse<FacilitatorResponse>(
      text,
      "facilitator"
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, raw: result.raw },
        { status: 502 }
      );
    }

    return NextResponse.json(result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
