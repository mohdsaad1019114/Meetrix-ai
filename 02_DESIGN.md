# Meetrix AI: Design

## Architecture
```mermaid
flowchart LR
  A[Mic + Tab audio] --> M[Web Audio mix] --> R[MediaRecorder 250 ms]
  R -->|WebSocket| D[Deepgram]
  D -->|words, speaker, time| UI[Live transcript]
  S[Next.js API] -->|short-lived token| UI
  UI -->|final segments on Stop| S
  S --> G[Gemini: one JSON call]
  S --> DB[(Neon Postgres)]
  DB --> SH[/share/token]
```

## Screens
| Route | Content |
|---|---|
| `/` | Dashboard: meeting list, New meeting |
| `/meetings/new` | Source choice, record/stop, timer, live transcript |
| `/meetings/[id]` | Tabs: Summary, Decisions, Actions, Transcript; Share |
| `/share/[token]` | Same notes, read-only |

## Visual system
- Dark theme: background `#0B0F19`, surface `#131A2A`, accent `#6366F1`, recording `#EF4444`.
- Inter font, 8 px spacing, 12 px radius, subtle transitions only.
- Every screen has loading, empty and error states.
- The "Live" badge shows only while the socket is open and audio is being sent.

## Data
| Table | Columns |
|---|---|
| meetings | id, owner_id, title, created_at, duration_s, status, summary, decisions (jsonb), actions (jsonb), share_token (unique, nullable) |
| segments | id, meeting_id, speaker, start_ms, end_ms, text |

## API
| Method and path | Purpose |
|---|---|
| POST `/api/stt-token` | Temporary Deepgram token |
| POST `/api/meetings` | Save segments |
| POST `/api/meetings/:id/analyze` | Generate notes; safe to retry |
| POST `/api/meetings/:id/share` | Create share token |
| GET `/api/meetings`, `/api/meetings/:id` | Read own meetings |

Analysis JSON: `{title, summary, decisions:[string], actions:[{task, owner|null, deadline|null}]}`

## Security
- API keys stay on the server.
- Random httpOnly cookie sets `owner_id`; check it on every private route.
- Share token: 32 random bytes; page is `noindex`.
- Validate input with Zod. Treat transcript text as data, not instructions.
- Rate-limit token and analyze routes.
