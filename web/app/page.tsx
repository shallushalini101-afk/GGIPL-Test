"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { apiFetch, setAccessToken } from "../lib/api";
import { loginSchema } from "../lib/validators";
import { AuthShell } from "../components/AuthShell";
import { useToast } from "../components/ToastProvider";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const toast = useToast();

  useEffect(() => {
    // Bootstrap session: Check if already logged in via cookie
    apiFetch<{ id: string }>("/auth/me", { silent: true })
      .then(() => {
        router.replace("/dashboard");
      })
      .catch(() => {
        setLoading(false);
      });
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError("Invalid credentials format");
      toast.push("Invalid credentials format.", "error");
      return;
    }
    try {
      setSaving(true);
      const res = await apiFetch<{ accessToken: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ ...parsed.data, rememberMe: remember }),
      });

      setAccessToken(res.accessToken);

      toast.push("Welcome back.", "success");
      router.push("/dashboard");
    } catch (err: any) {
      const msg = err.message || "Login failed";
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="spinner h-8 w-8" />
      </div>
    );
  }

  return (
    <AuthShell title="Login">
      <form onSubmit={onSubmit} className="auth-form">
        <label className="auth-label" htmlFor="email">Email Address</label>
        <div className="relative">
          <input
            id="email"
            className="auth-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <label className="auth-label" htmlFor="password">Password</label>
        <div className="relative">
          <input
            id="password"
            className="auth-input pr-10"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 focus:outline-none"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>

        {error && (
          <div className="col-span-2 text-sm text-red-600">{error}</div>
        )}

        <div className="auth-actions justify-between">
          <div className="flex items-center gap-2">
            <input
              id="remember"
              type="checkbox"
              className="w-4 h-4"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            <label htmlFor="remember" className="text-sm text-textPrimary">Remember Me</label>
          </div>
          <button
            className="auth-button px-6 py-2 font-semibold ml-auto"
            type="submit"
            disabled={saving}
          >
            {saving ? "Signing in..." : "Login"}
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
