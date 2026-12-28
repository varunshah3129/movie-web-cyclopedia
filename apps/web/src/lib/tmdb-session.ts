import { cookies } from "next/headers";
import { getAccountDetails } from "@movie/core";

export const TMDB_SESSION_COOKIE = "tmdb_session";

const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export function tmdbSessionCookieOptions() {
  const secure = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  };
}

export async function readTmdbSessionId(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(TMDB_SESSION_COOKIE)?.value?.trim() ?? "";
  if (!value || !/^[a-z0-9]+$/i.test(value)) return null;
  return value;
}

export async function bindTmdbAccount(sessionId: string): Promise<{ accountId: string; username: string } | null> {
  const account = await getAccountDetails(sessionId);
  if (!account?.id) return null;
  return { accountId: String(account.id), username: account.username };
}

export const CANONICAL_LIVE_ORIGIN = "https://moviepedia-live.netlify.app";
export const LOCAL_DEV_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"] as const;

export function getCanonicalSiteOrigin(): string | null {
  const raw = process.env.SITE_URL ?? process.env.NEXTAUTH_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function isAllowedAuthOrigin(origin: string): boolean {
  const canonical = getCanonicalSiteOrigin();
  if (!canonical) return false;
  if (origin === CANONICAL_LIVE_ORIGIN) return true;
  if ((LOCAL_DEV_ORIGINS as readonly string[]).includes(origin)) return true;
  return false;
}

