import {
  addItemToList,
  createAccountList,
  deleteRating,
  getAccountLists,
  getMediaAccountStates,
  rateMedia,
  setFavorite,
  setWatchlist,
  type MediaType,
  type TmdbStatusResponse,
} from "@movie/core";
import { NextResponse } from "next/server";
import { bindTmdbAccount, readTmdbSessionId } from "@/lib/tmdb-session";

type Action = "favorite" | "watchlist" | "rate" | "unrate" | "list";

interface Payload {
  action: Action;
  mediaType: MediaType;
  mediaId: number;
  value?: boolean | number;
  listId?: number;
  listName?: string;
}

export async function POST(request: Request) {
  try {
    const sessionId = await readTmdbSessionId();
    if (!sessionId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const bound = await bindTmdbAccount(sessionId);
    if (!bound) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const accountId = bound.accountId;

    const payload = (await request.json()) as Payload;
    const { action, mediaType, mediaId, value, listId, listName } = payload;

    if (!mediaId || !Number.isInteger(mediaId) || mediaId < 1 || (mediaType !== "movie" && mediaType !== "tv")) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }
    if (!["favorite", "watchlist", "rate", "unrate", "list"].includes(action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
    if ((action === "favorite" || action === "watchlist") && typeof value !== "boolean") {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }
    if (action === "rate") {
      const numeric = Number(value);
      if (!Number.isFinite(numeric) || numeric < 0.5 || numeric > 10) {
        return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
      }
    }
    if (action === "list" && listId !== undefined && (!Number.isInteger(listId) || listId < 1)) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const ensureSuccess = <T extends TmdbStatusResponse>(data: T): T => {
      if (!data.success) {
        throw new Error("TMDB action failed");
      }
      return data;
    };

    if (action === "favorite") {
      const data = ensureSuccess(await setFavorite(mediaType, mediaId, Boolean(value), sessionId, accountId));
      const accountStates = await getMediaAccountStates(mediaType, mediaId, sessionId);
      return NextResponse.json({ data, accountStates });
    }
    if (action === "watchlist") {
      const data = ensureSuccess(await setWatchlist(mediaType, mediaId, Boolean(value), sessionId, accountId));
      const accountStates = await getMediaAccountStates(mediaType, mediaId, sessionId);
      return NextResponse.json({ data, accountStates });
    }
    if (action === "rate") {
      const data = ensureSuccess(await rateMedia(mediaType, mediaId, Number(value ?? 8), sessionId));
      const accountStates = await getMediaAccountStates(mediaType, mediaId, sessionId);
      return NextResponse.json({ data, accountStates });
    }
    if (action === "unrate") {
      const data = ensureSuccess(await deleteRating(mediaType, mediaId, sessionId));
      const accountStates = await getMediaAccountStates(mediaType, mediaId, sessionId);
      return NextResponse.json({ data, accountStates });
    }
    if (action === "list") {
      let targetListId = listId ?? 0;
      const targetName = (listName ?? "Moviepedia Picks").trim() || "Moviepedia Picks";

      if (!targetListId) {
        const existing = await getAccountLists(1, sessionId, accountId);
        const matched = existing.results.find((item) => item.name.toLowerCase() === targetName.toLowerCase());
        if (matched) {
          targetListId = matched.id;
        } else {
          const created = ensureSuccess(await createAccountList(targetName, "Created by Moviepedia", sessionId));
          targetListId = created.list_id;
        }
      }

      const data = ensureSuccess(await addItemToList(targetListId, mediaId, sessionId));
      return NextResponse.json({ data, listId: targetListId, listName: targetName });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
