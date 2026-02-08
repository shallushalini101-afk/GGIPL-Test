"use client";

import type { ReactNode } from "react";
import { AppIcon } from "./AppIcon";
import { ProfileMenu } from "./ProfileMenu";
import { Breadcrumbs } from "./Breadcrumbs";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="shell flex flex-col">
      <header className="app-header">
        <div className="header-left">
          <AppIcon />
        </div>
        <div className="header-right">
          <ProfileMenu />
        </div>
      </header>
      <main className="app-main flex-1">
        <Breadcrumbs />
        {children}
      </main>
      <footer className="px-6 py-4 text-center text-sm text-textMuted">
        © 2026 GG Instruments Pvt Ltd. All rights reserved.
      </footer>
    </div>
  );
}
