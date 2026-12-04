"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  ListChecks,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Share2,
  Sparkles,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { MeetingActionItem, MeetingStatus } from "@/db/schema";
import {
  formatDurationSeconds,
  formatTimestampMs,
  speakerBadgeClass,
} from "@/lib/format";

export interface MeetingDetailData {
  id: string;
  title: string;
  createdAt: string;
  durationS: number;
  status: MeetingStatus;
  summary: string | null;
  decisions: string[];
  actions: MeetingActionItem[];
  shareToken: string | null;
}

export interface MeetingSegmentData {
  id: string;
  speaker: string;
  startMs: number;
  endMs: number;
  text: string;
}

interface MeetingDetailViewProps {
  initialMeeting: MeetingDetailData;
  segments: MeetingSegmentData[];
  readOnly?: boolean;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      const copied = await Promise.race([
        navigator.clipboard.writeText(text).then(() => true),
        new Promise<boolean>((resolve) =>
          window.setTimeout(() => resolve(false), 1500),
        ),
      ]);
      if (copied) return true;
    } catch {
      // Fall back to execCommand below
    }
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function MeetingDetailView({
  initialMeeting,
  segments,
  readOnly = false,
}: MeetingDetailViewProps) {
  const [meeting, setMeeting] = useState<MeetingDetailData>(initialMeeting);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      setIsSharing(false);
      setIsAnalyzing(false);
      setCopied(false);
    };
  }, []);

  const uniqueSpeakers = new Set(segments.map((s) => s.speaker)).size;

  const shareUrl =
    meeting.shareToken && typeof window !== "undefined"
      ? `${window.location.origin}/share/${meeting.shareToken}`
      : meeting.shareToken
        ? `/share/${meeting.shareToken}`
        : null;

  const handleAnalyze = async () => {
    if (readOnly || isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);
    setMeeting((prev) => ({ ...prev, status: "processing" }));

    try {
      const res = await fetch(`/api/meetings/${meeting.id}/analyze`, {
        method: "POST",
      });
      const data = (await res.json().catch(() => ({}))) as {
        meeting?: Partial<MeetingDetailData>;
        error?: string;
      };
      if (!res.ok || !data.meeting) {
        throw new Error(data.error || "Failed to generate meeting notes.");
      }
      setMeeting((prev) => ({
        ...prev,
        title: data.meeting?.title ?? prev.title,
        status: data.meeting?.status ?? "ready",
        summary: data.meeting?.summary ?? null,
        decisions: data.meeting?.decisions ?? [],
        actions: data.meeting?.actions ?? [],
      }));
    } catch (err) {
      setMeeting((prev) => ({ ...prev, status: "error" }));
      setAnalyzeError(
        err instanceof Error ? err.message : "Failed to analyze transcript.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleShare = async () => {
    if (readOnly || isSharing) return;
    setIsSharing(true);
    setShareError(null);

    try {
      let token = meeting.shareToken;
      if (!token) {
        const res = await fetch(`/api/meetings/${meeting.id}/share`, {
          method: "POST",
          signal: AbortSignal.timeout(15_000),
        });
        const data = (await res.json().catch(() => ({}))) as {
          shareToken?: string;
          error?: string;
        };
        if (!res.ok || !data.shareToken) {
          throw new Error(data.error || "Failed to create share link.");
        }
        token = data.shareToken;
        setMeeting((prev) => ({ ...prev, shareToken: token ?? null }));
      }

      const fullUrl = `${window.location.origin}/share/${token}`;
      const didCopy = await copyToClipboard(fullUrl);
      if (didCopy) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      }
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : "Unable to share meeting.",
      );
    } finally {
      setIsSharing(false);
    }
  };

  const formattedDate = new Date(meeting.createdAt).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader
        showNewMeeting={!readOnly}
        readOnlyLabel={readOnly ? "Read-only shared notes" : undefined}
      />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        {!readOnly ? (
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to meetings
            </Link>
          </div>
        ) : null}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight">
                {meeting.title}
              </h1>
              {meeting.status === "ready" ? (
                <Badge className="border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
                  Notes ready
                </Badge>
              ) : meeting.status === "processing" ? (
                <Badge variant="secondary" className="gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Processing
                </Badge>
              ) : (
                <Badge className="border border-recording/40 bg-recording/15 text-red-300">
                  Analysis needed
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                {formattedDate}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Clock className="h-3.5 w-3.5" />
                {formatDurationSeconds(meeting.durationS)}
              </span>
              <span>
                {uniqueSpeakers}{" "}
                {uniqueSpeakers === 1 ? "speaker" : "speakers"} ·{" "}
                {segments.length} segments
              </span>
            </div>
          </div>

          {!readOnly ? (
            <div className="flex flex-wrap items-center gap-2">
              {(meeting.status === "error" ||
                meeting.status === "processing") && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isAnalyzing}
                  onClick={handleAnalyze}
                  className="gap-1.5 rounded-xl"
                >
                  {isAnalyzing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Retry analysis
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={handleShare}
                disabled={isSharing}
                className="gap-1.5 rounded-xl"
              >
                {isSharing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : copied ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" />
                )}
                {copied ? "Link copied" : "Share"}
              </Button>
            </div>
          ) : null}
        </div>

        {!readOnly && shareUrl ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-medium text-indigo-200">Share link:</span>
              <code className="truncate font-mono text-indigo-100">
                {shareUrl}
              </code>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleShare}
                className="h-7 gap-1 rounded-lg px-2.5 text-xs"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </Button>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-7 gap-1 rounded-lg px-2.5 text-xs"
              >
                <Link href={`/share/${meeting.shareToken}`} target="_blank">
                  Open
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </Button>
            </div>
          </div>
        ) : null}

        {shareError ? (
          <Alert
            variant="destructive"
            className="rounded-xl border-recording/40 bg-recording/10"
          >
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Share error</AlertTitle>
            <AlertDescription>{shareError}</AlertDescription>
          </Alert>
        ) : null}

        {!readOnly && (meeting.status === "error" || analyzeError) ? (
          <Alert
            variant="destructive"
            className="rounded-xl border-recording/40 bg-recording/10"
          >
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>AI note generation failed</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {analyzeError ||
                  "The transcript is saved, but AI notes could not be generated."}
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isAnalyzing}
                onClick={handleAnalyze}
                className="gap-1.5 rounded-xl"
              >
                {isAnalyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        <Tabs defaultValue="summary" className="w-full gap-4">
          <TabsList className="grid w-full grid-cols-4 rounded-xl bg-card p-1 sm:w-auto sm:inline-grid">
            <TabsTrigger value="summary" className="gap-1.5 rounded-lg">
              <Sparkles className="h-3.5 w-3.5" />
              Summary
            </TabsTrigger>
            <TabsTrigger value="decisions" className="gap-1.5 rounded-lg">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Decisions ({meeting.decisions.length})
            </TabsTrigger>
            <TabsTrigger value="actions" className="gap-1.5 rounded-lg">
              <ListChecks className="h-3.5 w-3.5" />
              Actions ({meeting.actions.length})
            </TabsTrigger>
            <TabsTrigger value="transcript" className="gap-1.5 rounded-lg">
              <MessageSquareText className="h-3.5 w-3.5" />
              Transcript
            </TabsTrigger>
          </TabsList>

          <TabsContent value="summary">
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <FileText className="h-4 w-4 text-primary" />
                  Executive summary
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isAnalyzing || meeting.status === "processing" ? (
                  <div className="flex items-center gap-2.5 py-6 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    Generating summary, decisions, and action items...
                  </div>
                ) : meeting.summary ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                    {meeting.summary}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No summary generated yet.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="decisions">
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  Decisions
                </CardTitle>
              </CardHeader>
              <CardContent>
                {meeting.decisions.length === 0 ? (
                  <p className="py-6 text-sm text-muted-foreground">
                    No explicit decisions were found in this transcript.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2.5">
                    {meeting.decisions.map((decision, idx) => (
                      <li
                        key={`${idx}-${decision.slice(0, 20)}`}
                        className="flex items-start gap-3 rounded-xl border border-border/60 bg-background/60 px-4 py-3 text-sm"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{decision}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="actions">
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-medium">
                  <ListChecks className="h-4 w-4 text-primary" />
                  Action items
                </CardTitle>
              </CardHeader>
              <CardContent>
                {meeting.actions.length === 0 ? (
                  <p className="py-6 text-sm text-muted-foreground">
                    No action items were found in this transcript.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {meeting.actions.map((item, idx) => (
                      <div
                        key={`${idx}-${item.task.slice(0, 20)}`}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-border/60 bg-background/60 px-4 py-3 sm:flex-row sm:items-center"
                      >
                        <p className="text-sm font-medium text-foreground">
                          {item.task}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <Badge variant="secondary" className="rounded-md">
                            Owner: {item.owner ?? "Not specified"}
                          </Badge>
                          <Badge variant="outline" className="rounded-md">
                            Deadline: {item.deadline ?? "Not specified"}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="transcript">
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-base font-medium">
                  <span className="flex items-center gap-2">
                    <MessageSquareText className="h-4 w-4 text-primary" />
                    Transcript
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {segments.length}{" "}
                    {segments.length === 1 ? "segment" : "segments"}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {segments.length === 0 ? (
                  <p className="py-6 text-sm text-muted-foreground">
                    No transcript segments recorded.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {segments.map((seg) => (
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
                            {formatTimestampMs(seg.startMs)}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed text-foreground">
                          {seg.text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
