"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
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
    if (!name.trim()) {
      toast.push("Name is required.", "error");
      return;
    }
    if (password && password.length < 6) {
      toast.push("Password must be at least 6 characters.", "error");
      return;
    }
    if (password && password !== confirm) {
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
            <input className="input mt-2" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-textMuted">Email</label>
            <input
              className="input mt-2"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              readOnly={!canEditEmail}
            />
          </div>
          <div>
            <label className="text-sm text-textMuted">Role</label>
            <input className="input mt-2" value={role} readOnly />
          </div>
        </div>

        <div className="form-section-title">Password</div>
        <div className="form-grid">
          <div>
            <label className="text-sm text-textMuted">New Password</label>
            <input
              className="input mt-2"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank to keep current"
            />
          </div>
          <div>
            <label className="text-sm text-textMuted">Confirm Password</label>
            <input
              className="input mt-2"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat new password"
            />
          </div>
        </div>

        <button className="btn" onClick={onSave} disabled={saving}>
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </AppShell>
  );
}
