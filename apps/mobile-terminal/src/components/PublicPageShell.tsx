"use client";

import React from "react";
import GlobalFooter from "@/components/GlobalFooter";

export function PublicPageShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#FFFFFF", color: "#0F172A" }}>
      <div style={{ background: "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #5B21B6 100%)", color: "#FFFFFF" }}>
        <header style={{ maxWidth: 1240, margin: "0 auto", padding: "16px 24px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 14 }}>
          <a href="/home" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "#FFFFFF" }}>
            <img
              src="/icon-512.png"
              alt="Cha-AI Technologies"
              style={{ width: 38, height: 38, borderRadius: 10, objectFit: "cover", border: "1px solid rgba(255,255,255,0.35)" }}
            />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>Cha-AI Technologies</div>
              <div style={{ fontSize: 10.5, color: "#DDD6FE" }}>Institutional research, as simple as a cup of tea.</div>
            </div>
          </a>

          <nav style={{ display: "flex", flexWrap: "wrap", gap: 18, fontSize: 13.5, fontWeight: 500 }}>
            <a href="/about" style={{ color: "#EDE9FE", textDecoration: "none" }}>About</a>
            <a href="/products" style={{ color: "#EDE9FE", textDecoration: "none" }}>Products</a>
            <a href="/pricing" style={{ color: "#EDE9FE", textDecoration: "none" }}>Pricing</a>
            <a href="/market-insights" style={{ color: "#EDE9FE", textDecoration: "none" }}>Insights</a>
            <a href="/learn/nism-pms" style={{ color: "#EDE9FE", textDecoration: "none" }}>NISM Hub</a>
            <a href="/compliance" style={{ color: "#EDE9FE", textDecoration: "none" }}>Compliance</a>
            <a href="/contact" style={{ color: "#EDE9FE", textDecoration: "none" }}>Contact</a>
          </nav>

          <a href="/login" style={{ padding: "8px 16px", borderRadius: 999, background: "#FFFFFF", color: "#4C1D95", fontSize: 12.5, fontWeight: 700, textDecoration: "none" }}>
            Portal Login
          </a>
        </header>

        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "28px 24px 40px" }}>
          <h1 style={{ fontSize: "clamp(28px, 4vw, 40px)", fontWeight: 800, margin: "0 0 8px" }}>{title}</h1>
          <p style={{ fontSize: 15.5, color: "#DDD6FE", margin: 0, maxWidth: 720 }}>{subtitle}</p>
        </div>
      </div>

      <main style={{ flex: 1, maxWidth: 1240, width: "100%", margin: "0 auto", padding: "40px 24px" }}>
        {children}
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
