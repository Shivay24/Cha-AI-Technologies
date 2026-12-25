"use client";

import { PublicPageShell } from "@/components/PublicPageShell";

export default function MarketInsightsPage() {
  const cards = [
    {
      label: "Institutional Core (Large Cap)",
      metric: "Top 10 Concentration",
      detail: "Tracks aggregate top-10 holding weight %, average cash buffers, and sector weight shifts across core equity portfolios.",
    },
    {
      label: "Midcap Consensus & Overlap",
      metric: "~70–100 Stocks / Scheme",
      detail: "Measures multi-fund overlap counts across tracked active Mid-Cap mutual funds to visualize institutional crowding.",
    },
    {
      label: "Smallcap Diversification",
      metric: "~60–247 Stocks / Scheme",
      detail: "Highlights portfolio breadth and tail-risk diversification across active Small-Cap schemes.",
    },
    {
      label: "Macro Volatility Regime",
      metric: "India VIX + FII/DII",
      detail: "Combines daily institutional cash flows with objective volatility regime bands for research context.",
    },
  ];

  return (
    <PublicPageShell
      title="Aggregate Market Insights"
      subtitle="Live engine snapshot: 1,238 unique equity positions mapped & deduplicated across 14 tracked active mutual funds."
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 18 }}>
        {cards.map((c) => (
          <div key={c.label} className="cha-fintech-card" style={{ padding: 24 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#6D28D9", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              {c.label}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "#1E1B4B", margin: "10px 0 6px" }}>
              {c.metric}
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: "#475569", lineHeight: 1.6 }}>
              {c.detail}
            </p>
          </div>
        ))}
      </div>
      <p style={{ marginTop: 28, fontSize: 12, color: "#64748B", textAlign: "center" }}>
        Data presented is aggregated for analytical and educational demonstration only. It does not constitute investment advice, stock recommendation, or solicitation.
      </p>
    </PublicPageShell>
  );
}
