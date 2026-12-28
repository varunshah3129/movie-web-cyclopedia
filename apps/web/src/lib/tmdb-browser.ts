import type { MediaType, TmdbDiscoverFilters, TmdbGenre, TmdbListDetails, TmdbListResponse, TmdbMedia, TmdbProvider } from "@movie/core";

async function catalogGet<T>(params: Record<string, string>): Promise<T> {
  const url = new URL("/api/tmdb/catalog", window.location.origin);
  Object.entries(params).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value);
  });
  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error("Request failed");
  }
  return (await response.json()) as T;
}

export async function searchMulti(query: string, page = 1): Promise<TmdbListResponse<TmdbMedia>> {
  return catalogGet({ op: "search", query, ...(page > 1 ? { page: String(page) } : {}) });
}

export async function getWatchProviderList(mediaType: string, region: string): Promise<{ results: TmdbProvider[] }> {
  return catalogGet({ op: "providers", mediaType, region });
}

export async function getGenres(mediaType: MediaType = "movie"): Promise<{ genres: TmdbGenre[] }> {
  return catalogGet({ op: "genres", mediaType });
}

export async function discoverMediaAdvanced(mediaType: MediaType, filters: TmdbDiscoverFilters = {}): Promise<TmdbListResponse<TmdbMedia>> {
  const params: Record<string, string> = {
    op: "discover",
    mediaType,
    page: String(filters.page ?? 1),
  };
  if (filters.language) params.language = filters.language;
  if (filters.sort_by) params.sort_by = filters.sort_by;
  if (filters.include_adult !== undefined) params.include_adult = String(filters.include_adult);
  if (filters.include_video !== undefined) params.include_video = String(filters.include_video);
  if (filters.with_genres) params.with_genres = filters.with_genres;
  if (filters.primary_release_year) params.primary_release_year = String(filters.primary_release_year);
  if (filters.first_air_date_year) params.first_air_date_year = String(filters.first_air_date_year);
  if (filters["vote_average.gte"] !== undefined) params["vote_average.gte"] = String(filters["vote_average.gte"]);
  if (filters["vote_average.lte"] !== undefined) params["vote_average.lte"] = String(filters["vote_average.lte"]);
  if (filters["vote_count.gte"] !== undefined) params["vote_count.gte"] = String(filters["vote_count.gte"]);
  if (filters.with_runtime_gte !== undefined) params.with_runtime_gte = String(filters.with_runtime_gte);
  if (filters.with_runtime_lte !== undefined) params.with_runtime_lte = String(filters.with_runtime_lte);
  if (filters.with_original_language) params.with_original_language = filters.with_original_language;
  if (filters.watch_region) params.watch_region = filters.watch_region;
  if (filters.with_watch_providers) params.with_watch_providers = filters.with_watch_providers;
  if (filters.with_watch_monetization_types) params.with_watch_monetization_types = filters.with_watch_monetization_types;
  return catalogGet(params);
}

export interface TmdbBrowserSession {
  connected: boolean;
  username: string | null;
  accountId: number | null;
}

export async function fetchTmdbBrowserSession(): Promise<TmdbBrowserSession> {
  const response = await fetch("/api/tmdb/auth/session", { credentials: "include" });
  if (!response.ok) return { connected: false, username: null, accountId: null };
  return (await response.json()) as TmdbBrowserSession;
}

export async function fetchLibraryItems(tab: string, mediaType: MediaType, listId?: number | null): Promise<{ items: TmdbMedia[]; listId?: number | null }> {
  const url = new URL("/api/tmdb/library", window.location.origin);
  url.searchParams.set("tab", tab);
  url.searchParams.set("mediaType", mediaType);
  if (listId) url.searchParams.set("listId", String(listId));
  const response = await fetch(url.toString(), { credentials: "include" });
  if (!response.ok) throw new Error("Request failed");
  return (await response.json()) as { items: TmdbMedia[]; listId?: number | null };
}

export type { TmdbListDetails };
