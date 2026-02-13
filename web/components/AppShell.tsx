"use client";

import type { ReactNode } from "react";
import { AppIcon } from "./AppIcon";
import { ProfileMenu } from "./ProfileMenu";
import { Breadcrumbs } from "./Breadcrumbs";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="shell flex flex-col min-h-screen">
      <header className="app-header">
        <div className="header-left">
          <AppIcon />
        </div>
        <div className="header-right">
          <ProfileMenu />
        </div>
      </header>
      <main className="app-main flex-1">
        <div className="max-w-[1600px] mx-auto w-full">
          <Breadcrumbs />
          {children}
        </div>
      </main>
      <footer className="px-6 py-6 text-center text-xs text-textMuted border-t border-border bg-white mt-auto">
        © 2026 GG Instruments Pvt Ltd. All rights reserved.
      </footer>
    </div>
  );
}
