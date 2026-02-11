"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../../lib/api";
import { registerSchema } from "../../lib/validators";
import { AuthShell } from "../../components/AuthShell";
import { useToast } from "../../components/ToastProvider";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const toast = useToast();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = registerSchema.safeParse({ name, email, password, confirmPassword });
    if (!parsed.success) {
      setError(parsed.error.errors[0]?.message || "Invalid registration details");
      toast.push(parsed.error.errors[0]?.message || "Invalid registration details", "error");
      return;
    }
    try {
      setSaving(true);
      const res = await apiFetch<{ token: string }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: parsed.data.name,
          email: parsed.data.email,
          password: parsed.data.password,
        }),
      });
      localStorage.setItem("token", res.token);
      toast.push("Account created.", "success");
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Registration failed");
      toast.push(err.message || "Registration failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthShell title="Register">
      <form onSubmit={onSubmit} className="auth-form">
        <label className="auth-label" htmlFor="name">Name</label>
        <input
          id="name"
          className="auth-input auth-input--warn"
          placeholder="e.g., Priya Sharma"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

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
          className="auth-input"
          placeholder="e.g., at least 6 characters"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <label className="auth-label" htmlFor="confirmPassword">Confirm Password</label>
        <input
          id="confirmPassword"
          className="auth-input"
          placeholder="e.g., repeat password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        {error && (
          <>
            <div className="auth-label" />
            <div className="text-sm text-red-600">{error}</div>
          </>
        )}

        <div className="auth-label" />
        <div className="auth-actions">
          <button className="auth-button" type="submit" disabled={saving}>
            {saving ? "Creating..." : "Register"}
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
