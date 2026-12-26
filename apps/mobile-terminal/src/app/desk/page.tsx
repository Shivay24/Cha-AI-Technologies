"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import GlobalFooter from "@/components/GlobalFooter";

const ENGINE_URL = "https://cha-ai-technologies.onrender.com";
const DEFAULT_OWNER_ID = "00000000-0000-0000-0000-000000000001";

type DeskTab = "OVERVIEW" | "CLIENTS" | "BRANDING" | "COMPLIANCE";

interface DeskClient {
  id: string;
  client_code?: string;
  full_name: string;
  email: string;
  aum_lakhs: number;
  risk_tag: "Conservative" | "Moderate" | "Growth";
  holdings_count?: number;
  last_report_date?: string | null;
}

export default function PartnerDeskPortalPage() {
  const [activeTab, setActiveTab] = useState<DeskTab>("OVERVIEW");
  const [deskOwnerId, setDeskOwnerId] = useState<string>(DEFAULT_OWNER_ID);
  const [clients, setClients] = useState<DeskClient[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add client form
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cAum, setCAum] = useState("");
  const [cRisk, setCRisk] = useState<DeskClient["risk_tag"]>("Moderate");
  const [addingClient, setAddingClient] = useState(false);

  // White-label settings
  const [deskName, setDeskName] = useState("Partner Research Desk");
  const [regType, setRegType] = useState<"MFD" | "RIA" | "RA" | "PMS">("MFD");
  const [regNumber, setRegNumber] = useState("");
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandSaved, setBrandSaved] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("CHA_AI_SAVED_PROFILE");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.owner_id) setDeskOwnerId(parsed.owner_id);
        }
      } catch {}
    }
  }, []);

  const fetchDeskData = useCallback(async (ownerId: string) => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const [bRes, cRes] = await Promise.all([
        fetch(`${ENGINE_URL}/desk/branding?desk_owner_id=${encodeURIComponent(ownerId)}`),
        fetch(`${ENGINE_URL}/desk/clients?desk_owner_id=${encodeURIComponent(ownerId)}`),
      ]);
      if (bRes.ok) {
        const bData = await bRes.json();
        const b = bData.branding;
        if (b) {
          if (b.desk_name) setDeskName(b.desk_name);
          if (b.reg_type) setRegType(b.reg_type);
          if (b.reg_number !== undefined) setRegNumber(b.reg_number || "");
        }
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        setClients(Array.isArray(cData.clients) ? cData.clients : []);
      }
    } catch (e: any) {
      setStatusMsg(`Sync error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDeskData(deskOwnerId);
  }, [deskOwnerId, fetchDeskData]);

  const totalAum = clients.reduce((sum, c) => sum + Number(c.aum_lakhs || 0), 0);

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cEmail.trim()) return;
    setAddingClient(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${ENGINE_URL}/desk/clients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          desk_owner_id: deskOwnerId,
          full_name: cName.trim(),
          email: cEmail.trim().toLowerCase(),
          aum_lakhs: Number(cAum) || 0,
          risk_tag: cRisk,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      if (data.client) {
        setClients((prev) => [data.client, ...prev]);
      }
      setCName("");
      setCEmail("");
      setCAum("");
    } catch (err: any) {
      setStatusMsg(`Add Client Error: ${err.message}`);
    } finally {
      setAddingClient(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${ENGINE_URL}/desk/branding`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          desk_owner_id: deskOwnerId,
          desk_name: deskName.trim() || "Partner Research Desk",
          reg_type: regType,
          reg_number: regNumber.trim(),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setBrandSaved(true);
      setTimeout(() => setBrandSaved(false), 1800);
    } catch (err: any) {
      setStatusMsg(`Save Branding Error: ${err.message}`);
    } finally {
      setSavingBrand(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "linear-gradient(180deg, #F5F3FF 0%, #FFFFFF 38%, #F8FAFC 100%)",
        fontFamily: "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Top Tier-2 Header */}
      <header
        style={{
          background: "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #5B21B6 100%)",
          color: "#FFFFFF",
          padding: "14px 24px",
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img
              src="/icon-512.png"
              alt="Cha-AI Tech"
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                objectFit: "cover",
                border: "1px solid rgba(255,255,255,0.3)",
              }}
            />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>
                {deskName}{" "}
                <span
                  style={{
                    fontSize: 10,
                    background: "rgba(255,255,255,0.18)",
                    padding: "2px 8px",
                    borderRadius: 999,
                    marginLeft: 6,
                    fontWeight: 700,
                  }}
                >
                  TIER 2 • {regType}
                </span>
              </div>
              <div style={{ fontSize: 10.5, color: "#DDD6FE" }}>
                Partner Admin Portal • Powered by Cha-AI Tech
              </div>
            </div>
          </div>

          <nav style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {(["OVERVIEW", "CLIENTS", "BRANDING", "COMPLIANCE"] as DeskTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 999,
                  border: "1px solid rgba(255,255,255,0.22)",
                  background: activeTab === tab ? "#FFFFFF" : "rgba(255,255,255,0.08)",
                  color: activeTab === tab ? "#4C1D95" : "#EDE9FE",
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {tab}
              </button>
            ))}
          </nav>

          <Link
            href="/"
            style={{
              background: "rgba(255,255,255,0.14)",
              color: "#FFFFFF",
              border: "1px solid rgba(255,255,255,0.3)",
              padding: "6px 14px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            ← Terminal
          </Link>
        </div>
      </header>

      {/* Main Workspace */}
      <main
        style={{
          flex: 1,
          maxWidth: 1280,
          width: "100%",
          margin: "0 auto",
          padding: "24px 20px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        {statusMsg && (
          <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#B91C1C", padding: "10px 14px", borderRadius: 12, fontSize: 12.5, fontWeight: 600 }}>
            {statusMsg}
          </div>
        )}

        {/* KPI Ribbon */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 14,
          }}
        >
          {[
            ["Total Clients", loading ? "..." : `${clients.length}`, "Active isolated profiles"],
            ["Tracked Portfolio Value", loading ? "..." : `₹${totalAum.toFixed(1)} L`, "Analytics only (non-custodial)"],
            ["License Tag", `${regType}${regNumber ? ` • ${regNumber}` : ""}`, "Feature-gated workspace"],
            ["PDF X-Rays (MTD)", `${clients.length}`, "White-label branded exports"],
          ].map(([label, val, sub]) => (
            <div
              key={label}
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 16,
                padding: 16,
                boxShadow: "0 8px 24px rgba(30,27,75,0.05)",
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {label}
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#1E1B4B", marginTop: 6 }}>{val}</div>
              <div style={{ fontSize: 11, color: "#64748B", marginTop: 3 }}>{sub}</div>
            </div>
          ))}
        </section>

        {/* OVERVIEW */}
        {activeTab === "OVERVIEW" && (
          <section
            style={{
              background: "#FFFFFF",
              border: "1px solid #DDD6FE",
              borderRadius: 16,
              padding: 20,
              boxShadow: "0 8px 24px rgba(30,27,75,0.05)",
            }}
          >
            <h2 style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
              Desk Quick Actions
            </h2>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "#475569" }}>
              Manage client rosters, run mutual fund overlap &amp; forensic equity checks, and export white-label PDF reports.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <button
                type="button"
                onClick={() => setActiveTab("CLIENTS")}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  border: "none",
                  background: "linear-gradient(135deg, #4C1D95, #7C3AED)",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: "pointer",
                }}
              >
                + Add New Client
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("BRANDING")}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  border: "1px solid #C4B5FD",
                  background: "#F5F3FF",
                  color: "#5B21B6",
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: "pointer",
                }}
              >
                Configure White-Label PDF
              </button>
              <button
                type="button"
                onClick={() => fetchDeskData(deskOwnerId)}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#334155",
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: "pointer",
                }}
              >
                ↻ Refresh Desk
              </button>
            </div>
          </section>
        )}

        {/* CLIENTS */}
        {activeTab === "CLIENTS" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <form
              onSubmit={handleAddClient}
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 16,
                padding: 18,
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: 10,
              }}
            >
              <input
                required
                placeholder="Client Full Name"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
              />
              <input
                required
                type="email"
                placeholder="Client Email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
              />
              <input
                type="number"
                step="0.1"
                placeholder="Portfolio Value (₹ Lakhs)"
                value={cAum}
                onChange={(e) => setCAum(e.target.value)}
                style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
              />
              <select
                value={cRisk}
                onChange={(e) => setCRisk(e.target.value as DeskClient["risk_tag"])}
                style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
              >
                <option value="Conservative">Conservative</option>
                <option value="Moderate">Moderate</option>
                <option value="Growth">Growth</option>
              </select>
              <button
                type="submit"
                disabled={addingClient}
                style={{
                  padding: "9px 14px",
                  borderRadius: 10,
                  border: "none",
                  background: "linear-gradient(135deg, #4C1D95, #7C3AED)",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: "pointer",
                }}
              >
                {addingClient ? "Saving..." : "+ Add Client"}
              </button>
            </form>

            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 16,
                overflowX: "auto",
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "left" }}>
                    <th style={{ padding: 12 }}>Code</th>
                    <th style={{ padding: 12 }}>Client Name</th>
                    <th style={{ padding: 12 }}>Email</th>
                    <th style={{ padding: 12 }}>Tracked Value</th>
                    <th style={{ padding: 12 }}>Profile</th>
                    <th style={{ padding: 12 }}>Last X-Ray</th>
                    <th style={{ padding: 12, textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {clients.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: 20, textAlign: "center", color: "#64748B" }}>
                        {loading ? "Loading clients..." : "No clients added yet. Use the form above to onboard your first client."}
                      </td>
                    </tr>
                  ) : (
                    clients.map((c) => (
                      <tr key={c.id} style={{ borderTop: "1px solid #F1F5F9" }}>
                        <td style={{ padding: 12, fontWeight: 700, color: "#6D28D9" }}>{c.client_code || c.id.slice(0, 6)}</td>
                        <td style={{ padding: 12, fontWeight: 700 }}>{c.full_name}</td>
                        <td style={{ padding: 12, color: "#475569" }}>{c.email}</td>
                        <td style={{ padding: 12, fontWeight: 700 }}>₹{Number(c.aum_lakhs || 0).toFixed(1)} L</td>
                        <td style={{ padding: 12 }}>
                          <span style={{ background: "#EDE9FE", color: "#5B21B6", padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 700 }}>
                            {c.risk_tag}
                          </span>
                        </td>
                        <td style={{ padding: 12, color: "#64748B" }}>{c.last_report_date || "Pending"}</td>
                        <td style={{ padding: 12, textAlign: "right" }}>
                          <button
                            type="button"
                            onClick={() => alert(`Opening white-label Portfolio X-Ray for ${c.full_name}`)}
                            style={{
                              padding: "5px 10px",
                              borderRadius: 8,
                              border: "1px solid #A78BFA",
                              background: "#F5F3FF",
                              color: "#5B21B6",
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Export X-Ray
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* BRANDING */}
        {activeTab === "BRANDING" && (
          <form
            onSubmit={handleSaveBranding}
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 16,
              padding: 20,
              maxWidth: 640,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
              White-Label Desk &amp; License Setup
            </h2>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#475569" }}>
              Desk / Firm Name
              <input
                value={deskName}
                onChange={(e) => setDeskName(e.target.value)}
                style={{ width: "100%", marginTop: 4, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: "#475569" }}>
                Category
                <select
                  value={regType}
                  onChange={(e) => setRegType(e.target.value as typeof regType)}
                  style={{ width: "100%", marginTop: 4, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
                >
                  <option value="MFD">MFD (Mutual Fund Distributor)</option>
                  <option value="RIA">RIA (Registered Investment Adviser)</option>
                  <option value="RA">RA (Research Analyst)</option>
                  <option value="PMS">PMS Desk</option>
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 700, color: "#475569" }}>
                ARN / SEBI Reg. No.
                <input
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value)}
                  style={{ width: "100%", marginTop: 4, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={savingBrand}
              style={{
                alignSelf: "flex-start",
                padding: "10px 18px",
                borderRadius: 10,
                border: "none",
                background: "linear-gradient(135deg, #4C1D95, #7C3AED)",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 12.5,
                cursor: "pointer",
              }}
            >
              {savingBrand ? "Saving..." : brandSaved ? "✓ Settings Saved" : "Save Desk Branding"}
            </button>
          </form>
        )}

        {/* COMPLIANCE */}
        {activeTab === "COMPLIANCE" && (
          <section
            style={{
              background: "#FFFFFF",
              border: "1px solid #DDD6FE",
              borderRadius: 16,
              padding: 20,
              fontSize: 13,
              lineHeight: 1.6,
              color: "#334155",
            }}
          >
            <h2 style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>
              Tier 2 Isolation &amp; Non-Advisory Guardrails
            </h2>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>Each desk&apos;s client data is isolated by tenant/owner ID (Supabase RLS enforced in production).</li>
              <li>Cha-AI Tech does not execute trades, pool client funds, or provide SEBI-registered investment advice.</li>
              <li>All exported PDF reports automatically embed the distributor/desk registration number and disclaimer footer.</li>
            </ul>
          </section>
        )}
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
