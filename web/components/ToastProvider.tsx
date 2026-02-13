"use client";

// CODEX 5: Using Sonner for global toast system
import { Toaster, toast } from 'sonner';

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster
        position="top-right"
        richColors
        closeButton
        duration={5000}
        toastOptions={{
          style: {
            background: 'var(--card-bg)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
          },
        }}
      />
    </>
  );
}

// Backward compatibility: Keep useToast hook for existing code
export function useToast() {
  return {
    push: (message: string, type: 'success' | 'error') => {
      if (type === 'success') {
        toast.success(message);
      } else {
        toast.error(message);
      }
    }
  };
}
