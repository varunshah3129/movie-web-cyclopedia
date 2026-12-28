import { NextResponse } from "next/server";
import { completeTmdbLogin } from "@/lib/tmdb-login";
import { getCanonicalSiteOrigin, isAllowedAuthOrigin } from "@/lib/tmdb-session";

function cleanRedirect(origin: string, path: string) {
  // Netlify forwards the incoming query string on HTTP redirects.
  const target = `${origin}${path}`;
  return new NextResponse(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="refresh" content="0;url=${target}"><title>Moviepedia</title><script>window.location.replace(${JSON.stringify(target)})</script></head><body><a href="${target}">Continue to Moviepedia</a></body></html>`,
    {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}

function resolveRequestOrigin(request: Request): string | null {
  try {
    const urlOrigin = new URL(request.url).origin;
    if (isAllowedAuthOrigin(urlOrigin)) return urlOrigin;
  } catch {
    // Fall through to forwarded host.
  }
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0]?.trim();
  const proto = (request.headers.get("x-forwarded-proto") ?? "https").split(",")[0]?.trim();
  if (!host) return null;
  const origin = `${proto}://${host}`;
  return isAllowedAuthOrigin(origin) ? origin : null;
}

export async function GET(request: Request) {
  const canonical = getCanonicalSiteOrigin();
  const requestOrigin = resolveRequestOrigin(request);
  const safeOrigin = requestOrigin ?? (canonical && isAllowedAuthOrigin(canonical) ? canonical : null);
  if (!canonical || !safeOrigin) {
    return NextResponse.json({ error: "Request failed" }, { status: 400 });
  }

  try {
    const url = new URL(request.url, `${safeOrigin}/`);
    const approved = url.searchParams.get("approved");
    const requestToken = url.searchParams.get("request_token") ?? "";
    if (approved !== "true" || !requestToken) {
      return cleanRedirect(safeOrigin, "/auth/sign-in");
    }

    const login = await completeTmdbLogin(requestToken);
    if (!login.ok) {
      return cleanRedirect(safeOrigin, "/auth/sign-in");
    }
    const redirect = cleanRedirect(safeOrigin, "/");
    for (const cookie of login.headers.getSetCookie()) {
      redirect.headers.append("Set-Cookie", cookie);
    }
    return redirect;
  } catch {
    return cleanRedirect(safeOrigin, "/auth/sign-in");
  }
}
