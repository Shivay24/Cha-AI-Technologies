"use client";
import React, { useEffect, useState } from "react";

const ENGINE_URL = "https://cha-ai-technologies.onrender.com";
const FLAG_KEYS = ["clients", "alerts", "institutional", "smart_money", "pdf_export", "check_mf"] as const;

export function SuperAdminTier2Tab() {
  const [firms, setFirms] = useState<any[]>([]);
  const [q, setQ] = useState("");

  const loadFirms = async (query = "") => {
    const res = await fetch(`${ENGINE_URL}/desk/admin/firms?q=${encodeURIComponent(query)}`);
    if (res.ok) setFirms((await res.json()).firms || []);
  };

  useEffect(() => {
    loadFirms();
  }, []);

  const toggleFlag = async (firm: any, key: string) => {
    const nextFlags = { ...(firm.feature_flags || {}), [key]: !(firm.feature_flags?.[key] ?? true) };
    setFirms((prev) => prev.map((f) => (f.desk_owner_id === firm.desk_owner_id ? { ...f, feature_flags: nextFlags } : f)));
    await fetch(`${ENGINE_URL}/desk/admin/firms/${firm.desk_owner_id}/flags`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feature_flags: nextFlags }),
    });
  };

  return (
    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 18 }}>
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); loadFirms(e.target.value); }}
          placeholder="Search MFD / Firm, ARN number, Owner email, or Plan..."
          style={{ flex: 1, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
        />
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
          <thead>
            <tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "left" }}>
              <th style={{ padding: 10 }}>Firm / Owner</th>
              <th style={{ padding: 10 }}>ARN / Type</th>
              <th style={{ padding: 10 }}>Plan</th>
              <th style={{ padding: 10 }}>Feature Powers (ON / OFF)</th>
            </tr>
          </thead>
          <tbody>
            {firms.map((firm) => (
              <tr key={firm.desk_owner_id} style={{ borderTop: "1px solid #F1F5F9" }}>
                <td style={{ padding: 10 }}>
                  <strong>{firm.desk_name}</strong>
                  <div style={{ fontSize: 11, color: "#64748B" }}>{firm.owner_email || firm.desk_owner_id}</div>
                </td>
                <td style={{ padding: 10 }}>{firm.reg_type} • {firm.reg_number || "—"}</td>
                <td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{firm.plan_name || "PRO"}</td>
                <td style={{ padding: 10, display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {FLAG_KEYS.map((k) => {
                    const isOn = firm.feature_flags?.[k] ?? true;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => toggleFlag(firm, k)}
                        style={{
                          padding: "4px 9px",
                          borderRadius: 999,
                          border: `1px solid ${isOn ? "#6EE7B7" : "#FECDD3"}`,
                          background: isOn ? "#ECFDF5" : "#FFF1F2",
                          color: isOn ? "#047857" : "#BE123C",
                          fontSize: 10.5,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {k}: {isOn ? "ON" : "OFF"}
                      </button>
                    );
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
