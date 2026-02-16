"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

type DashboardCardProps = {
  title: string;
  description?: string;
  icon: ReactNode;
  href: string;
  iconColor?: string;
  cardClassName?: string;
  titleClassName?: string;
  iconClassName?: string;
};

export function DashboardCard({
  title,
  description,
  icon,
  href,
  iconColor = "text-primary",
  cardClassName = "",
  titleClassName = "",
  iconClassName = "",
}: DashboardCardProps) {
  const router = useRouter();

  return (
    <button
      className={`dashboard-card group ${cardClassName}`}
      onClick={() => router.push(href)}
      type="button"
    >
      <div className={`text-6xl ${iconColor} mb-4 transition-transform group-hover:scale-110 ${iconClassName}`}>
        {icon}
      </div>
      <h3 className={`text-base font-semibold text-gray-800 ${titleClassName}`}>{title}</h3>
      {description && <p className="text-xs text-textMuted mt-1 px-2">{description}</p>}
    </button>
  );
}
