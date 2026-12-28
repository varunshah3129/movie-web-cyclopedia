import { deleteSession } from "@movie/core";
import { NextResponse } from "next/server";
import { readTmdbSessionId, TMDB_SESSION_COOKIE, tmdbSessionCookieOptions } from "@/lib/tmdb-session";

export async function POST() {
  try {
    const sessionId = await readTmdbSessionId();
    if (sessionId) {
      try {
        await deleteSession(sessionId);
      } catch {
        // Cookie is still cleared even if TMDB revoke fails.
      }
    }
    const response = NextResponse.json({ ok: true });
    response.cookies.set(TMDB_SESSION_COOKIE, "", { ...tmdbSessionCookieOptions(), maxAge: 0 });
    return response;
  } catch {
    const response = NextResponse.json({ error: "Request failed" }, { status: 500 });
    response.cookies.set(TMDB_SESSION_COOKIE, "", { ...tmdbSessionCookieOptions(), maxAge: 0 });
    return response;
  }
}
