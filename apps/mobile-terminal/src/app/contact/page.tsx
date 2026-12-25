"use client";

import React, { useState } from "react";
import { PublicPageShell } from "@/components/PublicPageShell";

export default function ContactPage() {
  const [sent, setSent] = useState(false);

  return (
    <PublicPageShell
      title="Contact Cha-AI Technologies"
      subtitle="Book a 10-minute product walkthrough for your MFD practice, wealth firm, or PMS desk."
    >
      <div style={{ maxWidth: 560, margin: "0 auto" }}>
        {sent ? (
          <div className="cha-fintech-card" style={{ padding: 26, textAlign: "center", borderColor: "#7C3AED", background: "#F5F3FF", color: "#4C1D95", fontWeight: 700, fontSize: 15 }}>
            ✓ Thank you! Our team will reach out shortly for your walkthrough.
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
            className="cha-fintech-card"
            style={{ padding: 28, display: "flex", flexDirection: "column", gap: 14 }}
          >
            <input required placeholder="Full Name" style={{ padding: "11px 13px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13.5 }} />
            <input required placeholder="Firm / Desk Name" style={{ padding: "11px 13px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13.5 }} />
            <select style={{ padding: "11px 13px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13.5 }}>
              <option>MFD / IFA</option>
              <option>PMS Desk</option>
              <option>Wealth Firm / RIA</option>
              <option>Data &amp; Compliance Query</option>
            </select>
            <input required type="email" placeholder="Work Email" style={{ padding: "11px 13px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13.5 }} />
            <textarea rows={3} placeholder="How can we help?" style={{ padding: "11px 13px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13.5 }} />
            <button
              type="submit"
              style={{
                padding: "12px",
                borderRadius: 999,
                border: "none",
                background: "linear-gradient(135deg, #4C1D95, #7C3AED)",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              Request 10-Min Demo
            </button>
          </form>
        )}
      </div>
    </PublicPageShell>
  );
}
