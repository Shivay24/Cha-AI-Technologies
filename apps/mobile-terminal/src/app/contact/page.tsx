// src/app/contact/page.tsx
"use client";
import React, { useState } from "react";
import GlobalFooter from "@/components/GlobalFooter";

export default function ContactPage() {
  const [sent, setSent] = useState(false);

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", color: "#0f172a" }}>
      <main style={{ maxWidth: 640, margin: "0 auto", padding: "48px 24px" }}>
        <a href="/" style={{ color: "#059669", fontWeight: 700, fontSize: 13, textDecoration: "none" }}>← Back to Home</a>
        <h1 style={{ fontSize: 32, fontWeight: 800, marginTop: 14, marginBottom: 6 }}>Contact Cha-AI Technologies</h1>
        <p style={{ color: "#475569", marginBottom: 24 }}>
          Book a 10-minute product walkthrough for your MFD, wealth firm, or PMS desk.
        </p>

        {sent ? (
          <div style={{ background: "#ecfdf5", border: "1px solid #059669", borderRadius: 10, padding: 20, color: "#065f46", fontWeight: 600 }}>
            Thank you! We&apos;ll reach out shortly for your walkthrough.
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
            style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 12, padding: 24, display: "flex", flexDirection: "column", gap: 14 }}
          >
            <input required placeholder="Full Name" style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }} />
            <input required placeholder="Firm / Desk Name" style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }} />
            <select style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}>
              <option>MFD / IFA</option>
              <option>PMS Desk</option>
              <option>Wealth Firm / RIA</option>
              <option>Data &amp; Compliance Query</option>
            </select>
            <input required type="email" placeholder="Work Email" style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }} />
            <textarea rows={3} placeholder="How can we help?" style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }} />
            <button type="submit" style={{ padding: "11px", borderRadius: 8, border: "none", background: "#059669", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
              Request 10-Min Demo
            </button>
          </form>
        )}
      </main>
      <GlobalFooter theme="light" />
    </div>
  );
}
