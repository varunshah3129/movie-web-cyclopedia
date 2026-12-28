"use client";

import type { MediaType, TmdbMedia } from "@movie/core";
import { fetchLibraryItems } from "@/lib/tmdb-browser";
import { AppHeader } from "@/components/AppHeader";
import { MediaGridSkeleton } from "@/components/MediaGridSkeleton";
import { MediaPosterCard } from "@/components/MediaPosterCard";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { fetchTmdbBrowserSession } from "@/lib/tmdb-browser";
import { removeGuestWatchlistItem, useGuestWatchlist } from "@/lib/guest-watchlist";
import { showActionToast } from "@/components/ActionToastHost";
import { GuestWatchlistSync } from "@/components/GuestWatchlistSync";

type LibraryTab = "watchlist" | "favorites" | "rated" | "lists";

function titleOf(item: TmdbMedia): string {
  return "title" in item ? item.title : item.name;
}

function yearOf(item: TmdbMedia): string {
  const value = "release_date" in item ? item.release_date : item.first_air_date;
  return value?.slice(0, 4) || "";
}

function GuestLibrary({ connected = false }: { connected?: boolean }) {
  const items = useGuestWatchlist();
  const [filter, setFilter] = useState<MediaType | "all">("all");
  const visible = items.filter((item) => filter === "all" || item.mediaType === filter);

  if (connected && items.length === 0) return null;

  return (
    <section className={connected ? "mt-10 border-t border-white/10 pt-6" : ""}>
      {connected ? <h2 className="text-xl font-semibold">Saved on this device</h2> : null}
      {items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[radial-gradient(circle_at_top,#1d2d4a_0%,var(--card)_65%)] px-5 py-16 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full border border-white/15 bg-black/30 text-[var(--brand)]">
            <Bookmark size={26} aria-hidden />
          </div>
          <h2 className="mt-5 text-xl font-semibold sm:text-2xl">Your next favorite starts here</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/70">
            Save movies and series to your watchlist and find them here whenever you&apos;re ready to watch. No account needed.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/browse?type=movie" className="rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-white">Browse movies</Link>
            <Link href="/browse?type=tv" className="rounded-md border border-white/25 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5">Browse series</Link>
          </div>
          <p className="mt-6 text-xs text-white/60">
            Want to access your watchlist on other devices?{" "}
            <Link href="/auth/sign-in" className="text-white underline underline-offset-2">Connect TMDB to sync</Link>
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-white/65">Saved on this device. {connected ? null : <Link href="/auth/sign-in" className="text-white underline underline-offset-2">Connect TMDB to sync</Link>}</p>
            <select aria-label="Filter saved titles" value={filter} onChange={(e) => setFilter(e.target.value as MediaType | "all")} className="rounded-md border border-white/20 bg-black/30 px-3 py-1.5 text-sm">
              <option value="all">All titles</option>
              <option value="movie">Movies</option>
              <option value="tv">Series</option>
            </select>
          </div>
          {visible.length === 0 ? <p className="mt-6 text-sm text-white/65">No saved titles in this category.</p> : null}
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {visible.map((item) => (
              <div key={`${item.mediaType}-${item.id}`}>
                <MediaPosterCard
                  id={item.id}
                  title={item.title}
                  year={item.year}
                  rating={item.rating}
                  posterPath={item.posterPath}
                  mediaType={item.mediaType}
                  initialWatchlist={connected}
                />
                <button
                  type="button"
                  aria-label={`Remove ${item.title} from device watchlist`}
                  onClick={() => {
                    try {
                      removeGuestWatchlistItem(item.mediaType, item.id);
                      showActionToast(`${item.title} removed from this device`, "success");
                    } catch {
                      showActionToast("Unable to update this device's watchlist.", "error");
                    }
                  }}
                  className="mt-2 w-full rounded-md border border-white/20 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export default function LibraryPage() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const check = () => {
      void fetchTmdbBrowserSession()
        .then((session) => {
          if (cancelled) return;
          setConnected(session.connected);
          setError(false);
        })
        .catch(() => {
          if (!cancelled) setError(true);
        });
    };
    check();
    window.addEventListener("tmdb-auth-changed", check);
    return () => {
      cancelled = true;
      window.removeEventListener("tmdb-auth-changed", check);
    };
  }, []);

  if (connected) return <ConnectedLibrary />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6">
        <h1 className="text-2xl font-bold">My Library</h1>
        {connected === false || error ? <GuestLibrary /> : (
          <div className="mt-5"><MediaGridSkeleton count={6} /></div>
        )}
      </main>
    </div>
  );
}

function ConnectedLibrary() {
  const [tab, setTab] = useState<LibraryTab>("watchlist");
  const [mediaType, setMediaType] = useState<MediaType>("movie");
  const [items, setItems] = useState<TmdbMedia[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === "lists") {
        const preferredListIdRaw = window.localStorage.getItem("tmdb_custom_list_id");
        const preferredListId = preferredListIdRaw ? Number(preferredListIdRaw) : null;
        const targetListId = preferredListId && Number.isInteger(preferredListId) && preferredListId > 0 ? preferredListId : null;
        const data = await fetchLibraryItems("lists", mediaType, targetListId);
        if (!data.listId) {
          setItems([]);
          setError("No TMDB custom list yet. Use 'Add to list' on any title to create Moviepedia Picks.");
          return;
        }
        window.localStorage.setItem("tmdb_custom_list_id", String(data.listId));
        setItems(data.items);
        return;
      }

      const response = await fetchLibraryItems(tab, mediaType);
      setItems(response.items);
    } catch {
      setError("Unable to load your library right now. Please try again.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [mediaType, tab]);

  async function removeFromWatchlist(item: TmdbMedia) {
    const type: MediaType = "title" in item ? "movie" : "tv";
    try {
      const response = await fetch("/api/tmdb/account-actions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "watchlist", mediaType: type, mediaId: item.id, value: false }),
      });
      if (!response.ok) throw new Error("Action failed");
      const key = `tmdb_action_state_${type}_${item.id}`;
      try {
        const previous = JSON.parse(window.localStorage.getItem(key) || "{}") ?? {};
        window.localStorage.setItem(key, JSON.stringify({ ...previous, watchlist: false }));
      } catch {
        // The server-side removal succeeded; cached state is optional.
      }
      setItems((current) => current.filter((entry) => entry !== item));
      window.dispatchEvent(new Event("tmdb-account-updated"));
      showActionToast(`${titleOf(item)} removed from watchlist`, "success");
    } catch {
      showActionToast("Unable to remove this title. Please try again.", "error");
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    const onUpdated = () => void load();
    window.addEventListener("tmdb-account-updated", onUpdated);
    window.addEventListener("focus", onUpdated);
    return () => {
      window.removeEventListener("tmdb-account-updated", onUpdated);
      window.removeEventListener("focus", onUpdated);
    };
  }, [load]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6">
        <h1 className="text-2xl font-bold">My Library</h1>
        <GuestWatchlistSync inline />
        <div className="mt-4 flex flex-wrap gap-2">
          {(["watchlist", "favorites", "rated", "lists"] as LibraryTab[]).map((item) => (
            <button
              key={item}
              className={`rounded-md border px-3 py-1.5 text-sm ${tab === item ? "border-[var(--brand)] text-white" : "border-white/20 text-white/70"}`}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ))}
          {tab !== "lists" ? (
            <select value={mediaType} onChange={(e) => setMediaType(e.target.value as MediaType)} className="rounded-md border border-white/20 bg-black/30 px-3 py-1.5 text-sm">
              <option value="movie">Movies</option>
              <option value="tv">Series</option>
            </select>
          ) : null}
          <button onClick={() => void load()} className="rounded-md bg-[var(--brand)] px-3 py-1.5 text-sm font-semibold">
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="mt-5">
            <MediaGridSkeleton count={8} />
          </div>
        ) : null}
        {error ? <p className="mt-5 text-sm text-red-300">{error}</p> : null}

        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((item) => (
            <div key={`${tab}-${"title" in item ? "movie" : "tv"}-${item.id}`}>
              <MediaPosterCard
                id={item.id}
                title={titleOf(item)}
                year={yearOf(item)}
                rating={item.vote_average}
                posterPath={item.poster_path}
                mediaType={"title" in item ? "movie" : "tv"}
                initialFavorite={tab === "favorites"}
                initialWatchlist={tab === "watchlist"}
                initialRatedValue={tab === "rated" ? ("rating" in item && typeof item.rating === "number" ? item.rating / 2 : 4) : null}
              />
              {tab === "watchlist" ? (
                <button
                  type="button"
                  aria-label={`Remove ${titleOf(item)} from watchlist`}
                  onClick={() => void removeFromWatchlist(item)}
                  className="mt-2 w-full rounded-md border border-white/20 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                >
                  Remove
                </button>
              ) : null}
            </div>
          ))}
        </div>
        {!loading && !error && items.length === 0 ? (
          <div className="mt-6 rounded-xl border border-white/10 bg-[var(--card)] p-8 text-center">
            <p className="text-sm text-white/70">Nothing here yet.</p>
            <Link href="/browse?type=all" className="mt-4 inline-block rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-semibold">Discover titles</Link>
          </div>
        ) : null}
        <GuestLibrary connected />
      </main>
    </div>
  );
}
