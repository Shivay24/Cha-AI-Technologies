"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import GlobalFooter from "@/components/GlobalFooter";

const ENGINE_URL = "https://cha-ai-technologies.onrender.com";

type DeskTab = "CLIENTS" | "ALERTS" | "INSTITUTIONAL" | "SMART_MONEY";
type ReportSubView =
  | "Reports P&L"
  | "Portfolio Valuation"
  | "Risk Profile"
  | "Portfolio Summary"
  | "Fund Summary"
  | "Transaction View";

const REPORT_VIEWS: ReportSubView[] = [
  "Reports P&L",
  "Portfolio Valuation",
  "Risk Profile",
  "Portfolio Summary",
  "Fund Summary",
  "Transaction View",
];

interface DeskClient {
  id: string;
  client_code?: string;
  full_name: string;
  email: string;
  aum_lakhs: number;
  risk_tag: "Conservative" | "Moderate" | "Growth";
  is_active?: boolean;
}

interface HoldingItem {
  id: string;
  symbol: string;
  quantity: number;
  avg_buy_price: number;
  stop_loss?: number;
  target_price?: number;
  cmp?: number;
}

interface FeatureFlags {
  clients: boolean;
  alerts: boolean;
  institutional: boolean;
  smart_money: boolean;
  pdf_export: boolean;
  check_mf: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
  clients: true,
  alerts: true,
  institutional: true,
  smart_money: true,
  pdf_export: true,
  check_mf: true,
};

export default function PartnerDeskPortalPage() {
  const [activeTab, setActiveTab] = useState<DeskTab>("CLIENTS");
  const [reportView, setReportView] = useState<ReportSubView>("Reports P&L");
  const [deskOwnerId, setDeskOwnerId] = useState<string>("");
  const [deskName, setDeskName] = useState("Partner Research Desk");
  const [regType, setRegType] = useState("MFD");
  const [regNumber, setRegNumber] = useState("");
  const [flags, setFlags] = useState<FeatureFlags>(DEFAULT_FLAGS);

  const [clients, setClients] = useState<DeskClient[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [clientSearch, setClientSearch] = useState<string>("");
  const [clientHoldings, setClientHoldings] = useState<HoldingItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Alerts
  const [alerts, setAlerts] = useState<any[]>([]);
  const [sourceCounts, setSourceCounts] = useState<Record<string, number>>({});
  const [alertSector, setAlertSector] = useState("ALL");
  const [alertSearch, setAlertSearch] = useState("");
  const [aiSummaryMap, setAiSummaryMap] = useState<Record<string, any>>({});

  // Institutional
  const [instData, setInstData] = useState<any>(null);

  // Smart Money
  const [smCap, setSmCap] = useState("ALL");
  const [smStyle, setSmStyle] = useState("ALL");
  const [smVol, setSmVol] = useState(true);
  const [mfCategory, setMfCategory] = useState("Mid Cap MFs");
  const [smData, setSmData] = useState<any>(null);
  const [smSearchSymbol, setSmSearchSymbol] = useState("");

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
          if (b.feature_flags) setFlags({ ...DEFAULT_FLAGS, ...b.feature_flags });
        }
      }
      if (cRes.ok) {
        const list = (await cRes.json()).clients || [];
        setClients(list);
        if (list.length > 0 && !selectedClientId) setSelectedClientId(list[0].id);
      }
    } catch (e: any) {
      setStatusMsg(`Sync error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [selectedClientId]);

  const fetchClientHoldings = useCallback(async (clientId: string) => {
    if (!clientId || !deskOwnerId) return;
    try {
      const res = await fetch(
        `${ENGINE_URL}/desk/clients/${clientId}/holdings?desk_owner_id=${encodeURIComponent(deskOwnerId)}`
      );
      if (res.ok) setClientHoldings((await res.json()).holdings || []);
    } catch {}
  }, [deskOwnerId]);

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
      if (aRes.ok) setAlerts((await aRes.json()).alerts || []);
      if (pRes.ok) setSourceCounts((await pRes.json()).feed_telemetry?.sources || {});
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
    if (selectedClientId) fetchClientHoldings(selectedClientId);
  }, [selectedClientId, fetchClientHoldings]);

  useEffect(() => {
    if (activeTab === "ALERTS") fetchAlerts();
    if (activeTab === "INSTITUTIONAL" && !instData) fetchInstitutional();
    if (activeTab === "SMART_MONEY") fetchSmartMoney();
  }, [activeTab, fetchAlerts, fetchInstitutional, fetchSmartMoney, instData]);

  const handleCheckMf = (symbol: string) => {
    setSmSearchSymbol(symbol.replace(".NS", "").trim().toUpperCase());
    setActiveTab("SMART_MONEY");
  };

  const handleDismissAlert = async (alertId?: string) => {
    if (!alertId) return;
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    try {
      await fetch(`${ENGINE_URL}/alerts/${alertId}`, { method: "DELETE" });
    } catch {}
  };

  const handleAiSummary = async (a: any) => {
    const key = a.id || a.symbol;
    try {
      const res = await fetch(`${ENGINE_URL}/alerts/${a.symbol}/ai-summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ catalyst_thesis: a.catalyst_thesis || "" }),
      });
      if (res.ok) {
        const d = await res.json();
        setAiSummaryMap((prev) => ({ ...prev, [key]: d.summary }));
      }
    } catch {}
  };

  const exportClientPdf = (c?: DeskClient) => {
    if (!c) return;
    const win = window.open("", "_blank", "width=840,height=920");
    if (!win) {
      alert("Please allow popups to export the PDF statement.");
      return;
    }
    const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head><title>${deskName} x Cha-AI Technologies - ${c.full_name}</title>
          <style>body{font-family:Arial,sans-serif;padding:34px;color:#0f172a;} .hdr{display:flex;justify-content:space-between;border-bottom:2px solid #5b21b6;padding-bottom:12px;margin-bottom:20px;} .ftr{margin-top:42px;border-top:1px solid #cbd5e1;padding-top:12px;font-size:10.5px;color:#64748b;}</style>
        </head>
        <body>
          <div class="hdr">
            <div><h2 style="margin:0;color:#4c1d95;">${deskName}</h2><div style="font-size:12px;">${regType}${regNumber ? " • " + regNumber : ""}</div></div>
            <div style="text-align:right;font-size:12px;"><strong>Statement PDF</strong><div>${today}</div><div style="color:#6d28d9;font-weight:bold;">Powered by Cha-AI Technologies</div></div>
          </div>
          <h3>Client: ${c.full_name} (${c.email})</h3>
          <p>Tracked Value: <strong>₹${Number(c.aum_lakhs || 0).toFixed(1)} L</strong> • Profile: <strong>${c.risk_tag}</strong></p>
          <div class="ftr"><strong>${deskName}</strong> | Technology Partner: <strong>Cha-AI Technologies</strong><br/>Disclaimer: Informational analytics only. Not investment advice or trade execution.</div>
          <script>window.onload=function(){window.print();};</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const filteredClients = clients.filter((c) => {
    const q = clientSearch.trim().toLowerCase();
    return !q || c.full_name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });
  const selectedClient = clients.find((c) => c.id === selectedClientId) || filteredClients[0];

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

  const smRows = (smData?.rows || smData?.overlap || smData?.stocks || []).filter((r: any) => {
    const q = smSearchSymbol.trim().toLowerCase();
    return (
      !q ||
      String(r.symbol || r.stock || "").toLowerCase().includes(q) ||
      String(r.fund_name || r.schemes || "").toLowerCase().includes(q)
    );
  });

  const visibleTabs: DeskTab[] = (
    [
      flags.clients && "CLIENTS",
      flags.alerts && "ALERTS",
      flags.institutional && "INSTITUTIONAL",
      flags.smart_money && "SMART_MONEY",
    ].filter(Boolean) as DeskTab[]
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "linear-gradient(180deg, #F5F3FF 0%, #FFFFFF 38%, #F8FAFC 100%)", fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif", color: "#0F172A" }}>
      {/* Header (No Branding Tab — Auto-Loaded) */}
      <header style={{ background: "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #5B21B6 100%)", color: "#FFFFFF", padding: "14px 24px" }}>
        <div style={{ maxWidth: 1320, margin: "0 auto", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img src="/icon-512.png" alt="Cha-AI Technologies" style={{ width: 34, height: 34, borderRadius: 8, objectFit: "cover", border: "1px solid rgba(255,255,255,0.3)" }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>
                {deskName} <span style={{ fontSize: 10, background: "rgba(255,255,255,0.18)", padding: "2px 8px", borderRadius: 999, marginLeft: 6 }}>TIER 2 • {regType}{regNumber ? ` • ${regNumber}` : ""}</span>
              </div>
              <div style={{ fontSize: 10.5, color: "#DDD6FE" }}>Partner Admin Portal • Powered by Cha-AI Technologies</div>
            </div>
          </div>

          <nav style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {visibleTabs.map((tab) => (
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

      <main style={{ flex: 1, maxWidth: 1320, width: "100%", margin: "0 auto", padding: "20px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16 }}>
        {statusMsg && (
          <div style={{ background: "#F5F3FF", border: "1px solid #C4B5FD", color: "#4C1D95", padding: "10px 14px", borderRadius: 12, fontSize: 12.5, fontWeight: 600 }}>
            {statusMsg}
          </div>
        )}

        {/* ==================== CLIENTS TAB (SUPER ADMIN LAYOUT) ==================== */}
        {activeTab === "CLIENTS" && flags.clients && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
              <input
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Type client name, PAN, phone number or email..."
                style={{ flex: 1, minWidth: 240, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}
              />
              {flags.pdf_export && (
                <button
                  type="button"
                  onClick={() => exportClientPdf(selectedClient)}
                  style={{ padding: "9px 16px", borderRadius: 10, border: "1px solid #C4B5FD", background: "#F5F3FF", color: "#4C1D95", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}
                >
                  Statement PDF
                </button>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 16, alignItems: "start" }}>
              {/* Left Sidebar: Client Reports + Select Client */}
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 12 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: "#6D28D9", marginBottom: 8, textTransform: "uppercase" }}>Client Reports</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {REPORT_VIEWS.map((rv) => (
                      <button
                        key={rv}
                        type="button"
                        onClick={() => setReportView(rv)}
                        style={{
                          textAlign: "left", padding: "8px 10px", borderRadius: 8, border: "none",
                          background: reportView === rv ? "linear-gradient(135deg, #4C1D95, #7C3AED)" : "transparent",
                          color: reportView === rv ? "#FFFFFF" : "#334155",
                          fontSize: 12, fontWeight: 700, cursor: "pointer",
                        }}
                      >
                        {rv}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 12 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: "#6D28D9", marginBottom: 8, textTransform: "uppercase" }}>
                    Select Client ({filteredClients.length})
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {filteredClients.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedClientId(c.id)}
                        style={{
                          textAlign: "left", padding: "8px 10px", borderRadius: 8,
                          border: `1px solid ${selectedClientId === c.id ? "#7C3AED" : "#E2E8F0"}`,
                          background: selectedClientId === c.id ? "#F5F3FF" : "#FFFFFF",
                          fontSize: 12, fontWeight: 700, color: "#0F172A", cursor: "pointer",
                        }}
                      >
                        {c.full_name}
                        <div style={{ fontSize: 10.5, fontWeight: 500, color: "#64748B" }}>{c.email}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Content: Overview + Stock-wise P&L */}
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, overflowX: "auto" }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: "#4C1D95", marginBottom: 10, textTransform: "uppercase" }}>
                    {reportView} — Firm Clients Overview
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ color: "#64748B", borderBottom: "1px solid #E2E8F0", textAlign: "left" }}>
                        <th style={{ padding: 8 }}>Client / Account</th>
                        <th style={{ padding: 8, textAlign: "right" }}>Tracked Value</th>
                        <th style={{ padding: 8, textAlign: "right" }}>Profile</th>
                        <th style={{ padding: 8, textAlign: "right" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredClients.map((c) => (
                        <tr key={c.id} onClick={() => setSelectedClientId(c.id)} style={{ borderBottom: "1px solid #F1F5F9", cursor: "pointer", background: c.id === selectedClientId ? "#F5F3FF" : "transparent" }}>
                          <td style={{ padding: 8 }}>
                            <strong style={{ color: "#4C1D95" }}>{c.full_name}</strong>
                            <div style={{ fontSize: 11, color: "#64748B" }}>{c.email}</div>
                          </td>
                          <td style={{ padding: 8, textAlign: "right", fontWeight: 700 }}>₹{Number(c.aum_lakhs || 0).toFixed(1)} L</td>
                          <td style={{ padding: 8, textAlign: "right" }}>{c.risk_tag}</td>
                          <td style={{ padding: 8, textAlign: "right", fontWeight: 700, color: c.is_active === false ? "#BE123C" : "#059669" }}>
                            {c.is_active === false ? "Suspended" : "Active"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {selectedClient && (
                  <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, overflowX: "auto" }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: "#4C1D95", marginBottom: 10, textTransform: "uppercase" }}>
                      Stock-Wise P&amp;L, Shares &amp; Rate — {selectedClient.full_name}
                    </div>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                      <thead>
                        <tr style={{ color: "#64748B", borderBottom: "1px solid #E2E8F0", textAlign: "right" }}>
                          <th style={{ padding: 8, textAlign: "left" }}>Symbol</th>
                          <th style={{ padding: 8 }}>Shares (Qty)</th>
                          <th style={{ padding: 8 }}>Avg Rate</th>
                          <th style={{ padding: 8 }}>Invested</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clientHoldings.length === 0 ? (
                          <tr><td colSpan={4} style={{ padding: 16, textAlign: "center", color: "#64748B" }}>No holdings logged for this client.</td></tr>
                        ) : (
                          clientHoldings.map((h) => (
                            <tr key={h.id} style={{ borderBottom: "1px solid #F1F5F9", textAlign: "right" }}>
                              <td style={{ padding: 8, textAlign: "left", fontWeight: 700, color: "#4C1D95" }}>{h.symbol}</td>
                              <td style={{ padding: 8 }}>{h.quantity}</td>
                              <td style={{ padding: 8 }}>₹{Number(h.avg_buy_price).toFixed(2)}</td>
                              <td style={{ padding: 8, fontWeight: 700 }}>₹{(h.quantity * h.avg_buy_price).toLocaleString("en-IN")}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ==================== ALERTS TAB (WITH CHECK MF PER LINE) ==================== */}
        {activeTab === "ALERTS" && flags.alerts && (
          <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ background: "#FFFFFF", border: "1px solid #DDD6FE", borderRadius: 14, padding: 12, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "#5B21B6" }}>NEWS SOURCES:</span>
              {Object.keys(sourceCounts).length === 0 ? (
                <span style={{ fontSize: 11.5, color: "#64748B" }}>Marketaux • NewsData • GNews • NSE/BSE Announcements</span>
              ) : (
                Object.entries(sourceCounts).map(([src, cnt]) => (
                  <span key={src} style={{ background: "#F5F3FF", border: "1px solid #C4B5FD", color: "#4C1D95", padding: "2px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700 }}>
                    {src}: {cnt}
                  </span>
                ))
              )}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <input value={alertSearch} onChange={(e) => setAlertSearch(e.target.value)} placeholder="Search ticker, company, or news..." style={{ flex: 1, minWidth: 220, padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
              <select value={alertSector} onChange={(e) => setAlertSector(e.target.value)} style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }}>
                <option value="ALL">All Sectors</option>
                <option value="PHARMA">Pharma</option>
                <option value="IT">IT / Tech</option>
                <option value="AUTO">Auto</option>
                <option value="BANK">Banking / NBFC</option>
                <option value="CHEMICAL">Chemicals</option>
              </select>
            </div>

            {filteredAlerts.map((a, idx) => {
              const key = a.id || a.symbol || String(idx);
              const summary = aiSummaryMap[key];
              return (
                <div key={key} style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <strong style={{ color: "#5B21B6", fontSize: 14.5 }}>{a.symbol} • {a.verdict}</strong>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {flags.check_mf && (
                        <button type="button" onClick={() => handleCheckMf(a.symbol)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #7C3AED", background: "#EDE9FE", color: "#4C1D95", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                          Check MF
                        </button>
                      )}
                      <button type="button" onClick={() => handleAiSummary(a)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #A78BFA", background: "#F5F3FF", color: "#5B21B6", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>AI Summary</button>
                      <button type="button" onClick={() => handleDismissAlert(a.id)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #FECDD3", background: "#FFF1F2", color: "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Dismiss</button>
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, color: "#334155", whiteSpace: "pre-line" }}>{a.catalyst_thesis}</div>
                  {summary && (
                    <div style={{ background: "#ECFDF5", border: "1px solid #6EE7B7", borderRadius: 10, padding: 10, fontSize: 12, color: "#065F46" }}>
                      <strong>AI Verdict ({summary.impact_tag}):</strong> {summary.one_line_verdict}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* ==================== INSTITUTIONAL TAB ==================== */}
        {activeTab === "INSTITUTIONAL" && flags.institutional && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>INDIA VIX</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{instData?.india_vix?.value ?? "--"}</div>
              </div>
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>FII NET CASH</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: (instData?.fii_dii?.fii_net_cr ?? 0) >= 0 ? "#059669" : "#E11D48" }}>₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr</div>
              </div>
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>DII NET CASH</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: (instData?.fii_dii?.dii_net_cr ?? 0) >= 0 ? "#059669" : "#E11D48" }}>₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr</div>
              </div>
            </div>
          </section>
        )}

        {/* ==================== SMART MONEY TAB (COUNTS + DIRECT FUNDS TABLE) ==================== */}
        {activeTab === "SMART_MONEY" && flags.smart_money && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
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

            <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#5B21B6", textTransform: "uppercase" }}>MF Category Explorer</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input
                    value={smSearchSymbol}
                    onChange={(e) => setSmSearchSymbol(e.target.value)}
                    placeholder="Filter stock or fund name..."
                    style={{ padding: "7px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 12.5 }}
                  />
                  <select value={mfCategory} onChange={(e) => setMfCategory(e.target.value)} style={{ padding: "8px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 12.5 }}>
                    <option value="Mid Cap MFs">Mid Cap MFs</option>
                    <option value="Small Cap MFs">Small Cap MFs</option>
                    <option value="Flexi Cap MFs">Flexi Cap MFs</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 16 }}>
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

              {/* Direct Funds / Overlapping Stocks Table */}
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                  <thead>
                    <tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "left" }}>
                      <th style={{ padding: 10 }}>Stock / Ticker</th>
                      <th style={{ padding: 10 }}>Mutual Funds Holding</th>
                      <th style={{ padding: 10 }}>Category / Style</th>
                      <th style={{ padding: 10, textAlign: "right" }}>MF Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {smRows.length === 0 ? (
                      <tr><td colSpan={4} style={{ padding: 16, textAlign: "center", color: "#64748B" }}>No matching funds found for current filter.</td></tr>
                    ) : (
                      smRows.slice(0, 50).map((row: any, i: number) => (
                        <tr key={row.symbol || i} style={{ borderTop: "1px solid #F1F5F9" }}>
                          <td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{row.symbol || row.stock}</td>
                          <td style={{ padding: 10, color: "#334155" }}>{Array.isArray(row.funds) ? row.funds.join(", ") : row.fund_name || row.schemes || "—"}</td>
                          <td style={{ padding: 10 }}>{row.cap || row.category || mfCategory} • {row.style || smStyle}</td>
                          <td style={{ padding: 10, textAlign: "right", fontWeight: 700 }}>{row.fund_count ?? row.count ?? 1}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>

      <GlobalFooter theme="light" />
    </div>
  );
}
