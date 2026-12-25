import GlobalFooter from "@/components/GlobalFooter";

export default function MarketInsightsPage() {
  const cards = [
    {
      label: "Institutional Core Concentration (Large Cap)",
      metric: "Top 10 Concentration",
      detail: "Tracks aggregate top-10 holding weight %, average cash buffers, and sector weight shifts across core equity portfolios.",
    },
    {
      label: "Midcap Consensus & Overlap Index",
      metric: "~70–100 Stocks / Scheme",
      detail: "Measures multi-fund overlap counts across tracked active Mid-Cap mutual funds to visualize institutional crowding.",
    },
    {
      label: "Smallcap Diversification & Tail Spread",
      metric: "~60–247 Stocks / Scheme",
      detail: "Highlights portfolio breadth and tail-risk diversification across active Small-Cap schemes.",
    },
    {
      label: "Macro Volatility & Liquidity Regime",
      metric: "India VIX + FII/DII",
      detail: "Combines daily institutional cash flows with objective volatility regime bands for research context.",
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
            <a href="/pricing" style={{ color: "#334155", textDecoration: "none" }}>Pricing</a>
            <a href="/learn/nism-pms" style={{ color: "#334155", textDecoration: "none" }}>NISM Hub</a>
          </nav>
        </div>
      </header>

      <main style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8 }}>Aggregate Institutional Market Insights</h1>
        <p style={{ color: "#475569", marginBottom: 24 }}>
          Live Engine Snapshot: <strong>1,238 unique equity positions</strong> mapped &amp; deduplicated across <strong>14 tracked active mutual funds</strong>.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 18 }}>
          {cards.map((c) => (
            <div key={c.label} style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 22 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#0284c7", textTransform: "uppercase" }}>{c.label}</div>
              <div style={{ fontSize: 22, fontWeight: 800, margin: "10px 0 6px" }}>{c.metric}</div>
              <p style={{ margin: 0, fontSize: 13.5, color: "#475569", lineHeight: 1.6 }}>{c.detail}</p>
            </div>
          ))}
        </div>

        <p style={{ marginTop: 28, fontSize: 12, color: "#64748b" }}>
          Data presented is aggregated for analytical and educational demonstration only. It does not constitute investment advice, stock recommendation, or solicitation.
        </p>
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
