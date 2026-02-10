"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "../../../components/AppShell";
import { apiFetch } from "../../../lib/api";
import { extractFieldErrors } from "../../../lib/validationErrors";
import { DataTable } from "../../../components/DataTable";
import { useToast } from "../../../components/ToastProvider";
import { highlight } from "../../../lib/search";
import { SearchInput } from "../../../components/SearchInput";
import { Edit2, Trash2, Plane, Laptop, Building2, Wrench, Briefcase, Code2, Truck, Package } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { ExpandableCreatePanel } from "../../../components/ExpandableCreatePanel";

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
  const [services, setServices] = useState<Service[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Partial<Service>>({ isActive: true });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const toast = useToast();

  async function load() {
    const data = await apiFetch<Service[]>("/services");
    setServices(data);
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) =>
      [s.name, s.hsnSac, s.description || ""].some((v) => v.toLowerCase().includes(q))
    );
  }, [services, search]);

  async function onSave() {
    setFieldErrors({});
    if (!form.name || !form.hsnSac || form.defaultGst == null) {
      toast.push("Name, HSN/SAC, and GST are required.", "error");
      return false;
    }
    try {
      setSaving(true);
      if (editingId) {
        await apiFetch(`/services/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(form),
        });
        toast.push("Service updated.", "success");
      } else {
        await apiFetch("/services", {
          method: "POST",
          body: JSON.stringify(form),
        });
        toast.push("Service created.", "success");
      }
      setForm({ isActive: true });
      setEditingId(null);
      await load();
      setPanelOpen(false);
      return true;
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        return false;
      }
      toast.push(err.message || "Failed to save service.", "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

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

  function startEdit(service: Service) {
    setEditingId(service.id);
    setPanelOpen(true);
    setFieldErrors({});
    setForm({
      name: service.name,
      hsnSac: service.hsnSac,
      defaultGst: Number(service.defaultGst),
      description: service.description || "",
      isActive: service.isActive,
    });
  }

  return (
    <AppShell>
      <ExpandableCreatePanel title="Services" open={panelOpen} onOpenChange={setPanelOpen}>
        {(close) => (
          <>
            <div className="form-section-title">Service Details</div>
            <div className="form-grid">
              <div>
                <label className="text-sm text-textMuted">Service Name</label>
                <input className="input mt-2" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">HSN / SAC</label>
                <input className="input mt-2" value={form.hsnSac || ""} onChange={(e) => setForm({ ...form, hsnSac: e.target.value })} />
                {fieldErrors.hsnSac && <div className="form-error mt-1">{fieldErrors.hsnSac}</div>}
              </div>
              <div>
                <label className="text-sm text-textMuted">Default GST %</label>
                <input className="input mt-2" type="number" value={form.defaultGst ?? ""} onChange={(e) => setForm({ ...form, defaultGst: Number(e.target.value) })} />
                {fieldErrors.defaultGst && <div className="form-error mt-1">{fieldErrors.defaultGst}</div>}
              </div>
              <div className="col-span-2">
                <label className="text-sm text-textMuted">Description (optional)</label>
                <input className="input mt-2" value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                {fieldErrors.description && <div className="form-error mt-1">{fieldErrors.description}</div>}
              </div>
              <label className="flex items-center gap-2 text-sm text-textMuted">
                <input type="checkbox" checked={form.isActive ?? true} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Active
              </label>
            </div>
            <div className="flex gap-2">
              <button
                className="btn-save"
                onClick={async () => {
                  const ok = await onSave();
                  if (ok) close();
                }}
                disabled={saving}
              >
                {saving ? "Saving..." : editingId ? "Update Service" : "Create Service"}
              </button>
              {editingId && (
                <button className="btn-ghost" type="button" onClick={() => { setEditingId(null); setForm({ isActive: true }); close(); setPanelOpen(false); }}>
                  Cancel
                </button>
              )}
            </div>
          </>
        )}
      </ExpandableCreatePanel>

      <div className="section-card space-y-4">
        <div className="section-header">
          <h2 className="section-title">Service List</h2>
          <SearchInput className="max-w-sm" placeholder="Search services..." value={search} onChange={setSearch} />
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
            { key: "name", header: "Name", render: (s) => highlight(s.name, search) },
            { key: "description", header: "Description", render: (s) => highlight(s.description || "-", search) },
            { key: "hsn", header: "HSN/SAC", render: (s) => highlight(s.hsnSac, search) },
            { key: "gst", header: "GST %", render: (s) => s.defaultGst },
            { key: "status", header: "Status", render: (s) => (s.isActive ? "Active" : "Inactive") },
            {
              key: "actions",
              header: "Actions",
              render: (s) => (
                <div className="table-actions">
                  <IconButton
                    icon={<Edit2 className="h-4 w-4" />}
                    tooltip="Edit Service"
                    onClick={() => startEdit(s)}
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
