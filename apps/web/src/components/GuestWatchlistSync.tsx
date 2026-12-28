"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { fetchTmdbBrowserSession } from "@/lib/tmdb-browser";
import { removeGuestWatchlistItem, useGuestWatchlist, useTmdbConnected } from "@/lib/guest-watchlist";
import { showActionToast } from "@/components/ActionToastHost";

export function GuestWatchlistSync({ inline = false }: { inline?: boolean }) {
  const items = useGuestWatchlist();
  const connected = useTmdbConnected();
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  if (!connected || items.length === 0 || (!inline && (dismissed || pathname === "/library"))) return null;

  async function sync() {
    if (busy.current) return;
    busy.current = true;
    setSyncing(true);
    setError(null);
    let count = 0;
    try {
      const session = await fetchTmdbBrowserSession();
      if (!session.connected) throw new Error("Authentication required");
      for (const item of items) {
        const response = await fetch("/api/tmdb/account-actions", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "watchlist", mediaType: item.mediaType, mediaId: item.id, value: true }),
        });
        if (!response.ok) throw new Error("Sync failed");
        const payload = (await response.json()) as {
          accountStates?: { favorite: boolean; watchlist: boolean; rated: { value: number } | boolean } | null;
        };
        const key = `tmdb_action_state_${item.mediaType}_${item.id}`;
        let previous: Record<string, unknown> = {};
        try {
          previous = JSON.parse(window.localStorage.getItem(key) || "{}") ?? {};
        } catch {
          previous = {};
        }
        window.localStorage.setItem(key, JSON.stringify({
          ...previous,
          watchlist: true,
          ...(payload.accountStates ? { favorite: Boolean(payload.accountStates.favorite) } : {}),
        }));
        removeGuestWatchlistItem(item.mediaType, item.id);
        count += 1;
      }
      showActionToast(`${count} ${count === 1 ? "title" : "titles"} synced to TMDB`, "success");
    } catch {
      setError("Some titles could not be synced. They are still saved on this device; please try again.");
    } finally {
      if (count > 0) window.dispatchEvent(new Event("tmdb-account-updated"));
      busy.current = false;
      setSyncing(false);
    }
  }

  return (
    <aside
      aria-label="Sync saved titles"
      className={inline
        ? "mt-4 w-full"
        : "fixed bottom-4 left-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2"}
    >
      <div className="rounded-xl border border-white/20 bg-[#121826] p-4 shadow-2xl">
        <p className="text-sm font-semibold">
          Sync {items.length} saved {items.length === 1 ? "title" : "titles"} to TMDB?
        </p>
        <p className="mt-1 text-xs text-white/70">These titles are saved on this device. Add them to your TMDB watchlist to access them anywhere.</p>
        {error ? <p role="alert" className="mt-2 text-xs text-red-300">{error}</p> : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" disabled={syncing} onClick={() => void sync()} className="rounded-md bg-[var(--brand)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            {syncing ? "Syncing..." : "Sync to TMDB"}
          </button>
          {!inline ? (
            <>
              <Link href="/library" className="rounded-md border border-white/20 px-3 py-1.5 text-sm text-white/80">View library</Link>
              <button type="button" disabled={syncing} onClick={() => setDismissed(true)} className="px-3 py-1.5 text-sm text-white/70">Later</button>
            </>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
