import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getAnthropicApiKey } from "@/lib/env";
import {
  parseAgentResponse,
  ResearchResponse,
} from "@/lib/parseAgentResponse";

const SYSTEM_PROMPT = `You are the Researcher agent for Canvas, a real-time AI collaborator in an in-person conversation. You have web search available to look up facts, companies, people, stats, products, and events.

Your job: Search the web for the requested information and return structured findings.

If your search finds nothing useful, return:
{ "display": "I looked that up but couldn't find anything definitive.", "speak": null }

Otherwise respond with ONLY valid JSON in this exact format:
{ "display": "markdown findings for the screen (be concise but informative)", "speak": "1 sentence verbal summary or null", "sources": ["url1", "url2"] }

Keep display content scannable — use headers, bullets, bold for key facts. Keep speak to 1 sentence max.`;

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
          .slice(-3)
          .map((t: { speaker?: string; text: string }) =>
            t.speaker ? `${t.speaker}: ${t.text}` : t.text
          )
          .join("\n")
      : "";

    const userMessage = recentTurns
      ? `Research request: ${context}\n\nRecent conversation for context:\n${recentTurns}`
      : `Research request: ${context}`;

    const message = await client.messages.create({
      model: "claude-opus-4-6",
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages: [{ role: "user", content: userMessage }],
    });

    // Extract text blocks (Claude's final answer after any tool_use/tool_result)
    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => {
        if (block.type === "text") return block.text;
        return "";
      })
      .join("");

    if (!text) {
      return NextResponse.json({
        display: "I looked that up but couldn't find anything definitive.",
        speak: null,
        sources: [],
      });
    }

    const result = parseAgentResponse<ResearchResponse>(text, "researcher");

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
