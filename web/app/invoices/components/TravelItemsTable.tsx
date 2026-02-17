"use client";

import { useMemo, useState } from "react";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { formatCurrency, formatRoundedTotalCurrency } from "../../../lib/formatCurrency";
import { Save, Trash2 } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";
import { DEFAULT_TRAVEL_SERVICE_TYPE, normalizeTravelServiceType, TRAVEL_SERVICE_TYPES } from "../../../lib/travelServiceTypes";

type TravelItem = {
  id: string;
  category: string;
  description: string;
  fromDate: string;
  toDate: string;
  mode: string;
  receiptNo: string;
  amount: number;
};

type EditableTravelItem = Omit<TravelItem, "amount"> & { amount: number | "" };
type NewTravelItem = {
  category: string;
  description: string;
  fromDate: string;
  toDate: string;
  mode: string;
  receiptNo: string;
  amount: number | "";
};

type Props = {
  invoiceId: string;
  items: TravelItem[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
};

const emptyNewItem: NewTravelItem = {
  category: DEFAULT_TRAVEL_SERVICE_TYPE,
  description: "",
  fromDate: "",
  toDate: "",
  mode: "",
  receiptNo: "",
  amount: "",
};

export function TravelItemsTable({ invoiceId, items, canEdit, onRefresh }: Props) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<Record<string, EditableTravelItem>>({});
  const [newItem, setNewItem] = useState<NewTravelItem>(emptyNewItem);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const total = useMemo(() => items.reduce((sum, i) => sum + Number(i.amount || 0), 0), [items]);

  function getDraft(item: TravelItem): EditableTravelItem {
    return drafts[item.id] || {
      ...item,
      category: normalizeTravelServiceType(item.category),
      fromDate: item.fromDate?.slice(0, 10),
      toDate: item.toDate?.slice(0, 10),
      amount: Number(item.amount || 0),
    };
  }

  async function saveItem(item: TravelItem) {
    if (!canEdit) return;
    const draft = getDraft(item);
    if (!draft.category || !draft.description || !draft.fromDate || !draft.toDate || !draft.mode || !draft.receiptNo) {
      toast.push("All travel item fields are required.", "error");
      return;
    }
    if (hasMoreThanTwoDecimals(draft.amount)) {
      toast.push(PRECISION_ERROR_MESSAGE, "error");
      return;
    }
    try {
      setSavingId(item.id);
      await apiFetch(`/invoices/${invoiceId}/travel-items/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...draft,
          amount: Number(draft.amount || 0),
        }),
      });
      await onRefresh();
      toast.push("Travel item updated.", "success");
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    } catch (err: any) {
      toast.push(err.message || "Failed to update travel item.", "error");
    } finally {
      setSavingId(null);
    }
  }

  async function deleteItem(item: TravelItem) {
    if (!canEdit) return;
    if (!confirm("Delete this travel item?")) return;
    try {
      await apiFetch(`/invoices/${invoiceId}/travel-items/${item.id}`, { method: "DELETE" });
      await onRefresh();
      toast.push("Travel item deleted.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to delete travel item.", "error");
    }
  }

  async function addItem() {
    if (!canEdit) return;
    if (!newItem.category || !newItem.description || !newItem.fromDate || !newItem.toDate || !newItem.mode || !newItem.receiptNo) {
      toast.push("All travel item fields are required.", "error");
      return;
    }
    if (hasMoreThanTwoDecimals(newItem.amount)) {
      toast.push(PRECISION_ERROR_MESSAGE, "error");
      return;
    }
    try {
      setAdding(true);
      await apiFetch(`/invoices/${invoiceId}/travel-items`, {
        method: "POST",
        body: JSON.stringify({
          ...newItem,
          amount: Number(newItem.amount || 0),
        }),
      });
      setNewItem(emptyNewItem);
      await onRefresh();
      toast.push("Travel item added.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to add travel item.", "error");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="mt-4">
      <div className="section-header">
        <h3 className="section-title text-sm">Travel Expense Items</h3>
      </div>
      <div className="table-responsive mt-3">
        <table className="table">
          <thead>
            <tr>
              <th className="w-32">Period</th>
              <th className="w-24">Mode</th>
              <th className="w-28">Receipt</th>
              <th>Details</th>
              <th className="w-32 text-right">Amount</th>
              <th className="w-24 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const draft = getDraft(item);
              return (
                <tr key={item.id}>
                  <td>
                    <div className="space-y-1">
                      <input
                        className="input h-8 text-xs p-1 px-2"
                        type="date"
                        value={draft.fromDate || ""}
                        disabled={!canEdit}
                        onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, fromDate: e.target.value } })}
                      />
                      <input
                        className="input h-8 text-xs p-1 px-2"
                        type="date"
                        value={draft.toDate || ""}
                        disabled={!canEdit}
                        onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, toDate: e.target.value } })}
                      />
                    </div>
                  </td>
                  <td>
                    <input
                      className="input h-8 text-sm"
                      placeholder="Mode"
                      value={draft.mode || ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, mode: e.target.value } })}
                    />
                  </td>
                  <td>
                    <input
                      className="input h-8 text-sm"
                      placeholder="Receipt #"
                      value={draft.receiptNo || ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, receiptNo: e.target.value } })}
                    />
                  </td>
                  <td>
                    <div className="space-y-1">
                      <select
                        className="input h-8 text-sm font-medium"
                        value={normalizeTravelServiceType(draft.category || DEFAULT_TRAVEL_SERVICE_TYPE)}
                        disabled={!canEdit}
                        onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, category: e.target.value } })}
                      >
                        <option value="">..</option>
                        {TRAVEL_SERVICE_TYPES.map((serviceType) => (
                          <option key={serviceType} value={serviceType}>
                            {serviceType}
                          </option>
                        ))}
                      </select>
                      <input
                        className="input h-8 text-sm"
                        placeholder="Description"
                        value={draft.description || ""}
                        disabled={!canEdit}
                        onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, description: e.target.value } })}
                      />
                    </div>
                  </td>
                  <td className="text-right">
                    <input
                      className="input h-8 text-right text-sm font-bold"
                      type="number"
                      value={draft.amount ?? ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, amount: e.target.value === "" ? "" : Number(e.target.value) } })}
                    />
                  </td>
                  <td>
                    <div className="flex justify-center items-center gap-1.5">
                      <IconButton
                        icon={<Save className="h-4 w-4" />}
                        tooltip={savingId === item.id ? "Saving..." : "Save"}
                        onClick={() => saveItem(item)}
                        disabled={!canEdit || savingId === item.id}
                        ariaLabel="Save"
                        className="h-8 w-8 text-emerald-600 hover:bg-emerald-50"
                      />
                      <IconButton
                        icon={<Trash2 className="h-4 w-4" />}
                        tooltip="Delete"
                        onClick={() => deleteItem(item)}
                        disabled={!canEdit}
                        ariaLabel="Delete"
                        className="h-8 w-8 text-red-600 hover:bg-red-50"
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
            {canEdit && (
              <tr className="bg-blue-50/30">
                <td>
                  <div className="space-y-1">
                    <input className="input h-8 text-xs p-1 px-2 border-dashed" type="date" value={newItem.fromDate} onChange={(e) => setNewItem({ ...newItem, fromDate: e.target.value })} />
                    <input className="input h-8 text-xs p-1 px-2 border-dashed" type="date" value={newItem.toDate} onChange={(e) => setNewItem({ ...newItem, toDate: e.target.value })} />
                  </div>
                </td>
                <td>
                  <input className="input h-8 text-sm border-dashed" placeholder="Mode" value={newItem.mode} onChange={(e) => setNewItem({ ...newItem, mode: e.target.value })} />
                </td>
                <td>
                  <input className="input h-8 text-sm border-dashed" placeholder="Receipt #" value={newItem.receiptNo} onChange={(e) => setNewItem({ ...newItem, receiptNo: e.target.value })} />
                </td>
                <td>
                  <div className="space-y-1">
                    <select
                      className="input h-8 text-sm font-medium border-dashed"
                      value={normalizeTravelServiceType(newItem.category || DEFAULT_TRAVEL_SERVICE_TYPE)}
                      onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                    >
                      <option value="">..</option>
                      {TRAVEL_SERVICE_TYPES.map((serviceType) => (
                        <option key={serviceType} value={serviceType}>
                          {serviceType}
                        </option>
                      ))}
                    </select>
                    <input className="input h-8 text-sm border-dashed" placeholder="Description" value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} />
                  </div>
                </td>
                <td className="text-right">
                  <input className="input h-8 text-right text-sm font-bold border-dashed" type="number" value={newItem.amount} onChange={(e) => setNewItem({ ...newItem, amount: e.target.value === "" ? "" : Number(e.target.value) })} />
                </td>
                <td className="text-center">
                  <button className="btn-black h-8 px-4 w-full" type="button" onClick={addItem} disabled={adding}>
                    {adding ? "..." : "ADD"}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-gray-50/50">
              <td colSpan={4} className="text-right font-bold text-gray-900 border-t border-border">Gross Total</td>
              <td className="text-right font-bold text-red-600 border-t border-border">{formatRoundedTotalCurrency(total)}</td>
              <td className="border-t border-border" />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
