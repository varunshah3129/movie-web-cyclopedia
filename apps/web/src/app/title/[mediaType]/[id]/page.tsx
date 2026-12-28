import { getCollectionDetails, getMediaCredits, getMediaDetails, getMediaRecommendations, getMediaSimilar, getMediaVideos, getMediaWatchProviders, getTmdbImageUrl, searchMulti, type MediaType, type TmdbMedia, type TmdbProvider, type TmdbWatchProvidersResponse } from "@movie/core";
import { AppHeader } from "@/components/AppHeader";
import { AccountActions } from "@/components/AccountActions";
import { MediaPosterCard } from "@/components/MediaPosterCard";
import { CastCarousel } from "@/components/CastCarousel";
import { TitleVideosPanel } from "@/components/TitleVideosPanel";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";
import { isSoundtrack, mediaKey } from "@/lib/catalog";

export const revalidate = 3600;

export function generateStaticParams() {
  return [];
}

interface TitlePageProps {
  params: Promise<{ mediaType: string; id: string }>;
}

const TITLE_STOP_WORDS = new Set(["the", "a", "an", "and", "of", "to", "in", "on", "for", "series", "season", "seasons", "animated", "movie", "film", "part", "chapter"]);

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function titleOf(item: TmdbMedia): string {
  return "title" in item ? item.title : item.name;
}

function mediaTypeOf(item: TmdbMedia): MediaType {
  return "title" in item ? "movie" : "tv";
}

function buildFranchiseQuery(title: string): string {
  const tokens = normalizeTitle(title)
    .split(" ")
    .filter((token) => token.length > 1 && !TITLE_STOP_WORDS.has(token));
  if (tokens.length === 0) return title;
  return tokens.slice(0, 3).join(" ");
}

function tokenOverlapRatio(a: string, b: string): number {
  const aTokens = new Set(normalizeTitle(a).split(" ").filter(Boolean));
  const bTokens = new Set(normalizeTitle(b).split(" ").filter(Boolean));
  if (aTokens.size === 0 || bTokens.size === 0) return 0;
  let overlap = 0;
  for (const token of aTokens) {
    if (bTokens.has(token)) overlap += 1;
  }
  return overlap / Math.max(aTokens.size, bTokens.size);
}

function rankRelatedTitles(params: {
  currentId: number;
  currentMediaType: MediaType;
  currentTitle: string;
  recommendations: TmdbMedia[];
  similar: TmdbMedia[];
  collectionParts: TmdbMedia[];
  searchResults: TmdbMedia[];
}): TmdbMedia[] {
  const { currentId, currentMediaType, currentTitle, recommendations, similar, collectionParts, searchResults } = params;
  const currentNorm = normalizeTitle(currentTitle);
  const franchiseQuery = buildFranchiseQuery(currentTitle);
  const franchiseNorm = normalizeTitle(franchiseQuery);
  const scored = new Map<string, { item: TmdbMedia; score: number; strict: boolean }>();
  const collectionIds = new Set(collectionParts.map((item) => mediaKey(item)));

  const addCandidate = (item: TmdbMedia, base: number) => {
    if (item.id === currentId && mediaTypeOf(item) === currentMediaType) return;
    const candidateTitle = titleOf(item) || "";
    const candidateNorm = normalizeTitle(candidateTitle);
    if (!candidateNorm || item.adult || item.video) return;
    if (isSoundtrack(item) && !/soundtrack|music|songs|score/i.test(currentTitle)) return;
    if (!collectionIds.has(mediaKey(item))) {
      if (!item.poster_path || (item.vote_count ?? 0) < 50) return;
      if ((item.genre_ids ?? []).some((genre) => [99, 10763, 10764, 10767].includes(genre))) return;
    }
    const overlap = tokenOverlapRatio(currentTitle, candidateTitle);
    const sameUniverseBoost =
      candidateNorm.includes(franchiseNorm) ? 36 : overlap >= 0.5 ? 20 : overlap >= 0.3 ? 10 : 0;
    const crossMediaBoost = mediaTypeOf(item) !== currentMediaType && sameUniverseBoost > 0 ? 16 : 0;
    const popularityBoost = Math.min((item.vote_average ?? 0) * 1.2, 10) + Math.log10(1 + (item.vote_count ?? 0)) * 3;
    const exactPrefixBoost = candidateNorm.startsWith(franchiseNorm) || candidateNorm === currentNorm ? 22 : 0;
    const nextScore = base + sameUniverseBoost + crossMediaBoost + popularityBoost + exactPrefixBoost;
    const strict = sameUniverseBoost > 0 || exactPrefixBoost > 0 || base >= 110;

    const prev = scored.get(mediaKey(item));
    if (!prev || nextScore > prev.score) {
      scored.set(mediaKey(item), { item, score: nextScore, strict });
    }
  };

  collectionParts.forEach((item) => addCandidate(item, 120));
  similar.forEach((item) => addCandidate(item, 55));
  recommendations.forEach((item) => addCandidate(item, 90));
  searchResults
    .filter((item) => tokenOverlapRatio(currentTitle, titleOf(item) || "") >= 0.5)
    .forEach((item) => addCandidate(item, 40));

  const seenTitles = new Set([currentNorm]);
  const ranked = Array.from(scored.values()).sort((a, b) => b.score - a.score).filter(({ item }) => {
    const key = normalizeTitle(titleOf(item));
    if (seenTitles.has(key)) return false;
    seenTitles.add(key);
    return true;
  });
  const strictMatches = ranked.filter((entry) => entry.strict);
  const discoveryMatches = ranked.filter((entry) => !entry.strict);

  // Keep both worlds visible: strict franchise/title links + broader genre/similar discovery.
  const picked: TmdbMedia[] = [];
  const used = new Set<string>();
  const take = (pool: Array<{ item: TmdbMedia }>, limit: number) => {
    for (const candidate of pool) {
      if (picked.length >= limit) break;
      if (used.has(mediaKey(candidate.item))) continue;
      picked.push(candidate.item);
      used.add(mediaKey(candidate.item));
    }
  };

  const strictTarget = Math.min(5, strictMatches.length);
  take(strictMatches, strictTarget);
  take(discoveryMatches, 10);
  take(strictMatches, 10);

  return picked.slice(0, 10);
}

function formatLongDate(value: string | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(date);
}

function formatCurrency(value: number | undefined): string {
  if (!value || value <= 0) return "";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

function languageLabel(code: string | undefined): string {
  if (!code) return "";
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

const SITE_URL = "https://moviepedia-live.netlify.app";

const getDetails = cache(async (mediaType: MediaType, id: number) => {
  try {
    return { details: await getMediaDetails(mediaType, id), missing: false };
  } catch (error) {
    const missing = error instanceof Error && /TMDB request failed with (404|400)/.test(error.message);
    return { details: null, missing };
  }
});

function parseParams(mediaType: string, rawId: string): { mediaType: MediaType; id: number } | null {
  if ((mediaType !== "movie" && mediaType !== "tv") || !/^\d+$/.test(rawId)) return null;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return { mediaType, id };
}

export async function generateMetadata({ params }: TitlePageProps): Promise<Metadata> {
  const resolved = await params;
  const parsed = parseParams(resolved.mediaType, resolved.id);
  if (!parsed) return { title: "Title not found | Moviepedia" };
  const { details } = await getDetails(parsed.mediaType, parsed.id);
  if (!details) return { title: "Title unavailable | Moviepedia" };

  const name = titleOf(details);
  const year = ("release_date" in details ? details.release_date : details.first_air_date)?.slice(0, 4);
  const title = `${name}${year ? ` (${year})` : ""} | Moviepedia`;
  const fullDescription = details.overview?.trim() ||
    `Discover ${name}, including its cast, ratings, trailers, and where to watch.`;
  const description = fullDescription.length > 160 ? `${fullDescription.slice(0, 157).replace(/\s+\S*$/, "").trimEnd()}…` : fullDescription;
  const url = `${SITE_URL}/title/${parsed.mediaType}/${parsed.id}`;
  const imagePath = details.poster_path || details.backdrop_path;
  const image = imagePath ? getTmdbImageUrl(imagePath, "w780") : undefined;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: "Moviepedia",
      type: parsed.mediaType === "movie" ? "video.movie" : "video.tv_show",
      images: image ? [{ url: image, alt: `${name} poster` }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

async function loadTitleData(mediaType: MediaType, id: number) {
  const { details } = await getDetails(mediaType, id);
  if (!details) return null;
  const currentTitle = titleOf(details);
  const franchiseQuery = buildFranchiseQuery(currentTitle);
  const emptyList = { page: 1, results: [] as TmdbMedia[], total_pages: 0, total_results: 0 };
  const [credits, videos, recommendations, similar, watchProviders, collection, searchCurrentTitle, searchFranchiseTitle] = await Promise.all([
    getMediaCredits(mediaType, id).catch(() => ({ cast: [], crew: [] })),
    getMediaVideos(mediaType, id).catch(() => ({ id, results: [] })),
    getMediaRecommendations(mediaType, id).catch(() => emptyList),
    getMediaSimilar(mediaType, id).catch(() => emptyList),
    getMediaWatchProviders(mediaType, id).catch(() => ({ id, results: {} as TmdbWatchProvidersResponse["results"] })),
    mediaType === "movie" && details.belongs_to_collection?.id ? getCollectionDetails(details.belongs_to_collection.id).catch(() => null) : Promise.resolve(null),
    searchMulti(currentTitle).catch(() => emptyList),
    franchiseQuery !== currentTitle ? searchMulti(franchiseQuery).catch(() => emptyList) : Promise.resolve(emptyList),
  ]);
  return { details, credits, videos, recommendations, similar, watchProviders, collection, searchCurrentTitle, searchFranchiseTitle };
}

export default async function TitleDetailsPage({ params }: TitlePageProps) {
  const resolvedParams = await params;
  const parsed = parseParams(resolvedParams.mediaType, resolvedParams.id);
  if (!parsed) notFound();
  const { mediaType, id } = parsed;

  const data = await loadTitleData(mediaType, id);
  if (!data && (await getDetails(mediaType, id)).missing) notFound();

  if (!data) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <AppHeader />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-3xl font-bold">Unable to load this title</h1>
          <p className="mt-3 text-white/70">Please try again in a moment, or browse other movies and series.</p>
          <Link href="/browse" className="mt-6 inline-block rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-semibold">
            Back to browse
          </Link>
        </main>
      </div>
    );
  }

  const { details, credits, videos, recommendations, similar, watchProviders, collection, searchCurrentTitle, searchFranchiseTitle } = data;
  const title = "title" in details ? details.title : details.name;
  const relatedTitles = rankRelatedTitles({
    currentId: id,
    currentMediaType: mediaType,
    currentTitle: title,
    recommendations: recommendations.results,
    similar: similar.results,
    collectionParts: (collection?.parts ?? []) as TmdbMedia[],
    searchResults: [...searchCurrentTitle.results, ...searchFranchiseTitle.results]
      .filter((item): item is TmdbMedia => item.media_type === "movie" || item.media_type === "tv")
      .slice(0, 24),
  });
  const year = "release_date" in details ? details.release_date?.slice(0, 4) : details.first_air_date?.slice(0, 4);
  const trailer = videos.results.find((video) => video.site === "YouTube" && video.type === "Trailer");
  const youtubeVideos = videos.results.filter((video) => video.site === "YouTube");
  const detailedCast = credits.cast
    .filter((person) => {
      const character = person.character?.trim() ?? "";
      if (!character || person.job) return false;
      if (/^(self|himself|herself|themselves)(\b|\s*[-:(])/i.test(character)) return false;
      if (/archive footage/i.test(character)) return false;
      return !person.known_for_department || person.known_for_department === "Acting";
    })
    .filter((person, index, arr) => arr.findIndex((entry) => entry.id === person.id) === index)
    .slice(0, 14);
  const regionCode = ["US", "IN", "GB"].find((code) => watchProviders.results[code]);
  const region = regionCode ? watchProviders.results[regionCode] : undefined;
  const coverPath = details.backdrop_path ?? details.poster_path;
  const tmdbRatingFive = (details.vote_average ?? 0) / 2;
  const voteCount = "vote_count" in details ? details.vote_count : undefined;
  const runtimeMinutes = mediaType === "movie" ? details.runtime : details.episode_run_time?.[0];
  const totalEpisodes = mediaType === "tv" ? details.number_of_episodes : undefined;
  const totalSeasons = mediaType === "tv" ? details.number_of_seasons : undefined;
  const originCountry =
    details.production_countries?.[0]?.name ??
    (details.origin_country && details.origin_country.length > 0 ? details.origin_country.join(", ") : null);
  const releaseDate = mediaType === "movie" ? ("release_date" in details ? details.release_date : undefined) : ("first_air_date" in details ? details.first_air_date : undefined);
  const uniqueProviders = (providers: TmdbProvider[]) =>
    Array.from(new Map(providers.map((provider) => [provider.provider_id, provider])).values());
  const providerGroups = [
    { label: "Stream", providers: uniqueProviders([...(region?.flatrate ?? []), ...(region?.free ?? []), ...(region?.ads ?? [])]) },
    { label: "Rent", providers: uniqueProviders(region?.rent ?? []) },
    { label: "Buy", providers: uniqueProviders(region?.buy ?? []) },
  ].filter((group) => group.providers.length > 0);
  const facts = [
    { label: "Status", value: details.status },
    { label: mediaType === "movie" ? "Release" : "First aired", value: formatLongDate(releaseDate) },
    { label: mediaType === "movie" ? "Runtime" : "Episode runtime", value: runtimeMinutes ? `${runtimeMinutes} min` : "" },
    { label: "Language", value: languageLabel(details.original_language) },
    { label: "Origin", value: originCountry },
    ...(mediaType === "tv"
      ? [
          { label: "Seasons", value: totalSeasons ? totalSeasons.toLocaleString("en-US") : "" },
          { label: "Episodes", value: totalEpisodes ? totalEpisodes.toLocaleString("en-US") : "" },
        ]
      : [
          { label: "Budget", value: formatCurrency(details.budget) },
          { label: "Revenue", value: formatCurrency(details.revenue) },
        ]),
  ].filter((fact) => Boolean(fact.value));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />

      <main className="relative">
        {coverPath ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[300px] overflow-hidden sm:h-[360px] md:h-[500px]">
            <Image src={getTmdbImageUrl(coverPath)} alt={`${title} backdrop`} fill className="object-cover opacity-50 blur-[1px]" sizes="100vw" priority />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.24),transparent_45%)]" />
            <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-background/55 to-background" />
          </div>
        ) : null}

        <div className="relative mx-auto max-w-7xl px-3 py-5 sm:px-4 sm:py-6 md:px-6">
          <Link
            href="/browse"
            className="mb-4 inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/30 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
          >
            <span aria-hidden>←</span>
            <span>Back</span>
          </Link>
          <div className="grid gap-5 sm:gap-8 md:grid-cols-[320px_1fr] lg:grid-cols-[340px_1fr]">
            <div className="relative mx-auto w-full max-w-[340px] rounded-2xl border border-white/15 bg-black/35 p-2 shadow-2xl">
              {coverPath ? (
                <Image
                  src={getTmdbImageUrl(coverPath)}
                  alt={`${title} cover`}
                  fill
                  className="rounded-2xl object-cover opacity-25 blur-xl"
                  sizes="340px"
                />
              ) : null}
              <div className="relative overflow-hidden rounded-xl border border-white/10">
                {details.poster_path ? (
                  <Image
                    src={getTmdbImageUrl(details.poster_path, "w500")}
                    alt={title}
                    width={560}
                    height={840}
                    sizes="(max-width: 768px) 82vw, (max-width: 1200px) 38vw, 340px"
                    className="aspect-[2/3] h-auto w-full object-cover"
                    priority
                  />
                ) : (
                  <div className="flex aspect-[2/3] items-center justify-center bg-white/5 text-sm text-white/55">Poster unavailable</div>
                )}
              </div>
            </div>

            <section className="rounded-2xl border border-white/10 bg-black/30 p-4 backdrop-blur-sm sm:p-5 md:p-6">
              <p className="text-sm text-white/60">
                {mediaType === "movie" ? "MOVIE" : "SERIES"} {year ? `• ${year}` : ""}
              </p>
              <h1 className="mt-2 text-2xl font-bold sm:text-3xl md:text-4xl">{title}</h1>
              {details.tagline ? <p className="mt-3 text-white/75">{details.tagline}</p> : null}
              {details.overview ? <p className="mt-4 max-w-3xl text-sm leading-6 text-white/80 sm:leading-7">{details.overview}</p> : null}
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                {tmdbRatingFive > 0 && voteCount !== 0 ? (
                  <span className="rounded-full border border-amber-300/40 bg-amber-500/10 px-3 py-1 text-amber-200">TMDB ★ {tmdbRatingFive.toFixed(1)}/5</span>
                ) : (
                  <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-white/70">Not yet rated</span>
                )}
                {typeof voteCount === "number" && voteCount > 0 ? (
                  <span className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-white/80">{voteCount.toLocaleString("en-US")} votes</span>
                ) : null}
              </div>
              <div className="mt-4">
                <AccountActions
                  key={`${mediaType}-${id}`}
                  mediaType={mediaType}
                  mediaId={id}
                  mediaTitle={title}
                  year={year || ""}
                  rating={details.vote_average}
                  posterPath={details.poster_path}
                  trailerKey={trailer?.key ?? null}
                  trailerTitle={trailer?.name ?? `${title} trailer`}
                />
              </div>

              <div className="mt-5 border-t border-white/10 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-white">Where to watch</h2>
                  {regionCode ? <span className="text-xs text-white/55">{regionCode === "US" ? "United States" : regionCode === "IN" ? "India" : "United Kingdom"}</span> : null}
                </div>
                {providerGroups.length > 0 ? (
                  <div className="mt-3 space-y-3">
                    {providerGroups.map((group) => (
                      <div key={group.label} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                        <h3 className="w-14 shrink-0 pt-1.5 text-xs font-medium text-white/60">{group.label}</h3>
                        <div className="flex flex-wrap gap-2">
                          {group.providers.map((provider) => (
                            <div key={provider.provider_id} className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/30 px-2 py-1.5 text-xs text-white/85">
                              {provider.logo_path ? (
                                <Image src={getTmdbImageUrl(provider.logo_path, "w342")} alt="" width={20} height={20} className="h-5 w-5 rounded-full object-cover" />
                              ) : null}
                              <span>{provider.provider_name}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-white/65">
                    No streaming, rental, or purchase options are currently listed.
                    {releaseDate && releaseDate > new Date().toISOString().slice(0, 10) ? ` Releases ${formatLongDate(releaseDate)}.` : ""}
                  </p>
                )}
                {providerGroups.length > 0 ? (
                  <p className="mt-3 text-[11px] text-white/50">
                    Availability data from JustWatch.
                    {region?.link ? <> <a href={region.link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">View on TMDB</a></> : null}
                  </p>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {(details.genres ?? []).map((genre) => (
                  <span key={genre.id} className="rounded-full border border-white/20 px-3 py-1 text-xs text-white/80">
                    {genre.name}
                  </span>
                ))}
              </div>
            </section>
          </div>

          <section className="mt-6">
            <TitleVideosPanel
              trailerKey={trailer?.key ?? null}
              videos={youtubeVideos.map((video) => ({
                id: video.id,
                key: video.key,
                name: video.name,
                type: video.type,
              }))}
            />

            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 md:items-stretch">
              <CastCarousel
                members={detailedCast.map((member) => ({
                  id: member.id,
                  name: member.name,
                  profile_path: member.profile_path,
                  subtitle: member.character || "",
                }))}
              />
              {facts.length > 0 ? (
                <div className="rounded-xl border border-white/10 bg-[var(--card)] p-4">
                  <h2 className="mb-3 text-sm font-semibold text-white/75">Details</h2>
                  <dl className="grid grid-cols-2 gap-2">
                    {facts.map((fact) => (
                      <div key={fact.label} className="rounded-lg border border-white/10 bg-black/25 px-3 py-2">
                        <dt className="text-[10px] uppercase tracking-[0.14em] text-white/50">{fact.label}</dt>
                        <dd className="mt-1 text-xs font-medium text-white/90">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}
            </div>

            {relatedTitles.length > 0 ? (
            <div className="mt-6">
              <h2 className="mb-3 text-sm font-semibold text-white/70">Recommendations & Related Titles</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
                {relatedTitles.map((item) => (
                  <MediaPosterCard
                    key={mediaKey(item)}
                    id={item.id}
                    title={"title" in item ? item.title : item.name}
                    year={("release_date" in item ? item.release_date : item.first_air_date)?.slice(0, 4) || ""}
                    rating={item.vote_average}
                    posterPath={item.poster_path}
                    mediaType={"title" in item ? "movie" : "tv"}
                  />
                ))}
              </div>
            </div>
            ) : null}
          </section>
        </div>
      </main>
    </div>
  );
}
