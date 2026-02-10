"use client";

import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { apiFetch } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, Edit2, Trash2, IdCard, Eye } from "lucide-react";
import { IconButton } from "../../components/ui/IconButton";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const toast = useToast();

  async function load() {
    setLoading(true);
    const data = await apiFetch<any[]>("/employees");
    setEmployees(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function onDeletePermanent(id: string) {
    if (!window.confirm("Delete this employee permanently? This cannot be undone.")) return;
    try {
      await apiFetch(`/employees/${id}/permanent`, { method: "DELETE" });
      toast.push("Employee deleted permanently.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete employee.", "error");
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <h2 className="section-title flex items-center gap-2">
              <IdCard className="h-5 w-5" />
              Employee List
            </h2>
            <div className="flex items-center gap-3">
              <SearchInput className="max-w-sm" placeholder="Search employees..." value={search} onChange={setSearch} />
              <button className="btn-icon" onClick={() => { window.location.href = "/employees/create"; }}>
                <Plus className="h-5 w-5" />
                <span>Create Employee</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </div>
          <DataTable
            columns={[
              {
                key: "code",
                header: (
                  <span className="inline-flex items-center gap-2">
                    <IdCard className="h-4 w-4" />
                    Code
                  </span>
                ),
                render: (e) => highlight(e.employeeCode, search),
              },
              { key: "name", header: "Name", render: (e) => highlight(e.name, search) },
              { key: "department", header: "Department", render: (e) => highlight(e.department, search) },
              { key: "contact", header: "Contact", render: (e) => highlight(e.contact, search) },
              { key: "status", header: "Status", render: (e) => (e.isActive ? "Active" : "Inactive") },
              {
                key: "actions",
                header: "Actions",
                render: (e) => (
                  <div className="table-actions">
                    <IconButton
                      icon={<Eye className="h-4 w-4" />}
                      tooltip="View Details"
                      onClick={() => (window.location.href = `/employees/${e.id}`)}
                      ariaLabel="View Details"
                      className="icon-button-eye"
                    />
                    <IconButton
                      icon={<Edit2 className="h-4 w-4" />}
                      tooltip="Edit Employee"
                      onClick={() => { window.location.href = `/employees/${e.id}/edit`; }}
                      ariaLabel="Edit Employee"
                    />
                    <IconButton
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip="Delete Permanently"
                      onClick={() => onDeletePermanent(e.id)}
                      ariaLabel="Delete Permanently"
                    />
                  </div>
                ),
              },
            ]}
            data={employees.filter((e) => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return [e.employeeCode || "", e.name || "", e.department || "", e.contact || ""].some((v: string) =>
                v.toLowerCase().includes(q)
              );
            })}
          />
        </div>
      </div>
    </AppShell>
  );
}
