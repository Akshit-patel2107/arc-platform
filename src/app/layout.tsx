import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";

export const metadata: Metadata = {
  title: "ARC — Intelligence that executes.",
  description:
    "ARC is an autonomous AI agent platform to plan, research, build, evaluate, and execute workflows with clarity and precision.",
  keywords: [
    "ARC",
    "AI agent platform",
    "autonomous AI",
    "AI builder",
    "AI evaluation",
    "Quality Passport",
    "Model Arena",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[var(--arc-bg)] font-sans text-[var(--arc-text-primary)] antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
