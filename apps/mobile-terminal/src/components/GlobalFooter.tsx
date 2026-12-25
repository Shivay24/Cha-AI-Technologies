"use client";

import React, { useState } from "react";

interface GlobalFooterProps {
  theme?: "light" | "dark";
  onSendFeedback?: (category: string, message: string) => void;
  hideBranding?: boolean;
}

export default function GlobalFooter({
  theme = "light",
  onSendFeedback,
  hideBranding = false,
}: GlobalFooterProps) {
  const [showCertModal, setShowCertModal] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [fbCat, setFbCat] = useState("General");
  const [fbMsg, setFbMsg] = useState("");
  const [fbSent, setFbSent] = useState(false);

  const isDark = theme === "dark";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbMsg.trim()) return;
    if (onSendFeedback) onSendFeedback(fbCat, fbMsg.trim());
    setFbSent(true);
    setTimeout(() => {
      setFbSent(false);
      setFbMsg("");
      setShowFeedback(false);
    }, 1500);
  };

  return (
    <>
      <footer
        style={{
          marginTop: 32,
          padding: "18px 20px",
          borderTop: `1px solid ${isDark ? "#1e293b" : "#cbd5e1"}`,
          background: isDark ? "#080c14" : "#ffffff",
          color: isDark ? "#94a3b8" : "#475569",
          fontSize: 12,
        }}
      >
        <div
          style={{
            maxWidth: 1400,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 14,
          }}
        >
          {/* Left: Branding */}
          <div>
            {!hideBranding ? (
              <div style={{ fontWeight: 700, color: isDark ? "#e2e8f0" : "#0f172a" }}>
                Powered by <span style={{ color: isDark ? "#10b981" : "#059669" }}>Cha-AI Technologies</span>
                <span style={{ fontWeight: 400, marginLeft: 8, opacity: 0.8 }}>
                  • Shadow-System
                </span>
              </div>
            ) : (
              <div style={{ fontWeight: 600 }}>Institutional Portfolio Analytics</div>
            )}
            <div style={{ fontSize: 11, marginTop: 2 }}>
              Institutional research, as simple as a cup of tea.
            </div>
          </div>

          {/* Center: NISM Certificates */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setShowCertModal(true)}
              style={{
                padding: "5px 11px",
                borderRadius: 6,
                border: `1px solid ${isDark ? "#10b981" : "#059669"}`,
                background: isDark ? "rgba(16,185,129,0.12)" : "#ecfdf5",
                color: isDark ? "#34d399" : "#047857",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              🎓 NISM Credentials &amp; Certificates
            </button>
          </div>

          {/* Right: Feedback & Quick Links */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setShowFeedback(true)}
              style={{
                background: "none",
                border: "none",
                color: isDark ? "#38bdf8" : "#0284c7",
                fontWeight: 600,
                fontSize: 12,
                cursor: "pointer",
                textDecoration: "underline",
                padding: 0,
              }}
            >
              Send Feedback
            </button>
            <a
              href="/about"
              style={{ color: "inherit", textDecoration: "none", fontWeight: 500 }}
            >
              About
            </a>
            <a
              href="/compliance"
              style={{ color: "inherit", textDecoration: "none", fontWeight: 500 }}
            >
              Compliance
            </a>
            <a
              href="/contact"
              style={{ color: "inherit", textDecoration: "none", fontWeight: 500 }}
            >
              Contact
            </a>
          </div>
        </div>

        {/* Compliance Disclaimer */}
        <div
          style={{
            maxWidth: 1400,
            margin: "12px auto 0",
            paddingTop: 10,
            borderTop: `1px dashed ${isDark ? "#1e293b" : "#e2e8f0"}`,
            fontSize: 10.5,
            lineHeight: 1.5,
            textAlign: "center",
          }}
        >
          <strong>Disclaimer:</strong> Data, analytics, and reports provided by Cha-AI Technologies are strictly for informational and analytical purposes only. This platform does not execute trades, hold client funds, manage AUM, or provide SEBI-registered investment advice, stock recommendations, or solicitation.
        </div>
      </footer>

      {/* NISM Certificates Modal */}
      {showCertModal && (
        <div
          onClick={() => setShowCertModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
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
              background: isDark ? "#0d1526" : "#ffffff",
              color: isDark ? "#e2e8f0" : "#0f172a",
              border: `1px solid ${isDark ? "#1e293b" : "#cbd5e1"}`,
              borderRadius: 12,
              padding: 20,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <strong style={{ fontSize: 15 }}>NISM Certifications &amp; Credentials</strong>
              <button
                onClick={() => setShowCertModal(false)}
                style={{ background: "none", border: "none", color: "inherit", fontSize: 18, cursor: "pointer" }}
              >
                ×
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 12.5 }}>
              <div style={{ padding: 12, borderRadius: 8, border: `1px solid ${isDark ? "#1e293b" : "#cbd5e1"}` }}>
                <div style={{ fontWeight: 700, color: isDark ? "#34d399" : "#059669" }}>
                  NISM Certifications (Founder)
                </div>
                <div style={{ marginTop: 4, opacity: 0.85 }}>
                  Shivay Garg — Builder &amp; Product Architect, Cha-AI Technologies
                </div>
                <div style={{ marginTop: 6, fontSize: 11.5, opacity: 0.75 }}>
                  Replace this text with your verified NISM Certificate Series (e.g., Series-V-A / XXI-A / XV), Certificate Number, and Validity Year.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Modal */}
      {showFeedback && (
        <div
          onClick={() => setShowFeedback(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 420,
              background: isDark ? "#0d1526" : "#ffffff",
              color: isDark ? "#e2e8f0" : "#0f172a",
              border: `1px solid ${isDark ? "#1e293b" : "#cbd5e1"}`,
              borderRadius: 12,
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 15 }}>Share Feedback</strong>
              <button
                type="button"
                onClick={() => setShowFeedback(false)}
                style={{ background: "none", border: "none", color: "inherit", fontSize: 18, cursor: "pointer" }}
              >
                ×
              </button>
            </div>
            <select
              value={fbCat}
              onChange={(e) => setFbCat(e.target.value)}
              style={{
                padding: "8px 10px",
                borderRadius: 8,
                border: `1px solid ${isDark ? "#334155" : "#cbd5e1"}`,
                background: isDark ? "#060b14" : "#f8fafc",
                color: "inherit",
              }}
            >
              <option value="General">General Feedback</option>
              <option value="Feature Request">Feature Request</option>
              <option value="Bug Report">Bug / Data Issue</option>
            </select>
            <textarea
              required
              rows={4}
              placeholder="Write your feedback or suggestion..."
              value={fbMsg}
              onChange={(e) => setFbMsg(e.target.value)}
              style={{
                padding: "9px 10px",
                borderRadius: 8,
                border: `1px solid ${isDark ? "#334155" : "#cbd5e1"}`,
                background: isDark ? "#060b14" : "#f8fafc",
                color: "inherit",
              }}
            />
            <button
              type="submit"
              style={{
                padding: "10px",
                borderRadius: 8,
                border: "none",
                background: "#059669",
                color: "#ffffff",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {fbSent ? "✓ Feedback Sent!" : "Submit Feedback"}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
