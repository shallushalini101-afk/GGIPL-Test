"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { extractFieldErrors } from "../../lib/validationErrors";
import { userSchema } from "../../lib/validators";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Users, Edit2, Trash2, User, Plus } from "lucide-react";
import { IconButton } from "../../components/ui/IconButton";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [currentRole, setCurrentRole] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<any>({ role: "ADMIN" });
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/users");
    setUsers(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
    apiFetch<any>("/auth/me")
      .then((me) => setCurrentRole(me.role))
      .catch(() => setCurrentRole(null));
  }, []);

  const toFieldErrors = (issues: any[]) => {
    const next: Record<string, string> = {};
    for (const issue of issues) {
      const key = String(issue.path?.[0] ?? "root");
      if (!next[key]) next[key] = issue.message;
    }
    return next;
  };

  function openEdit(user: any) {
    setEditingUser(user);
    setForm({
      name: user.name || "",
      email: user.email || "",
      password: "",
      role: user.role || "ADMIN",
      phone: user.phone || "",
      label: user.label || "",
      isActive: user.isActive,
    });
    setFieldErrors({});
    setMessage(null);
    setShowEditModal(true);
  }

  async function onSave() {
    setMessage(null);
    setFieldErrors({});
    if (!editingUser) return;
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
        basePayload.phone = phone;
      }
      if (label && label.trim().length > 0) {
        basePayload.label = label;
      }
      const updatePayload = currentRole === "SUPER_ADMIN" ? { ...basePayload, role } : basePayload;
      await apiFetch(`/users/${editingUser.id}`, { method: "PUT", body: JSON.stringify(updatePayload) });
      toast.push("User updated successfully.", "success");
      setShowEditModal(false);
      setEditingUser(null);
      await load();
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

  async function onDelete(id: string) {
    try {
      await apiFetch(`/users/${id}`, { method: "DELETE" });
      toast.push("User deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete user.", "error");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <User className="h-5 w-5" />
              User List
            </h2>
            <div className="flex items-center gap-3">
              <SearchInput className="max-w-sm" placeholder="Search users..." value={search} onChange={setSearch} />
              <button className="btn-icon" onClick={() => { window.location.href = "/users/create"; }}>
                <Plus className="h-5 w-5" />
                <span>Create User</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <DataTable
            columns={[
              {
                key: "name",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Name
                  </span>
                ),
                render: (u) => highlight(u.name, search),
              },
              { key: "email", header: "Email", render: (u) => highlight(u.email, search) },
              { key: "role", header: "Role", render: (u) => highlight(u.role, search) },
              { key: "phone", header: "Phone", render: (u) => highlight(u.phone || "-", search) },
              { key: "label", header: "Label", render: (u) => highlight(u.label || "-", search) },
              { key: "status", header: "Status", render: (u) => (u.isActive ? "Active" : "Inactive") },
              {
                key: "actions",
                header: "Actions",
                render: (u) => (
                  <div className="table-actions">
                    <IconButton
                      icon={<Edit2 className="h-4 w-4" />}
                      tooltip="Edit User"
                      onClick={() => openEdit(u)}
                      ariaLabel="Edit User"
                    />
                    <IconButton
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip={u.role === "SUPER_ADMIN" ? "Super Admin cannot be deleted" : "Delete User"}
                      onClick={() => onDelete(u.id)}
                      disabled={u.role === "SUPER_ADMIN"}
                      ariaLabel="Delete User"
                    />
                  </div>
                ),
              },
            ]}
            data={users.filter((u) => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [u.name, u.email, u.role, u.phone || "", u.label || ""].some((v: string) =>
                v.toLowerCase().includes(q)
              );
            })}
          />
        </div>
      </div>

      {showEditModal && editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => {
            setShowEditModal(false);
            setEditingUser(null);
            setMessage(null);
            setFieldErrors({});
          }}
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
                onClick={() => {
                  setShowEditModal(false);
                  setEditingUser(null);
                }}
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
                  disabled={currentRole !== "SUPER_ADMIN"}
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  <option value="USER">USER</option>
                </select>
                {fieldErrors.role && <div className="form-error mt-1">{fieldErrors.role}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Phone Number (optional)</label>
                <input className="input mt-2" placeholder="e.g., 9876543210" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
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
              <button className="btn-icon" onClick={onSave} disabled={saving}>
                {saving ? <div className="spinner" /> : <Users className="h-5 w-5" />}
                <span>{saving ? "Saving..." : "Update User"}</span>
              </button>
              <button
                className="btn-black"
                type="button"
                onClick={() => {
                  setShowEditModal(false);
                  setEditingUser(null);
                }}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
