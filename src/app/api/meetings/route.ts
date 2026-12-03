import { desc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { meetings, segments } from "@/db/schema";
import {
  attachOwnerCookie,
  generateOwnerId,
  getOwnerIdFromCookies,
  isValidOwnerId,
  OWNER_COOKIE_NAME,
} from "@/lib/owner";
import { createMeetingSchema } from "@/lib/schemas";

export async function GET(request: NextRequest) {
  const cookieVal =
    request.cookies.get(OWNER_COOKIE_NAME)?.value ??
    (await getOwnerIdFromCookies()) ??
    undefined;

  if (!isValidOwnerId(cookieVal)) {
    const newOwnerId = generateOwnerId();
    const res = NextResponse.json({ meetings: [] });
    attachOwnerCookie(res, newOwnerId);
    return res;
  }

  try {
    const db = getDb();
    const rows = await db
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
      .where(eq(meetings.ownerId, cookieVal))
      .orderBy(desc(meetings.createdAt));

    return NextResponse.json({ meetings: rows });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load meetings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const cookieVal = request.cookies.get(OWNER_COOKIE_NAME)?.value;
  const hasValidOwner = isValidOwnerId(cookieVal);
  const ownerId = hasValidOwner ? cookieVal : generateOwnerId();

  let jsonBody: unknown;
  try {
    jsonBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createMeetingSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid meeting payload.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { title, duration_s, segments: segmentInputs } = parsed.data;
  const initialTitle = title?.trim() || "Untitled Meeting";

  try {
    const db = getDb();
    const [created] = await db
      .insert(meetings)
      .values({
        ownerId,
        title: initialTitle,
        durationS: duration_s,
        status: "processing",
      })
      .returning({
        id: meetings.id,
        title: meetings.title,
        status: meetings.status,
        createdAt: meetings.createdAt,
      });

    if (!created) {
      return NextResponse.json(
        { error: "Failed to create meeting record." },
        { status: 500 },
      );
    }

    try {
      const chunkSize = 250;
      for (let i = 0; i < segmentInputs.length; i += chunkSize) {
        const chunk = segmentInputs.slice(i, i + chunkSize).map((seg) => ({
          meetingId: created.id,
          speaker: seg.speaker,
          startMs: seg.start_ms,
          endMs: Math.max(seg.start_ms, seg.end_ms),
          text: seg.text,
        }));
        await db.insert(segments).values(chunk);
      }
    } catch (segErr) {
      await db.delete(meetings).where(eq(meetings.id, created.id));
      throw segErr;
    }

    const res = NextResponse.json(
      {
        id: created.id,
        title: created.title,
        status: created.status,
        createdAt: created.createdAt,
      },
      { status: 201 },
    );
    if (!hasValidOwner) {
      attachOwnerCookie(res, ownerId);
    }
    return res;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save meeting.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
