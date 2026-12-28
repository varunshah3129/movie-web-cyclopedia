import { getAccountFavorites, getAccountLists, getAccountRated, getAccountWatchlist, getListDetails, type MediaType } from "@movie/core";
import { NextResponse } from "next/server";
import { bindTmdbAccount, readTmdbSessionId } from "@/lib/tmdb-session";

export async function GET(request: Request) {
  try {
    const sessionId = await readTmdbSessionId();
    if (!sessionId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const bound = await bindTmdbAccount(sessionId);
    if (!bound) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const url = new URL(request.url);
    const tab = url.searchParams.get("tab") ?? "watchlist";
    const mediaType = url.searchParams.get("mediaType") === "tv" ? "tv" : "movie";
    const listIdRaw = url.searchParams.get("listId");
    const listId = listIdRaw ? Number(listIdRaw) : null;

    if (tab === "lists") {
      let targetListId = listId && Number.isInteger(listId) && listId > 0 ? listId : null;
      if (!targetListId) {
        const lists = await getAccountLists(1, sessionId, bound.accountId);
        const matched = lists.results.find((item) => item.name.toLowerCase() === "moviepedia picks");
        targetListId = matched?.id ?? null;
      }
      if (!targetListId) {
        return NextResponse.json({ items: [], listId: null });
      }
      const details = await getListDetails(targetListId, sessionId);
      return NextResponse.json({ items: details.items ?? [], listId: targetListId });
    }

    const typedMedia = mediaType as MediaType;
    const response =
      tab === "favorites"
        ? await getAccountFavorites(typedMedia, 1, sessionId, bound.accountId)
        : tab === "rated"
          ? await getAccountRated(typedMedia, 1, sessionId, bound.accountId)
          : await getAccountWatchlist(typedMedia, 1, sessionId, bound.accountId);

    return NextResponse.json({ items: response.results });
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
