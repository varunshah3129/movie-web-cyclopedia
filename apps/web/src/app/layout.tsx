import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import { ActionToastHost } from "@/components/ActionToastHost";
import { AppFooter } from "@/components/AppFooter";
import { GuestWatchlistSync } from "@/components/GuestWatchlistSync";
import "./globals.css";

const poppins = Poppins({
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://moviepedia-live.netlify.app"),
  title: "Moviepedia",
  description: "Discover movies and series, watch trailers, find where to stream, and save titles to your watchlist.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ActionToastHost />
        {children}
        <AppFooter />
        <GuestWatchlistSync />
      </body>
    </html>
  );
}
