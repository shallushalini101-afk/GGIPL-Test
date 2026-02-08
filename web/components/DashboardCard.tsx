"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

type DashboardCardProps = {
  title: string;
  description: string;
  icon: ReactNode;
  href: string;
};

export function DashboardCard({ title, description, icon, href }: DashboardCardProps) {
  const router = useRouter();

  return (
    <button className="dashboard-card group" onClick={() => router.push(href)} type="button">
      <div className="text-textMuted group-hover:text-primary">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </button>
  );
}
