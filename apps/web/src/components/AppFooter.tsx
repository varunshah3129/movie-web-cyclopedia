import Link from "next/link";

const links = [
  { href: "/", label: "Home" },
  { href: "/browse?type=all", label: "Browse" },
  { href: "/movies", label: "Movies" },
  { href: "/series", label: "Series" },
  { href: "/kids", label: "Kids" },
  { href: "/library", label: "Library" },
  { href: "/about", label: "About" },
];

export function AppFooter() {
  return (
    <footer className="mt-auto border-t border-white/10 bg-black/60">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-bold tracking-[0.1em] text-[var(--brand)]">MOVIEPEDIA</p>
            <p className="mt-1 text-sm text-white/60">Find your next movie or series.</p>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/70">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-white">{link.label}</Link>
            ))}
          </nav>
        </div>
        <div className="mt-6 flex flex-col gap-2 border-t border-white/10 pt-5 text-xs leading-5 text-white/50 sm:flex-row sm:justify-between">
          <p>
            This product uses the{" "}
            <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#01b4e4] hover:underline">TMDB</a>{" "}
            API but is not endorsed or certified by TMDB. Streaming availability provided by JustWatch.
          </p>
          <p className="shrink-0">© {new Date().getFullYear()} Moviepedia</p>
        </div>
      </div>
    </footer>
  );
}
