"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { apiFetch } from "../../lib/api";
import { registerSchema } from "../../lib/validators";
import { AuthShell } from "../../components/AuthShell";
import { useToast } from "../../components/ToastProvider";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const toast = useToast();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = registerSchema.safeParse({ name, email, password, confirmPassword });
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Invalid input";
      setError(msg);
      toast.push(msg, "error");
      return;
    }

    try {
      setSaving(true);
      await apiFetch("/auth/register", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });

      toast.push("Registration successful. Please login.", "success");
      router.push("/");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthShell title="Create Account">
      <form onSubmit={onSubmit} className="auth-form">
        <label className="auth-label" htmlFor="name">Full Name</label>
        <div className="relative">
          <input
            id="name"
            className="auth-input"
            placeholder="e.g., Priya Sharma"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <label className="auth-label" htmlFor="email">Email Address</label>
        <div className="relative">
          <input
            id="email"
            className="auth-input"
            placeholder="e.g., priya@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <label className="auth-label" htmlFor="password">Password</label>
        <div className="relative">
          <input
            id="password"
            className="auth-input pr-10"
            placeholder="At least 6 characters"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 focus:outline-none"
          >
            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>

        <label className="auth-label" htmlFor="confirmPassword">Confirm Password</label>
        <div className="relative">
          <input
            id="confirmPassword"
            className="auth-input"
            placeholder="Repeat password"
            type={showPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        {error && (
          <div className="col-start-2 text-sm text-red-600">{error}</div>
        )}

        <div className="auth-actions">
          <button
            className="auth-button"
            type="submit"
            disabled={saving}
          >
            {saving ? "Creating Account..." : "Register"}
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
