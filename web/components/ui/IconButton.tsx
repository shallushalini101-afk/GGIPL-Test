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

  return (
    <span className="tooltip-wrap" aria-disabled={disabled} tabIndex={disabled ? 0 : -1}>
      <button
        type={type}
        className={`icon-button ${className}`}
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
      >
        {icon}
      </button>
      <span className="tooltip-bubble" role="tooltip">
        {tooltip}
      </span>
    </span>
  );
}
