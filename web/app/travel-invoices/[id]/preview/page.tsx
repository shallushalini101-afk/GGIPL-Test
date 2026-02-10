"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { IconButton } from "../../../../components/ui/IconButton";
import { ArrowLeft, Download, Pencil, RotateCcw, Send, Trash2 } from "lucide-react";

export default function TravelInvoicePreviewPage() {
  const params = useParams();
  const id = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const buildPdfUrl = () => {
    const token = getToken();
    const base = `${API_BASE_URL}/travel-invoices/${id}/pdf?ts=${Date.now()}`;
    return token ? `${base}&token=${encodeURIComponent(token)}` : base;
  };

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/travel-invoices/${id}`);
    setInvoice(data);
    setPreviewUrl(buildPdfUrl());
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/travel-invoices/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onDelete() {
    if (!confirm("Delete this travel invoice?")) return;
    try {
      await apiFetch(`/travel-invoices/${id}`, { method: "DELETE" });
      toast.push("Travel invoice deleted.", "success");
      window.location.href = "/travel-invoices";
    } catch (err: any) {
      toast.push(err.message || "Failed to delete travel invoice.", "error");
    }
  }

  async function onIssueIrn() {
    if (!confirm("Generate IRN for this travel invoice?")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/travel-invoices/${id}/issue`, { method: "POST" });
      setInvoice(updated);
      toast.push("IRN generated.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to generate IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading || !invoice) {
    return (
      <AppShell>
        <div className="section-card">Loading...</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="section-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="text-lg font-semibold">Travel Invoice Preview</div>
              <div className="text-sm text-textMuted">{invoice.trNumber}</div>
            </div>
            <div className="table-actions">
              <IconButton
                icon={<ArrowLeft className="h-4 w-4" />}
                tooltip="Back to List"
                onClick={() => { window.location.href = "/travel-invoices"; }}
                ariaLabel="Back to List"
              />
              <IconButton
                icon={<Pencil className="h-4 w-4" />}
                tooltip="Edit Invoice"
                onClick={() => { window.location.href = `/travel-invoices/${id}`; }}
                ariaLabel="Edit Invoice"
              />
              <IconButton
                icon={<RotateCcw className="h-4 w-4" />}
                tooltip="Refresh Preview"
                onClick={() => setPreviewUrl(buildPdfUrl())}
                ariaLabel="Refresh Preview"
              />
              <IconButton
                icon={<Send className="h-4 w-4" />}
                tooltip="Generate e-Invoice"
                onClick={onIssueIrn}
                ariaLabel="Generate e-Invoice"
                disabled={saving}
              />
              <IconButton
                icon={<Download className="h-4 w-4" />}
                tooltip="Print / Save as PDF"
                onClick={openPdf}
                ariaLabel="Print / Save as PDF"
              />
              <IconButton
                icon={<Trash2 className="h-4 w-4" />}
                tooltip="Delete"
                onClick={onDelete}
                ariaLabel="Delete"
              />
            </div>
          </div>
          <div className="mt-4">
            <iframe
              title="Travel Invoice Preview"
              src={previewUrl}
              className="h-[78vh] w-full rounded-md border border-border bg-white"
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
