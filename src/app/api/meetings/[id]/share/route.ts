import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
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
    const candidateToken = randomBytes(32).toString("hex");
    const [updated] = await db
      .update(meetings)
      .set({
        shareToken: sql`COALESCE(${meetings.shareToken}, ${candidateToken})`,
      })
      .where(and(eq(meetings.id, id), eq(meetings.ownerId, ownerId)))
      .returning({ shareToken: meetings.shareToken });

    if (!updated?.shareToken) {
      return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
    }

    return NextResponse.json({ shareToken: updated.shareToken });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to share meeting.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
