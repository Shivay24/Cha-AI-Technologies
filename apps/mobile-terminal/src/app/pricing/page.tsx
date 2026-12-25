import GlobalFooter from "@/components/GlobalFooter";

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
    <div style={{ minHeight: "100vh", background: "#f8fafc", color: "#0f172a" }}>
      <header style={{ borderBottom: "1px solid #e2e8f0", background: "#ffffff", padding: "14px 24px" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <a href="/" style={{ fontWeight: 800, fontSize: 18, color: "#0f172a", textDecoration: "none" }}>
            Cha-AI <span style={{ color: "#059669" }}>Technologies</span>
          </a>
          <nav style={{ display: "flex", gap: 18, fontSize: 13.5, fontWeight: 600 }}>
            <a href="/about" style={{ color: "#334155", textDecoration: "none" }}>About</a>
            <a href="/products" style={{ color: "#334155", textDecoration: "none" }}>Products</a>
            <a href="/market-insights" style={{ color: "#334155", textDecoration: "none" }}>Insights</a>
            <a href="/contact" style={{ color: "#059669", textDecoration: "none" }}>Contact</a>
          </nav>
        </div>
      </header>

      <main style={{ maxWidth: 1150, margin: "0 auto", padding: "48px 24px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8 }}>Simple, Flat Per-Firm Pricing</h1>
        <p style={{ color: "#475569", marginBottom: 32 }}>
          No AUM tax. Your firm subscribes once and gives clients a clean, branded analytics portal.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 18 }}>
          {tiers.map((t) => (
            <div key={t.name} style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 22, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#059669", textTransform: "uppercase" }}>{t.name}</div>
                <div style={{ fontSize: 26, fontWeight: 800, margin: "8px 0 2px" }}>{t.price}</div>
                <div style={{ fontSize: 12, color: "#64748b", marginBottom: 16 }}>{t.period}</div>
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
                  marginTop: 20,
                  padding: "10px",
                  borderRadius: 8,
                  background: "#0f172a",
                  color: "#ffffff",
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
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
