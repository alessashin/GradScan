import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GradScan — Automated Graduation Ceremony System",
  description:
    "QR-based live graduation ceremony queue, stage presentation display, and graduate management system.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
