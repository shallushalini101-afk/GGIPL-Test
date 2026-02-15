"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../components/AppShell";
import { PageShell } from "../../components/PageShell";
import { apiFetch } from "../../lib/api";
import { DataTable } from "../../components/DataTable";
import { LoadingSpinner } from "../../components/LoadingSpinner";
import { useToast } from "../../components/ToastProvider";
import { Plus, Trash2, IdCard, Eye, Edit2 } from "lucide-react";
import { IconButton } from "../../components/ui/IconButton";
import { highlight } from "../../lib/search";
import { SearchInput } from "../../components/SearchInput";

export default function EmployeesPage() {
  const router = useRouter();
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


  function openDetails(id: string) {
    router.push(`/employees/${id}`);
  }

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
      <PageShell
        title={
          <div className="flex items-center gap-2">
            <IdCard className="h-6 w-6 text-primary" />
            <span>Employee List</span>
          </div>
        }
        actions={
          <>
            <SearchInput className="w-full sm:w-auto sm:max-w-xs" placeholder="Search Name, Email, Phone..." value={search} onChange={setSearch} />
            <div className="flex items-center gap-2">
              <button className="btn-action btn-action-create w-full sm:w-auto justify-center" onClick={() => { router.push("/employees/create"); }}>
                <Plus className="h-5 w-5" />
                <span className="hidden sm:inline">Create Employee</span>
                <span className="inline sm:hidden">Create</span>
              </button>
              {loading && <LoadingSpinner />}
            </div>
          </>
        }
      >
        <div className="bg-white rounded-md border border-border">
          <DataTable
            columns={[
              {
                key: "srNo",
                header: "#",
                render: (_, idx) => <span className="text-textMuted font-mono text-sm">{(idx + 1).toString().padStart(2, "0")}</span>,
                className: "w-14 text-center align-middle"
              },
              {
                key: "name",
                header: "Name",
                sortable: true,
                render: (e) => (
                  <button
                    className="text-primary underline font-medium"
                    onClick={() => openDetails(e.id)}
                  >
                    {highlight(e.name, search)}
                  </button>
                )
              },
              {
                key: "contact",
                header: "Contact",
                sortable: true,
                sortBy: (e) => (Array.isArray(e.contact) ? e.contact[0] : e.contact) || "",
                render: (e) => {
                  const contact = Array.isArray(e.contact) ? e.contact[0] : e.contact;
                  return highlight(contact || "-", search);
                }
              },
              {
                key: "isActive",
                header: "Status",
                sortable: true,
                render: (e) => (
                  <span className={`badge ${e.isActive ? "badge-success" : "badge-muted"}`}>
                    {e.isActive ? "Active" : "Inactive"}
                  </span>
                )
              },
              {
                key: "actions",
                header: "Actions",
                render: (e) => (
                  <div className="table-actions">
                    <IconButton
                      icon={<Eye className="h-4 w-4" />}
                      tooltip="View Details"
                      onClick={() => openDetails(e.id)}
                      ariaLabel="View Details"
                      className="icon-button-eye"
                    />
                    <IconButton
                      icon={<Edit2 className="h-4 w-4" />}
                      tooltip="Edit Employee"
                      className="!bg-red-600 !border-red-600 hover:!bg-red-700 hover:!border-red-700 !text-white"
                      onClick={() => router.push(`/employees/${e.id}/edit`)}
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
              const contact = Array.isArray(e.contact) ? e.contact.join(" ") : (e.contact || "");
              return [e.name || "", contact].some((v: string) =>
                v.toLowerCase().includes(q)
              );
            })}
          />
        </div>
      </PageShell>
    </AppShell>
  );
}
