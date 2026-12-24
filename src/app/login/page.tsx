"use client";

import { useState, type FormEvent } from "react";
import { Brand } from "@/components/layout/Brand";

export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(form)) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      try { localStorage.removeItem("xalonstream:recentQueries"); } catch { /* Browser storage is optional. */ }
      window.location.replace("/");
    } catch (error) { setError((error as Error).message); setBusy(false); }
  }
  return <main className="login-screen">
    <div className="login-card">
      <Brand />
      <h1>Welcome to Cinema</h1>
      <p className="text-zinc-400 text-sm">Sign in to your private entertainment library.</p>
      <form method="post" onSubmit={submit} className="mt-8 grid gap-5">
        <label className="grid gap-2 text-sm">Username<input name="username" autoComplete="username" spellCheck={false} required maxLength={32} className="cinema-input" /></label>
        <label className="grid gap-2 text-sm">Password<input type="password" name="password" autoComplete="current-password" required maxLength={128} className="cinema-input" /></label>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <button disabled={busy} className="cinema-primary" type="submit">{busy ? "Signing in…" : "Sign In"}</button>
      </form>
    </div>
  </main>;
}
