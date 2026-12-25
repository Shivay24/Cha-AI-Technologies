"use client";

import { PublicPageShell } from "@/components/PublicPageShell";

export default function ProductsPage() {
  const modules = [
    {
      tag: "SMART MONEY",
      title: "MF Overlap & Consensus Engine",
      desc: "Track 1,238+ unique stock positions across active Mid-Cap and Small-Cap mutual funds, consensus counts, and portfolio crowding.",
    },
    {
      tag: "MACRO REGIME",
      title: "India VIX & Sector Rotation",
      desc: "Monitor India VIX volatility regimes, daily FII/DII cash flows, and 7-timeframe NSE sector rotation matrices in one clean dashboard.",
    },
    {
      tag: "FORENSIC ENGINE",
      title: "Sequential Quality Screener",
      desc: "Fundamental and accounting checks (ROIC vs WACC, CFO/PAT conversion, promoter pledging, and debt metrics) without technical-indicator clutter.",
    },
    {
      tag: "CLIENT REPORTING",
      title: "Portfolio X-Ray & PDFs",
      desc: "Generate branded, client-ready monthly review statements and overlap X-Rays in one click.",
    },
  ];

  return (
    <PublicPageShell
      title="Platform Modules"
      subtitle="Institutional-grade analytics built for emerging PMS desks, MFDs, and wealth firms—without enterprise terminal pricing."
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20 }}>
        {modules.map((m) => (
          <div key={m.title} className="cha-fintech-card" style={{ padding: 24 }}>
            <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, color: "#5B21B6", background: "#F5F3FF", padding: "4px 10px", borderRadius: 999, marginBottom: 12 }}>
              {m.tag}
            </span>
            <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700, color: "#1E1B4B" }}>
              {m.title}
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.65 }}>
              {m.desc}
            </p>
          </div>
        ))}
      </div>
    </PublicPageShell>
  );
}
