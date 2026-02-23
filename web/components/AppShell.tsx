"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppIcon } from "./AppIcon";
import { ProfileMenu } from "./ProfileMenu";
import { Breadcrumbs } from "./Breadcrumbs";
import { getToken, setAccessToken } from "../lib/api";

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onMutated = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        // Soft refresh by remounting page tree and refreshing router cache.
        setRefreshKey((prev) => prev + 1);
        router.refresh();
      }, 400);
    };
    window.addEventListener("ggipl:data-mutated", onMutated as EventListener);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("ggipl:data-mutated", onMutated as EventListener);
    };
  }, [router]);

  useEffect(() => {
    let disposed = false;

    const checkAuth = async () => {
      try {
        const headers = new Headers();
        const token = getToken();
        if (token) headers.set("Authorization", `Bearer ${token}`);
        const res = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          headers,
          cache: "no-store",
        });
        if (!res.ok && !disposed) {
          setAccessToken(null);
          window.location.replace("/login");
        }
      } catch {
        if (!disposed) {
          setAccessToken(null);
          window.location.replace("/login");
        }
      }
    };

    checkAuth();
    const onFocus = () => checkAuth();
    const onVisibility = () => {
      if (document.visibilityState === "visible") checkAuth();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pathname]);

  return (
    <div className="shell flex flex-col min-h-screen" key={refreshKey}>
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
