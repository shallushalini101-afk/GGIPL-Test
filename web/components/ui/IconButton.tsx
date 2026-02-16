"use client";

import type { ReactNode } from "react";

type IconButtonProps = {
  icon: ReactNode;
  tooltip: string;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  type?: "button" | "submit" | "reset";
};

export function IconButton({
  icon,
  tooltip,
  onClick,
  disabled = false,
  ariaLabel,
  className = "",
  type = "button",
}: IconButtonProps) {
  const label = ariaLabel || tooltip;
  const normalized = label.toLowerCase();
  let variant = "btn-action";

  if (normalized.includes("delete") || normalized.includes("remove") || normalized.includes("void") || normalized.includes("reject")) {
    variant += " btn-action-delete";
  } else if (normalized.includes("amend")) {
    variant += " btn-action-amend";
  } else if (
    (normalized.includes("irn") || normalized.includes("e-invoice") || normalized.includes("einvoice")) &&
    (normalized.includes("generate") || normalized.includes("submit") || normalized.includes("send") || normalized.includes("issue"))
  ) {
    variant += " btn-action-irn";
  } else if (normalized.includes("edit") || normalized.includes("modify")) {
    variant += " btn-action-edit";
  } else if (normalized.includes("view") || normalized.includes("preview") || normalized.includes("details") || normalized.includes("history") || normalized.includes("eye")) {
    variant += " btn-action-view";
  } else if (normalized.includes("download") || normalized.includes("print") || normalized.includes("export")) {
    variant += " btn-action-download";
  } else if (normalized.includes("create") || normalized.includes("add") || normalized.includes("new") || normalized.includes("plus")) {
    variant += " btn-action-create";
  } else if (normalized.includes("save") || normalized.includes("submit") || normalized.includes("approve") || normalized.includes("generate") || normalized.includes("send") || normalized.includes("issue")) {
    variant += " btn-action-save";
  } else if (normalized.includes("cancel") || normalized.includes("close") || normalized.includes("back")) {
    // Check for destructive cancel
    if (normalized.includes("irn")) {
      variant += " btn-action-delete"; // Cancel IRN is destructive
    } else {
      variant += " btn-action-cancel"; // Normal nav cancel
    }
  } else {
    variant += " btn-action-cancel"; // Default to neutral
  }

  return (
    <span className="tooltip-wrap tooltip-portal" aria-disabled={disabled} tabIndex={disabled ? 0 : -1}>
      <button
        type={type}
        className={`${variant} ${className}`}
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        title={tooltip}
      >
        {icon}
      </button>
    </span>
  );
}
