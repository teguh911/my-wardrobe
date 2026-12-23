import { NextResponse, type NextRequest } from "next/server";
import { isValidSession, SESSION_COOKIE } from "@/server/auth";

/** Hanya berpengaruh bila APP_PASSWORD diisi. */
export function proxy(request: NextRequest) {
  if (isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Silakan masuk kembali." }, { status: 401 });
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // /api/import memeriksa sesi sendiri: proxy membatasi body 10 MB, padahal backup foto bisa lebih besar.
  matcher: ["/((?!_next/static|_next/image|login|api/import|icon.svg|manifest.webmanifest|sw.js).*)"],
};
