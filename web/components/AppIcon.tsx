"use client";

import { useRouter } from "next/navigation";

// import logo from "../src/assets/logo.png";

export function AppIcon() {
  const router = useRouter();

  function goHome() {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (token) {
      router.push("/dashboard");
      return;
    }
    router.push("/login");
  }

  return (
    <button
      type="button"
      onClick={goHome}
      className="flex items-center gap-4 text-3xl font-bold text-textPrimary"
      aria-label="GG Instruments Pvt Ltd"
    >
      <img src="/gg-logo.png" alt="GG Instruments Pvt Ltd" className="h-14 w-auto" />
    </button>
  );
}
