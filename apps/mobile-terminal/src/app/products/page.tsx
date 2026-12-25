import GlobalFooter from "@/components/GlobalFooter";

export default function ProductsPage() {
  const modules = [
    {
      title: "Smart Money & MF Overlap Engine",
      desc: "Track 1,238+ unique stock positions across tracked Mid-Cap and Small-Cap mutual funds, consensus counts, and portfolio crowding.",
    },
    {
      title: "Macro Regime & Sector Rotation",
      desc: "Monitor India VIX volatility regimes, daily FII/DII cash flows, and 7-timeframe NSE sector rotation matrices in one clean dashboard.",
    },
    {
      title: "Forensic & Accounting Screener",
      desc: "Sequential fundamental checks (ROIC vs WACC, CFO/PAT conversion, promoter pledging, and debt metrics) with zero technical-indicator noise.",
    },
    {
      title: "Client Portfolio X-Ray & PDFs",
      desc: "Generate branded, client-ready monthly review statements and overlap X-Rays in one click.",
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
            <a href="/pricing" style={{ color: "#334155", textDecoration: "none" }}>Pricing</a>
            <a href="/market-insights" style={{ color: "#334155", textDecoration: "none" }}>Insights</a>
            <a href="/learn/nism-pms" style={{ color: "#334155", textDecoration: "none" }}>NISM Hub</a>
            <a href="/contact" style={{ color: "#059669", textDecoration: "none" }}>Contact</a>
          </nav>
        </div>
      </header>

      <main style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8 }}>Shadow-System Platform Modules</h1>
        <p style={{ color: "#475569", marginBottom: 32 }}>
          Built for emerging PMS desks, MFDs, and wealth firms seeking institutional depth without enterprise terminal pricing.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20 }}>
          {modules.map((m) => (
            <div key={m.title} style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 22 }}>
              <h3 style={{ margin: "0 0 8px", fontSize: 17, color: "#0f172a" }}>{m.title}</h3>
              <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.6 }}>{m.desc}</p>
            </div>
          ))}
        </div>
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
