"use client";

import React, { useState } from "react";
import GlobalFooter from "@/components/GlobalFooter";

interface LandingPageProps {
  onOpenLogin: () => void;
}

export default function LandingPage({ onOpenLogin }: LandingPageProps) {
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinSent, setJoinSent] = useState(false);
  const [joinForm, setJoinForm] = useState({
    name: "",
    firm: "",
    arnOrReg: "",
    role: "MFD / IFA",
    email: "",
    phone: "",
  });

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f8fafc",
        color: "#0f172a",
        fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Top Navbar */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 40,
          background: "rgba(255,255,255,0.96)",
          backdropFilter: "blur(8px)",
          borderBottom: "1px solid #e2e8f0",
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "14px 24px",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: "#059669",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              C
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: "-0.02em" }}>
                Cha-AI <span style={{ color: "#059669" }}>Technologies</span>
              </div>
              <div style={{ fontSize: 10.5, color: "#64748b", fontWeight: 500 }}>
                Institutional research, as simple as a cup of tea.
              </div>
            </div>
          </div>

          <nav
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 18,
              fontSize: 13.5,
              fontWeight: 600,
            }}
          >
            <a href="/about" style={{ color: "#334155", textDecoration: "none" }}>
              About Us
            </a>
            <a href="/products" style={{ color: "#334155", textDecoration: "none" }}>
              Products
            </a>
            <a href="/pricing" style={{ color: "#334155", textDecoration: "none" }}>
              Pricing
            </a>
            <a href="/market-insights" style={{ color: "#334155", textDecoration: "none" }}>
              Market Insights
            </a>
            <a href="/learn/nism-pms" style={{ color: "#334155", textDecoration: "none" }}>
              NISM Hub
            </a>
            <a href="/compliance" style={{ color: "#334155", textDecoration: "none" }}>
              Compliance
            </a>
            <a href="/contact" style={{ color: "#334155", textDecoration: "none" }}>
              Contact Us
            </a>
          </nav>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              onClick={() => setShowJoinModal(true)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "1px solid #059669",
                background: "#ecfdf5",
                color: "#047857",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Join Circle
            </button>
            <button
              onClick={onOpenLogin}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "none",
                background: "#0f172a",
                color: "#ffffff",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Portal Login
            </button>
          </div>
        </div>
      </header>

      {/* MFD Verification Notice Bar */}
      <div
        style={{
          background: "#fffbeb",
          borderBottom: "1px solid #fde68a",
          padding: "9px 24px",
          textAlign: "center",
          fontSize: 12.5,
          color: "#92400e",
          fontWeight: 500,
        }}
      >
        <strong>Verification Notice:</strong> To protect institutional integrity, we verify your MFD / ARN / PMS Desk credentials before enabling tool access.
      </div>

      {/* Hero Section */}
      <section
        style={{
          maxWidth: 1180,
          margin: "0 auto",
          padding: "56px 24px 36px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "inline-block",
            padding: "5px 12px",
            borderRadius: 999,
            background: "#e0f2fe",
            color: "#0369a1",
            fontSize: 12,
            fontWeight: 700,
            marginBottom: 18,
          }}
        >
          B2B2C Wealth-Tech &amp; Portfolio Analytics Infrastructure
        </div>
        <h1
          style={{
            fontSize: "clamp(32px, 5vw, 52px)",
            fontWeight: 800,
            lineHeight: 1.12,
            letterSpacing: "-0.03em",
            margin: "0 auto 16px",
            maxWidth: 860,
          }}
        >
          Institutional research, <span style={{ color: "#059669" }}>as simple as a cup of tea.</span>
        </h1>
        <p
          style={{
            fontSize: 17,
            color: "#475569",
            lineHeight: 1.65,
            maxWidth: 720,
            margin: "0 auto 28px",
          }}
        >
          A unified 3-tier platform for emerging PMS desks, MFDs, and wealth firms — combining mutual fund overlap intelligence, macro volatility regimes, forensic screening, and client-ready portfolio PDFs.
        </p>

        <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
          <button
            onClick={() => setShowJoinModal(true)}
            style={{
              padding: "12px 24px",
              borderRadius: 10,
              border: "none",
              background: "#059669",
              color: "#ffffff",
              fontSize: 14.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Join Circle &amp; Verify MFD
          </button>
          <a
            href="/contact"
            style={{
              padding: "12px 24px",
              borderRadius: 10,
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#0f172a",
              fontSize: 14.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Request 10-Min Demo
          </a>
        </div>
      </section>

      {/* Aggregate PMS / MF Data Proof Cards (No Recommendations) */}
      <section style={{ maxWidth: 1180, margin: "0 auto", padding: "12px 24px 52px" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
            gap: 16,
          }}
        >
          {[
            {
              label: "Live Engine Coverage",
              value: "1,238 Positions",
              sub: "Unique equity positions mapped & deduplicated automatically across 14 tracked active schemes.",
            },
            {
              label: "Large Cap Core",
              value: "Top-10 Weighting",
              sub: "Aggregate institutional core concentration, cash buffers & sector weight shifts.",
            },
            {
              label: "Mid Cap Consensus",
              value: "~70–100 Stocks",
              sub: "Average portfolio depth per scheme with multi-fund overlap & crowding visibility.",
            },
            {
              label: "Small Cap Breadth",
              value: "~60–247 Stocks",
              sub: "Tail diversification spread & volatility regime tagging without buy/sell tips.",
            },
          ].map((card) => (
            <div
              key={card.label}
              style={{
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                borderRadius: 12,
                padding: 20,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: "#0284c7",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                {card.label}
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, margin: "8px 0 6px", color: "#0f172a" }}>
                {card.value}
              </div>
              <div style={{ fontSize: 13, color: "#475569", lineHeight: 1.55 }}>{card.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Join Circle / MFD Verification Modal */}
      {showJoinModal && (
        <div
          onClick={() => setShowJoinModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.65)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#ffffff",
              borderRadius: 14,
              padding: 24,
              border: "1px solid #cbd5e1",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                Join Circle — Verification Required
              </h2>
              <button
                onClick={() => setShowJoinModal(false)}
                style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer" }}
              >
                ×
              </button>
            </div>
            <p style={{ fontSize: 12.5, color: "#475569", marginTop: 0, marginBottom: 16 }}>
              Submit your firm details below. Once we verify your MFD / ARN / PMS Desk credentials, we will activate your login.
            </p>

            {joinSent ? (
              <div
                style={{
                  background: "#ecfdf5",
                  border: "1px solid #059669",
                  borderRadius: 8,
                  padding: 14,
                  color: "#065f46",
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                ✓ Application received! Our team will verify your details and reach out shortly.
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setJoinSent(true);
                }}
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
              >
                <input
                  required
                  placeholder="Full Name"
                  value={joinForm.name}
                  onChange={(e) => setJoinForm({ ...joinForm, name: e.target.value })}
                  style={{ padding: "9px 11px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
                />
                <input
                  required
                  placeholder="Firm / Desk Name"
                  value={joinForm.firm}
                  onChange={(e) => setJoinForm({ ...joinForm, firm: e.target.value })}
                  style={{ padding: "9px 11px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
                />
                <input
                  required
                  placeholder="ARN / SEBI Reg / Verification ID"
                  value={joinForm.arnOrReg}
                  onChange={(e) => setJoinForm({ ...joinForm, arnOrReg: e.target.value })}
                  style={{ padding: "9px 11px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
                />
                <select
                  value={joinForm.role}
                  onChange={(e) => setJoinForm({ ...joinForm, role: e.target.value })}
                  style={{ padding: "9px 11px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
                >
                  <option>MFD / IFA</option>
                  <option>PMS Desk</option>
                  <option>Wealth Firm / RIA</option>
                </select>
                <input
                  required
                  type="email"
                  placeholder="Work Email"
                  value={joinForm.email}
                  onChange={(e) => setJoinForm({ ...joinForm, email: e.target.value })}
                  style={{ padding: "9px 11px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
                />
                <input
                  required
                  placeholder="Phone / WhatsApp Number"
                  value={joinForm.phone}
                  onChange={(e) => setJoinForm({ ...joinForm, phone: e.target.value })}
                  style={{ padding: "9px 11px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
                />
                <button
                  type="submit"
                  style={{
                    marginTop: 4,
                    padding: "11px",
                    borderRadius: 8,
                    border: "none",
                    background: "#059669",
                    color: "#fff",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Submit for MFD Verification
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <GlobalFooter theme="light" />
    </div>
  );
}
