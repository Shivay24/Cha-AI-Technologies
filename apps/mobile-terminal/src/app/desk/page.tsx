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

  // Client Share Buy / Add Form
  const [buySym, setBuySym] = useState("");
  const [buyQty, setBuyQty] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [buySl, setBuySl] = useState("");
  const [buyTgt, setBuyTgt] = useState("");
  const [showBuyForm, setShowBuyForm] = useState(false);

  // Client Share Trim / Partial Sell / Edit Modal
  const [editPos, setEditPos] = useState<HoldingItem | null>(null);
  const [trimQty, setTrimQty] = useState("");
  const [trimPrice, setTrimPrice] = useState("");
  const [editSl, setEditSl] = useState("");
  const [editTgt, setEditTgt] = useState("");

  // Alerts
  const [alerts, setAlerts] = useState<any[]>([]);
  const [sourceCounts, setSourceCounts] = useState<Record<string, number>>({});
  const [alertSector, setAlertSector] = useState("ALL");
  const [alertSearch, setAlertSearch] = useState("");
  const [aiSummaryMap, setAiSummaryMap] = useState<Record<string, any>>({});

  // Full News & MF Check Modal
  const [infoModal, setInfoModal] = useState<{
    type: "NEWS" | "MF_CHECK";
    symbol: string;
    loading: boolean;
    data: any;
  } | null>(null);

  // Institutional
  const [instData, setInstData] = useState<any>(null);

  // Smart Money
  const [smCap, setSmCap] = useState("ALL");
  const [smStyle, setSmStyle] = useState("ALL");
  const [smVol, setSmVol] = useState(true);
  const [mfCategory, setMfCategory] = useState("MIDCAP");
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

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3500);
  };

  const fetchDeskData = useCallback(
    async (ownerId: string) => {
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
        notify(`Sync error: ${e.message}`);
      } finally {
        setLoading(false);
      }
    },
    [selectedClientId]
  );

  const fetchClientHoldings = useCallback(
    async (clientId: string) => {
      if (!clientId || !deskOwnerId) return;
      try {
        const res = await fetch(
          `${ENGINE_URL}/desk/clients/${clientId}/holdings?desk_owner_id=${encodeURIComponent(deskOwnerId)}`
        );
        if (res.ok) setClientHoldings((await res.json()).holdings || []);
      } catch {}
    },
    [deskOwnerId]
  );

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
      const qs = new URLSearchParams({
        category: smCap,
        style: smStyle,
        with_volatility: smVol ? "true" : "false",
      });
      const res = await fetch(`${ENGINE_URL}/smart-money/overlap?${qs.toString()}`);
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

  // Client Share Actions: Buy / Add, Trim / Partial Sell, Update SL/Target, Full Exit
  const handleAddClientStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientId || !buySym.trim() || !buyQty || !buyPrice) return;
    try {
      const res = await fetch(
        `${ENGINE_URL}/desk/clients/${selectedClientId}/holdings?desk_owner_id=${encodeURIComponent(deskOwnerId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            symbol: buySym.trim().toUpperCase(),
            quantity: Number(buyQty),
            avg_buy_price: Number(buyPrice),
            stop_loss: Number(buySl) || 0,
            target_price: Number(buyTgt) || 0,
          }),
        }
      );
      if (res.ok) {
        notify(`Added ${buyQty} shares of ${buySym.toUpperCase()}.`);
        setBuySym(""); setBuyQty(""); setBuyPrice(""); setBuySl(""); setBuyTgt("");
        setShowBuyForm(false);
        fetchClientHoldings(selectedClientId);
      } else {
        notify("Failed to add stock.");
      }
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  const handlePartialSell = async () => {
    if (!editPos || !trimQty || !trimPrice) return;
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/partial-sell/${editPos.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sell_qty: Number(trimQty),
          sell_price: Number(trimPrice),
          note: `${deskName} Partial Sell`,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      notify(`Sold ${trimQty} shares of ${editPos.symbol}`);
      setEditPos(null);
      fetchClientHoldings(selectedClientId);
    } catch (e: any) {
      notify(`Sell Error: ${e.message}`);
    }
  };

  const handleUpdateLevels = async () => {
    if (!editPos) return;
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/update/${editPos.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stop_loss: editSl !== "" ? Number(editSl) : undefined,
          target_price: editTgt !== "" ? Number(editTgt) : undefined,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      notify(`Updated SL/Target for ${editPos.symbol}`);
      setEditPos(null);
      fetchClientHoldings(selectedClientId);
    } catch (e: any) {
      notify(`Update Error: ${e.message}`);
    }
  };

  const handleFullExit = async (pos: HoldingItem) => {
    const exitP = prompt(
      `Exit price for FULL EXIT of ${pos.symbol} (${pos.quantity} qty):`,
      String(pos.cmp || pos.avg_buy_price)
    );
    if (!exitP) return;
    try {
      const res = await fetch(
        `${ENGINE_URL}/portfolio/close/${pos.id}?exit_price=${Number(exitP)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error(await res.text());
      notify(`Exited full position: ${pos.symbol}`);
      fetchClientHoldings(selectedClientId);
    } catch (e: any) {
      notify(`Exit Error: ${e.message}`);
    }
  };

  // Alert Actions: Check MF Modal, Full News Modal, AI Summary, Dismiss
  const openAlertMfCheck = async (symbol: string) => {
    const clean = symbol.replace(".NS", "").trim().toUpperCase();
    setInfoModal({ type: "MF_CHECK", symbol: clean, loading: true, data: null });
    try {
      const res = await fetch(`${ENGINE_URL}/smart-money/check/${clean}`);
      const data = await res.json();
      setInfoModal({ type: "MF_CHECK", symbol: clean, loading: false, data });
    } catch {
      setInfoModal({ type: "MF_CHECK", symbol: clean, loading: false, data: { fund_count: 0, funds: [] } });
    }
  };

  const openAlertFullNews = async (symbol: string) => {
    const clean = symbol.replace(".NS", "").trim().toUpperCase();
    setInfoModal({ type: "NEWS", symbol: clean, loading: true, data: null });
    try {
      const res = await fetch(`${ENGINE_URL}/alerts/${clean}/full-news`);
      const data = await res.json();
      setInfoModal({ type: "NEWS", symbol: clean, loading: false, data: data.articles || [] });
    } catch {
      setInfoModal({ type: "NEWS", symbol: clean, loading: false, data: [] });
    }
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

  const smRows = (smData?.overlap || []).filter((r: any) => {
    const q = smSearchSymbol.trim().toLowerCase();
    if (!q) return true;
    const symMatch = String(r.symbol || "").toLowerCase().includes(q);
    const fundMatch = (r.funds || []).some((f: any) =>
      String(f?.fund_name || "").toLowerCase().includes(q)
    );
    return symMatch || fundMatch;
  });

  const volTagColor = (tag?: string) => {
    if (tag === "CALM_COMPOUNDER") return "#059669";
    if (tag === "MODERATE_SWING") return "#B45309";
    if (tag === "HIGH_BETA_WILD") return "#E11D48";
    return "#64748B";
  };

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
      {/* Header */}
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

        {/* ==================== CLIENTS TAB ==================== */}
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
              {/* Left Sidebar */}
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

              {/* Right Content */}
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
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: "#4C1D95", textTransform: "uppercase" }}>
                        Stock-Wise P&amp;L, Shares &amp; Rate — {selectedClient.full_name}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowBuyForm((v) => !v)}
                        style={{ padding: "6px 12px", borderRadius: 8, border: "none", background: "linear-gradient(135deg, #4C1D95, #7C3AED)", color: "#FFFFFF", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}
                      >
                        {showBuyForm ? "Cancel" : "+ Buy / Add Share"}
                      </button>
                    </div>

                    {showBuyForm && (
                      <form onSubmit={handleAddClientStock} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8, marginBottom: 14, background: "#F5F3FF", padding: 12, borderRadius: 10, border: "1px solid #C4B5FD" }}>
                        <input required placeholder="Symbol (e.g. TCS)" value={buySym} onChange={(e) => setBuySym(e.target.value.toUpperCase())} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1", fontSize: 12 }} />
                        <input required type="number" placeholder="Qty" value={buyQty} onChange={(e) => setBuyQty(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1", fontSize: 12 }} />
                        <input required type="number" step="0.01" placeholder="Buy Price ₹" value={buyPrice} onChange={(e) => setBuyPrice(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1", fontSize: 12 }} />
                        <input type="number" step="0.01" placeholder="SL ₹" value={buySl} onChange={(e) => setBuySl(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1", fontSize: 12 }} />
                        <input type="number" step="0.01" placeholder="Target ₹" value={buyTgt} onChange={(e) => setBuyTgt(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1", fontSize: 12 }} />
                        <button type="submit" style={{ padding: 7, borderRadius: 8, border: "none", background: "#059669", color: "#FFFFFF", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                          Save Buy
                        </button>
                      </form>
                    )}

                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                      <thead>
                        <tr style={{ color: "#64748B", borderBottom: "1px solid #E2E8F0", textAlign: "right" }}>
                          <th style={{ padding: 8, textAlign: "left" }}>Symbol</th>
                          <th style={{ padding: 8 }}>Shares (Qty)</th>
                          <th style={{ padding: 8 }}>Avg Rate</th>
                          <th style={{ padding: 8 }}>Invested</th>
                          <th style={{ padding: 8 }}>SL / Target</th>
                          <th style={{ padding: 8 }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clientHoldings.length === 0 ? (
                          <tr><td colSpan={6} style={{ padding: 16, textAlign: "center", color: "#64748B" }}>No holdings logged for this client. Click &quot;+ Buy / Add Share&quot; above.</td></tr>
                        ) : (
                          clientHoldings.map((h) => (
                            <tr key={h.id} style={{ borderBottom: "1px solid #F1F5F9", textAlign: "right" }}>
                              <td style={{ padding: 8, textAlign: "left", fontWeight: 700, color: "#4C1D95" }}>{h.symbol}</td>
                              <td style={{ padding: 8 }}>{h.quantity}</td>
                              <td style={{ padding: 8 }}>₹{Number(h.avg_buy_price).toFixed(2)}</td>
                              <td style={{ padding: 8, fontWeight: 700 }}>₹{(h.quantity * h.avg_buy_price).toLocaleString("en-IN")}</td>
                              <td style={{ padding: 8, fontSize: 11.5, color: "#64748B" }}>₹{h.stop_loss || 0} / ₹{h.target_price || 0}</td>
                              <td style={{ padding: 8, whiteSpace: "nowrap" }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditPos(h);
                                    setTrimQty("");
                                    setTrimPrice(String(h.cmp || h.avg_buy_price || ""));
                                    setEditSl(String(h.stop_loss || ""));
                                    setEditTgt(String(h.target_price || ""));
                                  }}
                                  style={{ padding: "4px 9px", borderRadius: 6, border: "1px solid #FCD34D", background: "#FFFBEB", color: "#B45309", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                                >
                                  Trim / Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleFullExit(h)}
                                  style={{ padding: "4px 9px", borderRadius: 6, border: "1px solid #FECDD3", background: "#FFF1F2", color: "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer", marginLeft: 5 }}
                                >
                                  Exit
                                </button>
                              </td>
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

        {/* ==================== ALERTS TAB ==================== */}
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
                        <button type="button" onClick={() => openAlertMfCheck(a.symbol)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #7C3AED", background: "#EDE9FE", color: "#4C1D95", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                          Check MF
                        </button>
                      )}
                      <button type="button" onClick={() => handleAiSummary(a)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #A78BFA", background: "#F5F3FF", color: "#5B21B6", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                        AI Summary
                      </button>
                      <button type="button" onClick={() => openAlertFullNews(a.symbol)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #CBD5E1", background: "#FFFFFF", color: "#334155", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                        Full News
                      </button>
                      <button type="button" onClick={() => handleDismissAlert(a.id)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #FECDD3", background: "#FFF1F2", color: "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                        Dismiss
                      </button>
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

        {/* ==================== INSTITUTIONAL TAB (WITH SECTOR ROTATION) ==================== */}
        {activeTab === "INSTITUTIONAL" && flags.institutional && (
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

            <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, overflowX: "auto" }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: "#4C1D95", marginBottom: 10, textTransform: "uppercase" }}>
                NSE Sector Rotation Matrix (% Returns)
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: "#F5F3FF", color: "#4C1D95" }}>
                    <th style={{ padding: 10, textAlign: "left" }}>Sector</th>
                    {["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => (
                      <th key={tf} style={{ padding: 10, textAlign: "right" }}>{tf}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(instData?.sector_matrix || []).map((row: any) => (
                    <tr key={row.sector} style={{ borderTop: "1px solid #F1F5F9" }}>
                      <td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{row.sector}</td>
                      {["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => {
                        const val = Number(row[tf] ?? 0);
                        return (
                          <td key={tf} style={{ padding: 10, textAlign: "right", fontWeight: 700, color: val >= 0 ? "#059669" : "#E11D48" }}>
                            {val >= 0 ? `+${val}%` : `${val}%`}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==================== SMART MONEY TAB (EXACT SUPER ADMIN VIEW) ==================== */}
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
                <input
                  value={smSearchSymbol}
                  onChange={(e) => setSmSearchSymbol(e.target.value)}
                  placeholder="Search stock or fund..."
                  style={{ flex: "1 1 220px", maxWidth: 320, padding: "8px 12px", borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 12.5 }}
                />
                <span style={{ fontSize: 12, fontWeight: 700, color: "#64748B" }}>
                  {smRows.length} / {(smData?.overlap || []).length}
                </span>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                  <thead>
                    <tr style={{ background: "#F5F3FF", color: "#4C1D95" }}>
                      <th style={{ padding: 10, textAlign: "left" }}>Symbol</th>
                      <th style={{ padding: 10, textAlign: "right" }}>Funds</th>
                      <th style={{ padding: 10, textAlign: "right" }}>G / M / V</th>
                      <th style={{ padding: 10, textAlign: "right" }}>Avg Wt %</th>
                      <th style={{ padding: 10, textAlign: "left" }}>Conviction</th>
                      <th style={{ padding: 10, textAlign: "right" }}>ATR %</th>
                      <th style={{ padding: 10, textAlign: "left" }}>Vol Tag</th>
                      <th style={{ padding: 10, textAlign: "center" }}>Check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {smRows.length === 0 ? (
                      <tr><td colSpan={8} style={{ padding: 18, textAlign: "center", color: "#64748B" }}>No matching stocks found.</td></tr>
                    ) : (
                      smRows.map((row: any) => {
                        const v = row.volatility || {};
                        return (
                          <tr key={row.symbol} style={{ borderTop: "1px solid #F1F5F9" }}>
                            <td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{row.symbol}</td>
                            <td style={{ padding: 10, textAlign: "right", fontWeight: 700 }}>{row.fund_count}</td>
                            <td style={{ padding: 10, textAlign: "right" }}>
                              <span style={{ color: "#059669", fontWeight: 700 }}>{row.growth_count}</span>
                              {" / "}
                              <span style={{ color: "#5B21B6", fontWeight: 700 }}>{row.momentum_count}</span>
                              {" / "}
                              <span style={{ color: "#B45309", fontWeight: 700 }}>{row.value_count}</span>
                            </td>
                            <td style={{ padding: 10, textAlign: "right" }}>{row.avg_weight_pct}%</td>
                            <td style={{ padding: 10, fontWeight: 700, fontSize: 11 }}>{row.conviction_badge}</td>
                            <td style={{ padding: 10, textAlign: "right" }}>{v.atr_pct_14d != null ? `${v.atr_pct_14d}%` : "—"}</td>
                            <td style={{ padding: 10, fontWeight: 700, fontSize: 11, color: volTagColor(v.vol_tag) }}>{v.vol_tag || "—"}</td>
                            <td style={{ padding: 10, textAlign: "center" }}>
                              <button
                                type="button"
                                onClick={() => openAlertMfCheck(row.symbol)}
                                style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid #CBD5E1", background: "#FFFFFF", color: "#0F172A", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                              >
                                Details
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* MODAL 1: Trim / Partial Sell / Edit SL & Target */}
      {editPos && (
        <div onClick={() => setEditPos(null)} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(15,23,42,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 460, background: "#FFFFFF", borderRadius: 16, padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <strong style={{ fontSize: 15, color: "#1E1B4B" }}>Manage {editPos.symbol} ({editPos.quantity} qty)</strong>
              <button onClick={() => setEditPos(null)} style={{ border: "none", background: "none", fontSize: 16, cursor: "pointer" }}>✕</button>
            </div>
            <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: 12, marginBottom: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: "#B45309", marginBottom: 8, textTransform: "uppercase" }}>Partial Sell / Trim</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                <input type="number" placeholder="Qty to sell" value={trimQty} onChange={(e) => setTrimQty(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                <input type="number" step="0.01" placeholder="Sell price ₹" value={trimPrice} onChange={(e) => setTrimPrice(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
              </div>
              <button onClick={handlePartialSell} style={{ width: "100%", padding: 9, borderRadius: 8, border: "1px solid #FCD34D", background: "#FFFBEB", color: "#B45309", fontWeight: 700, cursor: "pointer" }}>
                Execute Trim / Partial Sell
              </button>
            </div>
            <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: "#5B21B6", marginBottom: 8, textTransform: "uppercase" }}>Update SL / Target</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                <input type="number" step="0.01" placeholder="Stop Loss ₹" value={editSl} onChange={(e) => setEditSl(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                <input type="number" step="0.01" placeholder="Target ₹" value={editTgt} onChange={(e) => setEditTgt(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
              </div>
              <button onClick={handleUpdateLevels} style={{ width: "100%", padding: 9, borderRadius: 8, border: "none", background: "linear-gradient(135deg, #4C1D95, #7C3AED)", color: "#FFFFFF", fontWeight: 700, cursor: "pointer" }}>
                Save SL / Target
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Smart Money MF Overlap Details & Full News */}
      {infoModal && (
        <div onClick={() => setInfoModal(null)} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(15,23,42,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 560, maxHeight: "82vh", overflowY: "auto", background: "#FFFFFF", borderRadius: 16, padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E2E8F0", paddingBottom: 10, marginBottom: 12 }}>
              <strong style={{ fontSize: 15, color: "#1E1B4B" }}>
                {infoModal.symbol} — {infoModal.type === "MF_CHECK" ? "Smart Money MF Overlap" : "Full News Feed"}
              </strong>
              <button onClick={() => setInfoModal(null)} style={{ border: "none", background: "none", fontSize: 16, cursor: "pointer" }}>✕</button>
            </div>
            {infoModal.loading ? (
              <div style={{ textAlign: "center", padding: "24px 0", color: "#64748B" }}>Loading...</div>
            ) : infoModal.type === "MF_CHECK" ? (
              <div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 14 }}>
                  {[
                    ["Funds", infoModal.data?.fund_count ?? 0, "#0F172A"],
                    ["Growth", infoModal.data?.growth_count ?? 0, "#059669"],
                    ["Momentum", infoModal.data?.momentum_count ?? 0, "#5B21B6"],
                    ["Value", infoModal.data?.value_count ?? 0, "#B45309"],
                  ].map(([lbl, num, clr]) => (
                    <div key={String(lbl)} style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 10 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: "#6D28D9", textTransform: "uppercase" }}>{lbl}</div>
                      <div style={{ fontSize: 20, fontWeight: 800, color: String(clr) }}>{num}</div>
                    </div>
                  ))}
                </div>
                {(infoModal.data?.funds || []).length > 0 && (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "left" }}>
                        <th style={{ padding: 8 }}>Fund Name</th>
                        <th style={{ padding: 8 }}>Style</th>
                        <th style={{ padding: 8, textAlign: "right" }}>Wt %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {infoModal.data.funds.map((f: any, i: number) => (
                        <tr key={i} style={{ borderTop: "1px solid #F1F5F9" }}>
                          <td style={{ padding: 8, fontWeight: 700 }}>{f.fund_name}</td>
                          <td style={{ padding: 8 }}>{f.style}</td>
                          <td style={{ padding: 8, textAlign: "right" }}>{f.weight_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(infoModal.data || []).map((art: any, idx: number) => (
                  <a key={idx} href={art.link} target="_blank" rel="noreferrer" style={{ textDecoration: "none", color: "#0F172A", border: "1px solid #E2E8F0", borderRadius: 10, padding: 10, background: "#F8FAFC" }}>
                    <div style={{ color: "#4C1D95", fontWeight: 700, fontSize: 12.5 }}>{art.title}</div>
                    <div style={{ color: "#64748B", fontSize: 10.5, marginTop: 3 }}>{art.published}</div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <GlobalFooter theme="light" />
    </div>
  );
}
