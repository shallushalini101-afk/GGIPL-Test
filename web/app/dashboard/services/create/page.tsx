"use client";

import { useState } from "react";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch } from "../../../../lib/api";
import { extractFieldErrors } from "../../../../lib/validationErrors";
import { useToast } from "../../../../components/ToastProvider";

export default function CreateServicePage() {
  const [form, setForm] = useState<any>({ isActive: true });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function onSave() {
    setFieldErrors({});
    if (!form.name || !form.hsnSac || form.defaultGst == null) {
      toast.push("Name, HSN/SAC, and GST are required.", "error");
      return;
    }
    try {
      setSaving(true);
      await apiFetch("/services", {
        method: "POST",
        body: JSON.stringify(form),
      });
      toast.push("Service created.", "success");
      window.location.href = "/dashboard/services";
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
          <div className="mt-4 flex gap-3">
            <button className="btn-save" onClick={onSave} disabled={saving}>
              {saving ? "Saving..." : "Create Service"}
            </button>
            <button className="btn-ghost" type="button" onClick={() => { window.location.href = "/dashboard/services"; }}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
