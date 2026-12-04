"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, RotateCcw } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import {
  MeetingDetailView,
  type MeetingDetailData,
  type MeetingSegmentData,
} from "@/components/MeetingDetailView";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function MeetingDetailSkeleton() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="h-8 w-1/3 animate-pulse rounded-lg bg-card" />
        <div className="h-10 w-80 animate-pulse rounded-xl bg-card" />
        <Card className="border-border bg-card">
          <CardContent className="flex flex-col gap-3 pt-6">
            <div className="h-4 w-full animate-pulse rounded bg-muted" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

export function MeetingDetailClient() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [meeting, setMeeting] = useState<MeetingDetailData | null>(null);
  const [segments, setSegments] = useState<MeetingSegmentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMeeting = useCallback(async (meetingId: string) => {
    const res = await fetch(`/api/meetings/${meetingId}`, {
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as {
      meeting?: MeetingDetailData;
      segments?: MeetingSegmentData[];
      error?: string;
    };
    if (!res.ok || !data.meeting) {
      throw new Error(data.error || "Meeting not found.");
    }
    return {
      meeting: data.meeting,
      segments: data.segments ?? [],
    };
  }, []);

  const loadMeeting = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMeeting(id);
      setMeeting(data.meeting);
      setSegments(data.segments);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load meeting details.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchMeeting, id]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    fetchMeeting(id)
      .then((data) => {
        if (!active) return;
        setMeeting(data.meeting);
        setSegments(data.segments);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load meeting details.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchMeeting, id]);

  if (loading) {
    return <MeetingDetailSkeleton />;
  }

  if (error || !meeting) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <AppHeader />
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to meetings
            </Link>
          </div>
          <Alert
            variant="destructive"
            className="rounded-xl border-recording/40 bg-recording/10"
          >
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Unable to open meeting</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{error || "Meeting could not be loaded."}</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={loadMeeting}
                className="gap-1.5 rounded-xl"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        </main>
      </div>
    );
  }

  return <MeetingDetailView key={meeting.id} initialMeeting={meeting} segments={segments} />;
}
