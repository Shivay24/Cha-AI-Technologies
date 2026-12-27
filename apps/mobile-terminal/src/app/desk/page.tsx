"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import GlobalFooter from "@/components/GlobalFooter";

const ENGINE_URL = "https://cha-ai-technologies.onrender.com";

type DeskTab = "CLIENTS" | "ALERTS" | "INSTITUTIONAL" | "SMART_MONEY" | "SCREENER";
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
  screener: boolean;
  pdf_export: boolean;
  check_mf: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
  clients: true,
  alerts: true,
  institutional: true,
  smart_money: true,
  screener: true,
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
  const [clientTxns, setClientTxns] = useState<any[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // NEW Fund Summary Search (all clients in firm holding a fund/stock)
  const [fundSearchQuery, setFundSearchQuery] = useState("");
  const [fundMatches, setFundMatches] = useState<any[]>([]);
  const [fundLoading, setFundLoading] = useState(false);

  // Buy / Add Share Form
  const [buySym, setBuySym] = useState("");
  const [buyQty, setBuyQty] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [buySl, setBuySl] = useState("");
  const [buyTgt, setBuyTgt] = useState("");
  const [showBuyForm, setShowBuyForm] = useState(false);

  // Trim / Edit Modal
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

  // Modal for MF Check / Full News
  const [infoModal, setInfoModal] = useState<{
    type: "NEWS" | "MF_CHECK";
    symbol: string;
    loading: boolean;
    data: any;
  } | null>(null);

  // Institutional
  const [instData, setInstData] = useState<any>(null);

  // Smart Money + Live Sync Status
  const [smCap, setSmCap] = useState("ALL");
  const [smStyle, setSmStyle] = useState("ALL");
  const [smVol, setSmVol] = useState(true);
  const [smData, setSmData] = useState<any>(null);
  const [smSearchSymbol, setSmSearchSymbol] = useState("");
  const [smSyncStatus, setSmSyncStatus] = useState<"SYNCING" | "SYNCED">("SYNCED");

  // Stock Screener Dossier
  const [scrSymbol, setScrSymbol] = useState("");
  const [scrLoading, setScrLoading] = useState(false);
  const [scrData, setScrData] = useState<any>(null);
  const [scrBench, setScrBench] = useState<any>(null);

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

  const fetchDeskData = useCallback(async (ownerId: string) => {
    if (!ownerId) return;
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
    }
  }, [selectedClientId]);

  const fetchClientHoldings = useCallback(async (clientId: string) => {
    if (!clientId || !deskOwnerId) return;
    try {
      const res = await fetch(`${ENGINE_URL}/desk/clients/${clientId}/holdings?desk_owner_id=${encodeURIComponent(deskOwnerId)}`);
      if (res.ok) setClientHoldings((await res.json()).holdings || []);
    } catch {}
  }, [deskOwnerId]);

  const fetchClientTxns = useCallback(async (clientId: string) => {
    if (!clientId || !deskOwnerId) return;
    try {
      const res = await fetch(`${ENGINE_URL}/desk/clients/${clientId}/transactions?desk_owner_id=${encodeURIComponent(deskOwnerId)}`);
      if (res.ok) setClientTxns((await res.json()).transactions || []);
    } catch {}
  }, [deskOwnerId]);

  const runFundSummarySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundSearchQuery.trim() || !deskOwnerId) return;
    setFundLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/desk/fund-summary?desk_owner_id=${encodeURIComponent(deskOwnerId)}&q=${encodeURIComponent(fundSearchQuery.trim())}`);
      if (res.ok) setFundMatches((await res.json()).matches || []);
    } finally {
      setFundLoading(false);
    }
  };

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
    setSmSyncStatus("SYNCING");
    try {
      const qs = new URLSearchParams({
        category: smCap,
        style: smStyle,
        with_volatility: smVol ? "true" : "false",
      });
      const res = await fetch(`${ENGINE_URL}/smart-money/overlap?${qs.toString()}`);
      if (res.ok) setSmData(await res.json());
    } finally {
      setSmSyncStatus("SYNCED");
    }
  }, [smCap, smStyle, smVol]);

  const runScreenerDossier = async (e: React.FormEvent) => {
    e.preventDefault();
    const sym = scrSymbol.replace(".NS", "").trim().toUpperCase();
    if (!sym) return;
    setScrLoading(true);
    try {
      const [sRes, bRes] = await Promise.all([
        fetch(`${ENGINE_URL}/stock/single/${encodeURIComponent(sym)}`),
        fetch(`${ENGINE_URL}/portfolio/relative-performance`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symbols: [sym] }),
        }),
      ]);
      if (sRes.ok) setScrData(await sRes.json());
      if (bRes.ok) setScrBench(await bRes.json());
    } finally {
      setScrLoading(false);
    }
  };

  useEffect(() => {
    if (deskOwnerId) fetchDeskData(deskOwnerId);
  }, [deskOwnerId, fetchDeskData]);

  useEffect(() => {
    if (selectedClientId) {
      fetchClientHoldings(selectedClientId);
      fetchClientTxns(selectedClientId);
    }
  }, [selectedClientId, fetchClientHoldings, fetchClientTxns]);

  useEffect(() => {
    if (activeTab === "ALERTS") fetchAlerts();
    if (activeTab === "INSTITUTIONAL" && !instData) fetchInstitutional();
    if (activeTab === "SMART_MONEY") fetchSmartMoney();
  }, [activeTab, fetchAlerts, fetchInstitutional, fetchSmartMoney, instData]);

  // Client Actions
  const handleToggleClientStatus = async (c: DeskClient) => {
    const nextState = c.is_active === false ? true : false;
    const res = await fetch(
      `${ENGINE_URL}/desk/clients/${c.id}/status?desk_owner_id=${encodeURIComponent(deskOwnerId)}&is_active=${nextState}`,
      { method: "PATCH" }
    );
    if (res.ok) {
      notify(`${c.full_name} is now ${nextState ? "Active" : "Suspended"}.`);
      fetchDeskData(deskOwnerId);
    }
  };

  const handleRemoveClient = async (c: DeskClient) => {
    if (!confirm(`Remove client account "${c.full_name}" permanently?`)) return;
    const res = await fetch(
      `${ENGINE_URL}/desk/clients/${c.id}?desk_owner_id=${encodeURIComponent(deskOwnerId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      notify(`Removed client account: ${c.full_name}`);
      if (selectedClientId === c.id) setSelectedClientId("");
      fetchDeskData(deskOwnerId);
    }
  };

  const handleAddClientStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientId || !buySym.trim() || !buyQty || !buyPrice) return;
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
    }
  };

  const handlePartialSell = async () => {
    if (!editPos || !trimQty || !trimPrice) return;
    const res = await fetch(`${ENGINE_URL}/portfolio/partial-sell/${editPos.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sell_qty: Number(trimQty), sell_price: Number(trimPrice), note: `${deskName} Partial Sell` }),
    });
    if (res.ok) {
      notify(`Sold ${trimQty} shares of ${editPos.symbol}`);
      setEditPos(null);
      fetchClientHoldings(selectedClientId);
      fetchClientTxns(selectedClientId);
    }
  };

  const handleUpdateLevels = async () => {
    if (!editPos) return;
    const res = await fetch(`${ENGINE_URL}/portfolio/update/${editPos.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stop_loss: editSl !== "" ? Number(editSl) : undefined,
        target_price: editTgt !== "" ? Number(editTgt) : undefined,
      }),
    });
    if (res.ok) {
      notify(`Updated SL/Target for ${editPos.symbol}`);
      setEditPos(null);
      fetchClientHoldings(selectedClientId);
    }
  };

  const handleFullExit = async (pos: HoldingItem) => {
    const exitP = prompt(`Exit price for FULL EXIT of ${pos.symbol} (${pos.quantity} qty):`, String(pos.cmp || pos.avg_buy_price));
    if (!exitP) return;
    const res = await fetch(`${ENGINE_URL}/portfolio/close/${pos.id}?exit_price=${Number(exitP)}`, { method: "DELETE" });
    if (res.ok) {
      notify(`Exited full position: ${pos.symbol}`);
      fetchClientHoldings(selectedClientId);
      fetchClientTxns(selectedClientId);
    }
  };

  const openAlertMfCheck = async (symbol: string) => {
    const clean = symbol.replace(".NS", "").trim().toUpperCase();
    setInfoModal({ type: "MF_CHECK", symbol: clean, loading: true, data: null });
    try {
      const res = await fetch(`${ENGINE_URL}/smart-money/check/${clean}`);
      setInfoModal({ type: "MF_CHECK", symbol: clean, loading: false, data: await res.json() });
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
    fetch(`${ENGINE_URL}/alerts/${alertId}`, { method: "DELETE" }).catch(() => {});
  };

  const handleAiSummary = async (a: any) => {
    const key = a.id || a.symbol;
    const res = await fetch(`${ENGINE_URL}/alerts/${a.symbol}/ai-summary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ catalyst_thesis: a.catalyst_thesis || "" }),
    });
    if (res.ok) {
      const d = await res.json();
      setAiSummaryMap((prev) => ({ ...prev, [key]: d.summary }));
    }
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
    return (
      String(r.symbol || "").toLowerCase().includes(q) ||
      (r.funds || []).some((f: any) => String(f?.fund_name || "").toLowerCase().includes(q))
    );
  });

  // Hide disabled tabs completely (v4.0 rule)
  const visibleTabs: DeskTab[] = (
    [
      flags.clients && "CLIENTS",
      flags.alerts && "ALERTS",
      flags.institutional && "INSTITUTIONAL",
      flags.smart_money && "SMART_MONEY",
      flags.screener && "SCREENER",
    ].filter(Boolean) as DeskTab[]
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "linear-gradient(180deg,#F5F3FF 0%,#FFFFFF 38%,#F8FAFC 100%)", fontFamily: "'Inter',ui-sans-serif,system-ui,sans-serif", color: "#0F172A" }}>
      <header style={{ background: "linear-gradient(135deg,#1E1B4B 0%,#3B0764 48%,#5B21B6 100%)", color: "#fff", padding: "14px 24px" }}>
        <div style={{ maxWidth: 1320, margin: "0 auto", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img src="/icon-512.png" alt="Cha-AI" style={{ width: 34, height: 34, borderRadius: 8 }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{deskName} <span style={{ fontSize: 10, background: "rgba(255,255,255,0.18)", padding: "2px 8px", borderRadius: 999, marginLeft: 6 }}>TIER 2 • {regType}{regNumber ? ` • ${regNumber}` : ""}</span></div>
              <div style={{ fontSize: 10.5, color: "#DDD6FE" }}>Password + TOTP Secured • Powered by Cha-AI Technologies</div>
            </div>
          </div>
          <nav style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {visibleTabs.map((tab) => (
              <button key={tab} type="button" onClick={() => setActiveTab(tab)} style={{ padding: "6px 12px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.22)", background: activeTab === tab ? "#fff" : "rgba(255,255,255,0.08)", color: activeTab === tab ? "#4C1D95" : "#EDE9FE", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>
                {tab.replace("_", " ")}
              </button>
            ))}
          </nav>
          <Link href="/" onClick={() => { localStorage.removeItem("CHA_AI_SAVED_PROFILE"); localStorage.removeItem("CHA_AI_SESSION_TOKEN"); }} style={{ background: "rgba(225,29,72,0.85)", color: "#fff", padding: "6px 14px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, textDecoration: "none" }}>
            Lock
          </Link>
        </div>
      </header>

      <main style={{ flex: 1, maxWidth: 1320, width: "100%", margin: "0 auto", padding: 20, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16 }}>
        {statusMsg && <div style={{ background: "#F5F3FF", border: "1px solid #C4B5FD", color: "#4C1D95", padding: "10px 14px", borderRadius: 12, fontSize: 12.5, fontWeight: 600 }}>{statusMsg}</div>}

        {/* ==================== CLIENTS TAB ==================== */}
        {activeTab === "CLIENTS" && flags.clients && (
          <section style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 16, alignItems: "start" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 12 }}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: "#6D28D9", marginBottom: 8, textTransform: "uppercase" }}>Client Reports</div>
                {REPORT_VIEWS.map((rv) => (
                  <button key={rv} type="button" onClick={() => setReportView(rv)} style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: 8, border: "none", background: reportView === rv ? "linear-gradient(135deg,#4C1D95,#7C3AED)" : "transparent", color: reportView === rv ? "#fff" : "#334155", fontSize: 12, fontWeight: 700, cursor: "pointer", marginBottom: 4 }}>
                    {rv}
                  </button>
                ))}
              </div>
              <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 12 }}>
                <input value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} placeholder="Search name/email..." style={{ width: "100%", padding: 7, borderRadius: 8, border: "1px solid #CBD5E1", fontSize: 12, marginBottom: 8 }} />
                {filteredClients.map((c) => (
                  <button key={c.id} type="button" onClick={() => setSelectedClientId(c.id)} style={{ display: "block", width: "100%", textAlign: "left", padding: 8, borderRadius: 8, border: `1px solid ${selectedClientId === c.id ? "#7C3AED" : "#E2E8F0"}`, background: selectedClientId === c.id ? "#F5F3FF" : "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", marginBottom: 6 }}>
                    {c.full_name}
                    <div style={{ fontSize: 10.5, color: "#64748B", fontWeight: 500 }}>{c.email}</div>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* CRITICAL SWAP: NEW Fund Summary (Search across firm clients) */}
              {reportView === "Fund Summary" && (
                <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: "#4C1D95", marginBottom: 10, textTransform: "uppercase" }}>Fund / Stock Summary (Across Firm Clients)</div>
                  <form onSubmit={runFundSummarySearch} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                    <input value={fundSearchQuery} onChange={(e) => setFundSearchQuery(e.target.value)} placeholder="Search stock symbol or fund name (e.g. TCS, CDSL)..." style={{ flex: 1, padding: 9, borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
                    <button type="submit" disabled={fundLoading} style={{ padding: "9px 16px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#4C1D95,#7C3AED)", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                      {fundLoading ? "Searching..." : "Search"}
                    </button>
                  </form>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "right" }}>
                        <th style={{ padding: 8, textAlign: "left" }}>Client</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Symbol</th>
                        <th style={{ padding: 8 }}>Qty</th>
                        <th style={{ padding: 8 }}>Buy ₹</th>
                        <th style={{ padding: 8 }}>CMP ₹</th>
                        <th style={{ padding: 8 }}>Holding Amt</th>
                        <th style={{ padding: 8 }}>Net P&amp;L</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fundMatches.length === 0 ? (
                        <tr><td colSpan={7} style={{ padding: 16, textAlign: "center", color: "#64748B" }}>Enter a stock/fund name to see all clients holding it.</td></tr>
                      ) : (
                        fundMatches.map((m, i) => (
                          <tr key={i} style={{ borderTop: "1px solid #F1F5F9", textAlign: "right" }}>
                            <td style={{ padding: 8, textAlign: "left" }}><strong>{m.client_name}</strong><div style={{ fontSize: 11, color: "#64748B" }}>{m.client_email}</div></td>
                            <td style={{ padding: 8, textAlign: "left", fontWeight: 700, color: "#5B21B6" }}>{m.symbol}</td>
                            <td style={{ padding: 8 }}>{m.quantity}</td>
                            <td style={{ padding: 8 }}>₹{m.buy_price}</td>
                            <td style={{ padding: 8 }}>₹{m.current_price}</td>
                            <td style={{ padding: 8, fontWeight: 700 }}>₹{Number(m.holding_amount).toLocaleString("en-IN")}</td>
                            <td style={{ padding: 8, fontWeight: 700, color: m.net_pnl >= 0 ? "#059669" : "#E11D48" }}>₹{Number(m.net_pnl).toLocaleString("en-IN")}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Transaction View */}
              {reportView === "Transaction View" && selectedClient && (
                <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, overflowX: "auto" }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: "#4C1D95", marginBottom: 10 }}>Transaction History — {selectedClient.full_name}</div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "right" }}>
                        <th style={{ padding: 8, textAlign: "left" }}>Date</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Symbol</th>
                        <th style={{ padding: 8, textAlign: "left" }}>Action</th>
                        <th style={{ padding: 8 }}>Qty</th>
                        <th style={{ padding: 8 }}>Price</th>
                        <th style={{ padding: 8 }}>Realized P&amp;L</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientTxns.map((tx: any, i: number) => (
                        <tr key={tx.id || i} style={{ borderTop: "1px solid #F1F5F9", textAlign: "right" }}>
                          <td style={{ padding: 8, textAlign: "left" }}>{tx.trade_date || String(tx.executed_at || "").slice(0, 10)}</td>
                          <td style={{ padding: 8, textAlign: "left", fontWeight: 700 }}>{tx.symbol}</td>
                          <td style={{ padding: 8, textAlign: "left" }}>{tx.trade_type || tx.action}</td>
                          <td style={{ padding: 8 }}>{tx.qty_sold}</td>
                          <td style={{ padding: 8 }}>₹{tx.sell_price || tx.avg_buy_price}</td>
                          <td style={{ padding: 8, fontWeight: 700, color: Number(tx.realized_pnl || 0) >= 0 ? "#059669" : "#E11D48" }}>₹{Number(tx.realized_pnl || 0).toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Portfolio Valuation (receives old Fund Summary: single client's total holdings) & other views */}
              {reportView !== "Fund Summary" && reportView !== "Transaction View" && selectedClient && (
                <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, overflowX: "auto" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: "#4C1D95" }}>{reportView} — {selectedClient.full_name}</div>
                      <div style={{ fontSize: 11, color: "#64748B" }}>Status: {selectedClient.is_active === false ? "Suspended" : "Active"}</div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button type="button" onClick={() => setShowBuyForm((v) => !v)} style={{ padding: "6px 11px", borderRadius: 8, border: "none", background: "linear-gradient(135deg,#4C1D95,#7C3AED)", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                        {showBuyForm ? "Cancel" : "+ Buy / Add"}
                      </button>
                      <button type="button" onClick={() => handleToggleClientStatus(selectedClient)} style={{ padding: "6px 11px", borderRadius: 8, border: "1px solid #FCD34D", background: "#FFFBEB", color: "#B45309", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                        {selectedClient.is_active === false ? "Activate Client" : "Suspend Client"}
                      </button>
                      <button type="button" onClick={() => handleRemoveClient(selectedClient)} style={{ padding: "6px 11px", borderRadius: 8, border: "1px solid #FECDD3", background: "#FFF1F2", color: "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                        Remove Account
                      </button>
                    </div>
                  </div>

                  {showBuyForm && (
                    <form onSubmit={handleAddClientStock} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(100px,1fr))", gap: 8, marginBottom: 12, background: "#F5F3FF", padding: 10, borderRadius: 10 }}>
                      <input required placeholder="Symbol" value={buySym} onChange={(e) => setBuySym(e.target.value.toUpperCase())} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input required type="number" placeholder="Qty" value={buyQty} onChange={(e) => setBuyQty(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input required type="number" step="0.01" placeholder="Buy ₹" value={buyPrice} onChange={(e) => setBuyPrice(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input type="number" step="0.01" placeholder="SL ₹" value={buySl} onChange={(e) => setBuySl(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input type="number" step="0.01" placeholder="Target ₹" value={buyTgt} onChange={(e) => setBuyTgt(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <button type="submit" style={{ padding: 7, borderRadius: 8, border: "none", background: "#059669", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Save</button>
                    </form>
                  )}

                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ color: "#64748B", borderBottom: "1px solid #E2E8F0", textAlign: "right" }}>
                        <th style={{ padding: 8, textAlign: "left" }}>Symbol</th>
                        <th style={{ padding: 8 }}>Qty</th>
                        <th style={{ padding: 8 }}>Avg Rate</th>
                        <th style={{ padding: 8 }}>Invested</th>
                        <th style={{ padding: 8 }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientHoldings.map((h) => (
                        <tr key={h.id} style={{ borderBottom: "1px solid #F1F5F9", textAlign: "right" }}>
                          <td style={{ padding: 8, textAlign: "left", fontWeight: 700, color: "#4C1D95" }}>{h.symbol}</td>
                          <td style={{ padding: 8 }}>{h.quantity}</td>
                          <td style={{ padding: 8 }}>₹{Number(h.avg_buy_price).toFixed(2)}</td>
                          <td style={{ padding: 8, fontWeight: 700 }}>₹{(h.quantity * h.avg_buy_price).toLocaleString("en-IN")}</td>
                          <td style={{ padding: 8, whiteSpace: "nowrap" }}>
                            <button type="button" onClick={() => { setEditPos(h); setTrimQty(""); setTrimPrice(String(h.cmp || h.avg_buy_price)); setEditSl(String(h.stop_loss || "")); setEditTgt(String(h.target_price || "")); }} style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid #FCD34D", background: "#FFFBEB", color: "#B45309", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Trim / Edit</button>
                            <button type="button" onClick={() => handleFullExit(h)} style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid #FECDD3", background: "#FFF1F2", color: "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer", marginLeft: 5 }}>Exit</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==================== ALERTS TAB ==================== */}
        {activeTab === "ALERTS" && flags.alerts && (
          <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <input value={alertSearch} onChange={(e) => setAlertSearch(e.target.value)} placeholder="Search ticker, company, or news..." style={{ flex: 1, minWidth: 220, padding: 9, borderRadius: 10, border: "1px solid #CBD5E1" }} />
              <select value={alertSector} onChange={(e) => setAlertSector(e.target.value)} style={{ padding: 9, borderRadius: 10, border: "1px solid #CBD5E1" }}>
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
              const ts = a.created_at ? new Date(a.created_at).toLocaleString("en-IN") : "Live";
              return (
                <div key={key} style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <div>
                      <strong style={{ color: "#5B21B6", fontSize: 14.5 }}>{a.symbol} • {a.verdict}</strong>
                      <span style={{ fontSize: 11, color: "#64748B", marginLeft: 8 }}>{ts}</span>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {flags.check_mf && <button type="button" onClick={() => openAlertMfCheck(a.symbol)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #7C3AED", background: "#EDE9FE", color: "#4C1D95", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Check MF</button>}
                      <button type="button" onClick={() => handleAiSummary(a)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #A78BFA", background: "#F5F3FF", color: "#5B21B6", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>AI Summary</button>
                      <button type="button" onClick={() => openAlertFullNews(a.symbol)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #CBD5E1", background: "#fff", color: "#334155", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Full News</button>
                      <button type="button" onClick={() => handleDismissAlert(a.id)} style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #FECDD3", background: "#FFF1F2", color: "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Dismiss</button>
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, color: "#334155", whiteSpace: "pre-line" }}>{a.catalyst_thesis}</div>
                  {aiSummaryMap[key] && <div style={{ background: "#ECFDF5", border: "1px solid #6EE7B7", borderRadius: 10, padding: 10, fontSize: 12 }}><strong>AI Verdict:</strong> {aiSummaryMap[key].one_line_verdict}</div>}
                </div>
              );
            })}
          </section>
        )}

        {/* ==================== INSTITUTIONAL TAB ==================== */}
        {activeTab === "INSTITUTIONAL" && flags.institutional && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
              <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>INDIA VIX</div><div style={{ fontSize: 22, fontWeight: 800 }}>{instData?.india_vix?.value ?? "--"}</div></div>
              <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>FII NET CASH</div><div style={{ fontSize: 22, fontWeight: 800 }}>₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr</div></div>
              <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16 }}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>DII NET CASH</div><div style={{ fontSize: 22, fontWeight: 800 }}>₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr</div></div>
            </div>
            <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95" }}><th style={{ padding: 10, textAlign: "left" }}>Sector</th>{["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <th key={tf} style={{ padding: 10, textAlign: "right" }}>{tf}</th>)}</tr></thead>
                <tbody>{(instData?.sector_matrix || []).map((r: any) => <tr key={r.sector} style={{ borderTop: "1px solid #F1F5F9" }}><td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{r.sector}</td>{["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <td key={tf} style={{ padding: 10, textAlign: "right", fontWeight: 700, color: Number(r[tf] ?? 0) >= 0 ? "#059669" : "#E11D48" }}>{r[tf]}%</td>)}</tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==================== SMART MONEY TAB (WITH LIVE SYNC STATUS) ==================== */}
        {activeTab === "SMART_MONEY" && flags.smart_money && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#5B21B6" }}>Smart Money Overlap &amp; Volatility Desk</div>
                <div style={{ fontSize: 11.5, marginTop: 4, fontWeight: 700, color: smSyncStatus === "SYNCING" ? "#B45309" : "#059669" }}>
                  ● MF Data Status: {smSyncStatus === "SYNCING" ? "Syncing / Loading..." : "Synced"}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <select value={smCap} onChange={(e) => setSmCap(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }}>
                  <option value="ALL">All Caps</option><option value="LARGECAP">Large Cap</option><option value="MIDCAP">Mid Cap</option><option value="SMALLCAP">Small Cap</option>
                </select>
                <select value={smStyle} onChange={(e) => setSmStyle(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }}>
                  <option value="ALL">All Styles</option><option value="GROWTH">Growth</option><option value="MOMENTUM">Momentum</option><option value="VALUE">Value</option>
                </select>
                <input value={smSearchSymbol} onChange={(e) => setSmSearchSymbol(e.target.value)} placeholder="Search stock or fund..." style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
              </div>
            </div>
            <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95" }}><th style={{ padding: 10, textAlign: "left" }}>Symbol</th><th style={{ padding: 10, textAlign: "right" }}>Funds</th><th style={{ padding: 10, textAlign: "right" }}>G / M / V</th><th style={{ padding: 10, textAlign: "right" }}>Avg Wt %</th><th style={{ padding: 10, textAlign: "left" }}>Conviction</th><th style={{ padding: 10, textAlign: "center" }}>Check</th></tr></thead>
                <tbody>
                  {smRows.map((row: any) => (
                    <tr key={row.symbol} style={{ borderTop: "1px solid #F1F5F9" }}>
                      <td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{row.symbol}</td>
                      <td style={{ padding: 10, textAlign: "right", fontWeight: 700 }}>{row.fund_count}</td>
                      <td style={{ padding: 10, textAlign: "right" }}>{row.growth_count} / {row.momentum_count} / {row.value_count}</td>
                      <td style={{ padding: 10, textAlign: "right" }}>{row.avg_weight_pct}%</td>
                      <td style={{ padding: 10, fontWeight: 700, fontSize: 11 }}>{row.conviction_badge}</td>
                      <td style={{ padding: 10, textAlign: "center" }}><button type="button" onClick={() => openAlertMfCheck(row.symbol)} style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid #CBD5E1", background: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Details</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==================== STOCK SCREENER DOSSIER TAB ==================== */}
        {activeTab === "SCREENER" && flags.screener && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <form onSubmit={runScreenerDossier} style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 14, display: "flex", gap: 8 }}>
              <input value={scrSymbol} onChange={(e) => setScrSymbol(e.target.value)} placeholder="Enter NSE ticker for full dossier (e.g. TCS, CDSL)..." style={{ flex: 1, padding: 9, borderRadius: 10, border: "1px solid #CBD5E1" }} />
              <button type="submit" disabled={scrLoading} style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#4C1D95,#7C3AED)", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                {scrLoading ? "Fetching..." : "Run Dossier"}
              </button>
            </form>
            {scrData && (
              <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 18, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12 }}>
                <div><strong>Symbol:</strong> {scrData.symbol}</div>
                <div><strong>CMP:</strong> ₹{scrData.current_price}</div>
                <div><strong>Market Cap:</strong> ₹{scrData.market_cap_cr} Cr</div>
                <div><strong>ROCE:</strong> {scrData.roce}%</div>
                <div><strong>P/E / PEG:</strong> {scrData.pe} / {scrData.peg}</div>
                <div><strong>D/E:</strong> {scrData.debt_to_equity}</div>
                <div><strong>CFO / PAT:</strong> ₹{scrData.cfo_last_year} / ₹{scrData.pat_last_year} Cr</div>
                <div><strong>Pledge %:</strong> {scrData.promoter_pledge_pct}%</div>
              </div>
            )}
            {scrBench?.stocks?.[0] && (
              <div style={{ background: "#fff", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, overflowX: "auto" }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#4C1D95", marginBottom: 8 }}>3Y Benchmark Comparison vs Nifty 50 &amp; Sensex</div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                  <thead><tr style={{ background: "#F5F3FF" }}><th style={{ padding: 8, textAlign: "left" }}>Ticker</th>{["1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <th key={tf} style={{ padding: 8, textAlign: "right" }}>{tf}</th>)}</tr></thead>
                  <tbody>
                    {["NIFTY_50", "SENSEX"].map((k) => <tr key={k}><td style={{ padding: 8, fontWeight: 700 }}>{k.replace("_", " ")}</td>{["1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <td key={tf} style={{ padding: 8, textAlign: "right" }}>{scrBench.benchmarks?.[k]?.[tf] ?? "—"}%</td>)}</tr>)}
                    <tr><td style={{ padding: 8, fontWeight: 800, color: "#5B21B6" }}>{scrBench.stocks[0].symbol}</td>{["1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <td key={tf} style={{ padding: 8, textAlign: "right", fontWeight: 700 }}>{scrBench.stocks[0].returns?.[tf] ?? "—"}%</td>)}</tr>
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Modals */}
      {editPos && (
        <div onClick={() => setEditPos(null)} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(15,23,42,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 440, background: "#fff", borderRadius: 16, padding: 20 }}>
            <strong style={{ fontSize: 15 }}>Manage {editPos.symbol} ({editPos.quantity} qty)</strong>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, margin: "12px 0" }}>
              <input type="number" placeholder="Trim qty" value={trimQty} onChange={(e) => setTrimQty(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
              <input type="number" step="0.01" placeholder="Sell ₹" value={trimPrice} onChange={(e) => setTrimPrice(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
            </div>
            <button onClick={handlePartialSell} style={{ width: "100%", padding: 9, borderRadius: 8, border: "1px solid #FCD34D", background: "#FFFBEB", color: "#B45309", fontWeight: 700, cursor: "pointer", marginBottom: 12 }}>Execute Trim</button>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
              <input type="number" step="0.01" placeholder="SL ₹" value={editSl} onChange={(e) => setEditSl(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
              <input type="number" step="0.01" placeholder="Target ₹" value={editTgt} onChange={(e) => setEditTgt(e.target.value)} style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }} />
            </div>
            <button onClick={handleUpdateLevels} style={{ width: "100%", padding: 9, borderRadius: 8, border: "none", background: "#5B21B6", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Save SL / Target</button>
          </div>
        </div>
      )}

      {infoModal && (
        <div onClick={() => setInfoModal(null)} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(15,23,42,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 560, maxHeight: "82vh", overflowY: "auto", background: "#fff", borderRadius: 16, padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
              <strong>{infoModal.symbol} — {infoModal.type === "MF_CHECK" ? "MF Overlap" : "Full News"}</strong>
              <button onClick={() => setInfoModal(null)} style={{ border: "none", background: "none", fontSize: 16, cursor: "pointer" }}>✕</button>
            </div>
            {infoModal.loading ? <div>Loading...</div> : infoModal.type === "MF_CHECK" ? (
              <div style={{ fontSize: 13 }}>Funds: <strong>{infoModal.data?.fund_count ?? 0}</strong> • Growth: <strong>{infoModal.data?.growth_count ?? 0}</strong> • Momentum: <strong>{infoModal.data?.momentum_count ?? 0}</strong> • Value: <strong>{infoModal.data?.value_count ?? 0}</strong></div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(infoModal.data || []).map((art: any, idx: number) => (
                  <a key={idx} href={art.link} target="_blank" rel="noreferrer" style={{ color: "#4C1D95", fontWeight: 700, fontSize: 12.5 }}>{art.title}</a>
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
