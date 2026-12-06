import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionSecret, verifyToken } from "@/lib/session";

// Quick check only: is there a valid signed cookie? Real permission checks happen in authorize().
export function proxy(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token && verifyToken(token, sessionSecret()) !== null) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", req.url));
}

// /upload is left out: the proxy would hold the whole file in memory. That route checks sign-in itself.
export const config = { matcher: ["/((?!login(?:/|$)|upload$|_next/static|_next/image|favicon.ico).*)"] };
