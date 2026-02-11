"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { extractFieldErrors } from "../../lib/validationErrors";
import { useToast } from "../../components/ToastProvider";

type Profile = {
  id: string;
  name: string;
  email: string;
  role: string;
};

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const toast = useToast();

  useEffect(() => {
    apiFetch<Profile>("/auth/me")
      .then((me) => {
        setProfile(me);
        setName(me.name || "");
        setEmail(me.email || "");
        setRole(me.role || "");
      })
      .catch(() => {
        setProfile(null);
      });
  }, []);

  const canEditEmail = role === "SUPER_ADMIN";

  async function onSave() {
    setFieldErrors({});
    if (!name.trim()) {
      setFieldErrors({ name: "Name is required." });
      toast.push("Name is required.", "error");
      return;
    }
    if (password && password.length < 6) {
      setFieldErrors({ password: "Password must be at least 6 characters." });
      toast.push("Password must be at least 6 characters.", "error");
      return;
    }
    if (password && password !== confirm) {
      setFieldErrors({ confirm: "Passwords do not match." });
      toast.push("Passwords do not match.", "error");
      return;
    }

    const payload: any = { name: name.trim() };
    if (canEditEmail) payload.email = email.trim();
    if (password) payload.password = password;

    try {
      setSaving(true);
      const updated = await apiFetch<Profile>("/auth/profile", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setProfile(updated);
      setName(updated.name || "");
      setEmail(updated.email || "");
      setPassword("");
      setConfirm("");
      toast.push("Profile updated.", "success");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        return;
      }
      toast.push(err.message || "Failed to update profile.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="section-card space-y-6">
        <div className="section-header">
          <h1 className="section-title">Profile</h1>
          <div className="text-sm text-textMuted">Personal account settings</div>
        </div>

        <div className="form-grid">
          <div>
            <label className="text-sm text-textMuted">Name</label>
            <input className="input mt-2" placeholder="e.g., Priya Sharma" value={name} onChange={(e) => setName(e.target.value)} />
            {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">Email</label>
            <input
              className="input mt-2"
              placeholder="e.g., priya@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              readOnly={!canEditEmail}
            />
            {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">Role</label>
            <input className="input mt-2" value={role} readOnly />
          </div>
        </div>

        <div className="form-section-title">Password</div>
        <div className="form-grid">
          <div>
            <label className="text-sm text-textMuted">New Password (optional)</label>
            <input
              className="input mt-2"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank to keep current"
            />
            {fieldErrors.password && <div className="form-error mt-1">{fieldErrors.password}</div>}
          </div>
          <div>
            <label className="text-sm text-textMuted">Confirm Password (optional)</label>
            <input
              className="input mt-2"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat new password"
            />
            {fieldErrors.confirm && <div className="form-error mt-1">{fieldErrors.confirm}</div>}
          </div>
        </div>

        <button className="btn" onClick={onSave} disabled={saving}>
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </AppShell>
  );
}
