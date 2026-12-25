"use client";

import { PublicPageShell } from "@/components/PublicPageShell";

export default function AboutPage() {
  return (
    <PublicPageShell
      title="About Cha-AI Technologies"
      subtitle="Institutional research, as simple as a cup of tea. B2B2C wealth-tech and portfolio analytics infrastructure for emerging PMS desks, MFDs, and wealth firms across India."
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
        <div className="cha-fintech-card" style={{ padding: 24 }}>
          <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, color: "#5B21B6", background: "#F5F3FF", padding: "4px 10px", borderRadius: 999, marginBottom: 12 }}>
            ARCHITECTURE
          </span>
          <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700, color: "#1E1B4B" }}>
            Pure Technology Layer
          </h3>
          <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.65 }}>
            We do not manage AUM, execute trades, or offer investment advice. We build software that organizes data, automates mutual fund overlap checks, and simplifies client reporting.
          </p>
        </div>

        <div className="cha-fintech-card" style={{ padding: 24 }}>
          <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, color: "#5B21B6", background: "#F5F3FF", padding: "4px 10px", borderRadius: 999, marginBottom: 12 }}>
            3-TIER DESIGN
          </span>
          <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700, color: "#1E1B4B" }}>
            Built for Real Wealth Firms
          </h3>
          <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.65 }}>
            Platform controls and data health at the top, firm-branded research desks in the middle, and clean, noise-free portfolio portals for end investors below.
          </p>
        </div>
      </div>
    </PublicPageShell>
  );
}
