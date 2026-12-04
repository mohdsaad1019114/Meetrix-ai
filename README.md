# Meetrix AI

*Every Meeting. Every Insight. One Platform.*

Meetrix AI captures live microphone and browser tab audio, streams raw PCM audio directly from the browser to Deepgram for real-time speaker-diarized transcription, and extracts a structured summary, decisions, and action items with Gemini Flash.

## Features

- **Live audio capture**: Record from your microphone or mix microphone + browser tab audio (`getDisplayMedia` + Web Audio API) in desktop Chrome or Edge.
- **Real-time speaker diarization**: Streams ~100 ms mono `linear16` PCM frames via `AudioWorkletNode` (with `ScriptProcessorNode` fallback) directly to Deepgram (`nova-3`, `diarize_model=latest`, `interim_results=true`, `endpointing=300`) using server-issued tokens from `POST /api/stt-token`.
- **Resilient streaming**: Automatic WebSocket reconnection with continuous session timestamps, `KeepAlive` heartbeats, and audio buffer flush (`Finalize`) on Stop.
- **Structured AI notes**: Single Gemini structured-JSON call validated with Zod (`title`, `summary`, `decisions`, `actions` with `task`, `owner`, `deadline`), automatic fallback across Flash-Lite/Flash models on transient `503`/timeout errors, and one-click retry on failure.
- **Workspace dashboard & shareable links**: 3-column dashboard with live search (`⌘K`), folder filters, metrics, and a client-side AI Insights panel; anonymous `httpOnly` owner cookie scopes meetings, and `Share` generates a 32-byte random `noindex` read-only `/share/[token]` link.

## Architecture

Meetrix AI is a full-stack Next.js (App Router) application with zero custom WebSocket server: the browser captures and mixes audio locally, streams PCM frames straight to Deepgram over WebSocket, persists finalized transcript segments to Neon Postgres via Next.js Route Handlers, and runs structured note extraction server-side via Gemini.

```mermaid
flowchart LR
  subgraph Browser["Browser (Chrome / Edge)"]
    A["Mic (getUserMedia)<br/>+ Optional Tab Audio (getDisplayMedia)"]
    M["Web Audio Mixer + AudioWorklet<br/>(16 kHz Mono linear16 PCM, ~100 ms)"]
    UI["Live Transcript UI<br/>(Interim + Final Speaker Segments)"]
    A --> M
  end

  subgraph NextJS["Next.js App Router (Server & Proxy)"]
    PX["proxy.ts<br/>(meetrix_owner_id httpOnly cookie)"]
    STT["POST /api/stt-token<br/>(Grant JWT or Free-Tier Fallback)"]
    API["/api/meetings & /api/meetings/[id]<br/>(CRUD + Share Token)"]
    AN["POST /api/meetings/[id]/analyze<br/>(Zod-validated Extraction)"]
  end

  DG["Deepgram Streaming API<br/>(wss://api.deepgram.com/v1/listen)"]
  GM["Google Gemini API<br/>(gemini-3.5-flash-lite + Fallback)"]
  DB[("Neon Postgres<br/>(meetings & segments)")]
  SH["/share/[token]<br/>(Read-Only, noindex)"]

  M -->|"Token auth (POST /api/stt-token)"| STT
  M -->|"Raw PCM WebSocket"| DG
  DG -->|"Interim & Final Words + Speaker ID"| UI
  UI -->|"On Stop: Final Segments"| API
  API --> DB
  UI -->|"Trigger / Retry Analysis"| AN
  AN --> DB
  AN --> GM
  GM -->|"Structured JSON (title, summary, decisions, actions)"| AN
  DB --> SH
```

### Core Data Flows

1. **Anonymous Ownership & Request Scoping (`src/proxy.ts`, `src/lib/owner.ts`)**
   - Every request passes through `src/proxy.ts`, which ensures a 64-character hex `meetrix_owner_id` `httpOnly` cookie exists.
   - All private API routes (`/api/meetings`, `/api/meetings/[id]`, `/analyze`, `/share`) verify `meetrix_owner_id` so users only access their own meetings without requiring account sign-in.

2. **Live Audio Pipeline & Transcription (`src/hooks/useMeetingRecorder.ts`, `src/lib/transcript.ts`, `src/app/api/stt-token/route.ts`)**
   - Clicking **Start recording** captures microphone audio (and optionally tab audio via `getDisplayMedia`), mixes them in a Web Audio `AudioContext`, and converts Float32 samples into 100 ms `Int16` (`linear16`) PCM chunks inside an `AudioWorkletProcessor` (falling back to `ScriptProcessorNode` if needed).
   - In parallel, the client calls `POST /api/stt-token` (rate-limited to 20 requests/min per owner/IP). Keys with Member/Admin permissions mint a 60s JWT via Deepgram's `/v1/auth/grant`; free-tier / `usage:write` keys receiving `403` automatically fall back to `direct_key` auth (cached server-side for 5 minutes).
   - Incoming Deepgram `Results` messages are grouped by speaker index (`Speaker 1`, `Speaker 2`, ...) and timestamp offset in `groupWordsIntoSegments` and `appendFinalSegments`. Interim hypotheses render immediately; finalized segments accumulate for persistence.
   - On **Stop**, any buffered worklet samples are flushed and `{ type: "Finalize" }` + `{ type: "CloseStream" }` are sent before saving.

3. **Persistence & Structured AI Analysis (`src/app/api/meetings/**`, `src/lib/gemini.ts`, `src/lib/schemas.ts`)**
   - `POST /api/meetings` validates the payload with `createMeetingSchema` (Zod), inserts the `meetings` row (`status: "processing"`), and batch-inserts `segments` in 250-row chunks (rolling back the meeting row if segment insertion fails).
   - `POST /api/meetings/[id]/analyze` (rate-limited to 10 requests/min) loads the meeting and segments in parallel and calls `analyzeMeetingTranscript` using `@google/genai` with `ThinkingLevel.MINIMAL`, `responseJsonSchema`, and a 12s per-attempt timeout.
   - If the primary model (`GEMINI_MODEL`, defaulting to `gemini-3.5-flash-lite`) hits a transient error (`503`, `429`, `404`, or timeout), it automatically falls back through `gemini-3.1-flash-lite` and `gemini-3-flash-preview`. On persistent failure, the meeting status is set to `"error"` so the user can retry without losing the saved transcript.

4. **Read-Only Sharing (`src/app/api/meetings/[id]/share/route.ts`, `src/app/share/[token]/page.tsx`)**
   - `POST /api/meetings/[id]/share` atomically assigns a 32-byte random hex `share_token` using `COALESCE(share_token, candidate)` if one does not already exist.
   - `/share/[token]` is a dynamic Server Component wrapped in `<Suspense>` with `robots: { index: false, follow: false }` that renders `MeetingDetailView` in read-only mode without requiring the owner cookie.

## Project Structure

```text
.
├── .env.example                          # Template for required environment variables
├── .gitignore                            # Excludes node_modules, .next, and .env* (except .env.example)
├── drizzle.config.ts                     # Drizzle Kit config (loads .env.local/.env automatically)
├── next.config.ts                        # Next.js 16 config (cacheComponents, partialPrefetching, reactCompiler, turbopack.root)
├── package.json                          # Scripts and dependencies
├── src/
│   ├── proxy.ts                          # Request proxy enforcing anonymous meetrix_owner_id cookie
│   ├── app/
│   │   ├── layout.tsx                    # Root dark layout, Inter & Geist Mono fonts, metadata
│   │   ├── globals.css                   # Tailwind CSS v4 theme tokens and dashboard ambient background styles
│   │   ├── error.tsx                     # Global client error boundary
│   │   ├── page.tsx                      # Dashboard route (/)
│   │   ├── meetings/
│   │   │   ├── new/
│   │   │   │   ├── page.tsx              # Live recording & transcription page (/meetings/new)
│   │   │   │   └── loading.tsx           # Route loading skeleton for /meetings/new
│   │   │   └── [id]/
│   │   │       └── page.tsx              # Meeting detail page (/meetings/[id])
│   │   ├── share/
│   │   │   └── [token]/
│   │   │       ├── page.tsx              # Public read-only shared notes page (/share/[token], noindex)
│   │   │       └── not-found.tsx         # 404 view for invalid/unknown share tokens
│   │   └── api/
│   │       ├── stt-token/route.ts        # POST: Deepgram temporary JWT grant + free-tier fallback
│   │       └── meetings/
│   │           ├── route.ts              # GET: list owner meetings; POST: create meeting + segments
│   │           └── [id]/
│   │               ├── route.ts          # GET: fetch single owner-scoped meeting + segments
│   │               ├── analyze/route.ts  # POST: run/retry Gemini structured note extraction
│   │               └── share/route.ts    # POST: idempotently generate 32-byte share token
│   ├── components/
│   │   ├── AppHeader.tsx                 # Shared header for recorder, detail, and shared pages
│   │   ├── MeetingDashboard.tsx          # 3-column dashboard (sidebar, stats, search, cards, AI Insights panel)
│   │   ├── MeetingRecorder.tsx           # Recording UI, live/interim transcript feed, save & analyze flow
│   │   ├── MeetingDetailClient.tsx       # Client loader/retry wrapper for /meetings/[id]
│   │   ├── MeetingDetailView.tsx         # Tabbed notes view (Summary, Decisions, Actions, Transcript) & Share controls
│   │   └── ui/                           # Reusable shadcn/ui primitives (alert, badge, button, card, tabs)
│   ├── db/
│   │   ├── index.ts                      # Cached Neon HTTP + Drizzle client factory (getDb)
│   │   └── schema.ts                     # Postgres tables (meetings, segments) & TypeScript types
│   ├── hooks/
│   │   └── useMeetingRecorder.ts         # Web Audio PCM worklet capture, Deepgram WebSocket & reconnect logic
│   └── lib/
│       ├── format.ts                     # Timestamp, duration, and speaker badge formatting helpers
│       ├── gemini.ts                     # @google/genai client, prompt, JSON schema, and model fallback chain
│       ├── owner.ts                      # Owner cookie generation, validation, and cookie attachment helpers
│       ├── rate-limit.ts                 # Sliding-window in-memory rate limiter for API routes
│       ├── schemas.ts                    # Zod validation schemas for API payloads and Gemini output
│       ├── transcript.ts                 # Speaker diarization word grouping and segment merging helpers
│       └── utils.ts                      # Tailwind class-merging utilities
└── drizzle/                              # Drizzle schema/migration output directory (when generated)
```

### Database Schema (`src/db/schema.ts`)

- **`meetings`**: `id` (UUID PK), `owner_id` (indexed `text`), `title`, `created_at` (`timestamptz`), `duration_s` (`integer`), `status` (`"processing" | "ready" | "error"`), `summary`, `decisions` (`jsonb string[]`), `actions` (`jsonb { task, owner, deadline }[]`), `share_token` (unique nullable `text`).
- **`segments`**: `id` (UUID PK), `meeting_id` (indexed UUID FK referencing `meetings.id` with `ON DELETE CASCADE`), `speaker`, `start_ms`, `end_ms`, `text`.

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack, React Compiler, Cache Components), React 19, TypeScript (strict)
- **Styling**: Tailwind CSS v4, shadcn/ui, Lucide icons
- **Speech-to-Text**: Deepgram Streaming WebSocket (`nova-3`, `diarize_model=latest`, `linear16` PCM)
- **AI Analysis**: Google Gemini Flash (`@google/genai`, `gemini-3.5-flash-lite`) + Zod
- **Database**: Neon Postgres (`@neondatabase/serverless`) + Drizzle ORM

## Prerequisites

- Node.js 20+
- Desktop Chrome or Edge (for `getDisplayMedia` tab audio sharing)
- A [Deepgram API key](https://console.deepgram.com/) (keys with **Member** or **Administrator** role mint short-lived tokens via `/v1/auth/grant`; free-tier / `usage:write` keys automatically fall back to direct streaming auth)
- A [Google Gemini API key](https://aistudio.google.com/apikey)
- A [Neon Postgres](https://neon.tech/) database URL

> **Privacy note**: On the Gemini API free tier, submitted text may be used to improve Google's products. Do not record sensitive or confidential meetings when using a free-tier key. Always inform meeting participants before recording.

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` from `.env.example` and fill in your keys:

   ```bash
   cp .env.example .env.local
   ```

   ```env
   DEEPGRAM_API_KEY=your_deepgram_api_key
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   DATABASE_URL=postgresql://user:password@ep-example.us-east-1.aws.neon.tech/neondb?sslmode=require
   ```

3. Push the Drizzle schema to Neon Postgres:

   ```bash
   npm run db:push
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in desktop Chrome or Edge.

## Scripts

- `npm run dev` — Start local Next.js dev server (includes live transcript lag readout in the recorder header)
- `npm run lint` — Run ESLint
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run build` — Build production bundle
- `npm run db:push` — Push Drizzle schema to `DATABASE_URL`

## Deploy to Vercel

1. Push this repository to GitHub (or deploy directly with `npx vercel`).
2. Add the environment variables from `.env.example` (`DEEPGRAM_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `DATABASE_URL`) in your Vercel project settings.
3. Run `npm run db:push` against your production Neon database.
4. Deploy. Because the browser connects directly to Deepgram over WebSockets using tokens from `POST /api/stt-token`, no custom WebSocket server is required.

## Known Limitations

- Speaker labels (`Speaker 1`, `Speaker 2`, ...) are estimated automatically and may misattribute overlapping speech.
- Audio is streamed live and never stored on the server.
- Tab audio sharing requires desktop Chrome or Edge with **Share tab audio** checked in the browser picker.
