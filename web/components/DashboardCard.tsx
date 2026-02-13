"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

type DashboardCardProps = {
  title: string;
  description?: string;
  icon: ReactNode;
  href: string;
};

export function DashboardCard({ title, description, icon, href, iconColor = "text-primary" }: DashboardCardProps & { iconColor?: string }) {
  const router = useRouter();

  return (
    <button
      className="dashboard-card group"
      onClick={() => router.push(href)}
      type="button"
    >
      <div className={`text-6xl ${iconColor} mb-4 transition-transform group-hover:scale-110`}>
        {icon}
      </div>
      <h3 className="text-base font-semibold text-gray-800">{title}</h3>
      {description && <p className="text-xs text-textMuted mt-1 px-2">{description}</p>}
    </button>
  );
}
