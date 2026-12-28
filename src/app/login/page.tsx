"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Brand } from "@/components/layout/Brand";

export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  // Strict cookies can be absent on an initial cross-site navigation from
  // a dashboard. Recheck on the Cinema origin before requesting credentials.
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => { controller.abort(); setChecking(false); }, 5000);
    fetch("/api/auth", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then(response => {
        if (controller.signal.aborted) return;
        if (response.ok) window.location.replace(new URLSearchParams(window.location.search).get("return")==="profiles"?"/profiles":"/settings");
        else setChecking(false);
      })
      .catch(() => { if (!controller.signal.aborted) setChecking(false); })
      .finally(() => window.clearTimeout(timeout));
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking || busy) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: form.get("username"), password: form.get("password"), rememberMe: form.has("rememberMe") }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      window.location.replace(new URLSearchParams(window.location.search).get("return")==="profiles"?"/profiles":"/settings");
    } catch (error) { setError((error as Error).message); setBusy(false); }
  }
  return <main className="login-screen">
    <div className="login-card">
      <Brand />
      <h1>Administrator sign in</h1>
      <p className="text-zinc-400 text-sm">Only needed to manage profiles and shared sources. Anyone on the permitted network can browse as a guest.</p>
      <Link href="/profiles" className="mt-3 inline-block text-sm text-violet-300">Continue as guest</Link>
      <form method="post" onSubmit={submit} className="mt-8 grid gap-5">
        <label className="grid gap-2 text-sm">Username<input name="username" autoComplete="username" spellCheck={false} required maxLength={32} className="cinema-input" /></label>
        <label className="grid gap-2 text-sm">Password<input type="password" name="password" autoComplete="current-password" required maxLength={128} className="cinema-input" /></label>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <input type="checkbox" name="rememberMe" className="mt-0.5 h-5 w-5 shrink-0 accent-violet-400" />
          <span><span className="block text-sm font-medium">Remember me</span><span className="block text-xs text-zinc-400">Stay signed in for 30 days on this device.</span></span>
        </label>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <button disabled={busy || checking} className="cinema-primary" type="submit">{checking ? "Checking session…" : busy ? "Signing in…" : "Sign In"}</button>
      </form>
    </div>
  </main>;
}
