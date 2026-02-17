"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { useRouter } from "next/navigation";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { userSchema } from "../../../lib/validators";
import { DataTable } from "../../../components/DataTable";
import { LoadingSpinner } from "../../../components/LoadingSpinner";
import { useToast } from "../../../components/ToastProvider";
import { Users, Edit2, Trash2, User, Plus, X } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { highlight } from "../../../lib/search";
import { SearchInput } from "../../../components/SearchInput";

const parsePhoneList = (value: string) =>
  String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export default function UsersPage() {
  const router = useRouter();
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

  // Auto-refresh when page becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        load();
      }
    };

    const handleFocus = () => {
      load();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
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
      phone: Array.isArray(user.phone) ? user.phone.join(", ") : (user.phone || ""),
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
        basePayload.phone = parsePhoneList(phone);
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
    if (!confirm("Delete this user?")) return;
    try {
      await apiFetch(`/users/${id}`, { method: "DELETE" });
      toast.push("User deleted.", "success");
      await load();
    } catch (err: any) {
      // handled by apiFetch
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
              <button className="btn-action btn-action-create" onClick={() => { router.push("/settings/users/create"); }}>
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
                sortable: true,
                header: (
                  <span className="inline-flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Name
                  </span>
                ),
                render: (u) => highlight(u.name, search),
              },
              {
                key: "email",
                header: "Email",
                sortable: true,
                render: (u) => highlight(u.email, search)
              },
              {
                key: "role",
                header: "Role",
                sortable: true,
                render: (u) => (
                  <span className={`badge ${u.role === "SUPER_ADMIN" ? "badge-dark" : "badge-muted"}`}>
                    {u.role}
                  </span>
                )
              },
              {
                key: "phone",
                header: "Phone",
                sortable: true,
                render: (u) => {
                  const phone = Array.isArray(u.phone) ? u.phone.join(", ") : (u.phone || "-");
                  return highlight(phone, search);
                }
              },
              {
                key: "isActive",
                header: "Status",
                sortable: true,
                render: (u) => (
                  <span className={`badge ${u.isActive ? "badge-success" : "badge-muted"}`}>
                    {u.isActive ? "Active" : "Inactive"}
                  </span>
                )
              },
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
              const phone = Array.isArray(u.phone) ? u.phone.join(" ") : (u.phone || "");
              return [u.name, u.email, u.role, phone, u.label || ""].some((v) =>
                String(v || "").toLowerCase().includes(q)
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
            <div className="flex items-center justify-between pb-4 border-b">
              <h3 className="text-xl font-bold">Edit User</h3>
              <button
                className="p-1 hover:bg-black/5 rounded-full transition-colors"
                onClick={() => {
                  setShowEditModal(false);
                  setEditingUser(null);
                }}
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            <div className="form-section-title-muted mt-6">Employee Settings</div>
            <div className="form-grid mt-4">
              <div>
                <label className="text-sm font-medium text-textMuted">Full Name</label>
                <input className="input mt-2" placeholder="e.g., Priya Sharma" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
              </div>
              <div>
                <label className="text-sm font-medium text-textMuted">Email Address</label>
                <input
                  className="input mt-2 opacity-60 bg-gray-50 cursor-not-allowed"
                  placeholder="e.g., priya@company.com"
                  value={form.email || ""}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  disabled
                />
                <div className="text-[11px] text-textMuted mt-1">Email cannot be changed after creation.</div>
                {fieldErrors.email && <div className="form-error mt-1">{fieldErrors.email}</div>}
              </div>
              <div>
                <label className="text-sm font-medium text-textMuted">New Password</label>
                <input className="input mt-2" type="password" placeholder="Leave blank to keep current" value={form.password || ""} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                <div className="text-[11px] text-textMuted mt-1">At least 6 characters if changing.</div>
                {fieldErrors.password && <div className="form-error mt-1">{fieldErrors.password}</div>}
              </div>
              <div>
                <label className="text-sm font-medium text-textMuted">System Role</label>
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
                <label className="text-sm font-medium text-textMuted">Phone Number (optional)</label>
                <input className="input mt-2" placeholder="e.g., 9876543210, 8765456765" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                {fieldErrors.phone && <div className="form-error mt-1">{fieldErrors.phone}</div>}
              </div>
              <div>
                <label className="text-sm font-medium text-textMuted">Department / Label (optional)</label>
                <input className="input mt-2" placeholder="e.g., Finance, HR" value={form.label || ""} onChange={(e) => setForm({ ...form, label: e.target.value })} />
                {fieldErrors.label && <div className="form-error mt-1">{fieldErrors.label}</div>}
              </div>
            </div>
            {message && <div className="form-error mt-4">{message}</div>}
            <div className="mt-8 flex gap-3 border-t pt-6">
              <button className="btn-save" onClick={onSave} disabled={saving}>
                {saving ? <div className="spinner" /> : <Users className="h-5 w-5" />}
                <span>{saving ? "Saving Changes..." : "Update User"}</span>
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
