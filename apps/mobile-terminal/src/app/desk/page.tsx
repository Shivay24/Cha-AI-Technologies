"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import GlobalFooter from "@/components/GlobalFooter";

const ENGINE_URL = "https://cha-ai-technologies.onrender.com";

type DeskTab = "CLIENTS" | "ALERTS" | "INSTITUTIONAL" | "SMART_MONEY" | "BRANDING";

interface DeskClient {
  id: string;
  client_code?: string;
  full_name: string;
  email: string;
  aum_lakhs: number;
  risk_tag: "Conservative" | "Moderate" | "Growth";
  is_active?: boolean;
  last_report_date?: string | null;
}

export default function PartnerDeskPortalPage() {
  const [activeTab, setActiveTab] = useState<DeskTab>("CLIENTS");
  const [deskOwnerId, setDeskOwnerId] = useState<string>("");
  const [clients, setClients] = useState<DeskClient[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add client form
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cAum, setCAum] = useState("");
  const [cRisk, setCRisk] = useState<DeskClient["risk_tag"]>("Moderate");
  const [addingClient, setAddingClient] = useState(false);

  // Branding
  const [deskName, setDeskName] = useState("Partner Research Desk");
  const [regType, setRegType] = useState<"MFD" | "RIA" | "RA" | "PMS">("MFD");
  const [regNumber, setRegNumber] = useState("");
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandSaved, setBrandSaved] = useState(false);

  // Alerts tab (Sources + Sector + Search)
  const [alerts, setAlerts] = useState<any[]>([]);
  const [sourceCounts, setSourceCounts] = useState<Record<string, number>>({});
  const [alertSector, setAlertSector] = useState<string>("ALL");
  const [alertSearch, setAlertSearch] = useState<string>("");

  // Institutional tab
  const [instData, setInstData] = useState<any>(null);

  // Smart Money tab (Restricted controls only)
  const [smCap, setSmCap] = useState("ALL");
  const [smStyle, setSmStyle] = useState("ALL");
  const [smVol, setSmVol] = useState(true);
  const [mfCategory, setMfCategory] = useState("Mid Cap MFs");
  const [smData, setSmData] = useState<any>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem("CHA_AI_SAVED_PROFILE");
      if (!raw) {
        window.location.href = "/";
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed?.owner_id) {
        window.location.href = "/";
        return;
      }
      setDeskOwnerId(parsed.owner_id);
    } catch {
      window.location.href = "/";
    }
  }, []);

  const fetchDeskData = useCallback(async (ownerId: string) => {
    if (!ownerId) return;
    setLoading(true);
    try {
      const [bRes, cRes] = await Promise.all([
        fetch(`${ENGINE_URL}/desk/branding?desk_owner_id=${encodeURIComponent(ownerId)}`),
        fetch(`${ENGINE_URL}/desk/clients?desk_owner_id=${encodeURIComponent(ownerId)}`),
      ]);
      if (bRes.ok) {
        const b = (await bRes.json()).branding;
        if (b) {
          if (b.desk_name) setDeskName(b.desk_name);
          if (b.reg_type) setRegType(b.reg_type);
          setRegNumber(b.reg_number || "");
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

  const fetchAlerts = useCallback(async () => {
    try {
      const [aRes, pRes] = await Promise.all([
        fetch(`${ENGINE_URL}/alerts`),
        fetch(`${ENGINE_URL}/news/auto-pulse?force=false`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ watchlist: [] }),
        }),
      ]);
      if (aRes.ok) {
        const aData = await aRes.json();
        setAlerts(Array.isArray(aData.alerts) ? aData.alerts : []);
      }
      if (pRes.ok) {
        const pData = await pRes.json();
        setSourceCounts(pData.feed_telemetry?.sources || {});
      }
    } catch {}
  }, []);

  const fetchInstitutional = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/institutional/overview`);
      if (res.ok) setInstData(await res.json());
    } catch {}
  }, []);

  const fetchSmartMoney = useCallback(async () => {
    try {
      const res = await fetch(
        `${ENGINE_URL}/smart-money/overlap?cap=${encodeURIComponent(smCap)}&style=${encodeURIComponent(smStyle)}&volatility=${smVol}`
      );
      if (res.ok) setSmData(await res.json());
    } catch {}
  }, [smCap, smStyle, smVol]);

  useEffect(() => {
    if (deskOwnerId) fetchDeskData(deskOwnerId);
  }, [deskOwnerId, fetchDeskData]);

  useEffect(() => {
    if (activeTab === "ALERTS") fetchAlerts();
    if (activeTab === "INSTITUTIONAL" && !instData) fetchInstitutional();
    if (activeTab === "SMART_MONEY") fetchSmartMoney();
  }, [activeTab, fetchAlerts, fetchInstitutional, fetchSmartMoney, instData]);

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
      if (data.client) setClients((prev) => [data.client, ...prev]);
      setCName(""); setCEmail(""); setCAum("");
    } catch (err: any) {
      setStatusMsg(`Add Client Error: ${err.message}`);
    } finally {
      setAddingClient(false);
    }
  };

  const handleToggleClientStatus = async (c: DeskClient) => {
    const nextState = c.is_active === false ? true : false;
    try {
      const res = await fetch(
        `${ENGINE_URL}/desk/clients/${c.id}/status?desk_owner_id=${encodeURIComponent(deskOwnerId)}&is_active=${nextState}`,
        { method: "PATCH" }
      );
      if (res.ok) {
        setClients((prev) => prev.map((x) => (x.id === c.id ? { ...x, is_active: nextState } : x)));
      }
    } catch {}
  };

  const handleUnbindDevice = async (c: DeskClient) => {
    try {
      const res = await fetch(
        `${ENGINE_URL}/desk/clients/${c.id}/unbind-device?desk_owner_id=${encodeURIComponent(deskOwnerId)}`,
        { method: "POST" }
      );
      if (res.ok) {
        setStatusMsg(`Device unbound for ${c.full_name}. They must log in again.`);
      }
    } catch {}
  };

  const exportClientPdf = (c: DeskClient) => {
    const win = window.open("", "_blank", "width=840,height=920");
    if (!win) {
      alert("Please allow popups to export the PDF report.");
      return;
    }
    const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${deskName} - ${c.full_name} Portfolio X-Ray</title>
          <style>
            body { font-family: Arial, sans-serif; color: #0f172a; padding: 36px; }
            .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #5b21b6; padding-bottom: 14px; margin-bottom: 24px; }
            .kpi { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
            .box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; }
            .lbl { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: bold; }
            .val { font-size: 20px; color: #1e1b4b; font-weight: bold; margin-top: 4px; }
            .ftr { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 11px; color: #64748b; }
          </style>
        </head>
        <body>
          <div class="hdr">
            <div>
              <h2 style="margin:0;color:#4c1d95;">${deskName}</h2>
              <div style="font-size:12px;color:#475569;">${regType} ${regNumber ? "• " + regNumber : ""}</div>
            </div>
            <div style="text-align:right;font-size:12px;">
              <div><strong>Client Portfolio Report</strong></div>
              <div>Date: ${today}</div>
            </div>
          </div>
          <h3 style="margin-top:0;">Client: ${c.full_name} (${c.client_code || c.id.slice(0, 6)})</h3>
          <div class="kpi">
            <div class="box"><div class="lbl">Tracked Value</div><div class="val">₹${Number(c.aum_lakhs || 0).toFixed(1)} L</div></div>
            <div class="box"><div class="lbl">Risk Profile</div><div class="val">${c.risk_tag}</div></div>
            <div class="box"><div class="lbl">Status</div><div class="val">${c.is_active === false ? "Suspended" : "Active"}</div></div>
          </div>
          <div class="ftr">
            Powered by Cha-AI Technologies • Analytics & reporting tool only. Not investment advice or trade execution.
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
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

  const filteredAlerts = alerts.filter((a) => {
    const q = alertSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      String(a.symbol || "").toLowerCase().includes(q) ||
      String(a.company_name || "").toLowerCase().includes(q) ||
      String(a.catalyst_thesis || "").toLowerCase().includes(q);
    const matchSector =
      alertSector === "ALL" ||
      String(a.forensic_badge || a.company_name || "").toUpperCase().includes(alertSector);
    return matchSearch && matchSector;
  });

  const totalAum = clients.reduce((sum, c) => sum + Number(c.aum_lakhs || 0), 0);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "linear-gradient(180deg, #F5F3FF 0%, #FFFFFF 38%, #F8FAFC 100%)", fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif", color: "#0F172A" }}>
      {/* Header */}
      <header style={{ background: "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #5B21B6 100%)", color: "#FFFFFF", padding: "14px 24px" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img src="/icon-512.png" alt="Cha-AI Tech" style={{ width: 34, height: 34, borderRadius: 8, objectFit: "cover", border: "1px solid rgba(255,255,255,0.3)" }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>
                {deskName} <span style={{ fontSize: 10, background: "rgba(255,255,255,0.18)", padding: "2px 8px", borderRadius: 999, marginLeft: 6 }}>TIER 2 • {regType}</span>
              </div>
              <div style={{ fontSize: 10.5, color: "#DDD6FE" }}>Partner Admin Portal • Powered by Cha-AI Tech</div>
            </div>
          </div>

          <nav style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {(["CLIENTS", "ALERTS", "INSTITUTIONAL", "SMART_MONEY", "BRANDING"] as DeskTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                style={{
                  padding: "6px 12px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.22)",
                  background: activeTab === tab ? "#FFFFFF" : "rgba(255,255,255,0.08)",
                  color: activeTab === tab ? "#4C1D95" : "#EDE9FE",
                  fontSize: 11.5, fontWeight: 700, cursor: "pointer",
                }}
              >
                {tab.replace("_", " ")}
              </button>
            ))}
          </nav>

          <Link href="/" onClick={() => localStorage.removeItem("CHA_AI_SAVED_PROFILE")} style={{ background: "rgba(225,29,72,0.85)", color: "#FFFFFF", padding: "6px 14px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, textDecoration: "none" }}>
            Lock
          </Link>
        </div>
      </header>

      <main style={{ flex: 1, maxWidth: 1280, width: "100%", margin: "0 auto", padding: "22px 20px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16 }}>
        {statusMsg && (
          <div style={{ background: "#F5F3FF", border: "1px solid #C4B5FD", color: "#4C1D95", padding: "10px 14px", borderRadius: 12, fontSize: 12.5, fontWeight: 600, display: "flex", justifyContent: "space-between" }}>
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} style={{ background: "none", border: "none", fontWeight: 800, cursor: "pointer" }}>✕</button>
          </div>
        )}

        {/* KPI Ribbon */}
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
          {[
            ["Firm Clients", loading ? "..." : `${clients.length}`, "Strictly isolated roster"],
            ["Tracked Value", loading ? "..." : `₹${totalAum.toFixed(1)} L`, "Analytics only"],
            ["License", `${regType}${regNumber ? ` • ${regNumber}` : ""}`, "Tier 2 Workspace"],
            ["Alerts Queue", `${alerts.length}`, "Live multi-source wire"],
          ].map(([label, val, sub]) => (
            <div key={label} style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 16, boxShadow: "0 6px 20px rgba(30,27,75,0.04)" }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9", textTransform: "uppercase" }}>{label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#1E1B4B", marginTop: 4 }}>{val}</div>
              <div style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>{sub}</div>
            </div>
          ))}
        </section>

        {/* ==================== CLIENTS TAB ==================== */}
        {activeTab === "CLIENTS" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <form onSubmit={handleAddClient} style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
              <input required placeholder="Client Full Name" value={cName} onChange={(e) => setCName(e.target.value)} style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
              <input required type="email" placeholder="Client Email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
              <input type="number" step="0.1" placeholder="Value (₹ Lakhs)" value={cAum} onChange={(e) => setCAum(e.target.value)} style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
              <select value={cRisk} onChange={(e) => setCRisk(e.target.value as DeskClient["risk_tag"])} style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}>
                <option value="Conservative">Conservative</option>
                <option value="Moderate">Moderate</option>
                <option value="Growth">Growth</option>
              </select>
              <button type="submit" disabled={addingClient} style={{ padding: "9px 14px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #4C1D95, #7C3AED)", color: "#FFFFFF", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>
                {addingClient ? "Saving..." : "+ Add Client"}
              </button>
            </form>

            <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "left" }}>
                    <th style={{ padding: 12 }}>Code</th>
                    <th style={{ padding: 12 }}>Client</th>
                    <th style={{ padding: 12 }}>Email</th>
                    <th style={{ padding: 12 }}>Value</th>
                    <th style={{ padding: 12 }}>Status</th>
                    <th style={{ padding: 12, textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {clients.length === 0 ? (
                    <tr><td colSpan={6} style={{ padding: 20, textAlign: "center", color: "#64748B" }}>No clients onboarded for your firm yet.</td></tr>
                  ) : (
                    clients.map((c) => (
                      <tr key={c.id} style={{ borderTop: "1px solid #F1F5F9" }}>
                        <td style={{ padding: 12, fontWeight: 700, color: "#6D28D9" }}>{c.client_code || c.id.slice(0, 6)}</td>
                        <td style={{ padding: 12, fontWeight: 700 }}>{c.full_name}</td>
                        <td style={{ padding: 12, color: "#475569" }}>{c.email}</td>
                        <td style={{ padding: 12, fontWeight: 700 }}>₹{Number(c.aum_lakhs || 0).toFixed(1)} L</td>
                        <td style={{ padding: 12 }}>
                          <span style={{ background: c.is_active === false ? "#FEF2F2" : "#ECFDF5", color: c.is_active === false ? "#B91C1C" : "#047857", padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 700 }}>
                            {c.is_active === false ? "Suspended" : "Active"}
                          </span>
                        </td>
                        <td style={{ padding: 12, textAlign: "right", display: "flex", justifyContent: "flex-end", gap: 6, flexWrap: "wrap" }}>
                          <button type="button" onClick={() => exportClientPdf(c)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #A78BFA", background: "#F5F3FF", color: "#5B21B6", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Export PDF</button>
                          <button type="button" onClick={() => handleUnbindDevice(c)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #CBD5E1", background: "#FFFFFF", color: "#334155", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Unbind</button>
                          <button type="button" onClick={() => handleToggleClientStatus(c)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #FECDD3", background: c.is_active === false ? "#ECFDF5" : "#FFF1F2", color: c.is_active === false ? "#047857" : "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                            {c.is_active === false ? "Activate" : "Suspend"}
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

        {/* ==================== ALERTS TAB ==================== */}
        {activeTab === "ALERTS" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Source Telemetry Ribbon */}
            <div style={{ background: "#FFFFFF", border: "1px solid #DDD6FE", borderRadius: 14, padding: 14, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "#5B21B6", marginRight: 6 }}>LIVE NEWS SOURCES:</span>
              {Object.keys(sourceCounts).length === 0 ? (
                <span style={{ fontSize: 11.5, color: "#64748B" }}>Marketaux • NewsData • GNews • NSE/BSE Announcements</span>
              ) : (
                Object.entries(sourceCounts).map(([src, cnt]) => (
                  <span key={src} style={{ background: "#F5F3FF", border: "1px solid #C4B5FD", color: "#4C1D95", padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700 }}>
                    {src}: {cnt}
                  </span>
                ))
              )}
            </div>

            {/* Sector Filter & Search */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <input value={alertSearch} onChange={(e) => setAlertSearch(e.target.value)} placeholder="Search ticker, company, or news..." style={{ flex: 1, minWidth: 220, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
              <select value={alertSector} onChange={(e) => setAlertSector(e.target.value)} style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}>
                <option value="ALL">All Sectors</option>
                <option value="PHARMA">Pharma / Healthcare</option>
                <option value="IT">IT / Tech</option>
                <option value="AUTO">Auto</option>
                <option value="BANK">Banking / NBFC</option>
                <option value="CHEMICAL">Chemicals</option>
                <option value="ENERGY">Energy / Power</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {filteredAlerts.map((a, idx) => (
                <div key={a.id || idx} style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                    <strong style={{ color: "#5B21B6", fontSize: 14.5 }}>{a.symbol} • {a.verdict}</strong>
                    <span style={{ fontSize: 11, color: "#64748B", fontWeight: 600 }}>{a.forensic_badge}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: "#334155", marginTop: 6, whiteSpace: "pre-line" }}>{a.catalyst_thesis}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ==================== INSTITUTIONAL TAB ==================== */}
        {activeTab === "INSTITUTIONAL" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>INDIA VIX</div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{instData?.india_vix?.value ?? "--"}</div>
                <div style={{ fontSize: 11, color: "#64748B" }}>{instData?.india_vix?.regime ?? "NORMAL"}</div>
              </div>
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>FII NET CASH</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: (instData?.fii_dii?.fii_net_cr ?? 0) >= 0 ? "#059669" : "#E11D48", marginTop: 4 }}>₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr</div>
              </div>
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>DII NET CASH</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: (instData?.fii_dii?.dii_net_cr ?? 0) >= 0 ? "#059669" : "#E11D48", marginTop: 4 }}>₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr</div>
              </div>
            </div>
            <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: "#F5F3FF", color: "#4C1D95" }}>
                    <th style={{ padding: 10, textAlign: "left" }}>Sector</th>
                    {["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <th key={tf} style={{ padding: 10, textAlign: "right" }}>{tf}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {(instData?.sector_matrix || []).map((row: any) => (
                    <tr key={row.sector} style={{ borderTop: "1px solid #F1F5F9" }}>
                      <td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{row.sector}</td>
                      {["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => {
                        const val = Number(row[tf] ?? 0);
                        return <td key={tf} style={{ padding: 10, textAlign: "right", fontWeight: 700, color: val >= 0 ? "#059669" : "#E11D48" }}>{val >= 0 ? `+${val}%` : `${val}%`}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==================== SMART MONEY TAB (RESTRICTED VIEW) ==================== */}
        {activeTab === "SMART_MONEY" && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* 1) Overlap & Volatility Desk — ONLY All Caps, All Styles & Volatility */}
            <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 18, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#5B21B6", textTransform: "uppercase" }}>Mutual Fund / Smart Money Overlap &amp; Volatility Desk</div>
                <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>Tri-Style Confluence (Growth / Momentum / Value) + 14D ATR &amp; Drawdown</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <select value={smCap} onChange={(e) => setSmCap(e.target.value)} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 12.5 }}>
                  <option value="ALL">All Caps</option>
                  <option value="MIDCAP">Mid Cap</option>
                  <option value="SMALLCAP">Small Cap</option>
                </select>
                <select value={smStyle} onChange={(e) => setSmStyle(e.target.value)} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 12.5 }}>
                  <option value="ALL">All Styles</option>
                  <option value="GROWTH">Growth</option>
                  <option value="MOMENTUM">Momentum</option>
                  <option value="VALUE">Value</option>
                </select>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
                  <input type="checkbox" checked={smVol} onChange={(e) => setSmVol(e.target.checked)} />
                  Volatility
                </label>
              </div>
            </div>

            {/* 2) Hybrid Holdings Sync section is intentionally HIDDEN for Tier 2 */}

            {/* 3) MF Category Explorer — ONLY MF Style dropdown (no Load/Refresh button) */}
            <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#5B21B6", textTransform: "uppercase" }}>MF Category Explorer</div>
                <select value={mfCategory} onChange={(e) => setMfCategory(e.target.value)} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 12.5 }}>
                  <option value="Mid Cap MFs">Mid Cap MFs</option>
                  <option value="Small Cap MFs">Small Cap MFs</option>
                  <option value="Flexi Cap MFs">Flexi Cap MFs</option>
                </select>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
                {[
                  ["Unique Stocks", smData?.summary?.unique_stocks ?? 591, "#5B21B6"],
                  ["Mid-Cap MFs", smData?.summary?.midcap_count ?? 216, "#059669"],
                  ["Small-Cap MFs", smData?.summary?.smallcap_count ?? 477, "#C2410C"],
                  ["Both Mid & Small", smData?.summary?.overlap_count ?? 102, "#0F172A"],
                ].map(([lbl, num, clr]) => (
                  <div key={String(lbl)} style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: 14 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>{lbl}</div>
                    <div style={{ fontSize: 24, fontWeight: 800, color: String(clr), marginTop: 4 }}>{num}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ==================== BRANDING TAB ==================== */}
        {activeTab === "BRANDING" && (
          <form onSubmit={handleSaveBranding} style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 20, maxWidth: 640, display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#1E1B4B" }}>White-Label Desk &amp; License Setup</h2>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#475569" }}>
              Desk / Firm Name
              <input value={deskName} onChange={(e) => setDeskName(e.target.value)} style={{ width: "100%", marginTop: 4, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: "#475569" }}>
                Category
                <select value={regType} onChange={(e) => setRegType(e.target.value as typeof regType)} style={{ width: "100%", marginTop: 4, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}>
                  <option value="MFD">MFD</option>
                  <option value="RIA">RIA</option>
                  <option value="RA">RA</option>
                  <option value="PMS">PMS Desk</option>
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 700, color: "#475569" }}>
                ARN / SEBI Reg. No.
                <input value={regNumber} onChange={(e) => setRegNumber(e.target.value)} style={{ width: "100%", marginTop: 4, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
              </label>
            </div>
            <button type="submit" disabled={savingBrand} style={{ alignSelf: "flex-start", padding: "10px 18px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #4C1D95, #7C3AED)", color: "#FFFFFF", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}>
              {savingBrand ? "Saving..." : brandSaved ? "✓ Settings Saved" : "Save Desk Branding"}
            </button>
          </form>
        )}
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
