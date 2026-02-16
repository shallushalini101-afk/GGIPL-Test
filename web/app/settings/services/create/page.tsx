"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { extractFieldErrors } from "../../../../lib/validationErrors";
import { useToast } from "../../../../components/ToastProvider";
import { Plus } from "lucide-react";

export default function CreateServicePage() {
  const router = useRouter();
  const [form, setForm] = useState<any>({ isActive: true });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function onSave() {
    setFieldErrors({});
    const nextErrors: Record<string, string> = {};
    if (!form.name || String(form.name).trim().length === 0) {
      nextErrors.name = "Service name is required.";
    }
    if (!form.hsnSac || String(form.hsnSac).trim().length === 0) {
      nextErrors.hsnSac = "HSN / SAC is required.";
    }
    if (form.defaultGst == null || Number.isNaN(Number(form.defaultGst))) {
      nextErrors.defaultGst = "Default GST is required.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toast.push(Object.values(nextErrors)[0], "error");
      return;
    }
    try {
      setSaving(true);
      await apiFetch("/services", {
        method: "POST",
        body: JSON.stringify(form),
      });
      toast.push("Service created.", "success");
      router.push("/settings/services");
    } catch (err: any) {
      const fe = extractFieldErrors(err);
      if (fe) {
        setFieldErrors(fe);
        return;
      }
      toast.push(err.message || "Failed to save service.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-4">
          <div className="section-title">Create Service</div>
          <div className="form-section-title">Service Details</div>
          <div className="form-grid">
            <div>
              <label className="text-sm text-textMuted">Service Name</label>
              <input className="input mt-2" placeholder="e.g., Consulting" value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              {fieldErrors.name && <div className="form-error mt-1">{fieldErrors.name}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">HSN / SAC</label>
              <input className="input mt-2" placeholder="e.g., 998313" value={form.hsnSac || ""} onChange={(e) => setForm({ ...form, hsnSac: e.target.value })} />
              {fieldErrors.hsnSac && <div className="form-error mt-1">{fieldErrors.hsnSac}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Default GST %</label>
              <input className="input mt-2" type="number" placeholder="e.g., 18" value={form.defaultGst ?? ""} onChange={(e) => setForm({ ...form, defaultGst: e.target.value === "" ? "" : Number(e.target.value) })} />
              {fieldErrors.defaultGst && <div className="form-error mt-1">{fieldErrors.defaultGst}</div>}
            </div>
            <div className="col-span-2">
              <label className="text-sm text-textMuted">Description (optional)</label>
              <input className="input mt-2" placeholder="e.g., Monthly consulting services" value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              {fieldErrors.description && <div className="form-error mt-1">{fieldErrors.description}</div>}
            </div>
            <div>
              <label className="text-sm text-textMuted">Status</label>
              <select
                className="input mt-2"
                value={String(form.isActive ?? true)}
                onChange={(e) => setForm({ ...form, isActive: e.target.value === "true" })}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <button className="btn-action btn-action-create" onClick={onSave} disabled={saving}>
              {saving ? <div className="spinner" /> : <Plus className="h-5 w-5" />}
              <span>{saving ? "Saving..." : "Create Service"}</span>
            </button>
            <button className="btn-black" type="button" onClick={() => { router.back(); }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
