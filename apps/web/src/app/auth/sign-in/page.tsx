"use client";

import Link from "next/link";
import { TmdbConnectCard } from "@/components/TmdbConnectCard";

export default function SignInPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4">
        <Link href="/" className="mb-8 text-center text-lg font-bold tracking-widest">
          MOVIEPEDIA
        </Link>

        <TmdbConnectCard />
        <p className="mt-3 text-center text-xs text-white/55">
          Connect TMDB to sync watchlist, favorites, and ratings with your TMDB profile.
        </p>
      </main>
    </div>
  );
}
