"use client";

import { PublicPageShell } from "@/components/PublicPageShell";

export default function CompliancePage() {
  return (
    <PublicPageShell
      title="Compliance & Data Privacy"
      subtitle="Built with non-advisory software boundaries, strict tenant isolation, and privacy-first data segregation."
    >
      <div className="cha-fintech-card" style={{ padding: 28, maxWidth: 860, margin: "0 auto" }}>
        <ul style={{ fontSize: 14.5, color: "#334155", lineHeight: 1.9, paddingLeft: 20, margin: 0 }}>
          <li>
            <strong>Non-Advisory Software:</strong> Cha-AI Technologies does not offer SEBI-registered Investment Advisory, Research Analyst calls, or trade execution.
          </li>
          <li>
            <strong>Role-Based Tenant Isolation:</strong> Multi-tenant architecture separates Super Admin, Distributor firms, and End Clients using strict access controls.
          </li>
          <li>
            <strong>Client Privacy:</strong> Built with privacy-first data segregation principles aligned with India&apos;s DPDP Act.
          </li>
        </ul>
      </div>
    </PublicPageShell>
  );
}
