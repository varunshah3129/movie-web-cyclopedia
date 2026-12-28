import { BrowseClient } from "@/components/BrowseClient";
import type { MediaType } from "@movie/core";

interface BrowsePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function BrowsePage({ searchParams }: BrowsePageProps) {
  const raw = await searchParams;
  const get = (key: string) => (typeof raw[key] === "string" ? (raw[key] as string) : "");
  const type = get("type");
  const initialType: MediaType | "all" | "kids" = type === "tv" || type === "all" || type === "kids" ? type : "movie";

  return (
    <BrowseClient
      key={JSON.stringify(raw)}
      initialType={initialType}
      initialQuery={get("q")}
      initialFilters={{
        year: get("year"),
        genre: get("genre"),
        runtimeLte: get("runtimeLte"),
        sort: get("sort"),
        provider: get("provider"),
      }}
    />
  );
}
