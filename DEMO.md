# Meetrix AI — 3-Minute Demo Script

**Total time:** 3:00  
**Browser:** Desktop Chrome or Edge  
**Before going on stage:**
- Open `/` in your main browser window so the dashboard loads cleanly.
- Optionally open a second browser tab with an audio/video call or a recorded clip (or have a co-presenter speak alongside you) if demonstrating **Mic + Tab audio**.
- Have a private/incognito window ready to verify the read-only `/share/[token]` link.

---

## 0:00 – 0:30 | Hook & Problem
- **Say:** "In online and in-room meetings, teams constantly lose decisions and follow-ups inside messy manual notes. Meetrix AI captures live audio, labels speakers in real time, and turns the transcript into a verified summary, decisions, and action items the moment you hit Stop."
- **Action:** Show the dashboard (`/`), then click **New meeting** (`/meetings/new`).

## 0:30 – 1:45 | Live Capture (Two-Speaker Sample Conversation)
- **Action:** Enter an optional title (or leave blank to show auto-titling), choose **Mic only** (for two in-room voices) or **Mic + Tab audio** (if the second speaker is in another browser tab with **Share tab audio** checked), and click **Start recording**.
- **Point out while recording:** The red **Live** badge (active only while the WebSocket is open and sending 250 ms audio chunks), the live timer, interim text updating in real time, and finalized speaker-labeled segments (`Speaker 1`, `Speaker 2`) with `mm:ss` timestamps.

### Sample Two-Speaker Conversation (Read aloud ~60 seconds)

> **Speaker 1 (Alex):** "Alright, let's lock down the launch plan for Meetrix v1 before tomorrow's demo. Are we shipping with anonymous owner cookies or full user accounts?"
>
> **Speaker 2 (Priya):** "Adding OAuth right now would risk our database migration. Let's ship v1 with anonymous owner cookies and read-only share links, and defer login to v2."
>
> **Speaker 1 (Alex):** "Agreed — **we've decided to ship v1 with anonymous owner cookies and defer user login to v2.** Now for follow-ups: **Priya, can you verify the Neon Postgres schema push by 6 PM today?**"
>
> **Speaker 2 (Priya):** "Yes, I will run the Drizzle schema push and verify the share route by 6 PM today. **Alex, please test the tab-audio capture in Edge and update the demo checklist — no strict deadline, just before tomorrow morning.**"
>
> **Speaker 1 (Alex):** "Got it, I'll test Edge tab audio and update the checklist."

*(Expected extraction: 1 decision — ship v1 with anonymous owner cookies and defer login to v2; 2 action items — (1) Priya: verify Neon Postgres / Drizzle schema push by 6 PM today; (2) Alex: test tab-audio capture in Edge and update the demo checklist, deadline: Not specified).*

## 1:45 – 2:30 | Stop, Flush & Structured AI Notes
- **Action:** Click **Stop**.
- **Point out:** Meetrix flushes the final audio (`Finalize`), saves only finalized segments to Neon Postgres, and runs a single structured-JSON Gemini Flash call validated by Zod.
- **Action:** When redirected to `/meetings/[id]`, walk through the four tabs:
  1. **Summary** — concise overview + auto-generated title.
  2. **Decisions** — shows the single decision present in the transcript (nothing fabricated).
  3. **Actions** — shows both action items with Owner and Deadline (showing `"Not specified"` where omitted).
  4. **Transcript** — full chronological speaker-labeled transcript with `mm:ss` timestamps.

## 2:30 – 3:00 | Read-Only Share Link & Close
- **Action:** Click **Share**, copy the generated link, and open it in an **Incognito / Private window**.
- **Point out:** The shared `/share/[token]` page opens without any login or owner cookie, is strictly read-only, and carries `noindex` metadata.
- **Close:** "Every meeting, every insight, one platform — zero audio stored on the server, real-time diarization, and instant structured notes."
