import { NextResponse } from "next/server";
import { completeTmdbLogin } from "@/lib/tmdb-login";

interface Body {
  requestToken?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Body;
    if (!body.requestToken) {
      return NextResponse.json({ error: "Request failed" }, { status: 400 });
    }
    return await completeTmdbLogin(body.requestToken);
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
