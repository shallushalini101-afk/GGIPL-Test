"use client";

import { useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { userSchema } from "../../../lib/validators";
import { useToast } from "../../../components/ToastProvider";
import { Users } from "lucide-react";

export default function CreateUserPage() {
  const [form, setForm] = useState<any>({ role: "ADMIN" });
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function onCreate() {
    setMessage(null);
    setFieldErrors({});
    const parsed = userSchema.safeParse(form);
    if (!parsed.success) {
      setMessage("Invalid user data");
      toast.push("Please fill all required fields.", "error");
      return;
    }
    if (!parsed.data.password) {
      setMessage("Password is required for new users");
      toast.push("Password is required for new users.", "error");
      return;
    }
    try {
      setSaving(true);
      await apiFetch("/users", { method: "POST", body: JSON.stringify(parsed.data) });
      toast.push("User created successfully.", "success");
      window.location.href = "/users";
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to create user.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="section-title">Create User</div>
          <div className="form-section-title-muted">User Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Name</label>
              <input className="input mt-2" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Email</label>
              <input
                className="input mt-2"
                value={form.email || ""}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Password</label>
              <input className="input mt-2" type="password" value={form.password || ""} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              {fieldErrors.password && <div className="form-error mt-1">{fieldErrors.password}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Role</label>
              <select
                className="input mt-2"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="ADMIN">ADMIN</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="USER">USER</option>
              </select>
              {fieldErrors.role && <div className="form-error mt-1">{fieldErrors.role}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Phone Number</label>
              <input className="input mt-2" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              {fieldErrors.phone && <div className="form-error mt-1">{fieldErrors.phone}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Description / Label</label>
              <input className="input mt-2" value={form.label || ""} onChange={(e) => setForm({ ...form, label: e.target.value })} />
              {fieldErrors.label && <div className="form-error mt-1">{fieldErrors.label}</div>}
            </div>
          </div>
          {message && <div className="form-error mt-2">{message}</div>}
          <div className="mt-4 flex gap-3">
            <button className="btn-icon" onClick={onCreate} disabled={saving}>
              {saving ? <div className="spinner" /> : <Users className="h-5 w-5" />}
              <span>{saving ? "Saving..." : "Create User"}</span>
            </button>
            <button className="btn-ghost" type="button" onClick={() => { window.location.href = "/users"; }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

