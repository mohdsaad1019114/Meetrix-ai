import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const OWNER_COOKIE_NAME = "meetrix_owner_id";
const OWNER_ID_REGEX = /^[a-f0-9]{64}$/;

export function generateOwnerId(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function isValidOwnerId(value: string | undefined): value is string {
  return typeof value === "string" && OWNER_ID_REGEX.test(value);
}

export async function getOwnerIdFromCookies(): Promise<string | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(OWNER_COOKIE_NAME)?.value;
  return isValidOwnerId(value) ? value : null;
}

export function attachOwnerCookie(res: NextResponse, ownerId: string): void {
  res.cookies.set(OWNER_COOKIE_NAME, ownerId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
