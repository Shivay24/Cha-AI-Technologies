import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cha-AI Technologies | Shadow-System",
  description:
    "Institutional research, as simple as a cup of tea. B2B2C Wealth-Tech & Portfolio Analytics Infrastructure for PMS desks, MFDs, and wealth firms.",
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
