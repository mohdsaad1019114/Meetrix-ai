export interface DeepgramWord {
  word: string;
  punctuated_word?: string;
  start: number;
  end: number;
  confidence?: number;
  speaker?: number;
}

export interface DeepgramResultsMessage {
  type: "Results";
  start?: number;
  duration?: number;
  is_final?: boolean;
  speech_final?: boolean;
  from_finalize?: boolean;
  channel?: {
    alternatives?: Array<{
      transcript?: string;
      confidence?: number;
      words?: DeepgramWord[];
    }>;
  };
}

export interface TranscriptSegment {
  id: string;
  speaker: string;
  start_ms: number;
  end_ms: number;
  text: string;
}

const MERGE_GAP_MS = 1500;
const MAX_SEGMENT_CHARS = 500;

export function speakerNameFromIndex(speakerIndex: number | undefined): string {
  const index =
    typeof speakerIndex === "number" && Number.isFinite(speakerIndex) && speakerIndex >= 0
      ? Math.floor(speakerIndex)
      : 0;
  return `Speaker ${index + 1}`;
}

export function groupWordsIntoSegments(
  words: DeepgramWord[],
  offsetMs: number,
  fallbackTranscript = "",
  fallbackStartSec = 0,
  fallbackDurationSec = 0,
): TranscriptSegment[] {
  if (!words.length) {
    const trimmed = fallbackTranscript.trim();
    if (!trimmed) return [];
    const startMs = Math.max(0, Math.round(offsetMs + fallbackStartSec * 1000));
    const endMs = Math.max(
      startMs,
      Math.round(offsetMs + (fallbackStartSec + fallbackDurationSec) * 1000),
    );
    return [
      {
        id: `${startMs}-0-${Math.random().toString(36).slice(2, 7)}`,
        speaker: "Speaker 1",
        start_ms: startMs,
        end_ms: endMs,
        text: trimmed,
      },
    ];
  }

  const grouped: TranscriptSegment[] = [];
  let currentSpeaker = speakerNameFromIndex(words[0].speaker);
  let currentStartMs = Math.max(0, Math.round(offsetMs + words[0].start * 1000));
  let currentEndMs = Math.max(
    currentStartMs,
    Math.round(offsetMs + words[0].end * 1000),
  );
  let currentWords: string[] = [words[0].punctuated_word ?? words[0].word];

  for (let i = 1; i < words.length; i++) {
    const w = words[i];
    const speaker = speakerNameFromIndex(w.speaker);
    const startMs = Math.max(0, Math.round(offsetMs + w.start * 1000));
    const endMs = Math.max(startMs, Math.round(offsetMs + w.end * 1000));
    const token = w.punctuated_word ?? w.word;

    const currentLen = currentWords.join(" ").length;
    if (speaker === currentSpeaker && currentLen < MAX_SEGMENT_CHARS) {
      currentWords.push(token);
      currentEndMs = Math.max(currentEndMs, endMs);
    } else {
      const text = currentWords.join(" ").trim();
      if (text) {
        grouped.push({
          id: `${currentStartMs}-${grouped.length}-${Math.random().toString(36).slice(2, 7)}`,
          speaker: currentSpeaker,
          start_ms: currentStartMs,
          end_ms: currentEndMs,
          text,
        });
      }
      currentSpeaker = speaker;
      currentStartMs = startMs;
      currentEndMs = endMs;
      currentWords = [token];
    }
  }

  const tail = currentWords.join(" ").trim();
  if (tail) {
    grouped.push({
      id: `${currentStartMs}-${grouped.length}-${Math.random().toString(36).slice(2, 7)}`,
      speaker: currentSpeaker,
      start_ms: currentStartMs,
      end_ms: currentEndMs,
      text: tail,
    });
  }

  return grouped;
}

export function appendFinalSegments(
  existing: TranscriptSegment[],
  incoming: TranscriptSegment[],
): TranscriptSegment[] {
  if (!incoming.length) return existing;
  const next = [...existing];

  for (const seg of incoming) {
    const prev = next[next.length - 1];
    if (
      prev &&
      prev.speaker === seg.speaker &&
      seg.start_ms - prev.end_ms <= MERGE_GAP_MS &&
      prev.text.length + 1 + seg.text.length <= MAX_SEGMENT_CHARS
    ) {
      next[next.length - 1] = {
        ...prev,
        end_ms: Math.max(prev.end_ms, seg.end_ms),
        text: `${prev.text} ${seg.text}`,
      };
    } else {
      next.push(seg);
    }
  }

  return next;
}
