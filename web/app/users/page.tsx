"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { extractFieldErrors } from "../../lib/validationErrors";
import { userSchema } from "../../lib/validators";
import { ExpandableCreatePanel } from "../../components/ExpandableCreatePanel";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Users, Edit2, Trash2, User } from "lucide-react";
import { IconButton } from "../../components/ui/IconButton";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ role: "ADMIN" });
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [currentRole, setCurrentRole] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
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

  async function onCreate(close: () => void) {
    setMessage(null);
    setFieldErrors({});
    const parsed = userSchema.safeParse(form);
    if (!parsed.success) {
      setMessage("Invalid user data");
      toast.push("Please fill all required fields.", "error");
      return;
    }
    if (!editingId && !parsed.data.password) {
      setMessage("Password is required for new users");
      toast.push("Password is required for new users.", "error");
      return;
    }
    try {
      setSaving(true);
      if (editingId) {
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
        await apiFetch(`/users/${editingId}`, { method: "PUT", body: JSON.stringify(updatePayload) });
        toast.push("User updated successfully.", "success");
      } else {
        await apiFetch("/users", { method: "POST", body: JSON.stringify(parsed.data) });
        toast.push("User created successfully.", "success");
      }
      setForm({ role: "ADMIN" });
      setEditingId(null);
      await load();
      close();
      setPanelOpen(false);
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

  async function onDelete(id: string) {
    try {
      await apiFetch(`/users/${id}`, { method: "DELETE" });
      toast.push("User deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete user.", "error");
    }
  }

  function startEdit(user: any) {
    setEditingId(user.id);
    setPanelOpen(true);
    setFieldErrors({});
    setForm({
      name: user.name,
      email: user.email,
      password: "",
      role: user.role,
      phone: user.phone || "",
      label: user.label || "",
      isActive: user.isActive,
    });
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <ExpandableCreatePanel title="Users" open={panelOpen} onOpenChange={setPanelOpen}>
          {(close) => (
            <>
              <div className="form-section-title">User Details</div>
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
                    disabled={Boolean(editingId)}
                  />
                  {editingId && (
                    <div className="text-xs text-textMuted mt-1">Email is locked for existing users.</div>
                  )}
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
                    disabled={Boolean(editingId) && currentRole !== "SUPER_ADMIN"}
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
                <button className="btn-icon" onClick={() => onCreate(close)} disabled={saving}>
                  {saving ? <div className="spinner" /> : <Users className="h-5 w-5" />}
                  <span>{saving ? "Saving..." : editingId ? "Update User" : "Create User"}</span>
                </button>
                <button className="btn-ghost" type="button" onClick={() => { close(); setPanelOpen(false); }}>Cancel</button>
              </div>
            </>
          )}
        </ExpandableCreatePanel>

        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <User className="h-5 w-5" />
              User List
            </h2>
            <SearchInput className="max-w-sm" placeholder="Search users..." value={search} onChange={setSearch} />
            {loading && <LoadingSpinner />}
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
                      onClick={() => startEdit(u)}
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
    </AppShell>
  );
}
