# Meetrix AI

*Every Meeting. Every Insight. One Platform.*

Meetrix AI captures live microphone and browser tab audio, streams it directly from the browser to Deepgram for real-time speaker-diarized transcription, and extracts a structured summary, decisions, and action items with Gemini Flash.

## Features

- **Live audio capture**: Record from your microphone or mix microphone + browser tab audio (`getDisplayMedia` + Web Audio API) in desktop Chrome or Edge.
- **Real-time speaker diarization**: Streams 250 ms chunks to Deepgram (`nova-3`, `diarize_model=latest`) using short-lived JWTs minted on the server via `/v1/auth/grant`.
- **Resilient streaming**: Automatic WebSocket + MediaRecorder reconnect with continuous timestamps, plus audio flush (`Finalize`) on Stop.
- **Structured AI notes**: Single Gemini structured-JSON call validated with Zod (`title`, `summary`, `decisions`, `actions` with `task`, `owner`, `deadline`), with one-click retry on failure.
- **Private dashboard & shareable links**: Anonymous `httpOnly` owner cookie scopes your meetings; generate a 32-byte random `noindex` read-only `/share/[token]` link.

## Tech Stack

- **Framework**: Next.js (App Router), React, TypeScript (strict)
- **Styling**: Tailwind CSS, shadcn/ui, Lucide icons
- **Speech-to-Text**: Deepgram Streaming WebSocket (`nova-3`, `diarize_model=latest`)
- **AI Analysis**: Google Gemini Flash (`@google/genai`) + Zod
- **Database**: Neon Postgres + Drizzle ORM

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
   DEEPGRAM_API_KEY=your_deepgram_member_or_admin_key
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   DATABASE_URL=postgresql://user:password@ep-example.us-east-2.aws.neon.tech/neondb?sslmode=require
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
4. Deploy. Because the browser connects directly to Deepgram over WebSockets using short-lived tokens from `POST /api/stt-token`, no custom WebSocket server is required.

## Known Limitations

- Speaker labels (`Speaker 1`, `Speaker 2`, ...) are estimated automatically and may misattribute overlapping speech.
- Audio is streamed live and never stored on the server.
- Tab audio sharing requires desktop Chrome or Edge with **Share tab audio** checked in the browser picker.
