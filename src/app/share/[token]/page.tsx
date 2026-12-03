import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { asc, eq } from "drizzle-orm";
import { AppHeader } from "@/components/AppHeader";
import { MeetingDetailView } from "@/components/MeetingDetailView";
import { Card, CardContent } from "@/components/ui/card";
import { getDb } from "@/db";
import { meetings, segments } from "@/db/schema";

export const metadata: Metadata = {
  title: "Shared Meeting Notes — Meetrix AI",
  robots: {
    index: false,
    follow: false,
  },
};

const SHARE_TOKEN_REGEX = /^[a-f0-9]{64}$/;

async function SharedMeetingLoader({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  if (!SHARE_TOKEN_REGEX.test(token)) {
    notFound();
  }

  const db = getDb();
  const [meeting] = await db
    .select({
      id: meetings.id,
      title: meetings.title,
      createdAt: meetings.createdAt,
      durationS: meetings.durationS,
      status: meetings.status,
      summary: meetings.summary,
      decisions: meetings.decisions,
      actions: meetings.actions,
      shareToken: meetings.shareToken,
    })
    .from(meetings)
    .where(eq(meetings.shareToken, token))
    .limit(1);

  if (!meeting) {
    notFound();
  }

  const meetingSegments = await db
    .select({
      id: segments.id,
      speaker: segments.speaker,
      startMs: segments.startMs,
      endMs: segments.endMs,
      text: segments.text,
    })
    .from(segments)
    .where(eq(segments.meetingId, meeting.id))
    .orderBy(asc(segments.startMs));

  return (
    <MeetingDetailView
      initialMeeting={{
        ...meeting,
        createdAt: meeting.createdAt.toISOString(),
      }}
      segments={meetingSegments}
      readOnly
    />
  );
}

function SharedMeetingFallback() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader showNewMeeting={false} readOnlyLabel="Read-only shared notes" />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <div className="h-8 w-1/3 animate-pulse rounded-lg bg-card" />
        <Card className="border-border bg-card">
          <CardContent className="flex flex-col gap-3 pt-6">
            <div className="h-4 w-full animate-pulse rounded bg-muted" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

export default function SharedMeetingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<SharedMeetingFallback />}>
      <SharedMeetingLoader params={params} />
    </Suspense>
  );
}
