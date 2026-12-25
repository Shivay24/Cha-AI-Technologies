"use client";

import { PublicPageShell } from "@/components/PublicPageShell";

export default function PricingPage() {
  const tiers = [
    {
      name: "Pilot / Trial",
      price: "₹0",
      period: "30–60 days",
      features: ["1 Distributor login", "Up to 25 clients", "Smart Money Top 15 & Overlap", "Cha-AI branding"],
    },
    {
      name: "Growth (Core)",
      price: "₹2,499 – ₹3,499",
      period: "per month / firm",
      features: ["1–3 RM logins", "Up to 200 clients", "Full MF Overlap + Sector Rotation", "Client Portfolio X-Ray & PDF export"],
    },
    {
      name: "Pro (White-Label)",
      price: "₹6,999 – ₹9,999",
      period: "per month / firm",
      features: ["5–10 RM logins", "Up to 1,000 clients", "Custom firm logo on PDFs & portal", "Forensic & Accounting Screener"],
    },
    {
      name: "Enterprise",
      price: "Custom",
      period: "₹20,000+/month",
      features: ["Unlimited RMs", "Custom domain (app.yourfirm.com)", "Dedicated data feed & SLA", "Custom audit reports"],
    },
  ];

  return (
    <PublicPageShell
      title="Simple, Flat Per-Firm Pricing"
      subtitle="No AUM tax. Your firm subscribes once and delivers a clean, branded analytics portal to every investor."
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 18 }}>
        {tiers.map((t) => (
          <div
            key={t.name}
            className="cha-fintech-card"
            style={{ padding: 24, display: "flex", flexDirection: "column", justifyContent: "space-between" }}
          >
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "#6D28D9", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {t.name}
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: "#1E1B4B", margin: "8px 0 2px" }}>
                {t.price}
              </div>
              <div style={{ fontSize: 12, color: "#64748B", marginBottom: 16 }}>
                {t.period}
              </div>
              <ul style={{ paddingLeft: 18, margin: 0, fontSize: 13.5, color: "#334155", lineHeight: 1.8 }}>
                {t.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
            <a
              href="/contact"
              style={{
                display: "block",
                textAlign: "center",
                marginTop: 22,
                padding: "11px",
                borderRadius: 999,
                background: "linear-gradient(135deg, #4C1D95, #7C3AED)",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 13,
                textDecoration: "none",
              }}
            >
              Request Pilot Access
            </a>
          </div>
        ))}
      </div>
    </PublicPageShell>
  );
}
