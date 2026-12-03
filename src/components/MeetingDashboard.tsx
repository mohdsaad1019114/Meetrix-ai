"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  ListChecks,
  Mic,
  Plus,
  RotateCcw,
  Share2,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { MeetingActionItem, MeetingStatus } from "@/db/schema";
import { formatDurationSeconds } from "@/lib/format";

interface MeetingListItem {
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

export function MeetingDashboard() {
  const [meetingsList, setMeetingsList] = useState<MeetingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMeetings = useCallback(async () => {
    const res = await fetch("/api/meetings", { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as {
      meetings?: MeetingListItem[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || "Failed to load meetings.");
    }
    return data.meetings ?? [];
  }, []);

  const loadMeetings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchMeetings();
      setMeetingsList(items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load meetings.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchMeetings]);

  useEffect(() => {
    let active = true;
    fetchMeetings()
      .then((items) => {
        if (!active) return;
        setMeetingsList(items);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load meetings.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchMeetings]);

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} className="border-border bg-card">
            <CardContent className="flex flex-col gap-3 pt-6">
              <div className="h-5 w-2/3 animate-pulse rounded-md bg-muted" />
              <div className="h-4 w-full animate-pulse rounded-md bg-muted/70" />
              <div className="h-4 w-1/2 animate-pulse rounded-md bg-muted/50" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Alert
        variant="destructive"
        className="rounded-xl border-recording/40 bg-recording/10"
      >
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Unable to load meetings</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={loadMeetings}
            className="gap-1.5 rounded-xl"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (meetingsList.length === 0) {
    return (
      <Card className="border-border bg-card">
        <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Mic className="h-6 w-6" />
          </div>
          <h2 className="text-base font-medium">No meetings recorded yet</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Start a new meeting to capture microphone or browser tab audio with
            real-time speaker diarization.
          </p>
          <Button asChild className="mt-2 gap-2 rounded-xl">
            <Link href="/meetings/new">
              <Plus className="h-4 w-4" />
              New meeting
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {meetingsList.map((m) => {
        const formattedDate = new Date(m.createdAt).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        });

        return (
          <Link key={m.id} href={`/meetings/${m.id}`} className="group block">
            <Card className="h-full border-border bg-card transition-colors group-hover:border-primary/50">
              <CardContent className="flex h-full flex-col justify-between gap-4 pt-6">
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="line-clamp-1 text-base font-semibold tracking-tight text-foreground group-hover:text-primary">
                      {m.title}
                    </h2>
                    {m.status === "ready" ? (
                      <Badge className="shrink-0 border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
                        Ready
                      </Badge>
                    ) : m.status === "processing" ? (
                      <Badge variant="secondary" className="shrink-0">
                        Processing
                      </Badge>
                    ) : (
                      <Badge className="shrink-0 border border-recording/40 bg-recording/15 text-red-300">
                        Needs retry
                      </Badge>
                    )}
                  </div>
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {m.summary ??
                      "Transcript saved. Open meeting to generate or view AI notes."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formattedDate}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDurationSeconds(m.durationS)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      {m.decisions.length}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ListChecks className="h-3.5 w-3.5 text-primary" />
                      {m.actions.length}
                    </span>
                    {m.shareToken ? (
                      <Share2
                        className="h-3.5 w-3.5 text-indigo-300"
                        aria-label="Shared"
                      />
                    ) : null}
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}
