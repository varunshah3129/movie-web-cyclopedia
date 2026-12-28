import type { MediaType, TmdbMedia } from "@movie/core";

export function mediaTitle(item: TmdbMedia): string {
  return ("title" in item ? item.title : item.name) || "";
}

export function mediaDate(item: TmdbMedia): string {
  return ("release_date" in item ? item.release_date : item.first_air_date) || "";
}

export function mediaKind(item: TmdbMedia): MediaType {
  if (item.media_type === "movie" || item.media_type === "tv") return item.media_type;
  return "title" in item ? "movie" : "tv";
}

export function mediaKey(item: TmdbMedia): string {
  return `${mediaKind(item)}-${item.id}`;
}

export function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function isSoundtrack(item: TmdbMedia): boolean {
  const title = mediaTitle(item);
  return /\b(original (motion picture |television )?(soundtrack|score)|soundtrack|music from|songs from|ost)\b/i.test(title) ||
    (item.genre_ids?.includes(10402) === true && /\b(music|songs|score|concert)\b/i.test(title));
}

export function rankSearchResults(items: TmdbMedia[], query: string): TmdbMedia[] {
  const q = normalize(query);
  const tokens = q.split(" ").filter(Boolean);
  const score = (item: TmdbMedia): number => {
    const names = [mediaTitle(item), item.original_title, item.original_name].filter((name): name is string => Boolean(name)).map(normalize);
    let relevance = 0;
    for (const name of names) {
      let value = 0;
      if (name === q) value = 100;
      else if (name.replace(/^(the|a|an) /, "") === q) value = 95;
      else if (name.startsWith(`${q} `)) value = 72;
      else if (name.startsWith(q)) value = 62;
      else if (` ${name} `.includes(` ${q} `)) value = 52;
      else if (tokens.length > 0 && tokens.every((token) => name.includes(token))) value = 40;
      else if (name.includes(q)) value = 30;
      relevance = Math.max(relevance, value);
    }
    const votes = Math.max(0, item.vote_count ?? 0);
    const popularity = Math.max(0, item.popularity ?? 0);
    const popularityScore = Math.log10(1 + popularity) * 9 + Math.log10(1 + votes) * 11;
    const penalty = (isSoundtrack(item) && !isSoundtrackQuery(q) ? 65 : 0) + (!item.poster_path ? 15 : 0) + (item.video ? 25 : 0);
    return relevance + popularityScore - penalty;
  };
  const seen = new Set<string>();
  return items
    .filter((item) => {
      if (item.media_type !== "movie" && item.media_type !== "tv") return false;
      if (item.adult) return false;
      const key = mediaKey(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((item) => ({ item, score: score(item) }))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

function isSoundtrackQuery(q: string): boolean {
  return /\b(soundtrack|music|songs|score|ost)\b/.test(q);
}
