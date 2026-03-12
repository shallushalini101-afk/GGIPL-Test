import "./globals.css";
import { Space_Grotesk, IBM_Plex_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { ToastProvider } from "../components/ToastProvider";
import type { Metadata } from "next";

const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display" });
const body = IBM_Plex_Sans({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-body" });

export const metadata: Metadata = {
  title: {
    default: "GG Instruments",
    template: "%s | GG Instruments",
  },
  description: "GG Instruments Pvt Ltd internal application.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.addEventListener('error', (e) => {
                if (e.message && (e.message.includes('Loading chunk') || e.message.includes('Script error'))) {
                  console.warn('Asset mismatch detected, reloading...');
                  window.location.reload();
                }
              }, true);
              window.addEventListener('unhandledrejection', (e) => {
                if (e.reason && e.reason.name === 'ChunkLoadError') {
                  console.warn('Chunk load failed, reloading...');
                  window.location.reload();
                }
              });
            `,
          }}
        />
      </head>
      <body className="min-h-screen">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
