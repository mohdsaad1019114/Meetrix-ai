import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { meetings } from "@/db/schema";
import { isValidOwnerId, OWNER_COOKIE_NAME } from "@/lib/owner";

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

  try {
    const db = getDb();
    const [meeting] = await db
      .select({
        id: meetings.id,
        shareToken: meetings.shareToken,
      })
      .from(meetings)
      .where(and(eq(meetings.id, id), eq(meetings.ownerId, ownerId)))
      .limit(1);

    if (!meeting) {
      return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
    }

    if (meeting.shareToken) {
      return NextResponse.json({ shareToken: meeting.shareToken });
    }

    const token = randomBytes(32).toString("hex");
    const [updated] = await db
      .update(meetings)
      .set({ shareToken: token })
      .where(and(eq(meetings.id, id), eq(meetings.ownerId, ownerId)))
      .returning({ shareToken: meetings.shareToken });

    if (!updated?.shareToken) {
      return NextResponse.json(
        { error: "Failed to generate share token." },
        { status: 500 },
      );
    }

    return NextResponse.json({ shareToken: updated.shareToken });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to share meeting.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
