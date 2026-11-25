import type { Metadata } from "next";
import "./globals.css";
import BiometricGate from "@/components/BiometricGate";

export const metadata: Metadata = {
  title: "Forensic Terminal",
  description: "Personal Bloomberg-style Quantitative & Forensic Research Terminal",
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
    <html lang="en" className="dark">
      <body className="bg-[#0A0E17] text-zinc-100 antialiased min-h-screen">
        <BiometricGate>
          {children}
        </BiometricGate>
      </body>
    </html>
  );
}
