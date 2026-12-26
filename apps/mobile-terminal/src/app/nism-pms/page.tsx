"use client";

import React, { useState } from "react";
import Link from "next/link";
import GlobalFooter from "@/components/GlobalFooter";

type ExamKey = "XXI-A" | "XXI-B";

interface ChapterItem {
  num: string;
  title: string;
  weightage?: string;
  summary: string;
  keyPoints: string[];
}

interface ExamData {
  badge: string;
  title: string;
  shortDesc: string;
  format: {
    duration: string;
    questions: string;
    passing: string;
    negativeMarking: string;
    validity: string;
  };
  chapters: ChapterItem[];
}

const EXAMS: Record<ExamKey, ExamData> = {
  "XXI-A": {
    badge: "DISTRIBUTORS",
    title: "NISM Series-XXI-A",
    shortDesc:
      "Portfolio Management Services (PMS) Distributors certification—syllabus overview, fee structures, High-Water Mark concepts, and client reporting basics.",
    format: {
      duration: "2 Hours (120 mins)",
      questions: "100 MCQs (100 Marks)",
      passing: "60% (60 Marks)",
      negativeMarking: "25% (0.25 per wrong answer)",
      validity: "3 Years",
    },
    chapters: [
      {
        num: "01",
        title: "Investments & Financial Instruments",
        summary:
          "Basics of risk-return trade-off, equity, debt, derivatives, mutual funds, and alternative investments for Indian investors.",
        keyPoints: [
          "Systematic (market) vs Unsystematic (company-specific) risk",
          "Asset allocation and diversification benefits",
          "Equity, fixed income, and hybrid instruments",
        ],
      },
      {
        num: "02",
        title: "Introduction to Portfolio Management Services (PMS)",
        summary:
          "Structure of PMS in India, minimum investment ticket size, and how PMS differs from Mutual Funds and AIFs.",
        keyPoints: [
          "Discretionary, Non-Discretionary, and Advisory PMS",
          "PMS vs Mutual Funds (direct share ownership vs units)",
          "Minimum ticket size ₹50 Lakhs (per SEBI PMS Regulations)",
        ],
      },
      {
        num: "03",
        title: "Fees, Expenses & High-Water Mark (HWM)",
        summary:
          "How fixed management fees, performance-linked fees, hurdle rates, and High-Water Mark calculations work in client accounts.",
        keyPoints: [
          "Performance fee only on incremental profit above High-Water Mark",
          "Hurdle rate concepts and catch-up basics",
          "Operating expense caps and brokerage disclosure rules",
        ],
      },
      {
        num: "04",
        title: "Taxation & Client Reporting",
        summary:
          "Tax treatment of equity/debt transactions in PMS (pass-through in investor's name), STCG/LTCG, and mandatory reporting frequency.",
        keyPoints: [
          "PMS taxation is at individual investor level (not pooled)",
          "TWRR (Time-Weighted Rate of Return) mandatory for performance reporting",
          "Periodic client statements, disclosure documents, and audit reports",
        ],
      },
      {
        num: "05",
        title: "Regulatory Framework & Investor Grievance",
        summary:
          "Key distributor obligations, code of conduct, anti-money laundering (KYC/AML), and SEBI SCORES grievance redressal.",
        keyPoints: [
          "No assured returns or misleading performance claims",
          "Suitability checks and risk profiling before onboarding",
          "Record retention and conflict-of-interest disclosures",
        ],
      },
    ],
  },
  "XXI-B": {
    badge: "PORTFOLIO MANAGERS",
    title: "NISM Series-XXI-B",
    shortDesc:
      "Portfolio Managers certification—eligibility criteria, SEBI PMS Regulations, risk management, and compliance checklists.",
    format: {
      duration: "2 Hours (120 mins)",
      questions: "100 MCQs (100 Marks)",
      passing: "60% (60 Marks)",
      negativeMarking: "25% (0.25 per wrong answer)",
      validity: "3 Years",
    },
    chapters: [
      {
        num: "01",
        title: "SEBI (Portfolio Managers) Regulations & Eligibility",
        summary:
          "Net-worth requirements, Principal Officer and Compliance Officer eligibility, registration process, and ongoing regulatory duties.",
        keyPoints: [
          "Minimum net-worth requirement of ₹5 Crore for Portfolio Managers",
          "Roles & qualifications of Principal Officer and Compliance Officer",
          "Segregation of client funds and securities (no pooling of funds)",
        ],
      },
      {
        num: "02",
        title: "Portfolio Management Process & Strategy Design",
        summary:
          "Investment Policy Statement (IPS), asset allocation, security selection, portfolio construction, and rebalancing discipline.",
        keyPoints: [
          "Top-down vs Bottom-up equity research frameworks",
          "Concentration limits, liquidity screening, and benchmark selection",
          "Active vs Passive portfolio management approaches",
        ],
      },
      {
        num: "03",
        title: "Performance Measurement & Attribution",
        summary:
          "Quantitative evaluation using TWRR, XIRR, Sharpe ratio, Sortino ratio, Alpha, Beta, and Maximum Drawdown.",
        keyPoints: [
          "TWRR eliminates distortion from client cash inflows/outflows",
          "Risk-adjusted return ratios (Sharpe, Treynor, Information Ratio)",
          "Brinson-style allocation vs selection attribution basics",
        ],
      },
      {
        num: "04",
        title: "Risk Management & Valuation",
        summary:
          "Market, credit, liquidity, and operational risk controls, plus equity/debt valuation and stop-loss governance.",
        keyPoints: [
          "DCF, relative valuation (P/E, EV/EBITDA, P/B), and margin of safety",
          "VaR (Value at Risk), Beta, and stress testing portfolios",
          "Related-party transaction limits and conflict mitigation",
        ],
      },
      {
        num: "05",
        title: "Compliance Checklists, Disclosures & Audits",
        summary:
          "Disclosure Document requirements, monthly SEBI reporting, internal/statutory audits, and record-keeping timelines.",
        keyPoints: [
          "Direct plan onboarding option and transparent fee schedules",
          "Mandatory periodic audits and net-worth certificates",
          "Investor charter, grievance tracking, and advertisement code",
        ],
      },
    ],
  },
};

export default function NismPmsPage() {
  const [selectedExam, setSelectedExam] = useState<ExamKey | null>("XXI-A");
  const [openChapter, setOpenChapter] = useState<string>("01");

  const activeData = selectedExam ? EXAMS[selectedExam] : null;

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "linear-gradient(180deg, #F5F3FF 0%, #FFFFFF 40%, #F8FAFC 100%)",
        fontFamily: "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Top Navbar */}
      <header
        style={{
          background: "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #5B21B6 100%)",
          color: "#FFFFFF",
          padding: "16px 24px",
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "#FFFFFF" }}>
            <img
              src="/icon-512.png"
              alt="Cha-AI Technologies"
              style={{ width: 34, height: 34, borderRadius: 8, objectFit: "cover", border: "1px solid rgba(255,255,255,0.3)" }}
            />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>Cha-AI Technologies</div>
              <div style={{ fontSize: 10.5, color: "#DDD6FE" }}>Institutional research, as simple as a cup of tea.</div>
            </div>
          </Link>

          <nav style={{ display: "flex", flexWrap: "wrap", gap: 18, fontSize: 12.5, fontWeight: 600 }}>
            <Link href="/about" style={{ color: "#EDE9FE", textDecoration: "none" }}>About</Link>
            <Link href="/products" style={{ color: "#EDE9FE", textDecoration: "none" }}>Products</Link>
            <Link href="/pricing" style={{ color: "#EDE9FE", textDecoration: "none" }}>Pricing</Link>
            <Link href="/market-insights" style={{ color: "#EDE9FE", textDecoration: "none" }}>Insights</Link>
            <Link href="/nism-pms" style={{ color: "#FFFFFF", textDecoration: "underline" }}>NISM Hub</Link>
            <Link href="/compliance" style={{ color: "#EDE9FE", textDecoration: "none" }}>Compliance</Link>
            <Link href="/contact" style={{ color: "#EDE9FE", textDecoration: "none" }}>Contact</Link>
          </nav>

          <Link
            href="/login"
            style={{
              background: "#FFFFFF",
              color: "#4C1D95",
              padding: "7px 16px",
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 800,
              textDecoration: "none",
            }}
          >
            Portal Login
          </Link>
        </div>

        <div style={{ maxWidth: 1200, margin: "28px auto 12px" }}>
          <h1 style={{ fontSize: 32, fontWeight: 900, margin: 0, letterSpacing: "-0.02em" }}>
            PMS &amp; SEBI Exam Knowledge Hub
          </h1>
          <p style={{ fontSize: 14, color: "#DDD6FE", marginTop: 8, maxWidth: 680 }}>
            Free educational resource covering PMS regulatory frameworks and NISM Series-XXI-A &amp; XXI-B fundamentals. Click either card below to view its syllabus &amp; quick summary.
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ flex: 1, maxWidth: 1200, width: "100%", margin: "0 auto", padding: "28px 24px", boxSizing: "border-box" }}>
        {/* 2 Clickable Exam Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 18, marginBottom: 24 }}>
          {(["XXI-A", "XXI-B"] as ExamKey[]).map((key) => {
            const ex = EXAMS[key];
            const isSelected = selectedExam === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedExam(key);
                  setOpenChapter("01");
                }}
                style={{
                  textAlign: "left",
                  cursor: "pointer",
                  background: isSelected ? "#F5F3FF" : "#FFFFFF",
                  border: isSelected ? "2px solid #5B21B6" : "1px solid #E2E8F0",
                  borderRadius: 16,
                  padding: 22,
                  boxShadow: isSelected
                    ? "0 12px 28px rgba(91,33,182,0.14)"
                    : "0 6px 20px rgba(15,23,42,0.05)",
                  transition: "0.18s ease",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: "#6D28D9", letterSpacing: "0.06em" }}>
                    {ex.badge}
                  </span>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      padding: "3px 10px",
                      borderRadius: 999,
                      background: isSelected ? "#5B21B6" : "#F1F5F9",
                      color: isSelected ? "#FFFFFF" : "#475569",
                    }}
                  >
                    {isSelected ? "Viewing Syllabus" : "View Syllabus →"}
                  </span>
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#1E1B4B", marginBottom: 8 }}>{ex.title}</div>
                <div style={{ fontSize: 13, color: "#475569", lineHeight: 1.5 }}>{ex.shortDesc}</div>
              </button>
            );
          })}
        </div>

        {/* Expanded Syllabus & Summary Panel */}
        {activeData && (
          <section
            style={{
              background: "#FFFFFF",
              border: "1px solid #DDD6FE",
              borderRadius: 18,
              padding: 24,
              boxShadow: "0 10px 30px rgba(30,27,75,0.06)",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, borderBottom: "1px solid #E2E8F0", paddingBottom: 14, marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#6D28D9", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Exam Format &amp; Quick Syllabus
                </div>
                <h2 style={{ margin: "4px 0 0", fontSize: 22, fontWeight: 800, color: "#1E1B4B" }}>
                  {activeData.title} — Complete Overview
                </h2>
              </div>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#5B21B6", background: "#F5F3FF", border: "1px solid #DDD6FE", padding: "6px 12px", borderRadius: 999 }}>
                {activeData.chapters.length} Core Modules
              </span>
            </div>

            {/* Exam Pattern Stats */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginBottom: 22 }}>
              {[
                ["Duration", activeData.format.duration],
                ["Questions", activeData.format.questions],
                ["Passing Score", activeData.format.passing],
                ["Negative Marking", activeData.format.negativeMarking],
                ["Validity", activeData.format.validity],
              ].map(([lbl, val]) => (
                <div
                  key={lbl}
                  style={{
                    background: "#F5F3FF",
                    border: "1px solid #DDD6FE",
                    borderRadius: 12,
                    padding: "12px 14px",
                  }}
                >
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#6D28D9", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {lbl}
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: "#1E1B4B", marginTop: 4 }}>{val}</div>
                </div>
              ))}
            </div>

            {/* Interactive Chapter Accordion */}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {activeData.chapters.map((ch) => {
                const isOpen = openChapter === ch.num;
                return (
                  <div
                    key={ch.num}
                    style={{
                      border: isOpen ? "1.5px solid #7C3AED" : "1px solid #E2E8F0",
                      borderRadius: 12,
                      background: isOpen ? "#FAF5FF" : "#FFFFFF",
                      overflow: "hidden",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenChapter(isOpen ? "" : ch.num)}
                      style={{
                        width: "100%",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "14px 18px",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        textAlign: "left",
                        gap: 12,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <span
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            background: isOpen ? "#5B21B6" : "#EDE9FE",
                            color: isOpen ? "#FFFFFF" : "#5B21B6",
                            fontSize: 12,
                            fontWeight: 800,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          {ch.num}
                        </span>
                        <span style={{ fontSize: 14.5, fontWeight: 700, color: "#1E1B4B" }}>{ch.title}</span>
                      </div>
                      <span style={{ fontSize: 14, fontWeight: 800, color: "#6D28D9" }}>
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>

                    {isOpen && (
                      <div style={{ padding: "0 18px 16px 60px", fontSize: 13, color: "#334155", lineHeight: 1.6 }}>
                        <p style={{ margin: "0 0 10px" }}>{ch.summary}</p>
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {ch.keyPoints.map((pt, idx) => (
                            <li key={idx} style={{ marginBottom: 4 }}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <p style={{ textAlign: "center", fontSize: 11.5, color: "#64748B", marginTop: 22 }}>
          Educational resource based on publicly available SEBI/NISM frameworks; not official NISM study material or investment advice.
        </p>
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
