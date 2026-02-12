"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutGrid,
  User,
  Users,
  FileText,
  Receipt,
  BriefcaseBusiness,
  ClipboardList,
  Plane,
  Settings,
} from "lucide-react";
import { breadcrumbLabelMap } from "../lib/breadcrumbs";
import { apiFetch } from "../lib/api";

function titleize(segment: string) {
  const override = breadcrumbLabelMap[segment];
  if (override) return override;
  return segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);
  const [labelOverrides, setLabelOverrides] = useState<Record<string, string>>({});

  useEffect(() => {
    if (segments.length < 2) return;
    const uuidRegex = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

    const fetchLabelFor = async (parentSegment: string, idSegment: string, pathKey: string) => {
      try {
        if (parentSegment === "invoices") {
          const inv = await apiFetch<any>(`/invoices/${idSegment}`);
          if (inv?.invoiceNumber) {
            setLabelOverrides((prev) => ({ ...prev, [pathKey]: inv.invoiceNumber }));
          }
          return;
        }
        if (parentSegment === "credit-notes") {
          const note = await apiFetch<any>(`/credit-notes/${idSegment}`);
          if (note?.creditNoteNumber) {
            setLabelOverrides((prev) => ({ ...prev, [pathKey]: note.creditNoteNumber }));
          }
          return;
        }
        if (parentSegment === "debit-notes") {
          const note = await apiFetch<any>(`/debit-notes/${idSegment}`);
          if (note?.debitNoteNumber) {
            setLabelOverrides((prev) => ({ ...prev, [pathKey]: note.debitNoteNumber }));
          }
          return;
        }
        if (parentSegment === "purchase-orders") {
          const po = await apiFetch<any>(`/purchase-orders/${idSegment}`);
          if (po?.poNumber) {
            setLabelOverrides((prev) => ({ ...prev, [pathKey]: po.poNumber }));
          }
          return;
        }
        if (parentSegment === "employees") {
          const employee = await apiFetch<any>(`/employees/${idSegment}`);
          if (employee?.name) {
            setLabelOverrides((prev) => ({ ...prev, [pathKey]: employee.name }));
          }
          return;
        }
        if (parentSegment === "travel-invoices") {
          const tr = await apiFetch<any>(`/travel-invoices/${idSegment}`);
          if (tr?.trNumber) {
            setLabelOverrides((prev) => ({ ...prev, [pathKey]: tr.trNumber }));
          }
        }
      } catch {
        // noop: keep default breadcrumb label
      }
    };

    const requests: Array<Promise<void>> = [];
    segments.forEach((segment, index) => {
      if (index === 0) return;
      if (!uuidRegex.test(segment)) return;
      const parentSegment = segments[index - 1];
      const pathKey = `/${segments.slice(0, index + 1).join("/")}`;
      if (labelOverrides[pathKey]) return;
      requests.push(fetchLabelFor(parentSegment, segment, pathKey));
    });

    if (requests.length > 0) {
      Promise.all(requests).catch(() => undefined);
    }
  }, [segments, labelOverrides]);

  const iconMap: Record<string, any> = {
    dashboard: LayoutGrid,
    users: Users,
    employees: BriefcaseBusiness,
    invoices: FileText,
    "credit-notes": Receipt,
    "debit-notes": Receipt,
    "purchase-orders": ClipboardList,
    "travel-invoices": Plane,
    accounts: LayoutGrid,
    profile: User,
    "audit-logs": FileText,
    settings: Settings,
    services: LayoutGrid,
  };

  // Determine if we need to add Settings as a virtual parent
  const needsSettingsParent =
    segments.some(seg => ["users", "company-settings"].includes(seg)) ||
    (segments[0] === "dashboard" && ["accounts", "services"].includes(segments[1]));

  const crumbs = [{ href: "/dashboard", label: "Dashboard", isLast: segments.length === 0 }];

  // Add Settings breadcrumb for settings-related pages
  if (needsSettingsParent) {
    crumbs.push({ href: "/settings", label: "Settings", isLast: false });
  }

  let currentPath = "";
  segments.forEach((segment, index) => {
    currentPath += `/${segment}`;
    const isLast = index === segments.length - 1;
    if (segment === "dashboard" && crumbs.length >= 1) {
      return;
    }
    const override = labelOverrides[currentPath];
    crumbs.push({ href: currentPath, label: override || titleize(segment), isLast });
  });

  return (
    <div className="breadcrumbs">
      {crumbs.map((crumb, idx) => (
        <div key={`${crumb.href}-${idx}`} className="flex items-center gap-2">
          {idx > 0 && <span className="breadcrumb-separator">/</span>}
          {(() => {
            const segment = crumb.href.split("/").filter(Boolean).slice(-1)[0] || "dashboard";
            const Icon = iconMap[segment];
            return Icon ? <Icon className="h-4 w-4 text-textMuted" /> : null;
          })()}
          {crumb.isLast ? (
            <span className="breadcrumb-current">{crumb.label}</span>
          ) : (
            <Link href={crumb.href}>{crumb.label}</Link>
          )}
        </div>
      ))}
    </div>
  );
}
