import { discoverMediaAdvanced, getGenres, getWatchProviderList, searchMulti, type MediaType, type TmdbDiscoverFilters, type TmdbProvider } from "@movie/core";
import { NextResponse } from "next/server";
import { rankSearchResults } from "@/lib/catalog";

function asMediaType(value: string | null): MediaType | null {
  return value === "movie" || value === "tv" ? value : null;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const op = url.searchParams.get("op");

    if (op === "search") {
      const query = url.searchParams.get("query")?.trim() ?? "";
      if (query.length < 2) {
        return NextResponse.json({ error: "Invalid query" }, { status: 400 });
      }
      const rawPage = Number(url.searchParams.get("page") ?? "1");
      const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 500 ? rawPage : 1;
      if (page > 1) {
        const data = await searchMulti(query, page);
        return NextResponse.json({ ...data, results: rankSearchResults(data.results, query) });
      }
      const first = await searchMulti(query);
      const pages = [first];
      if (first.total_pages > 1) {
        const extra = await Promise.all(
          Array.from({ length: Math.min(3, first.total_pages) - 1 }, (_, index) => searchMulti(query, index + 2).catch(() => null)),
        );
        for (const data of extra) {
          if (!data) break;
          pages.push(data);
        }
      }
      return NextResponse.json({
        ...first,
        page: pages.length,
        results: rankSearchResults(pages.flatMap((data) => data.results), query),
      });
    }

    if (op === "providers") {
      const requested = url.searchParams.get("region") ?? "US";
      const region = /^(US|IN|GB|KR|JP|FR)$/.test(requested) ? requested : "US";
      const type = url.searchParams.get("mediaType");
      const types: MediaType[] = type === "movie" || type === "tv" ? [type] : ["movie", "tv"];
      const lists = await Promise.all(types.map((item) => getWatchProviderList(item, region)));
      const merged = new Map<number, TmdbProvider>();
      for (const list of lists) {
        for (const provider of list.results) {
          if (!merged.has(provider.provider_id)) merged.set(provider.provider_id, provider);
        }
      }
      return NextResponse.json({ results: Array.from(merged.values()) });
    }

    if (op === "genres") {
      const mediaType = asMediaType(url.searchParams.get("mediaType")) ?? "movie";
      return NextResponse.json(await getGenres(mediaType));
    }

    if (op === "discover") {
      const mediaType = asMediaType(url.searchParams.get("mediaType"));
      if (!mediaType) {
        return NextResponse.json({ error: "Invalid media type" }, { status: 400 });
      }
      const filters: TmdbDiscoverFilters = { page: Number(url.searchParams.get("page") ?? "1") || 1 };
      const language = url.searchParams.get("language");
      const sortBy = url.searchParams.get("sort_by");
      const includeAdult = url.searchParams.get("include_adult");
      const includeVideo = url.searchParams.get("include_video");
      const withGenres = url.searchParams.get("with_genres");
      const movieYear = url.searchParams.get("primary_release_year");
      const tvYear = url.searchParams.get("first_air_date_year");
      const voteGte = url.searchParams.get("vote_average.gte");
      const voteLte = url.searchParams.get("vote_average.lte");
      const voteCount = url.searchParams.get("vote_count.gte");
      const runtimeGte = url.searchParams.get("with_runtime_gte");
      const runtimeLte = url.searchParams.get("with_runtime_lte");
      const originalLanguage = url.searchParams.get("with_original_language");
      const watchRegion = url.searchParams.get("watch_region");
      const watchProviders = url.searchParams.get("with_watch_providers");
      const monetization = url.searchParams.get("with_watch_monetization_types");

      if (language) filters.language = language;
      if (sortBy) filters.sort_by = sortBy;
      if (includeAdult !== null) filters.include_adult = includeAdult === "true";
      if (includeVideo !== null) filters.include_video = includeVideo === "true";
      if (withGenres) filters.with_genres = withGenres;
      if (movieYear) filters.primary_release_year = Number(movieYear);
      if (tvYear) filters.first_air_date_year = Number(tvYear);
      if (voteGte) filters["vote_average.gte"] = Number(voteGte);
      if (voteLte) filters["vote_average.lte"] = Number(voteLte);
      if (voteCount) filters["vote_count.gte"] = Number(voteCount);
      if (runtimeGte) filters.with_runtime_gte = Number(runtimeGte);
      if (runtimeLte) filters.with_runtime_lte = Number(runtimeLte);
      if (originalLanguage) filters.with_original_language = originalLanguage;
      if (watchRegion) filters.watch_region = watchRegion;
      if (watchProviders) filters.with_watch_providers = watchProviders;
      if (monetization) filters.with_watch_monetization_types = monetization;

      return NextResponse.json(await discoverMediaAdvanced(mediaType, filters));
    }

    return NextResponse.json({ error: "Invalid catalog operation" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
