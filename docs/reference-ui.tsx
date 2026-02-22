/**
 * Canvas V3 — Reference UI
 *
 * This is the design reference for Canvas's UI/UX. All component work should
 * match the design language, animations, and interaction patterns here.
 *
 * Key design principles:
 * - Single floating panel (520×700, maximizable) on gray backdrop
 * - Unified "Canvas" voice — all agent output branded as Canvas with amber accent
 * - Ticker (not full transcript) — slim bar showing latest speaker
 * - Animations: fadeUp on cards, breathe on Flower, tickerSlide, handPulse, dotPulse
 * - Start screen with "who's here" participant setup
 * - Input bar always present at bottom
 * - Hand-raise border pulse when Canvas is preparing a response
 * - Thinking indicator with animated dots
 * - Drop zone overlay with Flower icon
 */

import { useState, useEffect, useRef, useCallback } from "react";

const T = {
  bg: "#F5F3EF", surface: "#FFFFFF", text: "#1A1A1A", ink: "#0A0A0A",
  secondary: "#6B6560", muted: "#A09A93", faint: "#E5E1DB",
  accent: "#C17832", accentLight: "rgba(193,120,50,0.06)",
  blue: "#3670B5", green: "#2D8E5C", danger: "#B8463E",
  serif: "'Newsreader', serif",
  sans: "'DM Sans', sans-serif",
  mono: "'JetBrains Mono', monospace",
};

const PEOPLE = [
  { name: "Micah", color: "#C17832", initials: "M" },
  { name: "Sarah", color: "#3670B5", initials: "S" },
  { name: "Dev", color: "#2D8E5C", initials: "D" },
];

const DEMO_SCRIPT = [
  { type: "speech", person: 0, text: "Let's start with Q3 roadmap — I think mobile experience first.", delay: 3000 },
  { type: "speech", person: 1, text: "I agree on mobile, but enterprise users are asking for dashboard customization.", delay: 6500 },
  { type: "speech", person: 2, text: "The mobile refactor is a prerequisite for a lot on the backlog.", delay: 10000 },
  { type: "speech", person: 0, text: "Good call. Sarah, which features are they asking for specifically?", delay: 18000 },
  { type: "speech", person: 1, text: "Mainly reporting views and the ability to create custom widgets.", delay: 22000 },
  { type: "speech", person: 2, text: "If we scope it to the widget system first, that unlocks both mobile AND dashboards.", delay: 28000 },
  { type: "speech", person: 2, text: "I can have a capacity estimate by Thursday if we go that direction.", delay: 35000 },
];

const Flower = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 5 5" style={{ imageRendering: "pixelated", animation: "breathe 4s cubic-bezier(0.45,0,0.55,1) infinite", flexShrink: 0 }}>
    <rect x={2} y={0} width={1} height={1} fill={T.accent} />
    <rect x={0} y={2} width={1} height={1} fill={T.accent} />
    <rect x={4} y={2} width={1} height={1} fill={T.accent} />
    <rect x={2} y={4} width={1} height={1} fill={T.accent} />
    <rect x={2} y={2} width={1} height={1} fill={T.ink} />
  </svg>
);

const CANVAS_SYSTEM = `You are Canvas, an AI thinking partner embedded in a live in-person conversation. You sit on a shared screen that everyone in the room can see.

Your job:
- Listen to what people say and surface structured, useful thinking
- When you notice tensions, map them clearly (who thinks what and why)
- When you see convergence, propose structure (priorities, steps, decisions)
- When asked a direct question, answer concisely and helpfully
- Surface relevant context when it would help the group

How you communicate:
- You write on a shared canvas, not speak. Keep things scannable.
- Use clear structure: short paragraphs, numbered lists when proposing priorities
- Bold key terms with **term** when it helps scanning
- Be concise. People are glancing at you between talking to each other.
- When you identify a decision, state it clearly with the owner if known.
- Don't be sycophantic. Don't say "great question." Just think and contribute.
- You can ask the room a question if it would unlock progress — put it at the end.

The people in the room are: Micah, Sarah, and Dev.

You are seeing a transcript of their conversation and may also receive direct questions typed to you.`;

async function callCanvas(messages) {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        system: CANVAS_SYSTEM,
        messages,
      }),
    });
    const data = await res.json();
    return data.content?.map(b => b.text || "").join("\n") || "";
  } catch (e) {
    return "I couldn't process that — connection issue.";
  }
}

export default function CanvasV3() {
  const [phase, setPhase] = useState("start");
  const [maximized, setMaximized] = useState(false);
  const [transcript, setTranscript] = useState([]);
  const [canvasItems, setCanvasItems] = useState([]);
  const [thinking, setThinking] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [input, setInput] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState([]);
  const [conversationHistory, setConversationHistory] = useState([]);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);
  const latestTranscriptRef = useRef([]);
  const hasAutoRespondedRef = useRef(new Set());

  useEffect(() => { latestTranscriptRef.current = transcript; }, [transcript]);

  useEffect(() => {
    if (phase === "live") {
      const t = setInterval(() => setElapsed(s => s + 1), 1000);
      return () => clearInterval(t);
    }
  }, [phase]);

  useEffect(() => {
    if (canvasRef.current) canvasRef.current.scrollTop = canvasRef.current.scrollHeight;
  }, [canvasItems, thinking]);

  // Run demo script
  useEffect(() => {
    if (phase !== "live") return;
    const timeouts = DEMO_SCRIPT.map(event =>
      setTimeout(() => {
        if (event.type === "speech") {
          setTranscript(p => [...p, { person: PEOPLE[event.person], text: event.text, time: Date.now() }]);
        }
      }, event.delay)
    );
    return () => timeouts.forEach(clearTimeout);
  }, [phase]);

  // Canvas auto-responds after key conversation moments
  useEffect(() => {
    if (phase !== "live") return;

    // After 3 people have spoken (initial tension), Canvas raises hand
    if (transcript.length === 3 && !hasAutoRespondedRef.current.has("first")) {
      hasAutoRespondedRef.current.add("first");
      triggerCanvasThinking(
        "The first three speakers have laid out their positions on Q3 roadmap. Micah wants mobile first. Sarah is hearing enterprise demand for dashboards. Dev says mobile refactor is a prerequisite. Notice any tension or alignment worth surfacing to the group."
      );
    }

    // After Sarah mentions widgets, Canvas surfaces context
    if (transcript.length === 5 && !hasAutoRespondedRef.current.has("second")) {
      hasAutoRespondedRef.current.add("second");
      triggerCanvasThinking(
        "Sarah specified that enterprise wants reporting views and custom widgets. Dev's component library RFC from March already specs widget architecture. There's a possible convergence here. Surface relevant context and see if there's a path that serves both mobile and enterprise."
      );
    }

    // After Dev's convergence statement
    if (transcript.length === 7 && !hasAutoRespondedRef.current.has("third")) {
      hasAutoRespondedRef.current.add("third");
      triggerCanvasThinking(
        "Dev offered to have a capacity estimate by Thursday if the group goes with a widget-first approach. It sounds like there's convergence. Propose the priority order and capture this as a potential decision."
      );
    }
  }, [transcript.length, phase]);

  const triggerCanvasThinking = async (internalPrompt) => {
    setHandRaised(true);
    await new Promise(r => setTimeout(r, 1500));
    setHandRaised(false);
    setThinking(true);

    const transcriptSummary = latestTranscriptRef.current
      .map(t => `${t.person.name}: "${t.text}"`)
      .join("\n");

    const msgs = [
      ...conversationHistory,
      { role: "user", content: `Here's the conversation so far:\n\n${transcriptSummary}\n\n${internalPrompt}` },
    ];

    const response = await callCanvas(msgs);

    setConversationHistory(prev => [
      ...prev,
      { role: "user", content: `Conversation transcript:\n${transcriptSummary}\n\n${internalPrompt}` },
      { role: "assistant", content: response },
    ]);

    setCanvasItems(p => [...p, { type: "canvas", text: response, time: Date.now() }]);
    setThinking(false);
  };

  const handleSend = async () => {
    const msg = input.trim();
    if (!msg || thinking) return;
    setInput("");

    setCanvasItems(p => [...p, { type: "user", text: msg, time: Date.now() }]);
    setThinking(true);

    const transcriptSummary = latestTranscriptRef.current
      .map(t => `${t.person.name}: "${t.text}"`)
      .join("\n");

    const msgs = [
      ...conversationHistory,
      { role: "user", content: `Current conversation transcript:\n${transcriptSummary}\n\nDirect question from someone in the room: "${msg}"` },
    ];

    const response = await callCanvas(msgs);

    setConversationHistory(prev => [
      ...prev,
      { role: "user", content: `Transcript:\n${transcriptSummary}\n\nDirect question: "${msg}"` },
      { role: "assistant", content: response },
    ]);

    setCanvasItems(p => [...p, { type: "canvas", text: response, time: Date.now() }]);
    setThinking(false);
  };

  const handleDrop = (e) => {
    e.preventDefault(); setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) setDroppedFiles(p => [...p, ...files.map(f => ({ name: f.name, size: f.size }))]);
  };

  const fmt = s => `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
  const latestSpeaker = transcript.length > 0 ? transcript[transcript.length - 1] : null;
  const W = maximized ? "100vw" : 520;
  const H = maximized ? "100vh" : 700;

  // Render markdown-ish text with **bold** and numbered lists
  const renderText = (text) => {
    const lines = text.split("\n");
    return lines.map((line, i) => {
      // Bold
      let parts = line.split(/\*\*(.*?)\*\*/g);
      const rendered = parts.map((part, j) =>
        j % 2 === 1
          ? <strong key={j} style={{ fontWeight: 600, color: T.ink }}>{part}</strong>
          : part
      );

      const isListItem = /^\d+[\.\)]/.test(line.trim());
      const isEmpty = line.trim() === "";

      if (isEmpty) return <div key={i} style={{ height: 8 }} />;

      return (
        <div key={i} style={{
          marginBottom: 2,
          paddingLeft: isListItem ? 4 : 0,
          lineHeight: 1.55,
        }}>
          {rendered}
        </div>
      );
    });
  };

  return (
    <div style={{
      width: "100vw", height: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      background: "#CCC8C0", fontFamily: T.sans,
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=JetBrains+Mono:wght@400;500;600&family=Newsreader:ital,wght@0,400;0,500;1,400;1,500&display=swap');
        @keyframes breathe { 0%,100%{transform:rotate(0deg) scale(1)} 50%{transform:rotate(180deg) scale(1.45)} }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.35} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(5px)} to{opacity:1;transform:translateY(0)} }
        @keyframes tickerSlide { from{opacity:0;transform:translateY(3px)} to{opacity:1;transform:translateY(0)} }
        @keyframes handPulse {
          0%,100% { box-shadow: inset 0 0 0 0px ${T.accent}00, 0 16px 60px rgba(10,10,10,0.16); }
          50% { box-shadow: inset 0 0 0 2.5px ${T.accent}, 0 16px 60px rgba(10,10,10,0.16); }
        }
        @keyframes dropGlow {
          0%,100% { box-shadow: inset 0 0 0 2px ${T.accent}30; }
          50% { box-shadow: inset 0 0 0 2px ${T.accent}; }
        }
        @keyframes thinking {
          0% { background-position: -200px 0; }
          100% { background-position: 200px 0; }
        }
        @keyframes dotPulse {
          0%,100% { opacity: 0.3; }
          50% { opacity: 1; }
        }
        * { box-sizing:border-box; margin:0; padding:0; }
        ::-webkit-scrollbar { width: 3px }
        ::-webkit-scrollbar-track { background: transparent }
        ::-webkit-scrollbar-thumb { background: ${T.faint}; border-radius: 2px }
      `}</style>

      <div
        onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        style={{
          width: W, height: H, maxWidth: "100vw", maxHeight: "100vh",
          background: T.bg, borderRadius: maximized ? 0 : 10,
          boxShadow: handRaised ? undefined : isDragOver ? undefined : "0 16px 60px rgba(10,10,10,0.16), 0 2px 6px rgba(10,10,10,0.04)",
          animation: handRaised ? "handPulse 1.2s ease infinite" : isDragOver ? "dropGlow 1s ease infinite" : "none",
          display: "flex", flexDirection: "column", overflow: "hidden",
          transition: "width 0.4s cubic-bezier(0.16,1,0.3,1), height 0.4s cubic-bezier(0.16,1,0.3,1), border-radius 0.3s",
          position: "relative",
        }}
      >
        {/* Drag overlay */}
        {isDragOver && (
          <div style={{
            position: "absolute", inset: 0, zIndex: 100, background: "rgba(245,243,239,0.94)",
            display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column",
            borderRadius: maximized ? 0 : 10,
          }}>
            <Flower size={28} />
            <p style={{ fontFamily: T.serif, fontSize: 16, color: T.ink, marginTop: 14 }}>Drop into the conversation</p>
            <p style={{ fontFamily: T.sans, fontSize: 11, color: T.secondary, marginTop: 4 }}>Canvas will weave this into context</p>
          </div>
        )}

        {/* TITLE BAR */}
        <div style={{
          height: 40, padding: "0 14px", display: "flex", alignItems: "center",
          borderBottom: `1px solid ${T.faint}`, flexShrink: 0, background: T.surface,
        }}>
          <Flower size={12} />
          <span style={{ fontFamily: T.mono, fontSize: 9, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", marginLeft: 7, color: T.ink }}>Canvas</span>

          {phase === "live" && (
            <>
              <div style={{ width: 1, height: 12, background: T.faint, margin: "0 10px" }} />
              <div style={{ width: 5, height: 5, borderRadius: "50%", background: thinking ? T.accent : T.green, animation: "pulse 2s ease infinite" }} />
              <span style={{ fontFamily: T.mono, fontSize: 9, color: T.muted, marginLeft: 5 }}>{fmt(elapsed)}</span>
            </>
          )}
          <div style={{ flex: 1 }} />

          {handRaised && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginRight: 8, animation: "fadeUp 0.2s ease" }}>
              <span style={{ fontSize: 11 }}>✋</span>
              <span style={{ fontFamily: T.mono, fontSize: 9, color: T.accent, fontWeight: 600 }}>ADDING</span>
            </div>
          )}

          <button onClick={() => setMaximized(!maximized)} style={{
            width: 12, height: 12, borderRadius: "50%", border: `1.5px solid ${T.faint}`,
            background: "transparent", cursor: "pointer", transition: "border-color 0.2s",
          }}
            onMouseEnter={e => e.currentTarget.style.borderColor = T.accent}
            onMouseLeave={e => e.currentTarget.style.borderColor = T.faint}
          />
        </div>

        {/* START SCREEN */}
        {phase === "start" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "32px 24px", justifyContent: "center" }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", textAlign: "center" }}>
              <div style={{ marginBottom: 20, opacity: 0.7 }}>
                <Flower size={24} />
              </div>
              <h1 style={{ fontFamily: T.serif, fontSize: 22, color: T.ink, marginBottom: 6, fontWeight: 400 }}>
                Your thinking partner is ready
              </h1>
              <p style={{ fontFamily: T.sans, fontSize: 12, color: T.secondary, lineHeight: 1.6, maxWidth: 300 }}>
                Canvas listens to the room, surfaces structure, and answers questions. Just start talking.
              </p>
            </div>

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontFamily: T.mono, fontSize: 9, color: T.muted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Who's here</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {PEOPLE.map((p, i) => (
                  <div key={i} style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "5px 10px",
                    borderRadius: 20, border: `1px solid ${T.faint}`, background: T.surface,
                  }}>
                    <div style={{
                      width: 16, height: 16, borderRadius: "50%",
                      background: p.color + "15", border: `1px solid ${p.color}25`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 7, color: p.color, fontWeight: 700,
                    }}>{p.initials}</div>
                    <span style={{ fontSize: 11, color: T.secondary }}>{p.name}</span>
                  </div>
                ))}
                <div style={{
                  display: "flex", alignItems: "center", gap: 4, padding: "5px 10px",
                  borderRadius: 20, border: `1px dashed ${T.faint}`, cursor: "pointer",
                  transition: "border-color 0.2s",
                }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = T.muted}
                  onMouseLeave={e => e.currentTarget.style.borderColor = T.faint}
                >
                  <span style={{ fontSize: 12, color: T.muted }}>+</span>
                  <span style={{ fontSize: 10, color: T.muted }}>Add</span>
                </div>
              </div>
            </div>

            <button onClick={() => setPhase("live")} style={{
              width: "100%", padding: "12px 0", background: T.ink, color: T.surface, border: "none",
              fontFamily: T.sans, fontSize: 12, fontWeight: 600, cursor: "pointer", borderRadius: 2,
            }}
              onMouseEnter={e => e.currentTarget.style.opacity = 0.85}
              onMouseLeave={e => e.currentTarget.style.opacity = 1}
            >
              Start →
            </button>
          </div>
        )}

        {/* LIVE */}
        {phase === "live" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>

            {/* TICKER */}
            <div style={{
              padding: "7px 14px", borderBottom: `1px solid ${T.faint}`, background: T.surface,
              flexShrink: 0, display: "flex", alignItems: "center", gap: 8, minHeight: 32, overflow: "hidden",
            }}>
              {latestSpeaker ? (
                <div key={transcript.length} style={{ display: "flex", alignItems: "center", gap: 6, animation: "tickerSlide 0.2s ease-out", flex: 1, minWidth: 0 }}>
                  <div style={{
                    width: 14, height: 14, borderRadius: "50%", flexShrink: 0,
                    background: latestSpeaker.person.color + "15",
                    border: `1px solid ${latestSpeaker.person.color}30`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 6, color: latestSpeaker.person.color, fontWeight: 700,
                  }}>{latestSpeaker.person.initials}</div>
                  <span style={{
                    fontFamily: T.sans, fontSize: 11, color: T.secondary, fontStyle: "italic",
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                  }}>"{latestSpeaker.text}"</span>
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 5, height: 5, borderRadius: "50%", background: T.green, animation: "pulse 2s ease infinite" }} />
                  <span style={{ fontFamily: T.mono, fontSize: 9, color: T.muted }}>Listening...</span>
                </div>
              )}
            </div>

            {/* CANVAS AREA */}
            <div ref={canvasRef} style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}>
              {canvasItems.length === 0 && !thinking && (
                <div style={{
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                  height: "100%", opacity: 0.3, textAlign: "center", padding: "0 20px",
                }}>
                  <Flower size={18} />
                  <p style={{ fontFamily: T.serif, fontSize: 13, color: T.secondary, fontStyle: "italic", marginTop: 10, lineHeight: 1.5 }}>
                    Canvas will surface insights as the conversation develops. You can also type below to ask it anything.
                  </p>
                </div>
              )}

              {canvasItems.map((item, i) => {
                if (item.type === "user") {
                  return (
                    <div key={i} style={{
                      marginBottom: 12, padding: "8px 12px",
                      background: T.surface, border: `1px solid ${T.faint}`,
                      borderRadius: 2, animation: "fadeUp 0.2s ease-out",
                    }}>
                      <div style={{ fontFamily: T.mono, fontSize: 9, color: T.muted, marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        You asked
                      </div>
                      <div style={{ fontFamily: T.sans, fontSize: 13, color: T.ink }}>
                        {item.text}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={i} style={{
                    marginBottom: 14, padding: "14px 16px",
                    background: T.accentLight, border: `1px solid ${T.accent}12`,
                    borderLeft: `3px solid ${T.accent}`,
                    borderRadius: 2, animation: "fadeUp 0.3s ease-out",
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
                      <Flower size={10} />
                      <span style={{ fontFamily: T.mono, fontSize: 9, color: T.accent, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Canvas</span>
                    </div>
                    <div style={{ fontFamily: T.serif, fontSize: 13, color: T.ink, lineHeight: 1.6 }}>
                      {renderText(item.text)}
                    </div>
                  </div>
                );
              })}

              {/* Thinking indicator */}
              {thinking && (
                <div style={{
                  marginBottom: 14, padding: "14px 16px",
                  background: T.accentLight, border: `1px solid ${T.accent}12`,
                  borderLeft: `3px solid ${T.accent}`,
                  borderRadius: 2, animation: "fadeUp 0.2s ease-out",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                    <Flower size={10} />
                    <span style={{ fontFamily: T.mono, fontSize: 9, color: T.accent, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em" }}>Canvas</span>
                    <div style={{ display: "flex", gap: 3, marginLeft: 4 }}>
                      {[0, 1, 2].map(d => (
                        <div key={d} style={{
                          width: 3, height: 3, borderRadius: "50%", background: T.accent,
                          animation: `dotPulse 1.2s ease infinite ${d * 0.2}s`,
                        }} />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Dropped files */}
            {droppedFiles.length > 0 && (
              <div style={{
                padding: "5px 14px", borderTop: `1px solid ${T.faint}`, background: T.surface,
                flexShrink: 0, display: "flex", gap: 4, alignItems: "center",
              }}>
                <span style={{ fontFamily: T.mono, fontSize: 8, color: T.muted, textTransform: "uppercase" }}>Files</span>
                {droppedFiles.map((f, i) => (
                  <div key={i} style={{
                    padding: "2px 7px", background: T.bg, border: `1px solid ${T.faint}`, borderRadius: 2,
                    fontFamily: T.mono, fontSize: 9, color: T.secondary,
                  }}>{f.name}</div>
                ))}
              </div>
            )}

            {/* INPUT */}
            <div style={{
              padding: "10px 14px", borderTop: `1px solid ${T.faint}`, background: T.surface,
              flexShrink: 0,
            }}>
              <div style={{
                display: "flex", gap: 8, alignItems: "flex-end",
                background: T.bg, border: `1px solid ${T.faint}`, borderRadius: 4,
                padding: "8px 12px",
                transition: "border-color 0.2s",
              }}
                onClick={() => inputRef.current?.focus()}
              >
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                  placeholder="Ask Canvas anything..."
                  rows={1}
                  style={{
                    flex: 1, background: "transparent", border: "none", outline: "none", resize: "none",
                    fontFamily: T.sans, fontSize: 13, color: T.ink, lineHeight: 1.4,
                    maxHeight: 80, minHeight: 20,
                  }}
                  onFocus={e => e.currentTarget.parentElement.style.borderColor = T.accent}
                  onBlur={e => e.currentTarget.parentElement.style.borderColor = T.faint}
                />
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || thinking}
                  style={{
                    width: 28, height: 28, borderRadius: "50%",
                    background: input.trim() && !thinking ? T.ink : T.faint,
                    border: "none", cursor: input.trim() && !thinking ? "pointer" : "default",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    transition: "background 0.2s", flexShrink: 0,
                  }}
                >
                  <svg width={12} height={12} viewBox="0 0 12 12" fill="none">
                    <path d="M1 11L11 6L1 1V4.5L7 6L1 7.5V11Z" fill={input.trim() && !thinking ? T.surface : T.muted} />
                  </svg>
                </button>
              </div>
            </div>

            {/* Footer */}
            <div style={{
              padding: "5px 14px", display: "flex", alignItems: "center", justifyContent: "space-between",
              background: T.bg, flexShrink: 0,
            }}>
              <div style={{ display: "flex", gap: 3 }}>
                {PEOPLE.map((p, i) => (
                  <div key={i} style={{
                    width: 14, height: 14, borderRadius: "50%",
                    background: p.color + "12", border: `1px solid ${p.color}20`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 6, color: p.color, fontWeight: 700,
                  }}>{p.initials}</div>
                ))}
              </div>
              <span style={{ fontFamily: T.mono, fontSize: 8, color: T.muted }}>
                {canvasItems.filter(i => i.type === "canvas").length} contributions
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
