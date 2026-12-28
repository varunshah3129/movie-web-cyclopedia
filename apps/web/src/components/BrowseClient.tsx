"use client";

import type { MediaType, TmdbDiscoverFilters, TmdbGenre, TmdbMedia, TmdbProvider } from "@movie/core";
import { discoverMediaAdvanced, getGenres, getWatchProviderList, searchMulti } from "@/lib/tmdb-browser";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { MediaGridSkeleton } from "@/components/MediaGridSkeleton";
import { MediaPosterCard } from "@/components/MediaPosterCard";
import { mediaDate, mediaKey, mediaKind, mediaTitle, rankSearchResults } from "@/lib/catalog";

type BrowseType = MediaType | "all" | "kids";

interface BrowseClientProps {
  initialType: BrowseType;
  initialQuery: string;
  initialFilters?: {
    year?: string;
    genre?: string;
    runtimeLte?: string;
    sort?: string;
    provider?: string;
  };
}

const categories: Array<{ value: BrowseType; label: string }> = [
  { value: "all", label: "All" },
  { value: "movie", label: "Movies" },
  { value: "tv", label: "Series" },
  { value: "kids", label: "Kids" },
];

const fieldClass = "w-full rounded-md border border-white/20 bg-[#0d1118] px-3 py-2 text-sm text-white outline-none focus:border-white/50";

function unique(items: TmdbMedia[]): TmdbMedia[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = mediaKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function BrowseClient({ initialType, initialQuery, initialFilters = {} }: BrowseClientProps) {
  const [mediaType, setMediaType] = useState<BrowseType>(initialType);
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<TmdbMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [year, setYear] = useState(initialFilters.year ?? "");
  const [vote, setVote] = useState("");
  const [runtime, setRuntime] = useState("");
  const [runtimeLte, setRuntimeLte] = useState(initialFilters.runtimeLte ?? "");
  const [language, setLanguage] = useState("");
  const [country, setCountry] = useState("");
  const [provider, setProvider] = useState(initialFilters.provider ?? "");
  const [providers, setProviders] = useState<TmdbProvider[]>([]);
  const [sort, setSort] = useState(initialFilters.sort ?? "popularity.desc");
  const [genres, setGenres] = useState<TmdbGenre[]>([]);
  const [selectedGenre, setSelectedGenre] = useState(initialFilters.genre ?? "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const requestId = useRef(0);
  const moreBusy = useRef(false);

  const hasQuery = query.trim().length > 1;
  const region = country || "US";
  const advancedCount = [year, vote, runtime, runtimeLte, language, country].filter(Boolean).length + (sort !== "popularity.desc" ? 1 : 0);

  useEffect(() => {
    let cancelled = false;
    const types: MediaType[] = mediaType === "kids" || mediaType === "all" ? ["movie", "tv"] : [mediaType];
    Promise.all(types.map((type) => getGenres(type)))
      .then((lists) => {
        if (cancelled) return;
        const merged = lists.flatMap((list) => list.genres).filter((genre, index, arr) => arr.findIndex((item) => item.id === genre.id) === index);
        setGenres(mediaType === "kids" ? merged.filter((genre) => ["Animation", "Family", "Kids"].includes(genre.name)) : merged);
      })
      .catch(() => {
        if (!cancelled) setGenres([]);
      });
    return () => {
      cancelled = true;
    };
  }, [mediaType]);

  useEffect(() => {
    let cancelled = false;
    getWatchProviderList(mediaType, region)
      .then((data) => {
        if (!cancelled) setProviders(data.results);
      })
      .catch(() => {
        if (!cancelled) setProviders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [mediaType, region]);

  function filtersFor(type: MediaType, targetPage: number): TmdbDiscoverFilters {
    let genre = selectedGenre || undefined;
    if (mediaType === "kids" && !selectedGenre) {
      genre = type === "movie" ? "16|10751" : "16|10762";
    }
    const sortBy = sort === "vote_average.desc" ? "vote_average.desc" : "popularity.desc";
    return {
      page: targetPage,
      sort_by: sortBy,
      include_adult: false,
      with_original_language: language.trim() || undefined,
      watch_region: provider ? region : country || undefined,
      with_watch_providers: provider || undefined,
      with_watch_monetization_types: provider ? "flatrate|free|ads" : undefined,
      ...(vote ? { "vote_average.gte": Number(vote) } : {}),
      ...(sortBy === "vote_average.desc" ? { "vote_count.gte": 100 } : {}),
      ...(runtime ? { with_runtime_gte: Number(runtime) } : {}),
      ...(runtimeLte ? { with_runtime_lte: Number(runtimeLte) } : {}),
      ...(genre ? { with_genres: genre } : {}),
      ...(type === "movie" && year ? { primary_release_year: Number(year) } : {}),
      ...(type === "tv" && year ? { first_air_date_year: Number(year) } : {}),
    };
  }

  async function fetchPage(targetPage: number): Promise<{ items: TmdbMedia[]; page: number; hasMore: boolean }> {
    const q = query.trim();
    if (q.length > 1) {
      const data = await searchMulti(q, targetPage);
      const items = data.results.filter((item) => {
        if (item.media_type !== "movie" && item.media_type !== "tv") return false;
        const ids = item.genre_ids ?? [];
        if (mediaType === "kids") {
          if (!ids.some((id) => [16, 10751, 10762].includes(id))) return false;
        } else if (mediaType !== "all" && mediaKind(item) !== mediaType) return false;
        if (selectedGenre && !ids.includes(Number(selectedGenre))) return false;
        if (year && mediaDate(item).slice(0, 4) !== year) return false;
        if (vote && (item.vote_average ?? 0) < Number(vote)) return false;
        return true;
      });
      return { items, page: data.page || targetPage, hasMore: (data.page || targetPage) < Math.min(data.total_pages, 500) };
    }

    const types: MediaType[] = mediaType === "all" || mediaType === "kids" ? ["movie", "tv"] : [mediaType];
    const eligible = types.filter((type) => !(mediaType === "kids" && selectedGenre === "10762" && type === "movie"));
    const pages = await Promise.all(
      eligible.map(async (type) => {
        const data = await discoverMediaAdvanced(type, filtersFor(type, targetPage));
        return {
          ...data,
          results: data.results.map((item) => ({ ...item, media_type: type }) as TmdbMedia),
        };
      }),
    );
    const items = pages.flatMap((data) => data.results);
    if (types.length > 1) {
      items.sort((a, b) =>
        sort === "vote_average.desc"
          ? (b.vote_average ?? 0) - (a.vote_average ?? 0)
          : (b.popularity ?? 0) - (a.popularity ?? 0),
      );
    }
    return {
      items: unique(items),
      page: targetPage,
      hasMore: targetPage < 500 && pages.some((data) => targetPage < data.total_pages),
    };
  }

  const fetchRef = useRef(fetchPage);
  useEffect(() => {
    fetchRef.current = fetchPage;
  });

  useEffect(() => {
    const id = ++requestId.current;
    moreBusy.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setMoreError(null);
    const timer = window.setTimeout(() => {
      void fetchRef.current(1)
        .then((data) => {
          if (id !== requestId.current) return;
          setResults(data.items);
          setPage(data.page);
          setHasMore(data.hasMore);
        })
        .catch(() => {
          if (id !== requestId.current) return;
          setResults([]);
          setHasMore(false);
          setError("Unable to load titles right now. Please try again.");
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      requestId.current = id + 1;
    };
  }, [query, mediaType, year, vote, runtime, runtimeLte, language, country, selectedGenre, provider, sort, retry]);

  async function loadMore() {
    if (moreBusy.current || loading || !hasMore) return;
    const id = requestId.current;
    moreBusy.current = true;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const data = await fetchPage(page + 1);
      if (id !== requestId.current) return;
      setResults((current) => {
        const merged = unique([...current, ...data.items]);
        return hasQuery ? rankSearchResults(merged, query.trim()) : merged;
      });
      setPage(data.page);
      setHasMore(data.hasMore);
    } catch {
      if (id === requestId.current) setMoreError("Unable to load more titles. Please try again.");
    } finally {
      if (id === requestId.current) {
        moreBusy.current = false;
        setLoadingMore(false);
      }
    }
  }

  function changeType(type: BrowseType) {
    if (type === mediaType) return;
    setMediaType(type);
    setSelectedGenre("");
    const url = new URL(window.location.href);
    url.searchParams.set("type", type);
    url.searchParams.delete("genre");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }

  function clearFilters() {
    setYear("");
    setVote("");
    setRuntime("");
    setRuntimeLte("");
    setLanguage("");
    setCountry("");
    setProvider("");
    setSelectedGenre("");
    setSort("popularity.desc");
  }

  const anyFilters = Boolean(advancedCount || provider || selectedGenre);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-3 py-5 sm:px-4 md:px-6">
        <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-xl font-bold sm:text-2xl">
            {mediaType === "movie" ? "Browse Movies" : mediaType === "tv" ? "Browse Series" : mediaType === "kids" ? "Browse Kids" : "Browse All"}
          </h1>
          {hasQuery ? <p className="text-xs text-white/60 sm:text-sm">{`Search results for "${query}"`}</p> : null}
        </div>

        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setRetry((value) => value + 1);
          }}
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search movies or series"
            aria-label="Search movies or series"
            className="min-w-0 flex-1 rounded-md border border-white/20 bg-black/30 px-3 py-2.5 text-sm outline-none placeholder:text-white/45 focus:border-white/50 sm:px-4 sm:py-3"
          />
          <button type="submit" disabled={loading} className="rounded-md bg-[var(--brand)] px-4 py-2.5 text-sm font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70 sm:px-5 sm:py-3">
            Search
          </button>
        </form>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1 whitespace-nowrap" aria-label="Categories">
          {categories.map((category) => (
            <button
              key={category.value}
              type="button"
              aria-pressed={mediaType === category.value}
              onClick={() => changeType(category.value)}
              className={`rounded-md border px-3 py-1.5 text-sm transition ${
                mediaType === category.value
                  ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                  : "border-white/25 bg-black/20 text-white/90 hover:border-white/45 hover:bg-white/5"
              }`}
            >
              {category.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-[1fr_1fr_auto]">
          <select aria-label="Genre" value={selectedGenre} onChange={(e) => setSelectedGenre(e.target.value)} className={fieldClass}>
            <option value="">All genres</option>
            {genres.map((genre) => (
              <option key={genre.id} value={String(genre.id)}>{genre.name}</option>
            ))}
          </select>
          <select
            aria-label="Streaming service"
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value);
              if (e.target.value && query.trim()) setQuery("");
            }}
            className={fieldClass}
          >
            <option value="">All streaming services</option>
            {providers.map((item) => (
              <option key={item.provider_id} value={String(item.provider_id)}>{item.provider_name}</option>
            ))}
          </select>
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="advanced-filters"
            onClick={() => setFiltersOpen((open) => !open)}
            className="col-span-2 inline-flex items-center justify-center gap-2 rounded-md border border-white/20 px-3 py-2 text-sm text-white/85 md:hidden"
          >
            <SlidersHorizontal size={15} aria-hidden />
            More filters{advancedCount ? ` (${advancedCount})` : ""}
            <ChevronDown size={15} aria-hidden className={filtersOpen ? "rotate-180 transition" : "transition"} />
          </button>
        </div>

        <div id="advanced-filters" className={`${filtersOpen ? "grid" : "hidden"} mt-3 grid-cols-2 gap-2 md:grid md:grid-cols-4 lg:grid-cols-7`}>
          <input aria-label="Year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year" className={fieldClass} />
          <input aria-label="Minimum rating" type="number" min="0" max="10" step="0.5" value={vote} onChange={(e) => setVote(e.target.value)} placeholder="Min rating (0–10)" className={fieldClass} />
          <input aria-label="Minimum runtime" type="number" min="0" value={runtime} onChange={(e) => setRuntime(e.target.value)} placeholder="Min runtime" className={fieldClass} />
          <input aria-label="Maximum runtime" type="number" min="0" value={runtimeLte} onChange={(e) => setRuntimeLte(e.target.value)} placeholder="Max runtime" className={fieldClass} />
          <input aria-label="Language code" value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="Language (e.g. en)" className={fieldClass} />
          <select
            aria-label="Country"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setProvider("");
            }}
            className={fieldClass}
          >
            <option value="">All countries</option>
            <option value="US">United States</option>
            <option value="IN">India</option>
            <option value="GB">United Kingdom</option>
            <option value="KR">South Korea</option>
            <option value="JP">Japan</option>
            <option value="FR">France</option>
          </select>
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)} className={fieldClass}>
            <option value="popularity.desc">Most popular</option>
            <option value="vote_average.desc">Top rated</option>
          </select>
        </div>

        {provider ? (
          <p className="mt-2 text-xs text-white/60">
            Streaming availability in {({ US: "United States", IN: "India", GB: "United Kingdom", KR: "South Korea", JP: "Japan", FR: "France" } as Record<string, string>)[region]}.
          </p>
        ) : null}
        {hasQuery ? (
          <p className="mt-2 text-xs text-white/55">Search supports category, genre, year, and rating filters. Clear your search to filter by streaming service or other options.</p>
        ) : null}
        {anyFilters ? (
          <button type="button" onClick={clearFilters} className="mt-3 text-xs text-white/70 underline underline-offset-2 hover:text-white">Clear filters</button>
        ) : null}

        {loading ? (
          <div className="mt-6" aria-label="Loading titles">
            <MediaGridSkeleton count={12} />
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="mt-6 rounded-xl border border-white/10 bg-[var(--card)] p-6 text-center">
            <p className="text-sm text-red-300">{error}</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-3 rounded-md border border-white/25 px-4 py-2 text-sm">Try again</button>
          </div>
        ) : null}

        {!loading && !error ? (
          <>
            {results.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-white/10 bg-[var(--card)] px-5 py-12 text-center">
                <h2 className="text-lg font-semibold">{hasQuery ? `No titles found for "${query.trim()}"` : "No titles match these filters"}</h2>
                <p className="mt-2 text-sm text-white/65">
                  {hasQuery ? "Check the spelling, try a shorter title, or explore one of these suggestions." : "Try removing some filters or choosing another category."}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {["Inception", "The Dark Knight", "Breaking Bad", "Spirited Away"].map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        clearFilters();
                        changeType("all");
                        setQuery(suggestion);
                      }}
                      className="rounded-full border border-white/20 px-3 py-1.5 text-sm text-white/85 hover:bg-white/10"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap justify-center gap-3 text-sm">
                  {hasQuery && mediaType !== "all" ? (
                    <button type="button" onClick={() => changeType("all")} className="underline underline-offset-2">Search all categories</button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      clearFilters();
                      setQuery("");
                    }}
                    className="rounded-md bg-[var(--brand)] px-4 py-2 font-semibold text-white"
                  >
                    Browse popular titles
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
                {results.map((item) => (
                  <MediaPosterCard
                    key={mediaKey(item)}
                    id={item.id}
                    title={mediaTitle(item)}
                    year={mediaDate(item).slice(0, 4)}
                    rating={item.vote_count === 0 ? undefined : item.vote_average}
                    posterPath={item.poster_path}
                    mediaType={mediaKind(item)}
                  />
                ))}
              </div>
            )}
            {moreError ? <p role="alert" className="mt-4 text-center text-sm text-red-300">{moreError}</p> : null}
            {hasMore ? (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="rounded-md border border-white/25 bg-[var(--card)] px-6 py-2.5 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-60"
                >
                  {loadingMore ? "Loading..." : "Load more"}
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
