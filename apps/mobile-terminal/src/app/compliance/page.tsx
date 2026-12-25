// src/app/compliance/page.tsx
import GlobalFooter from "@/components/GlobalFooter";

export default function CompliancePage() {
  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", color: "#0f172a" }}>
      <main style={{ maxWidth: 860, margin: "0 auto", padding: "48px 24px" }}>
        <a href="/" style={{ color: "#059669", fontWeight: 700, fontSize: 13, textDecoration: "none" }}>← Back to Home</a>
        <h1 style={{ fontSize: 32, fontWeight: 800, marginTop: 14 }}>Compliance &amp; Data Privacy</h1>
        <ul style={{ fontSize: 14.5, color: "#334155", lineHeight: 1.9, paddingLeft: 20 }}>
          <li><strong>Non-Advisory Software:</strong> Cha-AI Technologies does not offer SEBI-registered Investment Advisory, Research Analyst calls, or trade execution.</li>
          <li><strong>Role-Based Tenant Isolation:</strong> Multi-tenant architecture separates Super Admin, Distributor firms, and End Clients using strict access controls.</li>
          <li><strong>Client Privacy:</strong> Built with privacy-first data segregation principles aligned with India&apos;s DPDP Act.</li>
        </ul>
      </main>
      <GlobalFooter theme="light" />
    </div>
  );
}
