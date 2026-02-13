"use client";

import { useMemo, useState } from "react";
import { apiFetch } from "../../../lib/api";
import { useToast } from "../../../components/ToastProvider";
import { formatCurrency } from "../../../lib/formatCurrency";
import { Save, Trash2 } from "lucide-react";
import { IconButton } from "../../../components/ui/IconButton";
import { hasMoreThanTwoDecimals, PRECISION_ERROR_MESSAGE } from "../../../lib/precision";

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

type Props = {
  invoiceId: string;
  items: TravelItem[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
};

const emptyNewItem = {
  category: "",
  description: "",
  fromDate: "",
  toDate: "",
  mode: "",
  receiptNo: "",
  amount: 0,
};

export function TravelItemsTable({ invoiceId, items, canEdit, onRefresh }: Props) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<Record<string, TravelItem>>({});
  const [newItem, setNewItem] = useState<typeof emptyNewItem>(emptyNewItem);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const total = useMemo(() => items.reduce((sum, i) => sum + Number(i.amount || 0), 0), [items]);

  function getDraft(item: TravelItem) {
    return drafts[item.id] || {
      ...item,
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
      <div className="form-section-title">Travel Items</div>
      <div className="mt-3 table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>From</th>
              <th>To</th>
              <th>Mode</th>
              <th>Receipt #</th>
              <th>Category</th>
              <th>Description</th>
              <th className="amount-cell">Amount</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const draft = getDraft(item);
              return (
                <tr key={item.id}>
                  <td>
                    <input
                      className="input"
                      type="date"
                      placeholder="e.g., 2026-02-11"
                      value={draft.fromDate || ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, fromDate: e.target.value } })}
                    />
                  </td>
                  <td>
                    <input
                      className="input"
                      type="date"
                      placeholder="e.g., 2026-02-12"
                      value={draft.toDate || ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, toDate: e.target.value } })}
                    />
                  </td>
                  <td>
                    <input
                      className="input"
                      placeholder="e.g., Flight"
                      value={draft.mode || ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, mode: e.target.value } })}
                    />
                  </td>
                  <td>
                    <input
                      className="input"
                      placeholder="e.g., RCPT-123"
                      value={draft.receiptNo || ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, receiptNo: e.target.value } })}
                    />
                  </td>
                  <td>
                    <input
                      className="input"
                      placeholder="e.g., Travel"
                      value={draft.category || ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, category: e.target.value } })}
                    />
                  </td>
                  <td>
                    <input
                      className="input"
                      placeholder="e.g., Airport transfer"
                      value={draft.description || ""}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, description: e.target.value } })}
                    />
                  </td>
                  <td className="amount-cell">
                    <input
                      className="input"
                      type="number"
                      placeholder="e.g., 2500"
                      value={draft.amount ?? 0}
                      disabled={!canEdit}
                      onChange={(e) => setDrafts({ ...drafts, [item.id]: { ...draft, amount: Number(e.target.value || 0) } })}
                    />
                  </td>
                  <td>
                    <div className="table-actions">
                      <IconButton
                        icon={<Save className="h-4 w-4" />}
                        tooltip={savingId === item.id ? "Saving..." : "Save"}
                        onClick={() => saveItem(item)}
                        disabled={!canEdit || savingId === item.id}
                        ariaLabel="Save"
                      />
                      <IconButton
                        icon={<Trash2 className="h-4 w-4" />}
                        tooltip="Delete"
                        onClick={() => deleteItem(item)}
                        disabled={!canEdit}
                        ariaLabel="Delete"
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
            {canEdit && (
              <tr>
                <td>
                  <input className="input" type="date" placeholder="e.g., 2026-02-11" value={newItem.fromDate} onChange={(e) => setNewItem({ ...newItem, fromDate: e.target.value })} />
                </td>
                <td>
                  <input className="input" type="date" placeholder="e.g., 2026-02-12" value={newItem.toDate} onChange={(e) => setNewItem({ ...newItem, toDate: e.target.value })} />
                </td>
                <td>
                  <input className="input" placeholder="e.g., Flight" value={newItem.mode} onChange={(e) => setNewItem({ ...newItem, mode: e.target.value })} />
                </td>
                <td>
                  <input className="input" placeholder="e.g., RCPT-123" value={newItem.receiptNo} onChange={(e) => setNewItem({ ...newItem, receiptNo: e.target.value })} />
                </td>
                <td>
                  <input className="input" placeholder="e.g., Travel" value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })} />
                </td>
                <td>
                  <input className="input" placeholder="e.g., Airport transfer" value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} />
                </td>
                <td className="amount-cell">
                  <input className="input" type="number" placeholder="e.g., 2500" value={newItem.amount} onChange={(e) => setNewItem({ ...newItem, amount: Number(e.target.value || 0) })} />
                </td>
                <td>
                  <button className="btn" type="button" onClick={addItem} disabled={adding}>
                    {adding ? "Adding..." : "Add"}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-2 text-right text-sm text-textMuted">
        Total: {formatCurrency(total)}
      </div>
    </div>
  );
}
