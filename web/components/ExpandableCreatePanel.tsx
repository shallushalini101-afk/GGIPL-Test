"use client";

import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";

type ExpandableCreatePanelProps = {
  title: string;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function ExpandableCreatePanel({
  title,
  children,
  defaultOpen = false,
  open,
  onOpenChange,
}: ExpandableCreatePanelProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;
  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };
  const close = () => setOpen(false);

  return (
    <div className="section-card">
      <div className="section-header">
        <div className="section-title">{title}</div>
        <button
          className="btn-icon"
          onClick={() => setOpen(!isOpen)}
          type="button"
        >
          <Plus className="h-4 w-4" />
          <span>{isOpen ? "Close" : `Create ${title}`}</span>
          <ChevronDown className={`h-4 w-4 transition duration-200 ${isOpen ? "rotate-180" : ""}`} />
        </button>
      </div>
      <div
        className={`expand-panel ${isOpen ? "expand-panel-open" : ""}`}
        style={{ maxHeight: isOpen ? "1400px" : "0px" }}
      >
        <div className="expand-panel-inner">
          {isOpen ? (typeof children === "function" ? children(close) : children) : null}
        </div>
      </div>
    </div>
  );
}
