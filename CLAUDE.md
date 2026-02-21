# CLAUDE.md — Canvas

## What is Canvas?
A real-time AI collaborator for in-person conversations. Sits on a shared screen, listens via mic, speaks back, researches topics live, and shows findings on screen. It's a third participant — not a note-taker.

## Tech Stack
- Next.js 16 (App Router, TypeScript), Tailwind CSS v4
- Speech-to-text: Web Speech API (Chrome only)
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

## Design Tokens (theme/tokens.ts)
All components reference tokens — never hardcode colors/fonts. Skin is swappable.
```
bg: "#F5F3EF", surface: "#FFFFFF", text: "#1A1A1A", accent: "#C17832"
research: "#3670B5", facilitator: "#C17832", connector: "#2D8E5C"
fonts: serif (Newsreader), sans (DM Sans), mono (JetBrains Mono)
```
- Research cards: blue left border. Facilitator cards: amber. Connector cards: green.

## Layout
- Left panel (40%): Live transcript — scrolling speech with timestamps
- Right panel (60%): Canvas — agent cards + input bar at bottom
- Top bar: Logo, timer, hand-raise indicator, participant dots

## Drag-and-Drop Files
Users can drag PDF/image/text/CSV onto Canvas. Read via FileReader, store as context, feed to agents on next cycle. Max 10MB. Show FileChip in footer. Show DropZone overlay when dragging.

## Error Handling
- React ErrorBoundary wrapping the app — shows friendly fallback on crash
- Agent failures show an ErrorCard ("Couldn't complete that research") — never crash the app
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

### Phase 2: Static UI Shell ✅
- [x] `components/ErrorBoundary.tsx`
- [x] `components/Toast.tsx` + `hooks/useToast.ts`
- [x] `components/layout/TopBar.tsx`
- [x] `components/layout/TranscriptPanel.tsx`
- [x] `components/layout/CanvasPanel.tsx`
- [x] `components/cards/ResearchCard.tsx`
- [x] `components/cards/FacilitatorCard.tsx`
- [x] `components/cards/ConnectorCard.tsx`
- [x] `components/cards/ErrorCard.tsx`
- [x] Component render tests (24 passing)
- [x] Shell layout wired into `app/page.tsx`

### Phase 3: Speech I/O
- [ ] `hooks/useSpeechRecognition.ts`
- [ ] `hooks/useTTS.ts` (queue + mic pause/resume)
- [ ] `hooks/useTranscript.ts`
- [ ] Chrome browser check + toast
- [ ] Speech hook tests (mocked browser APIs)

### Phase 4: Agent Orchestration
- [ ] `hooks/useOrchestrator.ts`
- [ ] Silence detection (2s), turn counter (every 3 turns)
- [ ] AbortController per cycle
- [ ] Rate limiter + output queue (15s)
- [ ] Parallel dispatch via Promise.allSettled
- [ ] "Researching…" skeleton card while in-flight
- [ ] Orchestration tests (mocked routes)

### Phase 5: Drag-and-Drop Files
- [ ] `components/DropZone.tsx`
- [ ] `components/FileChip.tsx`
- [ ] `hooks/useFileContext.ts` (FileReader, 10MB limit, type validation)
- [ ] File drop tests

### Phase 6: Wire-up & Integration
- [ ] Wire all hooks into `app/page.tsx`
- [ ] Session timer in TopBar
- [ ] Participant dots (static count of 2, stubbed)
- [ ] `npm run build` passes clean
- [ ] Integration smoke test

## Known Bugs & Lessons
> Every bug gets logged here. Read this before writing any code.

- BUG: Route tests failed — `vi.clearAllMocks()` wiped Anthropic constructor mock → FIX: Use `class MockAnthropic` instead of `vi.fn().mockImplementation()` → RULE: Use class-based mocks for SDK constructors, not `vi.fn().mockImplementation()`
- BUG: Component tests failed — jsdom doesn't auto-cleanup between tests and doesn't implement `scrollIntoView` → FIX: Added `test/setup.ts` with explicit `cleanup()` afterEach and `Element.prototype.scrollIntoView` stub → RULE: Always configure `test/setup.ts` with RTL cleanup + browser API stubs for jsdom

## Decisions Log
> Decisions made during development. Persists across sessions.

- **Models**: Sonnet 4.6 (`claude-sonnet-4-6`) for Listener + Facilitator. Opus 4.6 (`claude-opus-4-6`) for Researcher + Connector.
- **API client**: Use raw `@anthropic-ai/sdk` for all routes (not Vercel AI SDK). Easier tool_use parsing for Researcher.
- **Researcher loading state**: Show "Researching…" skeleton card while in-flight.
- **Connector summary**: Deferred — revisit in Phase 4. For now, send last 20 raw turns.
- **Participant dots**: Stubbed at 2 for now — no speaker detection.
- **Chrome check**: Add upfront toast if not Chrome, disable mic gracefully.

## Commands
```
npm run dev          # Dev server localhost:3000 (Chrome only)
npm run build        # Production build
npm test             # Run all tests
npm run test:watch   # Watch mode
```

## Rules
- One task at a time. Test before moving on. Commit after every working feature.
- All Anthropic calls server-side only. Never in components.
- Components reference theme tokens — never hardcode styles.
- Parse agent JSON defensively — never trust Claude's output format.
- Pause mic while TTS speaks. Always.
- `/clear` after every 2-3 tasks. Re-read this file after clearing.
- If a bug happens twice, add it to Known Bugs above.
