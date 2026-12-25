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
          marginTop: "auto",
          width: "100%",
          padding: "22px 20px",
          borderTop: `1px solid ${isDark ? "#1e293b" : "#ddd6fe"}`,
          background: isDark ? "#080c14" : "#f5f3ff",
          color: isDark ? "#94a3b8" : "#475569",
          fontSize: 12,
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img
              src="/icon-512.png"
              alt="Cha-AI Technologies"
              style={{ width: 32, height: 32, borderRadius: 8, objectFit: "cover" }}
            />
            <div>
              {!hideBranding ? (
                <div style={{ fontWeight: 700, color: isDark ? "#e2e8f0" : "#1e1b4b" }}>
                  Powered by <span style={{ color: isDark ? "#a78bfa" : "#5b21b6" }}>Cha-AI Technologies</span>
                </div>
              ) : (
                <div style={{ fontWeight: 600 }}>Institutional Portfolio Analytics</div>
              )}
              <div style={{ fontSize: 11, marginTop: 2 }}>
                Institutional research, as simple as a cup of tea.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCertModal(true)}
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              border: `1px solid ${isDark ? "#6d28d9" : "#c4b5fd"}`,
              background: isDark ? "rgba(109,40,217,0.18)" : "#ffffff",
              color: isDark ? "#ddd6fe" : "#5b21b6",
              fontSize: 11.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            NISM Credentials &amp; Certificates
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", fontWeight: 600 }}>
            <button
              type="button"
              onClick={() => setShowFeedback(true)}
              style={{
                background: "none",
                border: "none",
                color: isDark ? "#c4b5fd" : "#6d28d9",
                fontWeight: 700,
                fontSize: 12,
                cursor: "pointer",
                textDecoration: "underline",
                padding: 0,
              }}
            >
              Send Feedback
            </button>
            <a href="/about" style={{ color: "inherit", textDecoration: "none" }}>About</a>
            <a href="/compliance" style={{ color: "inherit", textDecoration: "none" }}>Compliance</a>
            <a href="/contact" style={{ color: "inherit", textDecoration: "none" }}>Contact</a>
          </div>
        </div>

        <div
          style={{
            maxWidth: 1280,
            margin: "14px auto 0",
            paddingTop: 12,
            borderTop: `1px dashed ${isDark ? "#1e293b" : "#ddd6fe"}`,
            fontSize: 10.5,
            lineHeight: 1.5,
            textAlign: "center",
          }}
        >
          <strong>Disclaimer:</strong> Data, analytics, and reports provided by Cha-AI Technologies are strictly for informational and analytical purposes only. This platform does not execute trades, hold client funds, manage AUM, or provide SEBI-registered investment advice, stock recommendations, or solicitation.
        </div>
      </footer>

      {showCertModal && (
        <div
          onClick={() => setShowCertModal(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.65)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 460, background: isDark ? "#0d1526" : "#ffffff", color: isDark ? "#e2e8f0" : "#0f172a", border: `1px solid ${isDark ? "#334155" : "#ddd6fe"}`, borderRadius: 16, padding: 22 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <strong style={{ fontSize: 15 }}>NISM Certifications &amp; Credentials</strong>
              <button onClick={() => setShowCertModal(false)} style={{ background: "none", border: "none", color: "inherit", fontSize: 20, cursor: "pointer" }}>×</button>
            </div>
            <div style={{ padding: 14, borderRadius: 10, background: isDark ? "#111827" : "#f5f3ff", border: `1px solid ${isDark ? "#334155" : "#ddd6fe"}`, fontSize: 12.5 }}>
              <div style={{ fontWeight: 700, color: isDark ? "#c4b5fd" : "#5b21b6" }}>
                NISM Certifications (Founder)
              </div>
              <div style={{ marginTop: 4, opacity: 0.9 }}>
                Shivay Garg — Builder &amp; Product Architect, Cha-AI Technologies
              </div>
            </div>
          </div>
        </div>
      )}

      {showFeedback && (
        <div
          onClick={() => setShowFeedback(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.65)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 420, background: isDark ? "#0d1526" : "#ffffff", color: isDark ? "#e2e8f0" : "#0f172a", border: `1px solid ${isDark ? "#334155" : "#ddd6fe"}`, borderRadius: 16, padding: 22, display: "flex", flexDirection: "column", gap: 12 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 15 }}>Share Feedback</strong>
              <button type="button" onClick={() => setShowFeedback(false)} style={{ background: "none", border: "none", color: "inherit", fontSize: 20, cursor: "pointer" }}>×</button>
            </div>
            <select
              value={fbCat}
              onChange={(e) => setFbCat(e.target.value)}
              style={{ padding: "9px 11px", borderRadius: 10, border: `1px solid ${isDark ? "#334155" : "#cbd5e1"}`, background: isDark ? "#060b14" : "#f8fafc", color: "inherit" }}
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
              style={{ padding: "9px 11px", borderRadius: 10, border: `1px solid ${isDark ? "#334155" : "#cbd5e1"}`, background: isDark ? "#060b14" : "#f8fafc", color: "inherit" }}
            />
            <button
              type="submit"
              style={{ padding: "11px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #4c1d95, #7c3aed)", color: "#ffffff", fontWeight: 700, cursor: "pointer" }}
            >
              {fbSent ? "✓ Feedback Sent!" : "Submit Feedback"}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
