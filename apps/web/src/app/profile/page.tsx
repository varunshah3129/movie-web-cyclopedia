"use client";

import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { fetchTmdbBrowserSession } from "@/lib/tmdb-browser";

export default function ProfilePage() {
  const [username, setUsername] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    void fetchTmdbBrowserSession().then((session) => {
      setConnected(session.connected);
      setUsername(session.username);
      setAccountId(session.accountId);
    });
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 md:px-6">
        <h1 className="text-3xl font-bold">Profile</h1>
        {connected ? (
          <div className="mt-5 rounded-xl border border-white/10 bg-[var(--card)] p-5 text-sm">
            {username ? <p className="text-white/85">TMDB username: @{username}</p> : null}
            {accountId ? <p className="mt-2 text-white/70">Account ID: {accountId}</p> : null}
          </div>
        ) : (
          <p className="mt-5 text-white/70">You are not connected to TMDB yet. Go to Sign in to connect.</p>
        )}
      </main>
    </div>
  );
}
