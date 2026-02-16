"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { extractFieldErrors } from "../../../../lib/validationErrors";
import { userSchema } from "../../../../lib/validators";
import { useToast } from "../../../../components/ToastProvider";
import { Users } from "lucide-react";

const parsePhoneList = (value: string) =>
  String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export default function CreateUserPage() {
  const router = useRouter();
  const [form, setForm] = useState<any>({ role: "ADMIN" });
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const toFieldErrors = (issues: any[]) => {
    const next: Record<string, string> = {};
    for (const issue of issues) {
      const key = String(issue.path?.[0] ?? "root");
      if (!next[key]) next[key] = issue.message;
    }
    return next;
  };

  async function onCreate() {
    setMessage(null);
    setFieldErrors({});
    const parsed = userSchema.safeParse(form);
    if (!parsed.success) {
      setMessage("Invalid user data");
      setFieldErrors(toFieldErrors(parsed.error.issues));
      toast.push("Please fix the highlighted fields.", "error");
      return;
    }
    if (!parsed.data.password) {
      setMessage("Password is required for new users");
      setFieldErrors({ password: "Password is required for new users" });
      toast.push("Password is required for new users.", "error");
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...parsed.data,
        phone: parsePhoneList(parsed.data.phone),
        label: parsed.data.label && parsed.data.label.trim().length > 0 ? parsed.data.label : undefined,
      };
      await apiFetch("/users", { method: "POST", body: JSON.stringify(payload) });
      toast.push("User created successfully.", "success");
      router.push("/settings/users");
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
              />
              {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Password</label>
              <input className="input mt-2" type="password" placeholder="e.g., at least 6 characters" value={form.password || ""} onChange={(e) => setForm({ ...form, password: e.target.value })} />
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
            <button className="btn-action btn-action-create" onClick={onCreate} disabled={saving}>
              {saving ? <div className="spinner" /> : <Users className="h-5 w-5" />}
              <span>{saving ? "Saving..." : "Create User"}</span>
            </button>
            <button className="btn-black" onClick={() => { router.push("/settings/users"); }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
