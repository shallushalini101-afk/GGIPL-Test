"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { DataTable } from "../../../components/DataTable";
import { useToast } from "../../../components/ToastProvider";
import { highlight } from "../../../lib/search";
import { SearchInput } from "../../../components/SearchInput";
import { Edit2, Trash2, Plane, Laptop, Building2, Wrench, Briefcase, Code2, Truck, Package, Plus } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";

type Service = {
  id: string;
  name: string;
  hsnSac: string;
  defaultGst: number;
  description?: string | null;
  isActive: boolean;
};

function getServiceIcon(service: Service) {
  const text = `${service.name} ${service.description || ""}`.toLowerCase();
  if (text.includes("travel") || text.includes("flight") || text.includes("air")) return Plane;
  if (text.includes("laptop") || text.includes("desktop") || text.includes("computer") || text.includes("it")) return Laptop;
  if (text.includes("construction") || text.includes("building") || text.includes("civil")) return Building2;
  if (text.includes("engineering") || text.includes("engineer") || text.includes("maintenance") || text.includes("repair")) return Wrench;
  if (text.includes("consult") || text.includes("professional") || text.includes("advisory")) return Briefcase;
  if (text.includes("software") || text.includes("development") || text.includes("code")) return Code2;
  if (text.includes("transport") || text.includes("logistics") || text.includes("delivery") || text.includes("truck")) return Truck;
  return Package;
}

export default function ServicesPage() {
  const router = useRouter();
  const [services, setServices] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const toast = useToast();

  async function load() {
    const data = await apiFetch<Service[]>("/services");
    setServices(data);
  }

  useEffect(() => {
    load();
  }, []);

  // Auto-refresh when page becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') load();
    };
    const handleFocus = () => load();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) =>
      [s.name, s.hsnSac, s.description || ""].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [services, search]);

  async function onDelete(id: string) {
    if (!confirm("Delete this service?")) return;
    try {
      await apiFetch(`/services/${id}`, { method: "DELETE" });
      toast.push("Service deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete service.", "error");
    }
  }

  return (
    <AppShell>
      <div className="section-card space-y-4">
        <div className="section-header">
          <h2 className="section-title">Service List</h2>
          <div className="flex items-center gap-3">
            <SearchInput className="max-w-sm" placeholder="Search Name, HSN/SAC, Description..." value={search} onChange={setSearch} />
            <button className="btn-action btn-action-create" onClick={() => { router.push("/settings/services/create"); }}>
              <Plus className="h-5 w-5" />
              <span>Create Service</span>
            </button>
          </div>
        </div>
        <DataTable
          columns={[
            {
              key: "icon",
              header: "",
              render: (s) => {
                const Icon = getServiceIcon(s);
                return (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[color:var(--accent)] text-textPrimary">
                    <Icon className="h-4 w-4" />
                  </span>
                );
              },
            },
            { key: "name", header: "Name", sortable: true, render: (s) => highlight(s.name, search) },
            { key: "description", header: "Description", render: (s) => highlight(s.description || "-", search) },
            { key: "hsn", header: "HSN/SAC", sortable: true, sortBy: (s) => s.hsnSac, render: (s) => highlight(s.hsnSac, search) },
            { key: "gst", header: "GST %", sortable: true, render: (s) => s.defaultGst },
            { key: "status", header: "Status", sortable: true, render: (s) => (s.isActive ? "Active" : "Inactive") },
            {
              key: "actions",
              header: "Actions",
              render: (s) => (
                <div className="table-actions">
                  <IconButton
                    icon={<Edit2 className="h-4 w-4" />}
                    tooltip="Edit Service"
                    onClick={() => { router.push(`/settings/services/${s.id}/edit`); }}
                    ariaLabel="Edit Service"
                  />
                  <IconButton
                    icon={<Trash2 className="h-4 w-4" />}
                    tooltip="Delete Service"
                    onClick={() => onDelete(s.id)}
                    ariaLabel="Delete Service"
                  />
                </div>
              ),
            },
          ]}
          data={filtered}
        />
      </div>
    </AppShell>
  );
}
