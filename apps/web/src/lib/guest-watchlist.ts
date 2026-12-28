"use client";

import { useSyncExternalStore } from "react";
import type { MediaType } from "@movie/core";

export type GuestWatchlistItem = {
  id: number;
  mediaType: MediaType;
  title: string;
  year: string;
  rating?: number;
  posterPath: string | null;
};

const KEY = "moviepedia_guest_watchlist_v1";
const EVENT = "moviepedia-guest-watchlist-changed";
const EMPTY: GuestWatchlistItem[] = [];
let cachedRaw: string | null = null;
let cachedItems: GuestWatchlistItem[] = EMPTY;

function validItem(value: unknown): value is GuestWatchlistItem {
  if (!value || typeof value !== "object") return false;
  const item = value as GuestWatchlistItem;
  return Number.isInteger(item.id) && item.id > 0 &&
    (item.mediaType === "movie" || item.mediaType === "tv") &&
    typeof item.title === "string" && typeof item.year === "string" &&
    (item.posterPath === null || typeof item.posterPath === "string");
}

export function readGuestWatchlist(): GuestWatchlistItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === cachedRaw) return cachedItems;
    cachedRaw = raw;
    if (!raw) {
      cachedItems = EMPTY;
      return cachedItems;
    }
    const parsed: unknown = JSON.parse(raw);
    const seen = new Set<string>();
    cachedItems = Array.isArray(parsed)
      ? parsed.filter(validItem).filter((item) => {
          const key = `${item.mediaType}-${item.id}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
      : EMPTY;
    return cachedItems;
  } catch {
    return cachedItems;
  }
}

function write(items: GuestWatchlistItem[]) {
  window.localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(EVENT));
}

export function setGuestWatchlistItem(item: GuestWatchlistItem, saved: boolean) {
  const remaining = readGuestWatchlist().filter((entry) => !(entry.id === item.id && entry.mediaType === item.mediaType));
  write(saved ? [item, ...remaining] : remaining);
}

export function removeGuestWatchlistItem(mediaType: MediaType, id: number) {
  write(readGuestWatchlist().filter((entry) => !(entry.id === id && entry.mediaType === mediaType)));
}

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function useGuestWatchlist() {
  return useSyncExternalStore(subscribe, readGuestWatchlist, () => EMPTY);
}

function subscribeAuth(callback: () => void) {
  window.addEventListener("tmdb-auth-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("tmdb-auth-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

export function isTmdbConnected(): boolean {
  try {
    return window.localStorage.getItem("tmdb_connected") === "1";
  } catch {
    return false;
  }
}

export function useTmdbConnected() {
  return useSyncExternalStore(subscribeAuth, isTmdbConnected, () => false);
}
