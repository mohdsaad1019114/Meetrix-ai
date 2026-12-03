const SPEAKER_BADGE_COLORS = [
  "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  "bg-amber-500/15 text-amber-300 border-amber-500/30",
  "bg-sky-500/15 text-sky-300 border-sky-500/30",
  "bg-rose-500/15 text-rose-300 border-rose-500/30",
];

export function speakerBadgeClass(speaker: string): string {
  const match = /\d+/.exec(speaker);
  const idx = match ? Math.max(0, Number(match[0]) - 1) : 0;
  return SPEAKER_BADGE_COLORS[idx % SPEAKER_BADGE_COLORS.length];
}

export function formatTimestampMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, "0")}m`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatSpeakerLabel(rawSpeaker: string): string {
  const trimmed = rawSpeaker.trim();
  if (/^Speaker\s+\d+$/i.test(trimmed)) {
    return trimmed;
  }
  const num = Number(trimmed);
  if (Number.isInteger(num) && num >= 0) {
    return `Speaker ${num + 1}`;
  }
  return trimmed || "Speaker 1";
}
