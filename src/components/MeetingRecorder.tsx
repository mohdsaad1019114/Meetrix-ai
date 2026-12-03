"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Loader2,
  Mic,
  Monitor,
  Radio,
  RotateCcw,
  Square,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useMeetingRecorder,
  type AudioSourceMode,
} from "@/hooks/useMeetingRecorder";
import { formatDurationSeconds, formatTimestampMs } from "@/lib/format";
import type { TranscriptSegment } from "@/lib/transcript";

const SPEAKER_BADGE_COLORS = [
  "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  "bg-amber-500/15 text-amber-300 border-amber-500/30",
  "bg-sky-500/15 text-sky-300 border-sky-500/30",
  "bg-rose-500/15 text-rose-300 border-rose-500/30",
];

function speakerBadgeClass(speaker: string): string {
  const match = /\d+/.exec(speaker);
  const idx = match ? Math.max(0, Number(match[0]) - 1) : 0;
  return SPEAKER_BADGE_COLORS[idx % SPEAKER_BADGE_COLORS.length];
}

interface PendingSave {
  meetingId: string | null;
  segments: TranscriptSegment[];
  durationS: number;
  title: string;
}

export function MeetingRecorder() {
  const router = useRouter();
  const [sourceMode, setSourceMode] = useState<AudioSourceMode>("mic");
  const [meetingTitle, setMeetingTitle] = useState("");
  const [savingPhase, setSavingPhase] = useState<
    "idle" | "saving" | "analyzing" | "error"
  >("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingSave, setPendingSave] = useState<PendingSave | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const {
    status,
    isLive,
    tabAudioActive,
    error,
    warning,
    elapsedS,
    finalSegments,
    interimSegments,
    latencyMs,
    start,
    stop,
  } = useMeetingRecorder();

  const isRecordingActive =
    status === "connecting" ||
    status === "recording" ||
    status === "reconnecting" ||
    status === "stopping";
  const isBusy =
    isRecordingActive ||
    savingPhase === "saving" ||
    savingPhase === "analyzing";

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [finalSegments.length, interimSegments.length]);

  const persistAndAnalyze = async (payload: PendingSave) => {
    setSaveError(null);
    let meetingId = payload.meetingId;

    try {
      if (!meetingId) {
        setSavingPhase("saving");
        const saveRes = await fetch("/api/meetings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: payload.title.trim() || undefined,
            duration_s: payload.durationS,
            segments: payload.segments.map((s) => ({
              speaker: s.speaker,
              start_ms: s.start_ms,
              end_ms: s.end_ms,
              text: s.text,
            })),
          }),
        });
        const saveBody = (await saveRes.json().catch(() => ({}))) as {
          id?: string;
          error?: string;
        };
        if (!saveRes.ok || !saveBody.id) {
          throw new Error(saveBody.error || "Failed to save transcript.");
        }
        meetingId = saveBody.id;
        setPendingSave({ ...payload, meetingId });
      }

      setSavingPhase("analyzing");
      const analyzeRes = await fetch(`/api/meetings/${meetingId}/analyze`, {
        method: "POST",
      });
      const analyzeBody = (await analyzeRes.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!analyzeRes.ok) {
        throw new Error(
          analyzeBody.error ||
            "Transcript saved, but AI note generation failed.",
        );
      }

      router.push(`/meetings/${meetingId}`);
    } catch (err) {
      setSavingPhase("error");
      setSaveError(
        err instanceof Error
          ? err.message
          : "Failed to save or analyze meeting.",
      );
    }
  };

  const handleToggleRecording = async () => {
    if (isRecordingActive) {
      const result = await stop();
      if (result.segments.length === 0) {
        setSavingPhase("error");
        setPendingSave(null);
        setSaveError(
          "No speech was captured before stopping, so no meeting was saved.",
        );
        return;
      }
      const nextPending: PendingSave = {
        meetingId: null,
        segments: result.segments,
        durationS: result.durationS,
        title: meetingTitle,
      };
      setPendingSave(nextPending);
      await persistAndAnalyze(nextPending);
    } else {
      setSavingPhase("idle");
      setSaveError(null);
      setPendingSave(null);
      await start(sourceMode);
    }
  };

  const handleRetrySaveOrAnalyze = async () => {
    if (!pendingSave) return;
    await persistAndAnalyze(pendingSave);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader showNewMeeting={false} />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              New meeting
            </h1>
            <p className="text-sm text-muted-foreground">
              Choose an audio source and start live speaker-labeled
              transcription.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {process.env.NODE_ENV === "development" && latencyMs !== null ? (
              <Badge
                variant="outline"
                className="font-mono text-xs text-muted-foreground"
              >
                Lag: {latencyMs} ms
              </Badge>
            ) : null}
            {tabAudioActive ? (
              <Badge
                variant="secondary"
                className="border border-primary/30 bg-primary/15 text-indigo-200"
              >
                Mic + Tab mixed
              </Badge>
            ) : null}
            {isLive ? (
              <Badge className="gap-1.5 border border-recording/40 bg-recording/15 text-red-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-recording" />
                Live
              </Badge>
            ) : status === "reconnecting" ? (
              <Badge variant="secondary" className="gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin" />
                Reconnecting
              </Badge>
            ) : null}
            <span className="rounded-xl border border-border bg-card px-3 py-1.5 font-mono text-sm tabular-nums">
              {formatDurationSeconds(elapsedS)}
            </span>
          </div>
        </div>

        <Card className="border-border bg-card">
          <CardContent className="flex flex-col gap-5 pt-6">
            <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="meeting-title"
                  className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
                >
                  Meeting title (optional — auto-generated on Stop)
                </label>
                <input
                  id="meeting-title"
                  type="text"
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  disabled={isBusy}
                  placeholder="e.g. Sprint 14 Planning"
                  className="h-10 rounded-xl border border-border bg-background px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={sourceMode === "mic" ? "default" : "secondary"}
                  size="sm"
                  disabled={isBusy}
                  onClick={() => setSourceMode("mic")}
                  className="gap-2 rounded-xl"
                >
                  <Mic className="h-4 w-4" />
                  Mic only
                </Button>
                <Button
                  type="button"
                  variant={sourceMode === "mic_and_tab" ? "default" : "secondary"}
                  size="sm"
                  disabled={isBusy}
                  onClick={() => setSourceMode("mic_and_tab")}
                  className="gap-2 rounded-xl"
                >
                  <Monitor className="h-4 w-4" />
                  Mic + Tab audio
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">
                {sourceMode === "mic_and_tab"
                  ? "Select a Chrome/Edge tab in the picker and ensure 'Share tab audio' is checked. Tell participants they are being recorded."
                  : "Tell participants they are being recorded. Audio is streamed live and never stored."}
              </p>

              <Button
                type="button"
                onClick={handleToggleRecording}
                disabled={
                  status === "connecting" ||
                  status === "stopping" ||
                  savingPhase === "saving" ||
                  savingPhase === "analyzing"
                }
                className={
                  isRecordingActive
                    ? "min-w-40 gap-2 rounded-xl bg-recording text-white hover:bg-recording/90"
                    : "min-w-40 gap-2 rounded-xl"
                }
              >
                {status === "connecting" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Connecting...
                  </>
                ) : status === "stopping" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Flushing audio...
                  </>
                ) : savingPhase === "saving" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving segments...
                  </>
                ) : savingPhase === "analyzing" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating notes...
                  </>
                ) : isRecordingActive ? (
                  <>
                    <Square className="h-4 w-4 fill-current" />
                    Stop
                  </>
                ) : (
                  <>
                    <Radio className="h-4 w-4" />
                    Start recording
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {error ? (
          <Alert
            variant="destructive"
            className="rounded-xl border-recording/40 bg-recording/10"
          >
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Audio or connection error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {saveError ? (
          <Alert
            variant="destructive"
            className="rounded-xl border-recording/40 bg-recording/10"
          >
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Processing error</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{saveError}</span>
              <div className="flex items-center gap-2">
                {pendingSave ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleRetrySaveOrAnalyze}
                    className="gap-1.5 rounded-xl"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                ) : null}
                {pendingSave?.meetingId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      router.push(`/meetings/${pendingSave.meetingId}`)
                    }
                    className="rounded-xl"
                  >
                    Open meeting
                  </Button>
                ) : null}
              </div>
            </AlertDescription>
          </Alert>
        ) : null}

        {warning ? (
          <Alert className="rounded-xl border-amber-500/40 bg-amber-500/10 text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-300" />
            <AlertTitle>Warning</AlertTitle>
            <AlertDescription>{warning}</AlertDescription>
          </Alert>
        ) : null}

        <Card className="flex flex-1 flex-col border-border bg-card">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="flex items-center justify-between text-base font-medium">
              <span>Live transcript</span>
              <span className="text-xs font-normal text-muted-foreground">
                {finalSegments.length} finalized{" "}
                {finalSegments.length === 1 ? "segment" : "segments"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto py-4 max-h-[55vh]">
            {finalSegments.length === 0 && interimSegments.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-muted-foreground">
                <Mic className="h-8 w-8 opacity-40" />
                <p className="text-sm">
                  {isRecordingActive
                    ? "Listening... start speaking to see live transcript."
                    : "Press Start recording to begin transcribing."}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {finalSegments.map((seg) => (
                  <div
                    key={seg.id}
                    className="flex flex-col gap-1.5 rounded-xl border border-border/60 bg-background/60 px-4 py-3"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-medium ${speakerBadgeClass(seg.speaker)}`}
                      >
                        {seg.speaker}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {formatTimestampMs(seg.start_ms)}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-foreground">
                      {seg.text}
                    </p>
                  </div>
                ))}

                {interimSegments.map((seg) => (
                  <div
                    key={`interim-${seg.id}`}
                    className="flex flex-col gap-1.5 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-3"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-medium ${speakerBadgeClass(seg.speaker)}`}
                      >
                        {seg.speaker}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {formatTimestampMs(seg.start_ms)}
                      </span>
                      <span className="text-[11px] italic text-primary">
                        listening...
                      </span>
                    </div>
                    <p className="text-sm italic leading-relaxed text-muted-foreground">
                      {seg.text}
                    </p>
                  </div>
                ))}
                <div ref={transcriptEndRef} />
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
