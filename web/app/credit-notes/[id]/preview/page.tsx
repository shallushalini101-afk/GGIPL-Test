"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { apiFetch, API_BASE_URL, getToken } from "../../../../lib/api";
import { useToast } from "../../../../components/ToastProvider";
import { IconButton } from "../../../../components/ui/IconButton";
import { ArrowLeft, Download, Pencil, RotateCcw, Send, Trash2 } from "lucide-react";

export default function CreditNotePreviewPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  const [note, setNote] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const buildPdfUrl = () => {
    const token = getToken();
    const base = `${API_BASE_URL}/credit-notes/${id}/pdf?ts=${Date.now()}`;
    return token ? `${base}&token=${encodeURIComponent(token)}` : base;
  };

  async function load() {
    setLoading(true);
    const data = await apiFetch<any>(`/credit-notes/${id}`);
    setNote(data);
    setPreviewUrl(buildPdfUrl());
    setLoading(false);
  }

  useEffect(() => {
    if (id) load();
  }, [id]);

  function openPdf() {
    const token = getToken();
    const url = `${API_BASE_URL}/credit-notes/${id}/pdf`;
    window.open(url + (token ? `?token=${encodeURIComponent(token)}` : ""), "_blank");
  }

  async function onDelete() {
    if (note?.status !== "DRAFT") {
      toast.push("Cannot delete after IRN submission", "error");
      return;
    }
    if (!confirm("Delete this credit note?")) return;
    try {
      await apiFetch(`/credit-notes/${id}`, { method: "DELETE" });
      toast.push("Credit note deleted.", "success");
      router.push("/credit-notes");
    } catch (err: any) {
      toast.push(err.message || "Failed to delete credit note.", "error");
    }
  }

  async function onIssue() {
    if (!note || note.status !== "DRAFT" || note.irnRecord) {
      toast.push("Only draft notes can be issued", "error");
      return;
    }
    if (!confirm("Generate IRN for this credit note?")) return;
    try {
      setSaving(true);
      const updated = await apiFetch(`/credit-notes/${id}/issue`, { method: "POST" });
      setNote(updated);
      setPreviewUrl(buildPdfUrl()); // Refresh preview
      toast.push("IRN generated.", "success");
    } catch (err: any) {
      toast.push(err.message || "Failed to generate IRN.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading || !note) {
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
              <div className="text-lg font-semibold">Credit Note Preview</div>
              <div className="text-sm text-textMuted">{note.creditNoteNumber}</div>
            </div>
            <div className="table-actions">
              <IconButton
                icon={<ArrowLeft className="h-4 w-4" />}
                tooltip="Back to List"
                onClick={() => { router.push("/credit-notes"); }}
                ariaLabel="Back to List"
              />
              <IconButton
                icon={<Pencil className="h-4 w-4" />}
                tooltip="Edit Note"
                onClick={() => { router.push(`/credit-notes/${id}`); }}
                ariaLabel="Edit Note"
              />
              <IconButton
                icon={<RotateCcw className="h-4 w-4" />}
                tooltip="Refresh Preview"
                onClick={() => setPreviewUrl(buildPdfUrl())}
                ariaLabel="Refresh Preview"
              />
              <IconButton
                icon={<Send className="h-4 w-4" />}
                tooltip={note.status === "DRAFT" && !note.irnRecord ? "Generate e-Invoice" : "IRN already generated"}
                onClick={onIssue}
                disabled={saving || note.status !== "DRAFT" || note.irnRecord}
                ariaLabel="Generate e-Invoice"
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
                disabled={note.status !== "DRAFT"}
              />
            </div>
          </div>
          <div className="mt-4">
            <iframe
              title="Credit Note Preview"
              src={previewUrl}
              className="h-[78vh] w-full rounded-md border border-border bg-white"
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
