import { NextResponse } from "next/server";
import { bindTmdbAccount, readTmdbSessionId } from "@/lib/tmdb-session";

export async function GET() {
  try {
    const sessionId = await readTmdbSessionId();
    if (!sessionId) {
      return NextResponse.json({ connected: false, username: null, accountId: null });
    }
    const bound = await bindTmdbAccount(sessionId);
    if (!bound) {
      return NextResponse.json({ connected: false, username: null, accountId: null });
    }
    return NextResponse.json({
      connected: true,
      username: bound.username,
      accountId: Number(bound.accountId),
    });
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
