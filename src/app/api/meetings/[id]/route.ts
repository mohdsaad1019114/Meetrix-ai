import { and, asc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { meetings, segments } from "@/db/schema";
import { isValidOwnerId, OWNER_COOKIE_NAME } from "@/lib/owner";

const uuidSchema = z.string().uuid();

export async function GET(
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

  try {
    const db = getDb();
    const [meeting] = await db
      .select()
      .from(meetings)
      .where(and(eq(meetings.id, id), eq(meetings.ownerId, ownerId)))
      .limit(1);

    if (!meeting) {
      return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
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

    return NextResponse.json({
      meeting: {
        id: meeting.id,
        title: meeting.title,
        createdAt: meeting.createdAt,
        durationS: meeting.durationS,
        status: meeting.status,
        summary: meeting.summary,
        decisions: meeting.decisions,
        actions: meeting.actions,
        shareToken: meeting.shareToken,
      },
      segments: meetingSegments,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load meeting.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
