import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Kitchen Stock", template: "%s · Kitchen Stock" },
  description: "Our kitchen stock list, inventory counts and grocery shopping lists.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Kitchen Stock" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col bg-background shadow-sm">
          <main className="flex-1 pb-28">{children}</main>
        </div>
        <Suspense>
          <BottomNav />
        </Suspense>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
