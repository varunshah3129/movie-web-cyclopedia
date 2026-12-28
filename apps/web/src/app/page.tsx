import Link from "next/link";
import { discoverMediaAdvanced, getGenres, getMediaCredits, getMediaVideos, getTrendingFeed, type MediaType, type TmdbMedia } from "@movie/core";
import { AppHeader } from "@/components/AppHeader";
import { HomeHeroCarousel } from "@/components/HomeHeroCarousel";
import { HorizontalPosterRail } from "@/components/HorizontalPosterRail";
import { isSoundtrack, mediaDate, mediaKey, mediaKind, mediaTitle, normalize } from "@/lib/catalog";

export const revalidate = 3600;

function dayOffset(offset: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
}

function formatReleaseDate(value: string): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(value));
}

async function list(promise: Promise<{ results: unknown[] }>, type?: MediaType): Promise<TmdbMedia[]> {
  try {
    const data = await promise;
    return (data.results as TmdbMedia[])
      .filter((item) => item && (type || item.media_type === "movie" || item.media_type === "tv"))
      .map((item) => (type ? ({ ...item, media_type: type } as TmdbMedia) : item))
      .filter((item) => Boolean(item.poster_path) && !item.adult && !isSoundtrack(item));
  } catch {
    return [];
  }
}

function isHiddenGem(item: TmdbMedia): boolean {
  return (
    (item.vote_average ?? 0) >= 7.2 &&
    (item.vote_count ?? 0) >= 80 &&
    (item.vote_count ?? 0) <= 1500 &&
    (item.popularity ?? Infinity) <= 40
  );
}

function PosterGrid({ items, keyPrefix }: { items: TmdbMedia[]; keyPrefix: string }) {
  return (
    <HorizontalPosterRail
      keyPrefix={keyPrefix}
      items={items.map((item) => ({
        id: item.id,
        title: mediaTitle(item),
        year: mediaDate(item).slice(0, 4),
        rating: item.vote_count === 0 ? undefined : item.vote_average,
        posterPath: item.poster_path,
        mediaType: mediaKind(item),
      }))}
    />
  );
}

export default async function Home() {
  const today = dayOffset(0);
  const weekAgo = dayOffset(-7);
  const monthAgo = dayOffset(-30);
  const tomorrow = dayOffset(1);

  const [trendingPool, movieGenres, tvGenres, shortMovies, hiddenMovies, hiddenSeries, recentMovies, recentSeries, upcomingMovies, kidsMovies, kidsSeries] = await Promise.all([
    list(getTrendingFeed("all", "week")),
    getGenres("movie").catch(() => ({ genres: [] })),
    getGenres("tv").catch(() => ({ genres: [] })),
    list(discoverMediaAdvanced("movie", { sort_by: "popularity.desc", with_runtime_lte: 110, "vote_average.gte": 6.6, "vote_count.gte": 280, "primary_release_date.lte": today }), "movie"),
    list(discoverMediaAdvanced("movie", { sort_by: "vote_average.desc", "vote_average.gte": 7.2, "vote_count.gte": 150, "vote_count.lte": 1200, "primary_release_date.lte": today, without_genres: "99,10402" }), "movie"),
    list(discoverMediaAdvanced("tv", { sort_by: "vote_average.desc", "vote_average.gte": 7.2, "vote_count.gte": 100, "vote_count.lte": 1500, "first_air_date.lte": today, without_genres: "99,10763,10764,10767" }), "tv"),
    list(discoverMediaAdvanced("movie", { sort_by: "popularity.desc", "primary_release_date.gte": monthAgo, "primary_release_date.lte": today, "vote_count.gte": 5 }), "movie"),
    list(discoverMediaAdvanced("tv", { sort_by: "popularity.desc", "first_air_date.gte": monthAgo, "first_air_date.lte": today }), "tv"),
    list(discoverMediaAdvanced("movie", { sort_by: "popularity.desc", "primary_release_date.gte": tomorrow, "primary_release_date.lte": dayOffset(120) }), "movie"),
    list(discoverMediaAdvanced("movie", { with_genres: "16,10751", include_adult: false, sort_by: "popularity.desc", "vote_count.gte": 60, "primary_release_date.lte": today }), "movie"),
    list(discoverMediaAdvanced("tv", { with_genres: "16,10762", include_adult: false, sort_by: "popularity.desc", "vote_count.gte": 40, "first_air_date.lte": today }), "tv"),
  ]);

  const released = (item: TmdbMedia) => validDate(mediaDate(item)) && mediaDate(item) <= today;
  const inRange = (item: TmdbMedia, start: string, end: string) => validDate(mediaDate(item)) && mediaDate(item) >= start && mediaDate(item) <= end;

  const used = new Set<string>();
  const usedTitles = new Set<string>();
  function take(items: TmdbMedia[], count: number): TmdbMedia[] {
    const selected: TmdbMedia[] = [];
    for (const item of items) {
      if (selected.length >= count) break;
      const key = mediaKey(item);
      const title = normalize(mediaTitle(item));
      if (used.has(key) || usedTitles.has(title)) continue;
      used.add(key);
      usedTitles.add(title);
      selected.push(item);
    }
    return selected;
  }

  const recentPool = [...recentMovies, ...recentSeries].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
  const thisWeek = recentPool.filter((item) => inRange(item, weekAgo, today));
  const recent = thisWeek.length >= 4 ? thisWeek : recentPool.filter((item) => inRange(item, monthAgo, today));

  const hiddenPool: TmdbMedia[] = [];
  const hiddenM = hiddenMovies.filter((item) => released(item) && isHiddenGem(item));
  const hiddenT = hiddenSeries.filter((item) => released(item) && isHiddenGem(item));
  for (let i = 0; i < Math.max(hiddenM.length, hiddenT.length); i++) {
    if (hiddenM[i]) hiddenPool.push(hiddenM[i]);
    if (hiddenT[i]) hiddenPool.push(hiddenT[i]);
  }

  // Reserve smaller collections first so broader collections do not consume their titles.
  const hiddenGems = take(hiddenPool, 10);
  const newReleases = take(recent, 10);
  const upcoming = take(
    upcomingMovies.filter((item) => inRange(item, tomorrow, dayOffset(120))),
    6,
  ).sort((a, b) => mediaDate(a).localeCompare(mediaDate(b)));

  const heroCandidates = trendingPool.filter((item) => released(item) && item.backdrop_path);
  const heroItems = take(heroCandidates, 5);
  const trending = take(trendingPool.filter(released), 12);

  const shortPicks = take(shortMovies.filter(released), 3);
  const comedyOrFamily = [...kidsMovies, ...kidsSeries].filter(released).sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
  const family = take(comedyOrFamily, 10);

  const heroSlides = await Promise.all(
    heroItems.map(async (item) => {
      const mediaType = mediaKind(item);
      const [videos, credits] = await Promise.all([
        getMediaVideos(mediaType, item.id).catch(() => ({ results: [] })),
        getMediaCredits(mediaType, item.id).catch(() => ({ cast: [], crew: [] })),
      ]);
      const trailer =
        videos.results.find((video) => video.site === "YouTube" && video.type === "Trailer") ??
        videos.results.find((video) => video.site === "YouTube" && video.type === "Teaser") ??
        videos.results.find((video) => video.site === "YouTube");
      const genres = mediaType === "movie" ? movieGenres.genres : tvGenres.genres;
      return {
        id: item.id,
        mediaType,
        title: mediaTitle(item),
        year: mediaDate(item).slice(0, 4),
        overview: item.overview || "",
        backdropPath: item.backdrop_path ?? item.poster_path ?? null,
        posterPath: item.poster_path ?? null,
        genres: (item.genre_ids ?? [])
          .map((id) => genres.find((genre) => genre.id === id)?.name)
          .filter((name): name is string => Boolean(name))
          .slice(0, 3),
        cast: credits.cast
          .filter((person) => Boolean(person.character) && (!person.known_for_department || person.known_for_department === "Acting"))
          .slice(0, 3)
          .map((person) => person.name),
        trailerKey: trailer?.key ?? null,
      };
    }),
  );

  const moods = [
    { label: "Movies under 2 hours", href: "/browse?type=movie&runtimeLte=110" },
    { label: "Comedy", href: "/browse?type=movie&genre=35" },
    { label: "Thrillers", href: "/browse?type=movie&genre=53" },
    { label: "Top-rated series", href: "/browse?type=tv&sort=vote_average.desc" },
    { label: "Family night", href: "/browse?type=kids" },
  ];

  const empty = !trending.length && !heroSlides.length && !hiddenGems.length && !newReleases.length;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-7xl px-3 pb-16 sm:px-4 md:px-6">
        <section className="pt-6 sm:pt-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">What Should I Watch Tonight?</h1>
          <p className="mt-2 text-sm text-white/65">Choose a mood or start with something trending.</p>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 whitespace-nowrap sm:flex-wrap">
            {moods.map((mood) => (
              <Link key={mood.href} href={mood.href} className="rounded-full border border-white/20 bg-[var(--card)] px-4 py-1.5 text-sm text-white/85 transition hover:border-[var(--brand)] hover:text-white">
                {mood.label}
              </Link>
            ))}
          </div>
          {heroSlides.length > 0 ? <HomeHeroCarousel slides={heroSlides} /> : null}
          {empty ? (
            <div className="mt-6 rounded-2xl border border-white/10 bg-[var(--card)] p-8 text-center">
              <p className="text-white/75">We couldn&apos;t load recommendations right now. Please try again shortly.</p>
              <Link href="/browse?type=all" className="mt-4 inline-block rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-semibold">Browse titles</Link>
            </div>
          ) : null}
        </section>

        {trending.length > 0 ? (
          <section className="mt-10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold md:text-2xl">Trending This Week</h2>
              <Link href="/browse?type=all" className="text-sm text-white/70 hover:text-white">View all</Link>
            </div>
            <PosterGrid items={trending} keyPrefix="global-trending" />
          </section>
        ) : null}

        {newReleases.length > 0 ? (
          <section className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold md:text-2xl">{thisWeek.length >= 4 ? "New This Week" : "New This Month"}</h2>
              <Link href={`/browse?type=all&year=${today.slice(0, 4)}`} className="text-sm text-white/70 hover:text-white">View all</Link>
            </div>
            <PosterGrid items={newReleases} keyPrefix="new-releases" />
          </section>
        ) : null}

        {shortPicks.length > 0 ? (
          <section className="mt-6 rounded-2xl border border-white/10 bg-[var(--card)] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold md:text-xl">Short on Time?</h2>
                <p className="mt-1 text-sm text-white/65">Well-rated movies under 110 minutes.</p>
              </div>
              <Link href="/browse?type=movie&runtimeLte=110" className="text-sm text-white/70 hover:text-white">More short movies</Link>
            </div>
            <div className="mt-4 grid gap-2 md:grid-cols-3">
              {shortPicks.map((item) => (
                <Link key={mediaKey(item)} href={`/title/${mediaKind(item)}/${item.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-3 text-sm hover:bg-white/5">
                  <span className="line-clamp-1 font-medium">{mediaTitle(item)}</span>
                  <span className="shrink-0 text-xs text-white/60">{mediaDate(item).slice(0, 4)}</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {hiddenGems.length > 0 ? (
          <section className="mt-10">
            <h2 className="text-xl font-semibold md:text-2xl">Hidden Gems</h2>
            <p className="mt-1 text-sm text-white/65">Highly rated movies and series you may have missed.</p>
            <PosterGrid items={hiddenGems} keyPrefix="hidden-gems" />
          </section>
        ) : null}

        {family.length > 0 ? (
          <section className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold md:text-2xl">Kids &amp; Family</h2>
              <Link href="/kids" className="text-sm text-white/70 hover:text-white">View all</Link>
            </div>
            <PosterGrid items={family} keyPrefix="kids-highlights" />
          </section>
        ) : null}

        {upcoming.length > 0 ? (
          <section className="mt-6">
            <h2 className="mb-4 text-xl font-semibold md:text-2xl">Coming Soon</h2>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {upcoming.map((item) => (
                <Link key={mediaKey(item)} href={`/title/${mediaKind(item)}/${item.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[var(--card)] px-4 py-3 hover:border-white/25">
                  <span className="line-clamp-1 text-sm font-medium text-white/90">{mediaTitle(item)}</span>
                  <span className="shrink-0 rounded-full border border-white/20 px-2 py-1 text-xs text-white/70">{formatReleaseDate(mediaDate(item))}</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
