You are building Meetrix AI, a hackathon app that must be demoed tomorrow morning.
Read 01_PRD.md, 02_DESIGN.md and 03_TECH_STACK.md in this workspace. They are the source of truth.

Rules
- Inspect the workspace first and reuse what exists.
- Real functionality only. No mock transcripts or fake AI output.
- Check current official docs for Deepgram and Gemini before coding against them.
- Keys go in .env.local (I add them). Provide .env.example. Never expose keys to the client.
- Minimal dependencies, strict TypeScript, short progress notes.
- Do not stop for approval between milestones. Stop only for missing keys or a change to the PRD.

Milestones (run and check each, then commit)
1. Scaffold Next.js, Tailwind, shadcn/ui, Drizzle schema.
2. Mic capture + temporary token + Deepgram socket + live transcript with speakers and timestamps.
3. Tab audio via getDisplayMedia (request video, require an audio track, ignore video), mixed with mic through Web Audio. Handle "Share tab audio" left unchecked, and the user ending sharing.
4. Save segments; one Gemini structured-JSON call; validate with Zod; retry button.
5. Meeting list, detail page, read-only share link.
6. UI polish, error states, README, deploy to Vercel.

Audio notes
- Send final results only to storage; show interim results in the UI.
- Group words by speaker into segments.
- On Stop, flush the last audio and wait for final results before saving.
- Reconnect with a new socket and recorder if the connection drops; keep timestamps continuous.

Finish
- Run lint, type check and build.
- Add a small latency readout (dev mode) and report the measured value.
- Report F1-F9 as Pass, Fail or Not tested. Never mark Pass without running it.
- Write DEMO.md: a 3-minute script with a two-speaker sample conversation containing one decision and two action items.
