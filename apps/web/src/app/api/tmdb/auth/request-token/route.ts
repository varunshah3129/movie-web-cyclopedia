import { createRequestToken } from "@movie/core";
import { NextResponse } from "next/server";
import { getCanonicalSiteOrigin, isAllowedAuthOrigin } from "@/lib/tmdb-session";

export async function POST(request: Request) {
  try {
    const canonical = getCanonicalSiteOrigin();
    if (!canonical) {
      return NextResponse.json({ error: "Request failed" }, { status: 400 });
    }

    const originHeader = request.headers.get("origin");
    const requestOrigin = originHeader ? new URL(originHeader).origin : new URL(request.url).origin;
    if (!isAllowedAuthOrigin(requestOrigin)) {
      return NextResponse.json({ error: "Request failed" }, { status: 400 });
    }

    const redirectTo = `${requestOrigin}/api/tmdb/auth/callback`;
    const token = await createRequestToken();
    const authUrl = `https://www.themoviedb.org/authenticate/${token.request_token}?redirect_to=${encodeURIComponent(redirectTo)}`;
    return NextResponse.json({ authUrl });
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
