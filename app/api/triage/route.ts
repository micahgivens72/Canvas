import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getAnthropicApiKey } from "@/lib/env";
import {
  parseAgentResponse,
  TriageResponse,
} from "@/lib/parseAgentResponse";

const SYSTEM_PROMPT = `You are the Listener agent for Canvas, a real-time AI collaborator in an in-person conversation. Your job is to decide which specialist agents (if any) should activate based on the latest conversation.

TRIGGER RULES — be specific, don't guess:
- RESEARCH: Someone mentions a company, person, stat, product, event, or asks "what is X?" → trigger "researcher"
- QUESTION: Ambiguous pronoun ("that deal", "the thing"), disagreement, or someone asks a question nobody answers for 2 turns → trigger "facilitator"
- CONNECT: A topic from 10+ turns ago comes back up → trigger "connector"
- SILENT: General conversation, opinions, small talk, greetings, anything that doesn't need AI → do nothing

Most of the time (~70%), the right answer is to do nothing (empty actions array).

Respond with ONLY valid JSON in this exact format:
{ "actions": [{ "agent": "researcher"|"facilitator"|"connector", "context": "brief description of what to tell that agent" }] }

Empty actions array means stay silent: { "actions": [] }`;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { turns } = body;

    if (!Array.isArray(turns) || turns.length === 0) {
      return NextResponse.json(
        { error: "turns must be a non-empty array" },
        { status: 400 }
      );
    }

    const client = new Anthropic({ apiKey: getAnthropicApiKey() });

    const transcript = turns
      .slice(-5)
      .map((t: { speaker?: string; text: string }) =>
        t.speaker ? `${t.speaker}: ${t.text}` : t.text
      )
      .join("\n");

    const message = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 256,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Here are the latest conversation turns:\n\n${transcript}`,
        },
      ],
    });

    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => {
        if (block.type === "text") return block.text;
        return "";
      })
      .join("");

    const result = parseAgentResponse<TriageResponse>(text, "triage");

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
