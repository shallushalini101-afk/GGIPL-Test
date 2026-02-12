"use client";

import { useRouter } from "next/navigation";

// import logo from "../src/assets/logo.png";

export function AppIcon({ className = "flex items-center gap-4 text-3xl font-bold text-textPrimary", imgClassName = "h-14 w-auto" }: { className?: string, imgClassName?: string }) {
  const router = useRouter();

  function goHome() {
    const token = localStorage.getItem("token");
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
      className={className}
      aria-label="GG Instruments Pvt Ltd"
    >
      <img src="/gg-logo.png" alt="GG Instruments Pvt Ltd" className={imgClassName} />
    </button>
  );
}
