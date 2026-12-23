import "server-only";
import { cookies } from "next/headers";
import { isValidSession, SESSION_COOKIE } from "./auth";
import { AppError } from "./errors";

/** Tolak permintaan tulis dari situs lain (CSRF) dan sesi yang tidak sah. */
export async function guardWrite(request: Request): Promise<Response | null> {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || new URL(origin).host !== host) return Response.json({ error: "Permintaan ditolak." }, { status: 403 });
  if (!isValidSession((await cookies()).get(SESSION_COOKIE)?.value)) return Response.json({ error: "Silakan masuk kembali." }, { status: 401 });
  return null;
}
export function errorResponse(e: unknown): Response {
  if (e instanceof AppError) return Response.json({ error: e.message }, { status: 400 });
  console.error(e);
  return Response.json({ error: "Terjadi kesalahan di server. Coba lagi." }, { status: 500 });
}
