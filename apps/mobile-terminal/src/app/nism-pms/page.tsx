"use client";

import { PublicPageShell } from "@/components/PublicPageShell";

export default function NismPmsHubPage() {
  return (
    <PublicPageShell
      title="PMS & SEBI Exam Knowledge Hub"
      subtitle="Free educational resource covering PMS regulatory frameworks and NISM Series-XXI-A & XXI-B fundamentals."
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 20 }}>
        <div className="cha-fintech-card" style={{ padding: 24 }}>
          <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, color: "#5B21B6", background: "#F5F3FF", padding: "4px 10px", borderRadius: 999, marginBottom: 12 }}>
            DISTRIBUTORS
          </span>
          <h2 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 800, color: "#1E1B4B" }}>
            NISM Series-XXI-A
          </h2>
          <p style={{ fontSize: 14, color: "#475569", lineHeight: 1.65, margin: 0 }}>
            Portfolio Management Services (PMS) Distributors certification—syllabus overview, fee structures, High-Water Mark concepts, and client reporting basics.
          </p>
        </div>

        <div className="cha-fintech-card" style={{ padding: 24 }}>
          <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, color: "#5B21B6", background: "#F5F3FF", padding: "4px 10px", borderRadius: 999, marginBottom: 12 }}>
            PORTFOLIO MANAGERS
          </span>
          <h2 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 800, color: "#1E1B4B" }}>
            NISM Series-XXI-B
          </h2>
          <p style={{ fontSize: 14, color: "#475569", lineHeight: 1.65, margin: 0 }}>
            Portfolio Managers certification—eligibility criteria, SEBI PMS Regulations, risk management, and compliance checklists.
          </p>
        </div>
      </div>

      <p style={{ marginTop: 28, fontSize: 12, color: "#64748B", textAlign: "center" }}>
        Educational resource based on publicly available SEBI/NISM frameworks; not official NISM study material or investment advice.
      </p>
    </PublicPageShell>
  );
}
