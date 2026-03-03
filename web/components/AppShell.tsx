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

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onMutated = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        // Soft refresh the Next.js router cache without remounting the whole tree.
        router.refresh();
      }, 100);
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

        // Only redirect if explicitly unauthorized
        if (res.status === 401 && !disposed) {
          setAccessToken(null);
          router.replace("/login");
        }
      } catch {
        // Ignore network errors (like brief disconnects) so we don't erratically hard reload.
      }
    };

    checkAuth();
    const onFocus = () => checkAuth();
    const onVisibility = () => {
      if (document.visibilityState === "visible") checkAuth();
    };
    const onSessionExpired = () => {
      if (!disposed) {
        setAccessToken(null);
        router.replace("/login");
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("ggipl:session-expired", onSessionExpired as EventListener);

    return () => {
      disposed = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("ggipl:session-expired", onSessionExpired as EventListener);
    };
  }, [pathname, router]);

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
