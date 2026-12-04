import { NextResponse, type NextRequest } from "next/server";
import {
  attachOwnerCookie,
  generateOwnerId,
  isValidOwnerId,
  OWNER_COOKIE_NAME,
} from "@/lib/owner";
import { checkRateLimit } from "@/lib/rate-limit";

interface DeepgramGrantResponse {
  access_token?: string;
  expires_in?: number;
  err_code?: string;
  err_msg?: string;
  message?: string;
}

const DIRECT_KEY_CACHE_MS = 5 * 60_000;
let directKeyCache: { apiKey: string; expiresAt: number } | null = null;

export async function POST(request: NextRequest) {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Speech-to-text service is not configured on the server." },
      { status: 500 },
    );
  }

  const cookieVal = request.cookies.get(OWNER_COOKIE_NAME)?.value;
  const hasValidOwner = isValidOwnerId(cookieVal);
  const ownerId = hasValidOwner ? cookieVal : generateOwnerId();

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ip = forwardedFor?.split(",")[0]?.trim() || "unknown";
  const rate = checkRateLimit(`stt-token:${ownerId}:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many transcription token requests. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  if (
    directKeyCache &&
    directKeyCache.apiKey === apiKey &&
    Date.now() < directKeyCache.expiresAt
  ) {
    const res = NextResponse.json({
      access_token: apiKey,
      expires_in: 3600,
      auth_mode: "direct_key",
    });
    if (!hasValidOwner) {
      attachOwnerCookie(res, ownerId);
    }
    return res;
  }

  try {
    const dgRes = await fetch("https://api.deepgram.com/v1/auth/grant", {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl_seconds: 60 }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });

    const data = (await dgRes.json().catch(() => ({}))) as DeepgramGrantResponse;

    if (dgRes.status === 403) {
      // Free-tier / default Deepgram keys with only `usage:write` scope cannot call
      // /v1/auth/grant (which requires Member/Admin), so fall back to direct key auth.
      directKeyCache = {
        apiKey,
        expiresAt: Date.now() + DIRECT_KEY_CACHE_MS,
      };
      const res = NextResponse.json({
        access_token: apiKey,
        expires_in: 3600,
        auth_mode: "direct_key",
      });

      if (!hasValidOwner) {
        attachOwnerCookie(res, ownerId);
      }
      return res;
    }

    if (!dgRes.ok || !data.access_token) {
      const detail =
        data.err_msg ||
        data.message ||
        `Deepgram token grant failed (${dgRes.status})`;
      const status = dgRes.status === 401 ? 502 : 500;
      return NextResponse.json(
        {
          error:
            dgRes.status === 401
              ? "Deepgram API key is invalid or unauthorized."
              : detail,
        },
        { status },
      );
    }

    const res = NextResponse.json({
      access_token: data.access_token,
      expires_in: data.expires_in ?? 60,
      auth_mode: "grant",
    });

    if (!hasValidOwner) {
      attachOwnerCookie(res, ownerId);
    }
    return res;
  } catch {
    return NextResponse.json(
      { error: "Failed to reach Deepgram authentication service." },
      { status: 502 },
    );
  }
}
