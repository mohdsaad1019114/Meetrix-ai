# Meetrix AI: Tech Stack

| Layer | Choice | Why |
|---|---|---|
| App | Next.js, TypeScript | UI and API in one repo |
| UI | Tailwind, shadcn/ui | Fast, consistent |
| Audio | getUserMedia, getDisplayMedia, Web Audio, MediaRecorder | Native in Chrome/Edge |
| Speech-to-text | Deepgram streaming, `nova-3`, `diarize_model=latest` | Streaming speaker labels are documented |
| AI notes | Gemini Flash, id in `GEMINI_MODEL` | Free tier, JSON output |
| Database | Neon Postgres, Drizzle | Quick setup |
| Hosting | Vercel | Browser streams straight to Deepgram, so no WebSocket server |

## Environment
```
DEEPGRAM_API_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
DATABASE_URL=
```

## Verify during build
- Temporary-token endpoint and the key permission it needs.
- Model id is available on your free tier.
- Free-tier data may be used to improve Google's products: use no sensitive meetings.

## Sources
- https://developers.deepgram.com/docs/diarization
- https://developers.deepgram.com/reference/streaming
- https://ai.google.dev/pricing
