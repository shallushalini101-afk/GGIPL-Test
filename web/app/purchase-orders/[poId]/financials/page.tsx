"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../../lib/api";
import { formatCurrency } from "../../../../lib/formatCurrency";
import { useToast } from "../../../../components/ToastProvider";
import { FileText, Wallet, Plane, Plus, Eye, ArrowLeft, Download, Pencil, Trash2 } from "lucide-react";
import { IconButton } from "../../../../components/ui/IconButton";
import { formatDate } from "../../../../lib/dateUtils";

function hasTravelService(po: any) {
  if (!po) return false;
  if (po.serviceType === "TRAVEL") return true;
  return (po.items || []).some((item: any) => {
    const text = `${item?.service?.name || ""} ${item?.description || ""}`.toLowerCase();
    return text.includes("travel");
  });
}

export default function PurchaseOrderFinancialsPage() {
  const params = useParams();
  const router = useRouter();
  const poId = params?.poId as string;
  const [po, setPo] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [travelInvoices, setTravelInvoices] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceEmployeeId, setAdvanceEmployeeId] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState<number | "">("");
  const [formStatus, setFormStatus] = useState<"OPEN" | "CLOSED">("OPEN");
  const [advanceReason, setAdvanceReason] = useState("");
  const [advanceError, setAdvanceError] = useState<string | null>(null);
  const [advanceSaving, setAdvanceSaving] = useState(false);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<any>(`/purchase-orders/${poId}`);
      setPo(data);
      const chain = await apiFetch<any[]>(`/purchase-orders/${poId}/amendments`).catch(() => []);
      const chainIds = new Set((chain || []).map((c) => c.poId).filter(Boolean));
      chainIds.add(poId);
      const invLists = await apiFetch<any[]>(`/invoices?poId=${poId}`).catch(() => []);
      setInvoices(invLists || []);
      const travelInv = await apiFetch<any[]>(`/travel-invoices`).catch(() => []);
      setTravelInvoices((travelInv || []).filter((t) => chainIds.has(t.poId)));
      const advLists = await Promise.all(
        Array.from(chainIds).map((id) => apiFetch<any[]>(`/travel-advances?poId=${id}`).catch(() => []))
      );
      const allAdv = advLists.flat();
      setAdvances(allAdv || []);
    } catch (err: any) {
      toast.push(err.message || "Failed to load financial data.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (poId) load();
  }, [poId]);

  function openPdf(path: string) {
    const token = getToken();
    const url = `${API_BASE_URL}${path}`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onRecordAdvance() {
    setAdvanceError(null);
    if (!advanceEmployeeId) {
      setAdvanceError("Employee is required.");
      return;
    }
    if (advanceAmount === "" || Number(advanceAmount) <= 0) {
      setAdvanceError("Amount must be greater than 0.");
      return;
    }
    try {
      setAdvanceSaving(true);
      const isEdit = Boolean(editingAdvanceId);
      await apiFetch(isEdit ? `/travel-advances/${editingAdvanceId}` : "/travel-advances", {
        method: isEdit ? "PUT" : "POST",
        body: JSON.stringify({
          poId,
          employeeId: advanceEmployeeId,
          amount: Number(advanceAmount),
          status: formStatus,
          remarks: advanceReason.trim() || undefined,
        }),
      });
      toast.push(isEdit ? "Advance updated." : "Advance recorded.", "success");
      setShowAdvanceModal(false);
      setEditingAdvanceId(null);
      setAdvanceEmployeeId("");
      setAdvanceAmount("");
      await load();
    } catch (err: any) {
      setAdvanceError(err.message || "Failed to record advance.");
    } finally {
      setAdvanceSaving(false);
    }
  }

  function openCreateAdvanceModal() {
    setEditingAdvanceId(null);
    setAdvanceEmployeeId("");
    setAdvanceAmount("");
    setFormStatus("OPEN");
    setAdvanceReason("");
    setAdvanceError(null);
    setShowAdvanceModal(true);
  }

  function openEditAdvanceModal(adv: any) {
    setEditingAdvanceId(adv.id);
    setAdvanceEmployeeId(adv.employeeId || "");
    setAdvanceAmount(Number(adv.amount || 0));
    setFormStatus(adv.status || "OPEN");
    setAdvanceReason(adv.remarks || "");
    setAdvanceError(null);
    setShowAdvanceModal(true);
  }

  async function onDeleteAdvance(adv: any) {
    if (!confirm(`Delete advance of ${formatCurrency(adv.amount || 0)} for ${adv.employee?.name || "employee"}?`)) return;
    try {
      await apiFetch(`/travel-advances/${adv.id}`, { method: "DELETE" });
      toast.push("Advance deleted.", "success");
      await load();
    } catch (err: any) {
      toast.push(err.message || "Failed to delete advance.", "error");
    }
  }

  if (loading || !po) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  const standardTotal = invoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
  const travelTotal = travelInvoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
  const advanceTotal = advances.reduce((sum, adv) => sum + Number(adv.amount || 0), 0);
  const allowAdvance = hasTravelService(po);

  void toast;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="section-header">
            <div>
              <h1 className="section-title text-primary">Financial Dashboard</h1>
              <div className="text-sm text-textMuted mt-1">
                {po.poNumber} | {po.account?.companyName || "-"} | {(po.employees || []).map((pe: any) => pe.employee?.name).filter(Boolean).join(", ") || "-"}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                className="btn-black"
                type="button"
                onClick={() => { router.push(`/purchase-orders/${po.id}`); }}
              >
                <ArrowLeft className="h-4 w-4" />
                Back to PO
              </button>
              <button
                className="inline-flex items-center gap-2 rounded-md px-4 py-2 bg-amber-400 text-black hover:bg-amber-500 transition duration-150 disabled:opacity-50 font-medium text-sm"
                type="button"
                onClick={() => {
                  if (!allowAdvance) return;
                  openCreateAdvanceModal();
                }}
                disabled={!allowAdvance}
                title={!allowAdvance ? "Advance available only for Travel POs" : "Record Advance"}
              >
                <Wallet className="h-4 w-4" />
                Record Advance
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="section-card border-2 border-red-200">
            <div className="section-header">
              <div className="flex items-center gap-2 font-bold text-red-700">
                <FileText className="h-5 w-5" />
                Standard Invoices
              </div>
              <span className="badge badge-danger px-3 py-1 text-sm font-bold">Total: {formatCurrency(standardTotal)}</span>
            </div>
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Date</th>
                    <th className="text-right">Amount</th>
                    <th className="text-center w-32">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center text-textMuted py-8">No standard invoices found.</td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="font-bold">
                          <button className="text-primary hover:underline" type="button" onClick={() => { router.push(`/invoices/${inv.id}`); }}>
                            {inv.invoiceNumber}
                          </button>
                        </td>
                        <td className="text-textMuted">{formatDate(inv.invoiceDate)}</td>
                        <td className="text-right font-bold text-textPrimary">{formatCurrency(inv.total || 0)}</td>
                        <td>
                          <div className="flex justify-center items-center gap-2">
                            <IconButton
                              icon={<Eye className="h-4 w-4" />}
                              tooltip="View Invoice"
                              onClick={() => { router.push(`/invoices/${inv.id}/preview`); }}
                              ariaLabel="View Invoice"
                              className="icon-button-eye"
                            />
                            <IconButton
                              icon={<Download className="h-4 w-4" />}
                              tooltip="Download PDF"
                              onClick={() => openPdf(`/invoices/${inv.id}/pdf`)}
                              ariaLabel="Download PDF"
                              className="bg-gray-900 text-white border-gray-900 hover:bg-black"
                            />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-6">
            <div className="section-card border-2 border-orange-200">
              <div className="section-header">
                <div className="flex items-center gap-2 font-bold text-orange-700">
                  <Wallet className="h-5 w-5" />
                  Advances Given
                </div>
                <span className="badge badge-warning px-3 py-1 text-sm font-bold">Total: {formatCurrency(advanceTotal)}</span>
              </div>
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Employee</th>
                      <th className="text-right">Amount</th>
                      <th className="text-center w-32">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {advances.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center text-textMuted py-8">No advances recorded.</td>
                      </tr>
                    ) : (
                      advances.map((adv) => (
                        <tr key={adv.id}>
                          <td className="text-textMuted">{formatDate(adv.createdAt)}</td>
                          <td className="font-medium text-textPrimary">{adv.employee?.name || "-"}</td>
                          <td className="text-right font-bold text-emerald-600">{formatCurrency(adv.amount || 0)}</td>
                          <td>
                            <div className="flex items-center justify-center gap-2">
                              <IconButton
                                icon={<Pencil className="h-4 w-4" />}
                                tooltip="Edit Advance"
                                onClick={() => openEditAdvanceModal(adv)}
                                ariaLabel="Edit Advance"
                              />
                              <IconButton
                                icon={<Trash2 className="h-4 w-4" />}
                                tooltip="Delete Advance"
                                onClick={() => onDeleteAdvance(adv)}
                                ariaLabel="Delete Advance"
                              />
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="section-card border-2 border-sky-200">
              <div className="section-header">
                <div className="flex items-center gap-2 font-bold text-sky-700">
                  <Plane className="h-5 w-5" />
                  Travel Claims
                </div>
                <span className="badge badge-info px-3 py-1 text-sm font-bold">Total: {formatCurrency(travelTotal)}</span>
              </div>
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Date</th>
                      <th className="text-right">Amount</th>
                      <th className="text-center w-32">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {travelInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center text-textMuted py-8">No travel invoices found.</td>
                      </tr>
                    ) : (
                      travelInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="font-bold">
                            <button className="text-primary hover:underline" type="button" onClick={() => { router.push(`/tr-invoices/${inv.id}`); }}>
                              {inv.trNumber}
                            </button>
                          </td>
                          <td className="text-textMuted">{formatDate(inv.invoiceDate)}</td>
                          <td className="text-right font-bold text-textPrimary">{formatCurrency(inv.total || 0)}</td>
                          <td>
                            <div className="flex justify-center items-center gap-2">
                              <IconButton
                                icon={<Eye className="h-4 w-4" />}
                                tooltip="View Travel Invoice"
                                onClick={() => { router.push(`/tr-invoices/${inv.id}/preview`); }}
                                ariaLabel="View Travel Invoice"
                                className="icon-button-eye"
                              />
                              <IconButton
                                icon={<Download className="h-4 w-4" />}
                                tooltip="Download PDF"
                                onClick={() => openPdf(`/travel-invoices/${inv.id}/pdf`)}
                                ariaLabel="Download PDF"
                                className="bg-gray-900 text-white border-gray-900 hover:bg-black"
                              />
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showAdvanceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => {
            setShowAdvanceModal(false);
            setEditingAdvanceId(null);
            setAdvanceError(null);
          }}
        >
          <div
            className="w-full max-w-xl rounded-lg bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-lg font-semibold">Record Advance Payment</div>
            {editingAdvanceId && <div className="mt-1 text-sm text-textMuted">Editing existing advance record</div>}
            <div className="mt-2 text-sm text-textMuted">
              {po?.poNumber || "-"} | {po?.account?.companyName || "-"}
            </div>

            {!allowAdvance && (
              <div className="form-error mt-4">
                Advances are available only for POs that include Travel service items.
              </div>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label className="text-sm text-textMuted">Employee</label>
                <select
                  className="input mt-2"
                  title="Select Employee"
                  value={advanceEmployeeId}
                  onChange={(e) => setAdvanceEmployeeId(e.target.value)}
                >
                  <option value="">Select Employee</option>
                  {(po?.employees || []).map((pe: any) => (
                    <option key={pe.employeeId} value={pe.employeeId}>{pe.employee?.name || "Employee"}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm text-textMuted">Amount</label>
                <input
                  className="input mt-2"
                  type="number"
                  placeholder="e.g., 15000"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value === "" ? "" : Number(e.target.value))}
                />
              </div>
              <div>
                <label className="text-sm text-textMuted">Status</label>
                <select className="input mt-2" title="Select Status" value={formStatus} onChange={(e) => setFormStatus(e.target.value as any)}>
                  <option value="OPEN">OPEN</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>
              {advanceError && <div className="form-error">{advanceError}</div>}
            </div>

            <div className="mt-6 flex gap-3">
              <button
                className="btn-black"
                type="button"
                onClick={() => {
                  setShowAdvanceModal(false);
                  setEditingAdvanceId(null);
                  setAdvanceError(null);
                }}
                disabled={advanceSaving}
              >
                Back to PO
              </button>
              <button
                className="btn-icon"
                type="button"
                onClick={onRecordAdvance}
                disabled={advanceSaving || !allowAdvance}
              >
                {advanceSaving ? <div className="spinner" /> : null}
                <span>{advanceSaving ? "Saving..." : editingAdvanceId ? "Update Advance" : "Record Advance"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </AppShell>
  );
}
