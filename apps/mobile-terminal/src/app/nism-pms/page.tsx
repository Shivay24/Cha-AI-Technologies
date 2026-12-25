import GlobalFooter from "@/components/GlobalFooter";

export default function NismPmsHubPage() {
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

      <main style={{ maxWidth: 1000, margin: "0 auto", padding: "48px 24px" }}>
        <h1 style={{ fontSize: 32, fontWeight: 800, marginBottom: 8 }}>PMS &amp; SEBI Exam Knowledge Hub</h1>
        <p style={{ color: "#475569", marginBottom: 28 }}>
          Free educational resource covering PMS regulatory frameworks and NISM Series-XXI-A &amp; XXI-B fundamentals.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 20 }}>
          <div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 22 }}>
            <h2 style={{ margin: "0 0 8px", fontSize: 19, color: "#059669" }}>NISM Series-XXI-A</h2>
            <p style={{ fontSize: 13.5, color: "#475569", lineHeight: 1.6 }}>
              Portfolio Management Services (PMS) Distributors certification — syllabus overview, fee structures, High-Water Mark concepts, and client reporting basics.
            </p>
          </div>
          <div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 22 }}>
            <h2 style={{ margin: "0 0 8px", fontSize: 19, color: "#0284c7" }}>NISM Series-XXI-B</h2>
            <p style={{ fontSize: 13.5, color: "#475569", lineHeight: 1.6 }}>
              Portfolio Managers certification — eligibility criteria, SEBI PMS Regulations, risk management, and compliance checklists.
            </p>
          </div>
        </div>

        <p style={{ marginTop: 28, fontSize: 12, color: "#64748b" }}>
          Educational resource based on publicly available SEBI/NISM frameworks; not official NISM study material or investment advice.
        </p>
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
