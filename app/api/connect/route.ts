import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getAnthropicApiKey } from "@/lib/env";
import {
  parseAgentResponse,
  ConnectorResponse,
} from "@/lib/parseAgentResponse";

const SYSTEM_PROMPT = `You are the Connector agent for Canvas, a real-time AI collaborator in an in-person conversation. Your job is to surface relevant connections between the current topic and something discussed earlier in the conversation.

You only run when the conversation is 10+ turns in, so there's always history to draw from.

Look for:
- A topic that came up earlier and is now relevant again
- A decision or insight from earlier that informs the current discussion
- A pattern or contradiction between what was said before and now

Keep your connection concise and insightful. Don't force connections that aren't there.

Respond with ONLY valid JSON in this exact format:
{ "display": "the connection for the screen (markdown)", "speak": "1 sentence verbal callout or null" }`;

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

    if (!Array.isArray(turns) || turns.length < 10) {
      return NextResponse.json(
        { error: "Connector requires at least 10 conversation turns" },
        { status: 400 }
      );
    }

    const client = new Anthropic({ apiKey: getAnthropicApiKey() });

    const transcript = turns
      .slice(-20)
      .map((t: { speaker?: string; text: string }) =>
        t.speaker ? `${t.speaker}: ${t.text}` : t.text
      )
      .join("\n");

    const message = await client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 512,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Current topic from triage: ${context}\n\nConversation history (last 20 turns):\n${transcript}`,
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

    const result = parseAgentResponse<ConnectorResponse>(text, "connector");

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
