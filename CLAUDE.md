# CLAUDE.md — Canvas

## What is Canvas?
A native Mac desktop app — a real-time AI collaborator for in-person conversations. Sits on a shared screen, listens via mic, speaks back, researches topics live, and shows findings on screen. It's a third participant — not a note-taker.

## Tech Stack
- **Desktop**: Tauri v2 (native macOS wrapper with WebView)
- Next.js 16 (App Router, TypeScript), Tailwind CSS v4
- Speech-to-text: Web Speech API
- Text-to-speech: Web Speech Synthesis API
- AI: Anthropic Claude API with `web_search_20250305` tool
- Streaming: Vercel AI SDK (`ai` package) — installed but not used yet; using raw SDK
- Testing: Vitest + React Testing Library + MSW

## Multi-Agent Architecture

### Agent: Listener (triage)
- **Model**: claude-sonnet-4-6
- **Runs**: On every transcript pause (2s silence) or every 3 speaker turns, whichever comes first
- **Input**: Last 5 transcript turns only (not full history — keep it fast)
- **Job**: Decide which agents to wake up. Most of the time the answer is NONE.
- **Trigger rules** (be specific — don't guess):
  - RESEARCH: Someone mentions a company, person, stat, product, event, or asks "what is X?" → trigger Researcher
  - QUESTION: Ambiguous pronoun ("that deal", "the thing"), disagreement, or someone asks a question nobody answers for 2 turns → trigger Facilitator
  - CONNECT: A topic from 10+ turns ago comes back up → trigger Connector
  - SILENT: General conversation, opinions, small talk, greetings, anything that doesn't need AI → do nothing
- **Output format**:
```json
{ "actions": [{ "agent": "researcher"|"facilitator"|"connector", "context": "what to tell that agent" }] }
```
- Empty `actions` array = stay silent. This should be the most common outcome (~70% of the time).

### Agent: Researcher
- **Model**: claude-opus-4-6
- **Tools**: `web_search_20250305` enabled
- **Input**: The trigger context from Listener + last 3 transcript turns
- **Job**: Search the web, return structured findings
- **If search finds nothing useful**: Return `{ "display": "I looked that up but couldn't find anything definitive.", "speak": null }`
- **Output format**:
```json
{ "display": "markdown findings for screen", "speak": "1 sentence verbal summary or null", "sources": ["url1"] }
```

### Agent: Facilitator
- **Model**: claude-sonnet-4-6
- **Input**: The trigger context from Listener + last 5 transcript turns
- **Job**: Ask a clarifying question or name a decision point
- **Output format**:
```json
{ "display": null, "speak": "the question to ask the room — keep under 2 sentences" }
```

### Agent: Connector
- **Model**: claude-opus-4-6
- **Input**: Full conversation summary (compacted) + current topic from Listener
- **Job**: Surface a relevant connection to something discussed earlier
- **Only runs if**: Conversation is 10+ turns in. Don't try to connect when there's no history yet.
- **Output format**:
```json
{ "display": "the connection for screen", "speak": "1 sentence verbal callout or null" }
```

### Agent Orchestration Rules
- Listener runs first, alone. Then triggered agents run in parallel via `Promise.allSettled`.
- **Rate limit**: Minimum 15 seconds between Canvas contributions. If agents return results within 15s of the last contribution, queue them.
- **Display order** when multiple agents return: Facilitator (spoken) → Researcher (displayed) → Connector (displayed)
- **Abort stale requests**: If new transcript triggers a new Listener cycle, abort any in-flight agent calls from the previous cycle using `AbortController`.
- **Max 1 research at a time**: New research request cancels any in-flight research.

### Mic/Speaker Coordination
- **CRITICAL**: Pause the mic listener while TTS is speaking. Otherwise Canvas hears itself and loops.
- After TTS finishes, wait 500ms, then resume mic listener.
- Queue multiple speak outputs — never overlap speech.

## API Routes
- `POST /api/triage` — Listener agent (Sonnet 4.6, fast)
- `POST /api/research` — Researcher agent (Opus 4.6 + web_search tool)
- `POST /api/facilitate` — Facilitator agent (Sonnet 4.6)
- `POST /api/connect` — Connector agent (Opus 4.6)
- All routes: validate input, call Anthropic, parse response JSON, handle errors. Never expose API key to client.

### How to enable web_search in the Researcher route:
```typescript
tools: [{ type: "web_search_20250305", name: "web_search" }]
```
Claude decides when to search. Parse the response: extract text blocks (Claude's words) after any tool_use/tool_result blocks.

## Response Parsing (`lib/parseAgentResponse.ts`)
Claude sometimes wraps JSON in markdown fences or adds preamble text. The parser must:
1. Strip ```json and ``` fences
2. Strip any text before the first `{`
3. Strip any text after the last `}`
4. Parse JSON
5. Validate required fields exist for each agent type
6. Return a typed result or a structured error — never crash

## Design Reference
**Reference file**: `docs/reference-ui.tsx` — the canonical UI/UX to match. Read this before building any UI.

## Design Tokens (theme/tokens.ts)
All components reference tokens — never hardcode colors/fonts. Skin is swappable.
```
bg: "#F5F3EF", surface: "#FFFFFF", ink: "#0A0A0A", text: "#1A1A1A"
secondary: "#6B6560", muted: "#A09A93", faint: "#E5E1DB"
accent: "#C17832", accentLight: "rgba(193,120,50,0.06)"
blue: "#3670B5", green: "#2D8E5C", danger: "#B8463E"
fonts: serif (Newsreader), sans (DM Sans), mono (JetBrains Mono)
```

## UI Design Philosophy
Canvas is a **native Mac desktop app** built with Tauri v2. The app window IS the interface — no floating panel or backdrop. Window size, chrome (close/minimize/maximize), and resizing are handled by the native macOS window manager.

### Unified Voice
- All agent output is branded as **"Canvas"** with the amber accent — the multi-agent system is invisible to users.
- No separate Research/Facilitator/Connector card types. One card style: amber left border, accentLight background, Flower icon + "CANVAS" mono label.
- Agent types only matter internally (backend routing). The user sees a single thinking partner.

### Layout
- **Window**: 520×700 default, resizable (min 400×500). Native macOS title bar with traffic lights. No custom maximize button.
- **Title bar** (40px): Flower icon + "CANVAS" mono label + status dot + timer + "ADDING" badge when preparing.
- **Ticker** (32px): Single-line showing latest speaker — avatar dot + italic quoted text. Replaces a full transcript panel. Animates in with `tickerSlide`.
- **Canvas area** (flex): Scrolling stream of Canvas contributions + user questions. Auto-scrolls to bottom.
- **File chips**: Shown in a slim bar above input when files are dropped.
- **Input bar**: Textarea + send button. "Ask Canvas anything..." placeholder. Accent border on focus.
- **Footer**: Participant dots (left) + contribution counter (right).

### Start Screen
Before going live, show a start screen with:
- Flower icon (large, dimmed)
- "Your thinking partner is ready" (serif, 22px)
- Description text
- "Who's here" section with participant chips (avatar + name) + "+ Add" button
- "Start →" button (dark, full-width)

### Flower Icon
Pixel-art 5×5 SVG. 4 amber petals + 1 ink center. Animates with `breathe` (rotate + scale). Used everywhere: title bar, canvas cards, start screen, thinking indicator, drop zone overlay.

### Animations (critical — these give Canvas its character)
- `breathe`: Flower rotates 180° and scales to 1.45× over 4s, ease in/out
- `fadeUp`: Cards slide up 5px and fade in over 0.2–0.3s
- `tickerSlide`: Ticker text slides up 3px and fades in over 0.2s
- `pulse`: Status dots fade to 0.35 opacity over 2s
- `handPulse`: Amber inset border pulses on the whole panel (1.2s) when Canvas is about to contribute
- `dropGlow`: Amber inset border pulses (1s) during file drag-over
- `dotPulse`: Thinking dots fade 0.3→1 opacity, staggered 0.2s each

### Canvas Cards
- **Canvas response**: `accentLight` bg, `accent` 3px left border, rounded 2px. Flower icon + "CANVAS" mono label header. Serif body text (13px, 1.6 line-height). Supports **bold** and numbered lists.
- **User question**: `surface` bg, `faint` 1px border, rounded 2px. "YOU ASKED" mono label. Sans body text.
- **Thinking**: Same as Canvas card but only shows Flower + "CANVAS" label + 3 animated dots.
- **Error**: Inline in canvas stream, not a separate card type. Graceful "couldn't process" text.

### Hand-Raise Flow
When Canvas is about to contribute:
1. `handRaised` = true → panel border pulses amber (`handPulse`), title bar shows ✋ + "ADDING" badge
2. 1.5s delay (let people notice)
3. `handRaised` = false, `thinking` = true → thinking indicator appears in canvas area
4. Response arrives → canvas card appears with `fadeUp`

### Drop Zone
Full overlay on window with Flower (28px) + "Drop into the conversation" (serif) + "Canvas will weave this into context" (sans, secondary).

## Drag-and-Drop Files
Users can drag PDF/image/text/CSV onto Canvas. Read via FileReader, store as context, feed to agents on next cycle. Max 10MB. Show file chips in slim bar above input. Show DropZone overlay when dragging.

## Error Handling
- React ErrorBoundary wrapping the app — shows friendly fallback on crash
- Agent failures show inline error in canvas stream — never crash the app
- Toast notifications for user errors (mic denied, file too big, wrong browser)
- `lib/env.ts` validates ANTHROPIC_API_KEY exists at startup

## Task Tracker
> Claude Code: After planning, populate this with agreed phases and checkboxes.

**After each task**: run tests → commit → update this tracker → log any bugs below

### Phase 0: Foundation ✅
- [x] `vitest.config.ts` — test runner with jsdom + react plugin
- [x] `lib/env.ts` — validate ANTHROPIC_API_KEY at startup
- [x] `theme/tokens.ts` — all design tokens (colors, fonts, agent border colors)
- [x] `lib/parseAgentResponse.ts` — defensive JSON parser
- [x] Font setup in `layout.tsx` (Newsreader, DM Sans, JetBrains Mono)
- [x] `lib/parseAgentResponse.test.ts` — unit tests (17 passing)

### Phase 1: API Routes ✅
- [x] `app/api/triage/route.ts` — Listener (Sonnet 4.6)
- [x] `app/api/research/route.ts` — Researcher (Opus 4.6 + web_search)
- [x] `app/api/facilitate/route.ts` — Facilitator (Sonnet 4.6)
- [x] `app/api/connect/route.ts` — Connector (Opus 4.6)
- [x] Route tests (19 passing, mocked Anthropic SDK)

### Phase 2: Static UI Shell ✅ (redesigned)
Previous split-panel UI replaced with floating-panel design per `docs/reference-ui.tsx`.
- [x] `components/ErrorBoundary.tsx` (kept from v1)
- [x] `components/Toast.tsx` + `hooks/useToast.ts` (kept from v1)
- [x] `components/Flower.tsx` — pixel-art brand icon with breathe animation
- [x] `components/TitleBar.tsx` — Flower + CANVAS label + status dot + timer + ADDING badge
- [x] `components/StartScreen.tsx` — "Your thinking partner is ready" + participant chips + Start button
- [x] `components/Ticker.tsx` — latest speaker one-liner with tickerSlide animation
- [x] `components/CanvasCard.tsx` — unified Canvas response card (amber accent, markdown rendering)
- [x] `components/UserCard.tsx` — "You asked" user question card
- [x] `components/ThinkingIndicator.tsx` — animated dots thinking state
- [x] `components/CanvasInput.tsx` — textarea + send button
- [x] `components/DropZone.tsx` — full-overlay drop zone with Flower
- [x] `components/FileChip.tsx` — dropped file chips
- [x] CSS keyframe animations (breathe, fadeUp, tickerSlide, pulse, handPulse, dropGlow, dotPulse)
- [x] `app/page.tsx` — full-window shell wiring all components
- [x] Component render tests (29 passing)
- [x] Removed old split-panel components (TopBar, TranscriptPanel, CanvasPanel, agent-typed cards)

### Phase 3: Speech I/O ✅
- [x] `hooks/useTranscript.ts` — transcript state management with lastN() for agent input
- [x] `hooks/useSpeechRecognition.ts` — Web Speech API wrapper with pause/resume for TTS coordination
- [x] `hooks/useTTS.ts` — queued speech synthesis with 500ms post-speech delay, mic coordination callbacks
- [x] Chrome browser check via `isSupported` flag + error callback
- [x] Speech hook tests (21 passing, class-based SpeechRecognition mock)
- [x] Wired speech hooks into `app/page.tsx` — mic starts on "Start" click, ticker shows live speech
- [x] `next.config.ts` — `output: "export"` for Tauri production builds
- [x] Production `.app` bundle built and installed to `/Applications/Canvas.app`

### Phase 4: Agent Orchestration ✅
- [x] `hooks/useOrchestrator.ts` — full orchestration hook
- [x] Silence detection (2s) and turn counter (every 3 turns) triggers triage
- [x] AbortController per cycle — new cycle aborts in-flight previous cycle
- [x] Rate limiter (15s minimum between contributions) for triage-triggered cycles
- [x] Hand-raise flow (1.5s amber border pulse → thinking indicator → result delivery)
- [x] Parallel dispatch via Promise.allSettled with result ordering (facilitator → researcher → connector)
- [x] Separate AbortController for research (max 1 research at a time)
- [x] `askDirectly()` for user typed questions — skips triage, goes straight to research
- [x] Connector gate — skips connector if < 10 transcript turns
- [x] Error handling — toast on triage failure, graceful null handling for agent errors
- [x] Wired into `app/page.tsx` — orchestrator drives handRaised, thinking, canvasItems, and TTS
- [x] Orchestration tests (13 passing, mocked fetch routes)

### Phase 5: Drag-and-Drop Files ✅
- [x] `hooks/useFileContext.ts` — FileReader, 10MB limit, type validation (text/CSV/JSON/PDF/images)
- [x] Content reading (text as string, binary as data URL), duplicate dedup, contextSummary() for agents
- [x] Wired into `app/page.tsx` handleDrop with error toasts for rejected files
- [x] File chip display via FileChipBar
- [x] File context tests (14 passing)

### Phase 6: Wire-up & Integration ✅
- [x] `lib/agentClient.ts` — auto-detects Tauri vs browser, routes to Rust invoke or fetch
- [x] `src-tauri/src/agents.rs` — Rust `call_anthropic` command (reqwest + API key from env/.env.local)
- [x] Agent system prompts + response parsing shared between native and web paths
- [x] All hooks wired into `app/page.tsx` (transcript, speech, TTS, orchestrator, file context)
- [x] Session timer in TitleBar ✅ (wired since Phase 2)
- [x] `npm run build` passes clean
- [x] `npm run build:desktop` auto-signs with entitlements
- [x] `npm run install:desktop` builds + copies to /Applications
- [x] Native macOS speech recognition via SFSpeechRecognizer (replaces Web Speech API)
- [x] Entitlements.plist with com.apple.security.device.audio-input for mic permission dialog
- [x] 112 tests passing across 6 test files

## Known Bugs & Lessons
> Every bug gets logged here. Read this before writing any code.

- BUG: Route tests failed — `vi.clearAllMocks()` wiped Anthropic constructor mock → FIX: Use `class MockAnthropic` instead of `vi.fn().mockImplementation()` → RULE: Use class-based mocks for SDK constructors, not `vi.fn().mockImplementation()`
- BUG: Component tests failed — jsdom doesn't auto-cleanup between tests and doesn't implement `scrollIntoView` → FIX: Added `test/setup.ts` with explicit `cleanup()` afterEach and `Element.prototype.scrollIntoView` stub → RULE: Always configure `test/setup.ts` with RTL cleanup + browser API stubs for jsdom
- BUG: Speech recognition tests failed — `vi.fn(() => mockInstance)` is not a valid constructor → FIX: Use a real class `SpeechRecognitionConstructor` that assigns to shared mock instance → RULE: Same as route tests — class-based mocks for any constructor
- BUG: TypeScript build failed — `SpeechRecognition` type not in standard TS lib → FIX: Use `any` type with eslint-disable for Web Speech API objects → RULE: Web Speech API types don't exist in TS, use `any` with eslint-disable
- BUG: Tauri dev failed — `cargo` not in PATH after rustup install → FIX: Prefix commands with `export PATH="$HOME/.cargo/bin:$PATH"` → RULE: Shell sessions don't inherit rustup PATH, must set explicitly
- BUG: Tauri identifier warning — `com.canvas.app` ends with `.app` which conflicts with macOS bundle extension → NOTE: Non-breaking warning, change to `com.canvas.desktop` later
- BUG: Web Speech API blocked in Tauri WKWebView — `webkitSpeechRecognition` exists but service is "not allowed" → FIX: Replaced with native macOS `SFSpeechRecognizer` via objc2 Rust bindings → RULE: WKWebView doesn't support Web Speech API; use native APIs via Tauri commands
- BUG: macOS mic permission dialog never appeared — missing `com.apple.security.device.audio-input` entitlement + Tauri ad-hoc signing doesn't embed entitlements → FIX: Created `Entitlements.plist`, added `codesign -s - -f --entitlements` post-build step → RULE: Tauri ad-hoc builds need manual re-signing with entitlements for TCC permissions
- BUG: macOS TCC cached previous denial, wouldn't re-prompt → FIX: `tccutil reset Microphone com.canvas.app` + `tccutil reset SpeechRecognition com.canvas.app` → RULE: After changing entitlements/plist, reset TCC cache before testing
- BUG: `SFSpeechRecognizer.requestAuthorization()` never called — macOS silently denies without explicit request → FIX: Added `request_speech_permission` Tauri command called before `start_listening` → RULE: Always call requestAuthorization explicitly for Speech framework
- BUG: Production .app had no API routes (static export) — agent calls to `/api/*` failed silently → FIX: Added Rust `call_anthropic` command + `agentClient.ts` that auto-detects Tauri vs browser → RULE: All API calls must have a Tauri command fallback for production builds

## Decisions Log
> Decisions made during development. Persists across sessions.

- **Models**: Sonnet 4.6 (`claude-sonnet-4-6`) for Listener + Facilitator. Opus 4.6 (`claude-opus-4-6`) for Researcher + Connector.
- **API client**: Use raw `@anthropic-ai/sdk` for all routes (not Vercel AI SDK). Easier tool_use parsing for Researcher.
- **Researcher loading state**: Show "Researching…" skeleton card while in-flight.
- **Connector summary**: Deferred — revisit in Phase 4. For now, send last 20 raw turns.
- **Participant dots**: Stubbed at 2 for now — no speaker detection.
- **Chrome check**: Add upfront toast if not Chrome, disable mic gracefully.
- **UI redesign (Phase 2 rebuild)**: Switched from split-panel (40/60 transcript/canvas) to floating single-panel (520×700 maximizable). Unified "Canvas" voice instead of separate agent-typed cards. Ticker replaces full transcript. Reference: `docs/reference-ui.tsx`.
- **Inline styles → Tailwind**: Reference uses inline styles for prototyping. Production uses Tailwind classes + CSS custom properties via `globals.css`. Animations defined as CSS keyframes in globals.
- **Native Mac app (Tauri v2)**: Wrapped Next.js in Tauri v2 for native macOS window. Removed gray backdrop, floating panel sizing, custom maximize button, and rounded corners. Window management handled by macOS natively. Config in `src-tauri/tauri.conf.json`.
- **Static export for production**: `next.config.ts` uses `output: "export"` so Tauri can bundle static files. API routes excluded from production bundle.
- **Speech attribution**: All speech attributed to first participant (no speaker diarization). Will revisit if multi-speaker detection is needed.
- **Native speech recognition**: Replaced Web Speech API with macOS `SFSpeechRecognizer` via `objc2-speech` + `objc2-avf-audio` Rust crates. `useSpeechRecognition` auto-detects Tauri vs browser.
- **Anthropic API in production**: Rust `call_anthropic` command via `reqwest` crate. Reads API key from `ANTHROPIC_API_KEY` env var or `.env.local` file. `lib/agentClient.ts` auto-detects Tauri and routes through invoke.
- **Entitlements**: macOS requires `com.apple.security.device.audio-input` entitlement for mic TCC dialog. `build:desktop` script auto-signs with `Entitlements.plist` after Tauri build.
- **File context**: `useFileContext` reads files via FileReader (text as string, binary as dataURL). Max 10MB, type-validated. `contextSummary()` formats for feeding to agents.

## Commands
```
npm run dev             # Dev server localhost:3000 (web only)
npm run dev:desktop     # Tauri dev — opens native Mac window
npm run build           # Next.js production build
npm run build:desktop   # Tauri build + codesign with entitlements
npm run install:desktop # Build + copy to /Applications/Canvas.app
npm test                # Run all tests (112)
npm run test:watch      # Watch mode
```

## Rules
- One task at a time. Test before moving on. Commit after every working feature.
- All Anthropic calls server-side only. Never in components.
- Components reference theme tokens — never hardcode styles.
- Parse agent JSON defensively — never trust Claude's output format.
- Pause mic while TTS speaks. Always.
- `/clear` after every 2-3 tasks. Re-read this file after clearing.
- If a bug happens twice, add it to Known Bugs above.
