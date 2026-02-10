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
  let variant = "";
  if (normalized.includes("delete") || normalized.includes("remove")) {
    variant = "icon-button--danger";
  } else if (normalized.includes("edit")) {
    variant = "icon-button--edit";
  } else if (normalized.includes("view") || normalized.includes("preview") || normalized.includes("eye")) {
    variant = "icon-button--view";
  } else if (normalized.includes("download") || normalized.includes("print")) {
    variant = "icon-button--download";
  } else if (normalized.includes("generate") || normalized.includes("issue") || normalized.includes("submit")) {
    variant = "icon-button--success";
  } else if (normalized.includes("cancel")) {
    variant = "icon-button--warn";
  } else if (normalized.includes("history") || normalized.includes("amendment")) {
    variant = "icon-button--warn";
  } else if (normalized.includes("financial")) {
    variant = "icon-button--info";
  } else if (normalized.includes("add") || normalized.includes("create") || normalized.includes("new") || normalized.includes("record")) {
    variant = "icon-button--primary";
  } else if (normalized.includes("back")) {
    variant = "icon-button--neutral";
  }

  return (
    <span className="tooltip-wrap tooltip-portal" aria-disabled={disabled} tabIndex={disabled ? 0 : -1}>
      <button
        type={type}
        className={`icon-button ${variant} ${className}`}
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
