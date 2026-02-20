"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../../components/AppShell";
import { apiFetch } from "../../../../../lib/api";
import { extractFieldErrors } from "../../../../../lib/validationErrors";
import { userSchema } from "../../../../../lib/validators";
import { useToast } from "../../../../../components/ToastProvider";
import { Users } from "lucide-react";

const parsePhoneList = (value: string) =>
  String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export default function EditUserPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [form, setForm] = useState<any>({ role: "ADMIN" });
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentRole, setCurrentRole] = useState<string | null>(null);
  const toast = useToast();

  const toFieldErrors = (issues: any[]) => {
    const next: Record<string, string> = {};
    for (const issue of issues) {
      const key = String(issue.path?.[0] ?? "root");
      if (!next[key]) next[key] = issue.message;
    }
    return next;
  };

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiFetch<any[]>("/users");
      const user = (data || []).find((u: any) => u.id === id);
      if (!user) {
        setLoadError("User not found.");
        return;
      }
      setForm({
        name: user.name,
        email: user.email,
        password: "",
        role: user.role,
        phone: Array.isArray(user.phone) ? user.phone.join(", ") : (user.phone || ""),
        label: user.label || "",
        isActive: user.isActive,
      });
    } catch (err: any) {
      const msg = err?.message || "Failed to load user.";
      setLoadError(msg);
      toast.push(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) load();
    apiFetch<any>("/auth/me")
      .then((me) => setCurrentRole(me.role))
      .catch(() => setCurrentRole(null));
  }, [id]);

  async function onSave() {
    setMessage(null);
    setFieldErrors({});
    const parsed = userSchema.safeParse(form);
    if (!parsed.success) {
      setMessage("Invalid user data");
      setFieldErrors(toFieldErrors(parsed.error.issues));
      toast.push("Please fix the highlighted fields.", "error");
      return;
    }
    try {
      setSaving(true);
      const { email, role, password, phone, label, ...rest } = parsed.data;
      const basePayload: any = { ...rest };
      if (password && password.trim().length > 0) {
        basePayload.password = password;
      }
      if (phone && phone.trim().length > 0) {
        basePayload.phone = parsePhoneList(phone);
      }
      if (label && label.trim().length > 0) {
        basePayload.label = label;
      }
      const updatePayload = currentRole === "SUPER_ADMIN" ? { ...basePayload, role } : basePayload;
      await apiFetch(`/users/${id}`, { method: "PUT", body: JSON.stringify(updatePayload) });
      toast.push("User updated successfully.", "success");
      router.push("/settings/users");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        setMessage(null);
        return;
      }
      setMessage(err.message);
      toast.push(err.message || "Failed to update user.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="section-card space-y-3">
          <h1 className="section-title">Edit User</h1>
          <div className="text-sm text-textMuted">Loading user details...</div>
        </div>
      </AppShell>
    );
  }

  if (loadError) {
    return (
      <AppShell>
        <div className="section-card space-y-4">
          <h1 className="section-title">Edit User</h1>
          <div className="form-error">{loadError}</div>
          <div className="flex gap-3">
            <button className="btn-action btn-action-create" onClick={() => load()}>
              Retry
            </button>
            <button className="btn-black" type="button" onClick={() => { router.push("/settings/users"); }}>
              Back to Users
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        onClick={() => { router.push("/settings/users"); }}
      >
        <div
          className="w-full max-w-4xl rounded-lg bg-white p-6 shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <div className="section-title">Edit User</div>
            <button
              className="inline-flex items-center gap-2 rounded-md px-3 py-2 bg-sky-600 text-white hover:bg-sky-700 transition duration-150"
              type="button"
              onClick={() => { router.push("/settings/users"); }}
              disabled={saving}
            >
              Close
            </button>
          </div>
          <div className="form-section-title-muted mt-3">User Details</div>
          <div className="form-grid mt-4">
            <div>
              <label className="text-sm text-textMuted">Name</label>
              <input className="input mt-2" placeholder="e.g., Priya Sharma" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Email</label>
              <input
                className="input mt-2"
                placeholder="e.g., priya@company.com"
                value={form.email || ""}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                disabled
              />
              <div className="text-xs text-textMuted mt-1">Email is locked for existing users.</div>
              {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Password (optional)</label>
              <input className="input mt-2" type="password" placeholder="e.g., at least 6 characters" value={form.password || ""} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              {fieldErrors.password && <div className="form-error mt-1">{fieldErrors.password}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Role</label>
              <select
                className="input mt-2"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                disabled={currentRole !== "SUPER_ADMIN"}
              >
                <option value="ADMIN">ADMIN</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="USER">USER</option>
              </select>
              {fieldErrors.role && <div className="form-error mt-1">{fieldErrors.role}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Phone Number</label>
              <input className="input mt-2" placeholder="e.g., 9876543210, 8765456765" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              {fieldErrors.phone && <div className="form-error mt-1">{fieldErrors.phone}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Description / Label (optional)</label>
              <input className="input mt-2" placeholder="e.g., Finance approver" value={form.label || ""} onChange={(e) => setForm({ ...form, label: e.target.value })} />
              {fieldErrors.label && <div className="form-error mt-1">{fieldErrors.label}</div>}
            </div>
          </div>
          {message && <div className="form-error mt-2">{message}</div>}
          <div className="mt-4 flex gap-3">
            <button className="btn-save" onClick={onSave} disabled={saving}>
              {saving ? <div className="spinner" /> : <Users className="h-5 w-5" />}
              <span>{saving ? "Saving..." : "Update User"}</span>
            </button>
            <button className="btn-black" type="button" onClick={() => { router.back(); }} disabled={saving}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
