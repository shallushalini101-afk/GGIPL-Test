"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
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
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/users");
    setUsers(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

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
                      onClick={() => { window.location.href = `/users/${u.id}/edit`; }}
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
