"use client";

import { useEffect, type ReactNode } from "react";
import { AppIcon } from "./AppIcon";
import { ProfileMenu } from "./ProfileMenu";
import { Breadcrumbs } from "./Breadcrumbs";

export function AppShell({ children }: { children: ReactNode }) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onMutated = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        window.location.reload();
      }, 400);
    };
    window.addEventListener("ggipl:data-mutated", onMutated as EventListener);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("ggipl:data-mutated", onMutated as EventListener);
    };
  }, []);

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
        <div className="w-full">
          <Breadcrumbs />
          {children}
        </div>
      </main>
      <footer className="px-6 py-6 text-center text-xs text-textMuted border-t border-border bg-white mt-auto">
        (c) 2026 GG Instruments Pvt Ltd. All rights reserved.
      </footer>
    </div>
  );
}
