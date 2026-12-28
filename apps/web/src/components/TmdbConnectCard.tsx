"use client";

import { useEffect, useState } from "react";
import { fetchTmdbBrowserSession } from "@/lib/tmdb-browser";

export function TmdbConnectCard() {
  const [status, setStatus] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [existingAccountId, setExistingAccountId] = useState<number | null>(null);

  useEffect(() => {
    window.localStorage.removeItem("tmdb_session_id");
    window.localStorage.removeItem("tmdb_account_id");
    void fetchTmdbBrowserSession().then((session) => {
      if (!session.connected) return;
      setExistingAccountId(session.accountId);
      if (session.username) {
        window.localStorage.setItem("tmdb_connected", "1");
        window.localStorage.setItem("tmdb_username", session.username);
        setStatus(`Connected TMDB as @${session.username}.`);
        window.dispatchEvent(new Event("tmdb-auth-changed"));
      }
    });
  }, []);

  async function connectTmdb() {
    setLoading(true);
    try {
      const response = await fetch("/api/tmdb/auth/request-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error("Failed to create request token");
      const data = (await response.json()) as { authUrl: string };
      window.location.href = data.authUrl;
    } catch {
      setStatus("Unable to start TMDB connect flow.");
      setLoading(false);
    }
  }

  return (
    <div className="mt-6 rounded-2xl border border-white/10 bg-[var(--card)] p-6">
      <h2 className="text-lg font-bold">Connect TMDB account</h2>
      <p className="mt-2 text-sm text-white/65">This generates session IDs the proper TMDB way at runtime.</p>
      {existingAccountId ? (
        <p className="mt-3 text-xs text-white/60">Existing TMDB session found (account {existingAccountId}).</p>
      ) : null}
      <button
        type="button"
        onClick={() => void connectTmdb()}
        disabled={loading}
        className="mt-4 rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-semibold disabled:opacity-60"
      >
        {loading ? "Connecting..." : "Connect with TMDB"}
      </button>
      {status ? <p className="mt-3 text-sm text-white/70">{status}</p> : null}
    </div>
  );
}
