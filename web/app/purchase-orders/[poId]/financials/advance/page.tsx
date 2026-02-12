"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../../components/AppShell";
import { apiFetch } from "../../../../../lib/api";
import { useToast } from "../../../../../components/ToastProvider";

function hasTravelService(po: any) {
  if (!po) return false;
  if (po.serviceType === "TRAVEL") return true;
  return (po.items || []).some((item: any) => {
    const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
    return text.includes("travel");
  });
}

export default function RecordAdvancePage() {
  const params = useParams();
  const router = useRouter();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [employeeId, setEmployeeId] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  async function load() {
    const data = await apiFetch<any>(`/purchase-orders/${poId}`);
    setPo(data);
  }

  useEffect(() => {
    if (poId) load();
  }, [poId]);

  async function onSubmit() {
    setError(null);
    if (!employeeId) {
      setError("Employee is required.");
      return;
    }
    if (amount === "" || Number(amount) <= 0) {
      setError("Amount must be greater than 0.");
      return;
    }
    try {
      setSaving(true);
      await apiFetch(`/travel-advances`, {
        method: "POST",
        body: JSON.stringify({
          poId,
          employeeId,
          amount: Number(amount),
        }),
      });
      toast.push("Advance recorded.", "success");
      router.push(`/purchase-orders/${poId}/financials`);
    } catch (err: any) {
      setError(err.message || "Failed to record advance.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card space-y-2">
          <div className="section-title">Record Advance Payment</div>
          <div className="text-sm text-textMuted">
            {po?.poNumber || "-"} | {po?.account?.companyName || "-"}
          </div>
        </div>

        <div className="section-card space-y-4 max-w-3xl">
          {!hasTravelService(po) && (
            <div className="form-error">
              Advances are available only for POs that include Travel service items.
            </div>
          )}
          <div>
            <label className="text-sm text-textMuted">Purchase Order</label>
            <input className="input mt-2" value={`${po?.poNumber || ""} - ${po?.account?.companyName || ""}`} disabled />
          </div>
          <div>
            <label className="text-sm text-textMuted">Employee</label>
            <select className="input mt-2" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Select Employee</option>
              {(po?.employees || []).map((pe: any) => (
                <option key={pe.employeeId} value={pe.employeeId}>{pe.employee?.name || "Employee"}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-sm text-textMuted">Amount</label>
            <input className="input mt-2" type="number" placeholder="e.g., 15000" value={amount} onChange={(e) => setAmount(e.target.value === "" ? "" : Number(e.target.value))} />
          </div>
          {error && <div className="form-error">{error}</div>}
          <div className="flex gap-3">
            <button className="btn-black" type="button" onClick={() => { router.push(`/purchase-orders/${poId}/financials`); }}>
              Back to PO
            </button>
            <button className="btn-icon" type="button" onClick={onSubmit} disabled={saving || !hasTravelService(po)}>
              {saving ? <div className="spinner" /> : null}
              <span>{saving ? "Saving..." : "Record Advance"}</span>
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
