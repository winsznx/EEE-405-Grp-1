"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Radio, User, Lock, Eye, EyeOff, AlertCircle } from "lucide-react";
import { DEMO_CREDENTIALS } from "@/lib/constants";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    await new Promise<void>((r) => setTimeout(r, 600));

    if (
      username === DEMO_CREDENTIALS.username &&
      password === DEMO_CREDENTIALS.password
    ) {
      sessionStorage.setItem("smartroom_auth", "true");
      router.push("/dashboard");
    } else {
      setError("Invalid credentials. Check the hint below.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg grid-bg flex items-center justify-center p-6 relative">
      {/* Background glow */}
      <div
        className="absolute w-[400px] h-[400px] rounded-full blur-3xl pointer-events-none"
        style={{ background: "rgba(16,185,129,0.04)" }}
      />

      <div className="w-full max-w-sm relative z-10">
        {/* Logotype above card */}
        <div className="mb-6 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-green-glow font-mono font-bold tracking-widest text-sm"
          >
            <Radio size={16} className="text-green-500" />
            SMARTROOM
          </Link>
          <h1 className="font-mono text-xl font-bold text-text-primary mt-4">
            Access Dashboard
          </h1>
          <p className="text-text-secondary text-sm mt-1">
            Enter your credentials to continue
          </p>
        </div>

        {/* Card */}
        <div className="gradient-border bg-card rounded-xl p-6 relative">
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* USERNAME */}
            <div>
              <label className="block font-mono text-xs text-text-secondary mb-1.5 tracking-wider uppercase">
                Username
              </label>
              <div className="relative">
                <User
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
                />
                <input
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username"
                  className="w-full bg-surface border border-border rounded-lg pl-9 pr-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-green-500/60 transition-colors font-mono"
                />
              </div>
            </div>

            {/* PASSWORD */}
            <div>
              <label className="block font-mono text-xs text-text-secondary mb-1.5 tracking-wider uppercase">
                Password
              </label>
              <div className="relative">
                <Lock
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
                />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-surface border border-border rounded-lg pl-9 pr-10 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-green-500/60 transition-colors font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-secondary transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {/* Error state */}
            {error && (
              <div className="flex items-center gap-2 text-red-400 text-xs bg-red-400/5 border border-red-400/20 rounded-lg px-3 py-2">
                <AlertCircle size={14} className="shrink-0" />
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-green-500 text-bg font-mono font-bold py-3 rounded-lg hover:bg-green-400 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-bg/30 border-t-bg animate-spin" />
                  AUTHENTICATING...
                </>
              ) : (
                "LOGIN"
              )}
            </button>
          </form>
        </div>

        {/* Below card */}
        <div className="mt-4 text-center space-y-2">
          <p className="font-mono text-xs text-text-muted">
            Default: {DEMO_CREDENTIALS.username} / {DEMO_CREDENTIALS.password}
          </p>
          <Link
            href="/"
            className="inline-block font-mono text-xs text-text-muted hover:text-text-secondary transition-colors"
          >
            ← Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
