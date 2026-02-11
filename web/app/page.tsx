"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../lib/api";
import { loginSchema } from "../lib/validators";
import { AuthShell } from "../components/AuthShell";
import { useToast } from "../components/ToastProvider";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [debugLines, setDebugLines] = useState<string[]>([]);
  const router = useRouter();
  const toast = useToast();

  const pushDebug = (line: string) =>
    setDebugLines((prev) => [...prev.slice(-6), `${new Date().toLocaleTimeString()} ${line}`]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) router.replace("/dashboard");
    pushDebug(`api base: ${process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api"}`);
    pushDebug(`origin: ${typeof window !== "undefined" ? window.location.origin : "server"}`);
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    pushDebug("submit handler fired");
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      pushDebug("validation failed");
      setError("Invalid credentials format");
      toast.push("Invalid credentials format.", "error");
      return;
    }
    try {
      setSaving(true);
      pushDebug("calling /auth/login");
      const res = await apiFetch<{ token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      pushDebug("login success");
      if (remember) {
        localStorage.setItem("token", res.token);
      } else {
        localStorage.setItem("token", res.token);
      }
      toast.push("Welcome back.", "success");
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Login failed");
      toast.push(err.message || "Login failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthShell title="Login">
      <form onSubmit={onSubmit} className="auth-form">
        <label className="auth-label" htmlFor="email">Email Address</label>
        <input
          id="email"
          className="auth-input"
          placeholder="e.g., priya@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <label className="auth-label" htmlFor="password">Password</label>
        <input
          id="password"
          className="auth-input auth-input--warn"
          placeholder="e.g., at least 6 characters"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <div className="auth-label" />
        <label className="auth-checkbox">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          Remember Me
        </label>

        {error && (
          <>
            <div className="auth-label" />
            <div className="text-sm text-red-600">{error}</div>
          </>
        )}

        <div className="auth-label" />
        <div className="auth-actions">
          <button
            className="auth-button"
            type="submit"
            disabled={saving}
            onClick={() => pushDebug("login button click")}
          >
            {saving ? "Signing in..." : "Login"}
          </button>
          <button className="auth-link-inline" type="button">Forgot Your Password?</button>
        </div>

        {debugLines.length > 0 && (
          <>
            <div className="auth-label" />
            <div className="text-xs text-textMuted whitespace-pre-line">
              {debugLines.join("\n")}
            </div>
          </>
        )}
      </form>
    </AuthShell>
  );
}
