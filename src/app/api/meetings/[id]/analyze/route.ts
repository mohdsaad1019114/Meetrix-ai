import { and, asc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { meetings, segments } from "@/db/schema";
import { analyzeMeetingTranscript } from "@/lib/gemini";
import { isValidOwnerId, OWNER_COOKIE_NAME } from "@/lib/owner";
import { checkRateLimit } from "@/lib/rate-limit";

const uuidSchema = z.string().uuid();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid meeting ID." }, { status: 400 });
  }

  const ownerId = request.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (!isValidOwnerId(ownerId)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ip = forwardedFor?.split(",")[0]?.trim() || "unknown";
  const rate = checkRateLimit(`analyze:${ownerId}:${ip}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many analysis requests. Please wait a moment and retry." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const db = getDb();
  const [[meeting], meetingSegments] = await Promise.all([
    db
      .select()
      .from(meetings)
      .where(and(eq(meetings.id, id), eq(meetings.ownerId, ownerId)))
      .limit(1),
    db
      .select({
        speaker: segments.speaker,
        startMs: segments.startMs,
        endMs: segments.endMs,
        text: segments.text,
      })
      .from(segments)
      .where(eq(segments.meetingId, id))
      .orderBy(asc(segments.startMs)),
  ]);

  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
  }

  if (meetingSegments.length === 0) {
    await db
      .update(meetings)
      .set({ status: "error" })
      .where(eq(meetings.id, meeting.id));
    return NextResponse.json(
      { error: "Cannot analyze a meeting with no transcript segments." },
      { status: 400 },
    );
  }

  try {
    if (meeting.status !== "processing") {
      await db
        .update(meetings)
        .set({ status: "processing" })
        .where(eq(meetings.id, meeting.id));
    }

    const analysis = await analyzeMeetingTranscript(meetingSegments);
    const resolvedTitle =
      meeting.title && meeting.title !== "Untitled Meeting"
        ? meeting.title
        : analysis.title;

    const [updated] = await db
      .update(meetings)
      .set({
        title: resolvedTitle,
        summary: analysis.summary,
        decisions: analysis.decisions,
        actions: analysis.actions,
        status: "ready",
      })
      .where(eq(meetings.id, meeting.id))
      .returning({
        id: meetings.id,
        title: meetings.title,
        status: meetings.status,
        summary: meetings.summary,
        decisions: meetings.decisions,
        actions: meetings.actions,
      });

    return NextResponse.json({ meeting: updated });
  } catch (err) {
    await db
      .update(meetings)
      .set({ status: "error" })
      .where(eq(meetings.id, meeting.id))
      .catch(() => {});

    const message =
      err instanceof Error ? err.message : "Failed to analyze meeting notes.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
