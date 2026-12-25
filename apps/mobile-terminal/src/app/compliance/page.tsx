"use client";

import React, { useState } from "react";
import { PublicPageShell } from "@/components/PublicPageShell";

export default function CompliancePage() {
  const [activeDoc, setActiveDoc] = useState<"COMPLIANCE" | "B2B_TERMS">("COMPLIANCE");

  const cardStyle: React.CSSProperties = {
    background: "#FFFFFF",
    border: "1px solid #E2E8F0",
    borderRadius: 16,
    padding: 24,
    boxShadow: "0 8px 26px rgba(30, 27, 75, 0.05)",
  };

  const badgeStyle: React.CSSProperties = {
    display: "inline-block",
    fontSize: 10.5,
    fontWeight: 700,
    color: "#5B21B6",
    background: "#F5F3FF",
    border: "1px solid #DDD6FE",
    padding: "4px 10px",
    borderRadius: 999,
    marginBottom: 10,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
  };

  const listStyle: React.CSSProperties = {
    fontSize: 14,
    color: "#334155",
    lineHeight: 1.75,
    paddingLeft: 20,
    margin: "8px 0 0",
  };

  return (
    <PublicPageShell
      title="Regulatory Compliance, Data Disclosures & Governance"
      subtitle="Cha-AI Technologies • Effective Date: December 25, 2026 • Non-advisory B2B2C financial technology, data-analytics, and workflow automation SaaS."
    >
      {/* Top Switcher Tabs */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 24,
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setActiveDoc("COMPLIANCE")}
            style={{
              padding: "10px 20px",
              borderRadius: 999,
              border: activeDoc === "COMPLIANCE" ? "none" : "1px solid #CBD5E1",
              background:
                activeDoc === "COMPLIANCE"
                  ? "linear-gradient(135deg, #4C1D95 0%, #7C3AED 100%)"
                  : "#FFFFFF",
              color: activeDoc === "COMPLIANCE" ? "#FFFFFF" : "#334155",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
              boxShadow:
                activeDoc === "COMPLIANCE" ? "0 6px 18px rgba(91, 33, 182, 0.25)" : "none",
            }}
          >
            1. Public Compliance &amp; Disclosures
          </button>
          <button
            type="button"
            onClick={() => setActiveDoc("B2B_TERMS")}
            style={{
              padding: "10px 20px",
              borderRadius: 999,
              border: activeDoc === "B2B_TERMS" ? "none" : "1px solid #CBD5E1",
              background:
                activeDoc === "B2B_TERMS"
                  ? "linear-gradient(135deg, #4C1D95 0%, #7C3AED 100%)"
                  : "#FFFFFF",
              color: activeDoc === "B2B_TERMS" ? "#FFFFFF" : "#334155",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
              boxShadow:
                activeDoc === "B2B_TERMS" ? "0 6px 18px rgba(91, 33, 182, 0.25)" : "none",
            }}
          >
            2. B2B Onboarding Terms (EULA)
          </button>
        </div>

        <span
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: "#4C1D95",
            background: "#F5F3FF",
            border: "1px solid #DDD6FE",
            padding: "6px 12px",
            borderRadius: 999,
          }}
        >
          Effective: December 25, 2026
        </span>
      </div>

      {/* ==================== TAB 1: PUBLIC COMPLIANCE ==================== */}
      {activeDoc === "COMPLIANCE" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={cardStyle}>
            <span style={badgeStyle}>Section 1</span>
            <h2 style={{ margin: "0 0 8px", fontSize: 19, fontWeight: 800, color: "#1E1B4B" }}>
              Platform Nature &amp; SEBI Non-Registration Disclosure
            </h2>
            <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.65 }}>
              Cha-AI Technologies is a B2B2C financial technology, data-analytics, and workflow automation Software-as-a-Service (SaaS) platform.
            </p>
            <ul style={listStyle}>
              <li>
                <strong>No Advisory or Brokerage:</strong> Cha-AI Technologies is not registered with the Securities and Exchange Board of India (SEBI) as an Investment Adviser (IA), Research Analyst (RA), Portfolio Manager (PMS), Stock Broker, or Alternative Investment Fund (AIF).
              </li>
              <li>
                <strong>Zero Execution / Zero Custody:</strong> This platform does not execute trades, hold client funds, manage Assets Under Management (AUM), or issue direct buy/sell/hold stock tips or personalized investment advice.
              </li>
              <li>
                <strong>Neutral Analytics Only:</strong> All mutual fund holdings trackers, stock overlap tools, fundamental/forensic ratios (such as ROIC vs. WACC, CWIP-to-fixed-asset conversion, and CFO/EBITDA), and macro regime indicators (India VIX, FII/DII flows, sector rotation matrices) are purely mathematical and informational outputs derived from publicly available or licensed data sources.
              </li>
            </ul>
          </div>

          <div style={cardStyle}>
            <span style={badgeStyle}>Section 2</span>
            <h2 style={{ margin: "0 0 8px", fontSize: 19, fontWeight: 800, color: "#1E1B4B" }}>
              Role-Based Access &amp; License Segregation
            </h2>
            <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.65 }}>
              To help our Tier 2 institutional and intermediary clients (MFDs, RIAs, RAs, PMS Desks, and Family Offices) remain within their respective regulatory boundaries, Cha-AI Technologies enforces role-based feature gating:
            </p>
            <ul style={listStyle}>
              <li>
                <strong>Mutual Fund Distributors (MFDs / ARN Holders):</strong> Access to end-client portals is restricted to mutual fund portfolio analytics, overlap checks, and factual reporting. Direct equity screening signals are excluded from client-facing exports.
              </li>
              <li>
                <strong>RIAs / RAs / PMS Desks:</strong> Advanced equity analytics, forensic screeners, and macro matrices are available based on the verified registration details (INA / INH / INP numbers) submitted during firm onboarding.
              </li>
              <li>
                <strong>Client-Level Segregation:</strong> Separate entities within the same corporate group are isolated under distinct tenant IDs to support regulatory segregation between distribution and advisory/research activities.
              </li>
            </ul>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 18 }}>
            <div style={cardStyle}>
              <span style={badgeStyle}>Section 3</span>
              <h2 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 800, color: "#1E1B4B" }}>
                AI-Generated Outputs &amp; Sentiment Disclosures
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, color: "#475569", lineHeight: 1.6 }}>
                Where automated natural language processing (NLP) or AI models are used to aggregate news headlines or compute sentiment tags:
              </p>
              <ul style={listStyle}>
                <li>
                  All outputs are explicitly labeled as <strong>&ldquo;AI-Generated Summary — Subject to Human Review&rdquo;</strong>.
                </li>
                <li>
                  Headlines and sentiment tags are accompanied by source attributions, timestamps, and links to original publishers.
                </li>
                <li>
                  In accordance with SEBI&apos;s AI accountability standards, any Tier 2 intermediary using these outputs in client servicing remains solely responsible for human review, verification, and suitability assessment.
                </li>
              </ul>
            </div>

            <div style={cardStyle}>
              <span style={badgeStyle}>Section 4</span>
              <h2 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 800, color: "#1E1B4B" }}>
                Data Privacy &amp; DPDP Act, 2023 Compliance
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, color: "#475569", lineHeight: 1.6 }}>
                Cha-AI Technologies processes client portfolio data strictly as a Data Processor on behalf of the Tier 2 intermediary (Data Fiduciary), in alignment with India&apos;s Digital Personal Data Protection (DPDP) Act, 2023:
              </p>
              <ul style={listStyle}>
                <li>
                  <strong>Tenant Isolation:</strong> Database-level Row-Level Security (RLS) ensures strict separation between firms and between individual end-clients.
                </li>
                <li>
                  <strong>Data Minimization:</strong> We do not collect bank account numbers, passwords, or Aadhaar details for portfolio X-Ray analytics.
                </li>
                <li>
                  <strong>Consent &amp; Erasure:</strong> Portfolio data is processed solely on explicit user consent captured during onboarding. Tier 2 admins can trigger permanent erasure of any Tier 3 client profile and associated records upon request.
                </li>
                <li>
                  <strong>Data Residency &amp; Logs:</strong> System and access logs are retained in India in line with applicable CERT-In directives (minimum 180-day log retention and IST time synchronization).
                </li>
              </ul>
            </div>
          </div>

          <div
            style={{
              ...cardStyle,
              background: "#F5F3FF",
              borderColor: "#C4B5FD",
            }}
          >
            <span style={badgeStyle}>Section 5</span>
            <h2 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 800, color: "#1E1B4B" }}>
              Market Risks &amp; Data Sources
            </h2>
            <ul style={listStyle}>
              <li>
                Securities market investments and mutual fund investments are subject to market risks. Read all scheme-related documents carefully. Past performance is not indicative of future returns.
              </li>
              <li>
                Mutual fund holdings and scheme data are sourced from publicly available AMC/AMFI disclosures and displayed with an &ldquo;As of Date&rdquo; timestamp.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: B2B ONBOARDING TERMS (EULA) ==================== */}
      {activeDoc === "B2B_TERMS" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              background: "#FFFBEB",
              border: "1px solid #F59E0B",
              borderRadius: 12,
              padding: "14px 18px",
              fontSize: 13,
              color: "#92400E",
              lineHeight: 1.55,
            }}
          >
            <strong>Onboarding Requirement:</strong> Require an unchecked mandatory checkbox during Tier 2 Firm Onboarding:{" "}
            <em>&ldquo;I have read and agree to the Cha-AI Technologies B2B Terms of Service &amp; Regulatory Indemnity.&rdquo;</em>
          </div>

          <div style={cardStyle}>
            <span style={badgeStyle}>Clause 1</span>
            <h3 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
              Scope of License &amp; Permitted Use
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: "#334155", lineHeight: 1.65 }}>
              Cha-AI Technologies (&ldquo;Vendor&rdquo;) grants the subscribing firm (&ldquo;Subscriber&rdquo; — MFD, RIA, RA, PMS Desk, or Family Office) a non-exclusive, non-transferable, revocable subscription license to access the SaaS platform solely for internal analytics, workflow automation, and permitted client reporting.
            </p>
          </div>

          <div style={cardStyle}>
            <span style={badgeStyle}>Clause 2</span>
            <h3 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
              Subscriber&apos;s Regulatory Responsibility &amp; License Warranty
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: "#475569" }}>
              The Subscriber represents and warrants that:
            </p>
            <ol style={{ ...listStyle, listStyleType: "decimal" }}>
              <li>
                It holds all valid, active registrations required under Indian law (e.g., AMFI ARN, SEBI IA, SEBI RA, or SEBI PMS registration) for the features it activates and shares with its end-clients (Tier 3).
              </li>
              <li>
                It will accurately declare its license type and registration number during onboarding and notify the Vendor within 48 hours of any suspension, cancellation, or change in regulatory status.
              </li>
              <li>
                It will not use the Platform to provide unauthorized investment advice, direct equity recommendations, or assured-return claims to Tier 3 clients in violation of SEBI (IA) Regulations, SEBI (RA) Regulations, or the SEBI Advertisement Code.
              </li>
            </ol>
          </div>

          <div style={cardStyle}>
            <span style={badgeStyle}>Clause 3</span>
            <h3 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
              Restrictions on Branded Exports &amp; Commentary
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: "#475569" }}>
              When generating branded PDF review reports for Tier 3 clients:
            </p>
            <ul style={listStyle}>
              <li>
                The Subscriber shall ensure its valid Registration Number (ARN / INA / INH / INP) and validity date appear on every exported report.
              </li>
              <li>
                Any custom text entered by the Subscriber in the commentary section is solely the opinion of the Subscriber (&ldquo;Distributor/Advisor Commentary&rdquo;), and the Vendor assumes no responsibility for its accuracy or regulatory compliance.
              </li>
              <li>
                The Subscriber shall not remove, alter, or obscure the Vendor&apos;s hardcoded SaaS non-advisory disclaimers or source attribution footers.
              </li>
            </ul>
          </div>

          <div style={cardStyle}>
            <span style={badgeStyle}>Clause 4</span>
            <h3 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
              Data Ownership, Commercial Redistribution &amp; Copyright
            </h3>
            <ul style={listStyle}>
              <li>
                The Subscriber may not scrape, reverse-engineer, bulk-export, or commercially resell raw market data, calculated forensic datasets, or API feeds accessed through the Platform to any third party.
              </li>
              <li>
                News headlines and AI summaries may only be viewed within the Platform interface with original source links intact.
              </li>
            </ul>
          </div>

          <div style={cardStyle}>
            <span style={badgeStyle}>Clause 5</span>
            <h3 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
              Indemnification &amp; Limitation of Liability
            </h3>
            <ul style={listStyle}>
              <li>
                <strong>Indemnification:</strong> The Subscriber agrees to indemnify, defend, and hold harmless Cha-AI Technologies, its founders, and affiliates from any regulatory penalties, show-cause notices, claims, damages, or legal costs arising from: (a) the Subscriber&apos;s breach of SEBI/AMFI regulations, (b) misrepresentation of its license status, or (c) any advisory text or recommendation communicated by the Subscriber to its Tier 3 clients.
              </li>
              <li>
                <strong>Limitation of Liability:</strong> The Vendor&apos;s aggregate liability under these Terms shall not exceed the total subscription fees paid by the Subscriber in the three (3) months immediately preceding the claim.
              </li>
            </ul>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18 }}>
            <div style={cardStyle}>
              <span style={badgeStyle}>Clause 6</span>
              <h3 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
                Record Retention &amp; Termination
              </h3>
              <ul style={listStyle}>
                <li>
                  The Platform provides timestamped export archives to assist Subscribers with 5-year regulatory record-keeping obligations; however, ultimate statutory record preservation remains the responsibility of the Subscriber.
                </li>
                <li>
                  Upon termination of the subscription, the Subscriber may request a final export of its client data within 30 days, after which records may be archived or deleted per DPDP Act requirements.
                </li>
              </ul>
            </div>

            <div style={cardStyle}>
              <span style={badgeStyle}>Clause 7</span>
              <h3 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
                Governing Law &amp; Jurisdiction
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: "#334155", lineHeight: 1.65 }}>
                These Terms shall be governed by and construed in accordance with the laws of India, and any disputes shall be subject to the exclusive jurisdiction of the competent courts in India.
              </p>
            </div>
          </div>
        </div>
      )}
    </PublicPageShell>
  );
}
