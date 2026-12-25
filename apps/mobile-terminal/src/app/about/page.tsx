import GlobalFooter from "@/components/GlobalFooter";

export default function AboutPage() {
  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", color: "#0f172a" }}>
      <header style={{ borderBottom: "1px solid #e2e8f0", background: "#ffffff", padding: "14px 24px" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <a href="/" style={{ fontWeight: 800, fontSize: 18, color: "#0f172a", textDecoration: "none" }}>
            Cha-AI <span style={{ color: "#059669" }}>Technologies</span>
          </a>
          <nav style={{ display: "flex", gap: 18, fontSize: 13.5, fontWeight: 600 }}>
            <a href="/products" style={{ color: "#334155", textDecoration: "none" }}>Products</a>
            <a href="/pricing" style={{ color: "#334155", textDecoration: "none" }}>Pricing</a>
            <a href="/market-insights" style={{ color: "#334155", textDecoration: "none" }}>Insights</a>
            <a href="/learn/nism-pms" style={{ color: "#334155", textDecoration: "none" }}>NISM Hub</a>
            <a href="/contact" style={{ color: "#059669", textDecoration: "none" }}>Contact</a>
          </nav>
        </div>
      </header>

      <main style={{ maxWidth: 900, margin: "0 auto", padding: "48px 24px" }}>
        <h1 style={{ fontSize: 34, fontWeight: 800, marginBottom: 12 }}>About Cha-AI Technologies</h1>
        <p style={{ fontSize: 17, color: "#475569", lineHeight: 1.7, marginBottom: 28 }}>
          <strong>Institutional research, as simple as a cup of tea.</strong> Cha-AI Technologies builds B2B2C wealth-tech and portfolio analytics infrastructure for emerging PMS desks, MFDs, and independent wealth firms across India.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, marginBottom: 32 }}>
          <div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 20 }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Pure Technology Layer</h3>
            <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.6 }}>
              We do not manage AUM, execute trades, or offer investment advice. We build software that organizes data, automates overlap checks, and simplifies client reporting.
            </p>
          </div>
          <div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 20 }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>3-Tier B2B2C Design</h3>
            <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.6 }}>
              Modeled for real financial firms: platform controls at the top, firm-branded research desks in the middle, and clean, noise-free client portals below.
            </p>
          </div>
        </div>
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
