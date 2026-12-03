import { NextResponse, type NextRequest } from "next/server";
import {
  attachOwnerCookie,
  generateOwnerId,
  isValidOwnerId,
  OWNER_COOKIE_NAME,
} from "@/lib/owner";

export function proxy(request: NextRequest) {
  const existing = request.cookies.get(OWNER_COOKIE_NAME)?.value;
  if (isValidOwnerId(existing)) {
    return NextResponse.next();
  }

  const ownerId = generateOwnerId();
  const requestHeaders = new Headers(request.headers);
  const existingCookieHeader = request.headers.get("cookie");
  requestHeaders.set(
    "cookie",
    existingCookieHeader
      ? `${existingCookieHeader}; ${OWNER_COOKIE_NAME}=${ownerId}`
      : `${OWNER_COOKIE_NAME}=${ownerId}`,
  );

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  attachOwnerCookie(response, ownerId);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
