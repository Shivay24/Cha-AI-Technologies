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
    <div style={{ minHeight: "100vh", background: "#ffffff", color: "#0f172a" }}>
      {/* HERO + NAVBAR (Deep Royal Indigo / Violet Gradient) */}
      <div className="cha-hero-gradient" style={{ position: "relative", overflow: "hidden" }}>
        {/* Sticky-style Clean Top Navbar */}
        <header style={{ maxWidth: 1240, margin: "0 auto", padding: "18px 24px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: "#ffffff", color: "#4c1d95", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 17 }}>
              C
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: "-0.02em", color: "#ffffff" }}>
                Cha-AI Technologies
              </div>
              <div style={{ fontSize: 10.5, color: "#ddd6fe" }}>
                Institutional research, as simple as a cup of tea.
              </div>
            </div>
          </div>

          <nav style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20, fontSize: 13.5, fontWeight: 500 }}>
            <a href="/about" style={{ color: "#ede9fe", textDecoration: "none" }}>About</a>
            <a href="/products" style={{ color: "#ede9fe", textDecoration: "none" }}>Products</a>
            <a href="/pricing" style={{ color: "#ede9fe", textDecoration: "none" }}>Pricing</a>
            <a href="/market-insights" style={{ color: "#ede9fe", textDecoration: "none" }}>Insights</a>
            <a href="/learn/nism-pms" style={{ color: "#ede9fe", textDecoration: "none" }}>NISM Hub</a>
            <a href="/compliance" style={{ color: "#ede9fe", textDecoration: "none" }}>Compliance</a>
            <a href="/contact" style={{ color: "#ede9fe", textDecoration: "none" }}>Contact</a>
          </nav>

          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button
              onClick={() => setShowJoinModal(true)}
              style={{ padding: "8px 16px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.4)", background: "rgba(255,255,255,0.12)", color: "#ffffff", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
            >
              Join Circle
            </button>
            <button
              onClick={onOpenLogin}
              style={{ padding: "9px 18px", borderRadius: 999, border: "none", background: "#ffffff", color: "#3b0764", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}
            >
              Portal Login
            </button>
          </div>
        </header>

        {/* Verification Notice Pill */}
        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "0 24px" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.22)", borderRadius: 999, padding: "6px 14px", fontSize: 12, color: "#f5f3ff" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#34d399" }} />
            Verification Required: We verify your MFD / ARN / PMS Desk credentials before enabling access.
          </div>
        </div>

        {/* Split Hero Content */}
        <section style={{ maxWidth: 1240, margin: "0 auto", padding: "36px 24px 72px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: 40, alignItems: "center" }}>
          <div>
            <h1 style={{ fontSize: "clamp(34px, 5vw, 52px)", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.03em", margin: "0 0 18px" }}>
              Effortless Institutional Research For Modern Wealth Desks
            </h1>
            <p style={{ fontSize: 16.5, color: "#ddd6fe", lineHeight: 1.65, margin: "0 0 28px", maxWidth: 540 }}>
              A unified 3-tier B2B2C platform for emerging PMS desks, MFDs, and wealth firms—combining smart-money MF overlap, macro volatility regimes, forensic screening, and clean client PDFs.
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button
                onClick={() => setShowJoinModal(true)}
                style={{ padding: "13px 26px", borderRadius: 999, border: "none", background: "#ffffff", color: "#4c1d95", fontSize: 14, fontWeight: 700, cursor: "pointer", boxShadow: "0 10px 25px rgba(0,0,0,0.2)" }}
              >
                Join Circle &amp; Verify MFD
              </button>
              <a
                href="/contact"
                style={{ padding: "13px 26px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.45)", background: "transparent", color: "#ffffff", fontSize: 14, fontWeight: 600, textDecoration: "none" }}
              >
                Request 10-Min Demo
              </a>
            </div>
          </div>

          {/* Right Floating Fintech Mockup Card */}
          <div style={{ display: "flex", justifyContent: "center" }}>
            <div style={{ width: "100%", maxWidth: 400, background: "#ffffff", color: "#0f172a", borderRadius: 24, padding: 22, boxShadow: "0 28px 60px rgba(15, 23, 42, 0.35)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#5b21b6", textTransform: "uppercase", letterSpacing: "0.04em" }}>Live Engine Snapshot</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#059669", background: "#ecfdf5", padding: "3px 9px", borderRadius: 999 }}>ACTIVE</span>
              </div>
              <div style={{ background: "linear-gradient(135deg, #4c1d95, #7c3aed)", color: "#fff", borderRadius: 16, padding: 18, marginBottom: 14 }}>
                <div style={{ fontSize: 11.5, color: "#ede9fe" }}>Mapped Equity Positions</div>
                <div style={{ fontSize: 30, fontWeight: 800, marginTop: 4 }}>1,238</div>
                <div style={{ fontSize: 12, color: "#ddd6fe", marginTop: 2 }}>Across 14 tracked active mutual funds</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div style={{ background: "#f5f3ff", borderRadius: 12, padding: 12 }}>
                  <div style={{ fontSize: 10.5, color: "#6d28d9", fontWeight: 700 }}>MID CAP DEPTH</div>
                  <div style={{ fontSize: 17, fontWeight: 800, marginTop: 3 }}>~70–100</div>
                  <div style={{ fontSize: 11, color: "#475569" }}>stocks / scheme</div>
                </div>
                <div style={{ background: "#f5f3ff", borderRadius: 12, padding: 12 }}>
                  <div style={{ fontSize: 10.5, color: "#6d28d9", fontWeight: 700 }}>SMALL CAP BREADTH</div>
                  <div style={{ fontSize: 17, fontWeight: 800, marginTop: 3 }}>~60–247</div>
                  <div style={{ fontSize: 11, color: "#475569" }}>stocks / scheme</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* SECTION 2: CLEAN WHITE BENTO FEATURES */}
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "72px 24px" }}>
        <div style={{ textAlign: "center", maxWidth: 680, margin: "0 auto 44px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#6d28d9", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Platform Capabilities
          </div>
          <h2 style={{ fontSize: "clamp(26px, 3.5vw, 36px)", fontWeight: 800, margin: "8px 0 12px", letterSpacing: "-0.02em" }}>
            Transforming Financial Research Experiences
          </h2>
          <p style={{ color: "#475569", fontSize: 15.5, lineHeight: 1.6, margin: 0 }}>
            Everything a wealth firm needs—structured into clear, compliant, non-advisory analytics modules.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20 }}>
          {[
            {
              tag: "SMART MONEY",
              title: "MF Overlap & Consensus",
              desc: "See exact stock overlap across tracked Mid-Cap and Small-Cap schemes, crowding signals, and average fund weights.",
            },
            {
              tag: "MACRO REGIME",
              title: "India VIX & FII/DII Desk",
              desc: "Monitor daily institutional cash flows, volatility regimes, and 7-timeframe NSE sector rotation at a glance.",
            },
            {
              tag: "FORENSIC ENGINE",
              title: "Accounting & Quality Checks",
              desc: "Sequential ROIC vs WACC, CFO/PAT conversion, and promoter governance filters—no technical-indicator clutter.",
            },
            {
              tag: "CLIENT REPORTING",
              title: "1-Click Portfolio X-Ray PDFs",
              desc: "Deliver clean, branded monthly portfolio reviews and allocation summaries directly to your investors.",
            },
          ].map((item) => (
            <div key={item.title} className="cha-fintech-card" style={{ padding: 24 }}>
              <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, color: "#5b21b6", background: "#f5f3ff", padding: "4px 10px", borderRadius: 999, marginBottom: 14 }}>
                {item.tag}
              </span>
              <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700 }}>{item.title}</h3>
              <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.6 }}>{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 3: SOFT LAVENDER 3-TIER ARCHITECTURE */}
      <section className="cha-section-soft" style={{ padding: "64px 24px" }}>
        <div style={{ maxWidth: 1140, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 38 }}>
            <h2 style={{ fontSize: "clamp(24px, 3vw, 32px)", fontWeight: 800, margin: "0 0 10px" }}>
              Cutting-Edge 3-Tier B2B2C Architecture
            </h2>
            <p style={{ color: "#475569", fontSize: 15, margin: 0 }}>
              Built for secure role separation across Super Admin, MFD/PMS Desks, and End Investors.
            </p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18 }}>
            {[
              { step: "Tier 1", title: "Super Admin Control", desc: "Global API health checks, security audit logs, tenant management, and token-protected AI pulse controls." },
              { step: "Tier 2", title: "Distributor / PMS Desk", desc: "Clean white-label workspace to manage firm clients, run overlap X-rays, and export review PDFs." },
              { step: "Tier 3", title: "Client Investor Portal", desc: "Zero-clutter personal dashboard showing holdings, allocation, read-only institutional context, and settings." },
            ].map((t) => (
              <div key={t.step} className="cha-fintech-card" style={{ padding: 24 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#7c3aed", marginBottom: 6 }}>{t.step}</div>
                <h3 style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 700 }}>{t.title}</h3>
                <p style={{ margin: 0, fontSize: 13.5, color: "#475569", lineHeight: 1.6 }}>{t.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Join Circle / MFD Verification Modal */}
      {showJoinModal && (
        <div onClick={() => setShowJoinModal(false)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.65)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 460, background: "#ffffff", borderRadius: 16, padding: 26, border: "1px solid #ddd6fe", boxShadow: "0 24px 60px rgba(30,27,75,0.25)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#1e1b4b" }}>Join Circle — Verification</h2>
              <button onClick={() => setShowJoinModal(false)} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#64748b" }}>×</button>
            </div>
            <p style={{ fontSize: 12.5, color: "#475569", margin: "0 0 16px" }}>
              We verify your MFD / ARN / PMS Desk credentials before enabling access to Cha-AI Technologies.
            </p>
            {joinSent ? (
              <div style={{ background: "#f5f3ff", border: "1px solid #7c3aed", borderRadius: 10, padding: 14, color: "#4c1d95", fontSize: 13, fontWeight: 600 }}>
                ✓ Request received! We will verify your credentials and reach out shortly.
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); setJoinSent(true); }} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <input required placeholder="Full Name" value={joinForm.name} onChange={(e) => setJoinForm({ ...joinForm, name: e.target.value })} style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 13 }} />
                <input required placeholder="Firm / Desk Name" value={joinForm.firm} onChange={(e) => setJoinForm({ ...joinForm, firm: e.target.value })} style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 13 }} />
                <input required placeholder="ARN / SEBI Reg / Verification ID" value={joinForm.arnOrReg} onChange={(e) => setJoinForm({ ...joinForm, arnOrReg: e.target.value })} style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 13 }} />
                <select value={joinForm.role} onChange={(e) => setJoinForm({ ...joinForm, role: e.target.value })} style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 13 }}>
                  <option>MFD / IFA</option>
                  <option>PMS Desk</option>
                  <option>Wealth Firm / RIA</option>
                </select>
                <input required type="email" placeholder="Work Email" value={joinForm.email} onChange={(e) => setJoinForm({ ...joinForm, email: e.target.value })} style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 13 }} />
                <input required placeholder="Phone / WhatsApp Number" value={joinForm.phone} onChange={(e) => setJoinForm({ ...joinForm, phone: e.target.value })} style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 13 }} />
                <button type="submit" style={{ marginTop: 4, padding: "12px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #4c1d95, #7c3aed)", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                  Submit for Verification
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
