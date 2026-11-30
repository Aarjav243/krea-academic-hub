import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionSecret, verifyToken } from "@/lib/session";

// Quick check only: is there a valid signed cookie? Real permission checks happen in authorize().
export function proxy(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token && verifyToken(token, sessionSecret()) !== null) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!login(?:/|$)|_next/static|_next/image|favicon.ico).*)"] };
