import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";

export const metadata: Metadata = {
  title: "About | Moviepedia",
  description: "Learn about Moviepedia and how to save movies and series to your watchlist.",
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-10 md:px-6">
        <h1 className="text-3xl font-bold">About Moviepedia</h1>
        <div className="mt-6 space-y-5 text-sm leading-7 text-white/75">
          <p>Moviepedia helps you discover movies and series, watch trailers, and find out where titles are available to stream, rent, or buy.</p>
          <h2 className="pt-2 text-xl font-semibold text-white">Your watchlist</h2>
          <p>Save titles to your <Link href="/library" className="text-white underline underline-offset-2">Library</Link> without an account. Your saved titles stay in this browser. Connect TMDB if you&apos;d like to sync them with your TMDB account.</p>
          <h2 className="pt-2 text-xl font-semibold text-white">Data and availability</h2>
          <p>Movie and series information comes from <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer" className="text-white underline underline-offset-2">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          <p>Streaming, rental, and purchase information is provided by JustWatch and may vary by country.</p>
        </div>
        <Link href="/browse?type=all" className="mt-8 inline-block rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-white">Browse titles</Link>
      </main>
    </div>
  );
}
