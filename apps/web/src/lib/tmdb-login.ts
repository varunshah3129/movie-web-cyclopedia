import { createSession } from "@movie/core";
import { NextResponse } from "next/server";
import { bindTmdbAccount, TMDB_SESSION_COOKIE, tmdbSessionCookieOptions } from "@/lib/tmdb-session";

export async function completeTmdbLogin(requestToken: string): Promise<NextResponse> {
  try {
    if (!/^[a-f0-9]{32,}$/i.test(requestToken)) {
      return NextResponse.json({ error: "Request failed" }, { status: 400 });
    }
    const session = await createSession(requestToken);
    if (!session.success || !session.session_id) {
      return NextResponse.json({ error: "Request failed" }, { status: 400 });
    }
    const account = await bindTmdbAccount(session.session_id);
    if (!account) {
      return NextResponse.json({ error: "Request failed" }, { status: 400 });
    }
    const response = NextResponse.json({
      accountId: Number(account.accountId),
      username: account.username,
    });
    response.cookies.set(TMDB_SESSION_COOKIE, session.session_id, tmdbSessionCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
