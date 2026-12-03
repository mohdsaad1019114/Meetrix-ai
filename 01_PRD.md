# Meetrix AI: PRD

*Every Meeting. Every Insight. One Platform.*
Escape Velocity 2.0 (Velloe Technologies), Vinxa Web track, solo.

## Problem and users
People in online or in-room meetings lose decisions and follow-ups in manual notes.

## Scope and acceptance criteria
| ID | Feature | Pass when |
|---|---|---|
| F1 | Mic recording | Start/stop works; denied permission shows an error |
| F2 | Tab audio | Shared tab and mic are both transcribed; missing tab audio shows a warning |
| F3 | Live transcript | Measured lag under 2 s |
| F4 | Speakers and time | Each segment has "Speaker N" and mm:ss |
| F5 | Summary | Generated once after Stop |
| F6 | Decisions | Only decisions present in the transcript |
| F7 | Action items | Task, owner, deadline; unknown = "Not specified" |
| F8 | Share link | Opens in a private window, read-only |
| F9 | Browsers | F1-F8 pass in desktop Chrome and Edge |

## User flow
Dashboard > New meeting > choose source > record > Stop > notes > Share

## Out of scope for the first build
Login, bookmarks, AI search, multilingual, Jira/Azure webhooks, audio storage.

## Decision log
| Decision | Choice | Status |
|---|---|---|
| Language | English | Default |
| Login | None; anonymous owner cookie | Default, deviates from required screens |
| Audio | Not stored | Default |
| Speaker names | Generic; user can rename later (optional) | Default |

## Limits to state honestly
- Speaker labels can be wrong, especially with overlapping voices.
- Tell participants they are being recorded.
