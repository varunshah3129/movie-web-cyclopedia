import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-sm font-semibold tracking-[0.2em] text-[var(--brand)]">404</p>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">This scene is missing</h1>
        <p className="mt-4 text-white/70">We couldn&apos;t find the page or title you&apos;re looking for. Search for something else or explore popular movies and series.</p>
        <form action="/browse" method="get" className="mx-auto mt-8 flex max-w-md gap-2">
          <input type="hidden" name="type" value="all" />
          <input name="q" aria-label="Search movies or series" placeholder="Search movies or series" minLength={2} required className="min-w-0 flex-1 rounded-md border border-white/20 bg-black/30 px-3 py-2 text-sm outline-none focus:border-white/50" />
          <button type="submit" className="rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-white">Search</button>
        </form>
        <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm">
          <Link href="/" className="rounded-md border border-white/25 px-4 py-2 hover:bg-white/5">Go home</Link>
          <Link href="/browse?type=all" className="rounded-md border border-white/25 px-4 py-2 hover:bg-white/5">Browse titles</Link>
        </div>
      </main>
    </div>
  );
}
