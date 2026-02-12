"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { apiFetch } from "../lib/api";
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
  const router = useRouter();
  const toast = useToast();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) router.replace("/dashboard");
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
      const res = await apiFetch<{ token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });

      // Always store token for API calls to work,
      // even if "Remember Me" is not used for long-term persistence in future versions.
      localStorage.setItem("token", res.token);

      toast.push("Welcome back.", "success");
      router.push("/dashboard");
    } catch (err: any) {
      const msg = err.message || "Login failed";
      setError(msg);
      // apiFetch already shows a toast, but we can add more specific logic if needed.
      // However, per user request "show particular toast based on failed case",
      // we ensure the error from API is shown.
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
        <div className="relative">
          <input
            id="password"
            className="auth-input auth-input--warn pr-10"
            placeholder="e.g., at least 6 characters"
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
          >
            {saving ? "Signing in..." : "Login"}
          </button>
          <button className="auth-link-inline" type="button">Forgot Your Password?</button>
        </div>
      </form>
    </AuthShell>
  );
}
