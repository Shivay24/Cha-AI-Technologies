"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import GlobalFooter from "@/components/GlobalFooter";
import { generateStatementPdf } from "@/lib/generateStatementPdf";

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
  risk_tag: string;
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
  invested_value?: number;
  current_value?: number;
  pnl?: number;
  pnl_pct?: number;
  realized_pnl?: number;
  days_held?: number;
  cagr_pct?: number;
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

const cardStyle: React.CSSProperties = {
  background: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: 14,
  padding: 16,
  boxShadow: "0 4px 16px rgba(15,23,42,0.04)",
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

  // Manual Risk Profile override
  const [manualRisk, setManualRisk] = useState<string>("Moderate");

  // Fund Summary Search
  const [fundSearchQuery, setFundSearchQuery] = useState("");
  const [fundMatches, setFundMatches] = useState<any[]>([]);
  const [fundLoading, setFundLoading] = useState(false);

  // Buy / Add Share Form
  const [buySym, setBuySym] = useState("");
  const [buyQty, setBuyQty] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [buySl, setBuySl] = useState("");
  const [buyTgt, setBuyTgt] = useState("");
  const [buyDate, setBuyDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [showBuyForm, setShowBuyForm] = useState(false);

  // Trim / Edit Modal
  const [editPos, setEditPos] = useState<HoldingItem | null>(null);
  const [trimQty, setTrimQty] = useState("");
  const [trimPrice, setTrimPrice] = useState("");
  const [editSl, setEditSl] = useState("");
  const [editTgt, setEditTgt] = useState("");

  // Alerts
  const [alerts, setAlerts] = useState<any[]>([]);
  const [alertSector, setAlertSector] = useState("ALL");
  const [alertSearch, setAlertSearch] = useState("");

  // Dedicated Popups for Check MF, AI Summary, and Full News
  const [infoModal, setInfoModal] = useState<{
    type: "NEWS" | "MF_CHECK" | "AI_SUMMARY";
    symbol: string;
    loading: boolean;
    data: any;
  } | null>(null);

  // Institutional
  const [instData, setInstData] = useState<any>(null);

  // Smart Money + MF Directory
  const [smCap, setSmCap] = useState("ALL");
  const [smStyle, setSmStyle] = useState("ALL");
  const [smData, setSmData] = useState<any>(null);
  const [mfDirectory, setMfDirectory] = useState<any[]>([]);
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
        if (list.length > 0 && !selectedClientId) {
          setSelectedClientId(list[0].id);
          setManualRisk(list[0].risk_tag || "Moderate");
        }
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
      const aRes = await fetch(`${ENGINE_URL}/alerts`);
      if (aRes.ok) setAlerts((await aRes.json()).alerts || []);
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
      const qs = new URLSearchParams({ category: smCap, style: smStyle, with_volatility: "true" });
      const [ovRes, fRes] = await Promise.allSettled([
        fetch(`${ENGINE_URL}/smart-money/overlap?${qs.toString()}`),
        fetch(`${ENGINE_URL}/desk/smart-money/funds?category=${encodeURIComponent(smCap)}`),
      ]);
      if (ovRes.status === "fulfilled" && ovRes.value.ok) {
        setSmData(await ovRes.value.json());
      }
      if (fRes.status === "fulfilled" && fRes.value.ok) {
        setMfDirectory((await fRes.value.json()).funds || []);
      }
    } finally {
      setSmSyncStatus("SYNCED");
    }
  }, [smCap, smStyle]);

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
      const found = clients.find((c) => c.id === selectedClientId);
      if (found) setManualRisk(found.risk_tag || "Moderate");
    }
  }, [selectedClientId, fetchClientHoldings, fetchClientTxns, clients]);

  useEffect(() => {
    if (activeTab === "ALERTS") fetchAlerts();
    if (activeTab === "INSTITUTIONAL" && !instData) fetchInstitutional();
    if (activeTab === "SMART_MONEY") fetchSmartMoney();
  }, [activeTab, fetchAlerts, fetchInstitutional, fetchSmartMoney, instData]);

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

  const handleSaveManualRisk = async (c: DeskClient) => {
    const res = await fetch(
      `${ENGINE_URL}/desk/clients/${c.id}/risk-profile?desk_owner_id=${encodeURIComponent(deskOwnerId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ risk_tag: manualRisk }),
      }
    );
    if (res.ok) {
      notify(`Updated ${c.full_name}'s Risk Profile to ${manualRisk}.`);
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
          trade_date: buyDate,
        }),
      }
    );
    if (res.ok) {
      notify(`Added ${buyQty} shares of ${buySym.toUpperCase()} & logged transaction.`);
      setBuySym(""); setBuyQty(""); setBuyPrice(""); setBuySl(""); setBuyTgt("");
      setShowBuyForm(false);
      fetchClientHoldings(selectedClientId);
      fetchClientTxns(selectedClientId);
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

  // Dedicated Popups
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

  const openAlertAiSummary = async (a: any) => {
    const clean = String(a.symbol || "").replace(".NS", "").trim().toUpperCase();
    setInfoModal({ type: "AI_SUMMARY", symbol: clean, loading: true, data: null });
    try {
      const res = await fetch(`${ENGINE_URL}/alerts/${clean}/ai-summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ catalyst_thesis: a.catalyst_thesis || "" }),
      });
      const d = await res.json();
      setInfoModal({ type: "AI_SUMMARY", symbol: clean, loading: false, data: d.summary || {} });
    } catch {
      setInfoModal({ type: "AI_SUMMARY", symbol: clean, loading: false, data: { one_line_verdict: "Summary unavailable right now." } });
    }
  };

  const handleDismissAlert = async (alertId?: string) => {
    if (!alertId) return;
    setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    fetch(`${ENGINE_URL}/alerts/${alertId}`, { method: "DELETE" }).catch(() => {});
  };

  const exportClientPdf = (c?: DeskClient) => {
    if (!c) {
      notify("Select a client first to export Statement PDF.");
      return;
    }

    generateStatementPdf({
      user: {
        full_name: c.full_name,
        email: c.email,
      },
      holdings: clientHoldings || [],
      tradeHistory: Array.isArray(clientTxns) ? clientTxns : [],
      summary: {
        invested_value: totalInvested,
        current_value: totalCurrent,
        unrealized_pnl: totalPnl,
        unrealized_pnl_pct:
          totalInvested > 0
            ? Number(((totalPnl / totalInvested) * 100).toFixed(2))
            : 0,
        open_positions: clientHoldings.length,
      },
      logoUrl:
        typeof window !== "undefined"
          ? `${window.location.origin}/icon-512.png`
          : "/icon-512.png",
      assumedNiftyCagr: 12.0,
      onPopupBlocked: () =>
        alert("Please allow popups to generate the Statement PDF."),
    });
  };
  const filteredClients = clients.filter((c) => {
    const q = clientSearch.trim().toLowerCase();
    return !q || c.full_name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });
  const selectedClient = clients.find((c) => c.id === selectedClientId) || filteredClients[0];

  const totalInvested = clientHoldings.reduce((s, h) => s + Number(h.invested_value ?? h.quantity * h.avg_buy_price), 0);
  const totalCurrent = clientHoldings.reduce((s, h) => s + Number(h.current_value ?? h.quantity * (h.cmp || h.avg_buy_price)), 0);
  const totalPnl = totalCurrent - totalInvested;
  const weightedCagr = totalInvested > 0
    ? clientHoldings.reduce((s, h) => s + Number(h.cagr_pct || 0) * Number(h.invested_value ?? h.quantity * h.avg_buy_price), 0) / totalInvested
    : 0;

  // Riskometer score (0–100)
  const riskScore = (() => {
    const t = String(selectedClient?.risk_tag || "Moderate").toUpperCase();
    if (t === "CONSERVATIVE") return 28;
    if (t === "MODERATE") return 54;
    if (t === "GROWTH") return 76;
    if (t === "AGGRESSIVE") return 92;
    return 54;
  })();

  const SECTOR_KEYWORDS: Record<string, string[]> = {
    PHARMA: ["PHARM", "DRUG", "BIO", "HEALTH", "MED", "HOSP", "CIPLA", "LUPIN", "SUNPHARMA", "DRREDDY", "AJANTPHARM", "DIVISLAB", "AUROPHARMA", "ALKEM", "TORNTPHARM", "ASTERDM"],
    IT: ["TECH", "SOFTWARE", "DIGITAL", "INFO", "IT ", "TCS", "INFY", "WIPRO", "HCLTECH", "COFORGE", "PERSISTENT", "FSL", "TATATECH", "KPITTECH", "AFFLE"],
    AUTO: ["AUTO", "MOTOR", "TYRE", "VEHICLE", "EV", "MARUTI", "TATAMOTORS", "M&M", "BAJAJ", "EICHER", "GABRIEL", "FORCEMOT"],
    BANK: ["BANK", "FIN", "NBFC", "CREDIT", "LOAN", "INSUR", "HDFC", "ICICI", "SBIN", "KOTAK", "AXIS", "BAJFINANCE", "MUTHOOT", "CHOLAFIN", "LTF"],
    CHEMICAL: ["CHEM", "FERT", "AGRO", "POLY", "PAINT", "DEEPAKNTR", "ALKYLAMINE", "SRF", "PIIND", "HSCL", "FINEORG", "CLEAN", "AARTI"],
    FMCG: ["FOOD", "BEV", "DAIRY", "CONSUMER", "FMCG", "HATSUN", "NESTLE", "BRITANNIA", "ITC", "HINDUNILVR", "DABUR", "MARICO", "RADICO"],
    CEMENT: ["CEMENT", "INFRA", "CONST", "NUVOCO", "ULTRATECH", "AMBUJA", "ACC", "SHREECEM", "DALMIA"],
  };

  const filteredAlerts = alerts.filter((a) => {
    const q = alertSearch.trim().toLowerCase();
    const sym = String(a.symbol || "").toUpperCase();
    const comp = String(a.company_name || "").toUpperCase();
    const badge = String(a.forensic_badge || "").toUpperCase();
    const thesis = String(a.catalyst_thesis || "").toUpperCase();
    const combined = `${sym} ${comp} ${badge} ${thesis}`;

    const matchSearch = !q || combined.toLowerCase().includes(q);
    if (alertSector === "ALL") return matchSearch;

    const kws = SECTOR_KEYWORDS[alertSector] || [alertSector];
    return matchSearch && kws.some((kw) => combined.includes(kw));
  });

  const smRows = (smData?.overlap || []).filter((r: any) => {
    const q = smSearchSymbol.trim().toLowerCase();
    if (!q) return true;
    return (
      String(r.symbol || "").toLowerCase().includes(q) ||
      (r.funds || []).some((f: any) => String(f?.fund_name || "").toLowerCase().includes(q))
    );
  });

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
        <div style={{ maxWidth: 1360, margin: "0 auto", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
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

      <main style={{ flex: 1, maxWidth: 1360, width: "100%", margin: "0 auto", padding: 20, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16 }}>
        {statusMsg && <div style={{ background: "#F5F3FF", border: "1px solid #C4B5FD", color: "#4C1D95", padding: "10px 14px", borderRadius: 12, fontSize: 12.5, fontWeight: 600 }}>{statusMsg}</div>}

        {/* ==================== CLIENTS TAB ==================== */}
        {activeTab === "CLIENTS" && flags.clients && (
          <section style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 16, alignItems: "start" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={cardStyle}>
                <div style={{ fontSize: 10.5, fontWeight: 800, color: "#6D28D9", marginBottom: 8, textTransform: "uppercase" }}>Client Reports</div>
                {REPORT_VIEWS.map((rv) => (
                  <button key={rv} type="button" onClick={() => setReportView(rv)} style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: 8, border: "none", background: reportView === rv ? "linear-gradient(135deg,#4C1D95,#7C3AED)" : "transparent", color: reportView === rv ? "#fff" : "#334155", fontSize: 12, fontWeight: 700, cursor: "pointer", marginBottom: 4 }}>
                    {rv}
                  </button>
                ))}
              </div>
              <div style={cardStyle}>
                <input value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} placeholder="Search name/email..." style={{ width: "100%", padding: 7, borderRadius: 8, border: "1px solid #CBD5E1", fontSize: 12, marginBottom: 8 }} />
                {filteredClients.map((c) => (
                  <button key={c.id} type="button" onClick={() => setSelectedClientId(c.id)} style={{ display: "block", width: "100%", textAlign: "left", padding: 8, borderRadius: 8, border: `1px solid ${selectedClientId === c.id ? "#7C3AED" : "#E2E8F0"}`, background: selectedClientId === c.id ? "#F5F3FF" : "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", marginBottom: 6 }}>
                    {c.full_name}
                    <div style={{ fontSize: 10.5, color: "#64748B", fontWeight: 500 }}>{c.email}</div>
                  </button>
                ))}
                {flags.pdf_export && (
  <button
    type="button"
    onClick={() => exportClientPdf(selectedClient)}
    style={{
      display: "block",
      width: "100%",
      textAlign: "center",
      padding: "9px 10px",
      borderRadius: 8,
      border: "1px solid #C4B5FD",
      background: "#F5F3FF",
      color: "#4C1D95",
      fontSize: 12,
      fontWeight: 700,
      cursor: "pointer",
      marginTop: 8,
    }}
  >
    Statement PDF
  </button>
)}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* 1. Reports P&L */}
              {reportView === "Reports P&L" && selectedClient && (
                <div style={cardStyle}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: "#4C1D95" }}>Reports P&amp;L — {selectedClient.full_name}</div>
                      <div style={{ fontSize: 11, color: "#64748B" }}>Status: {selectedClient.is_active === false ? "Suspended" : "Active"}</div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button type="button" onClick={() => setShowBuyForm((v) => !v)} style={{ padding: "6px 11px", borderRadius: 8, border: "none", background: "linear-gradient(135deg,#4C1D95,#7C3AED)", color: "#fff", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>{showBuyForm ? "Cancel" : "+ Buy / Add"}</button>
                      <button type="button" onClick={() => handleToggleClientStatus(selectedClient)} style={{ padding: "6px 11px", borderRadius: 8, border: "1px solid #FCD34D", background: "#FFFBEB", color: "#B45309", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>{selectedClient.is_active === false ? "Activate Client" : "Suspend Client"}</button>
                      <button type="button" onClick={() => handleRemoveClient(selectedClient)} style={{ padding: "6px 11px", borderRadius: 8, border: "1px solid #FECDD3", background: "#FFF1F2", color: "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Remove Account</button>
                    </div>
                  </div>
                  {showBuyForm && (
                    <form onSubmit={handleAddClientStock} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(100px,1fr))", gap: 8, marginBottom: 12, background: "#F5F3FF", padding: 10, borderRadius: 10 }}>
                      <input required placeholder="Symbol" value={buySym} onChange={(e) => setBuySym(e.target.value.toUpperCase())} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input required type="number" placeholder="Qty" value={buyQty} onChange={(e) => setBuyQty(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input required type="number" step="0.01" placeholder="Buy ₹" value={buyPrice} onChange={(e) => setBuyPrice(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input type="date" value={buyDate} onChange={(e) => setBuyDate(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input type="number" step="0.01" placeholder="SL ₹" value={buySl} onChange={(e) => setBuySl(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <input type="number" step="0.01" placeholder="Target ₹" value={buyTgt} onChange={(e) => setBuyTgt(e.target.value)} style={{ padding: 7, borderRadius: 8, border: "1px solid #CBD5E1" }} />
                      <button type="submit" style={{ padding: 7, borderRadius: 8, border: "none", background: "#059669", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Save</button>
                    </form>
                  )}
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "right" }}><th style={{ padding: 8, textAlign: "left" }}>Symbol</th><th style={{ padding: 8 }}>Qty</th><th style={{ padding: 8 }}>Avg Rate</th><th style={{ padding: 8 }}>Invested</th><th style={{ padding: 8 }}>Unrealized P&amp;L</th><th style={{ padding: 8 }}>Actions</th></tr></thead>
                    <tbody>
                      {clientHoldings.map((h) => (
                        <tr key={h.id} style={{ borderTop: "1px solid #F1F5F9", textAlign: "right" }}>
                          <td style={{ padding: 8, textAlign: "left", fontWeight: 700, color: "#4C1D95" }}>{h.symbol}</td>
                          <td style={{ padding: 8 }}>{h.quantity}</td>
                          <td style={{ padding: 8 }}>₹{Number(h.avg_buy_price).toFixed(2)}</td>
                          <td style={{ padding: 8, fontWeight: 700 }}>₹{Number(h.invested_value ?? h.quantity * h.avg_buy_price).toLocaleString("en-IN")}</td>
                          <td style={{ padding: 8, fontWeight: 700, color: Number(h.pnl || 0) >= 0 ? "#059669" : "#E11D48" }}>₹{Number(h.pnl || 0).toLocaleString("en-IN")} ({h.pnl_pct || 0}%)</td>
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

              {/* 2. Portfolio Valuation (CAGR % + XIRR %) */}
              {reportView === "Portfolio Valuation" && selectedClient && (
                <div style={cardStyle}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#4C1D95", marginBottom: 12 }}>Portfolio Valuation — {selectedClient.full_name}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10, marginBottom: 14 }}>
                    <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 10 }}><div style={{ fontSize: 10.5, color: "#64748B", fontWeight: 700 }}>INVESTED</div><div style={{ fontSize: 18, fontWeight: 800 }}>₹{totalInvested.toLocaleString("en-IN")}</div></div>
                    <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 10 }}><div style={{ fontSize: 10.5, color: "#64748B", fontWeight: 700 }}>CURRENT VALUE</div><div style={{ fontSize: 18, fontWeight: 800 }}>₹{totalCurrent.toLocaleString("en-IN")}</div></div>
                    <div style={{ background: "#F5F3FF", padding: 12, borderRadius: 10 }}><div style={{ fontSize: 10.5, color: "#6D28D9", fontWeight: 700 }}>WEIGHTED CAGR %</div><div style={{ fontSize: 18, fontWeight: 800, color: weightedCagr >= 0 ? "#059669" : "#E11D48" }}>{weightedCagr.toFixed(2)}%</div></div>
                    <div style={{ background: "#ECFDF5", padding: 12, borderRadius: 10 }}><div style={{ fontSize: 10.5, color: "#047857", fontWeight: 700 }}>EST. XIRR %</div><div style={{ fontSize: 18, fontWeight: 800, color: weightedCagr >= 0 ? "#059669" : "#E11D48" }}>{weightedCagr.toFixed(2)}%</div></div>
                  </div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "right" }}><th style={{ padding: 8, textAlign: "left" }}>Symbol</th><th style={{ padding: 8 }}>Days Held</th><th style={{ padding: 8 }}>Buy ₹</th><th style={{ padding: 8 }}>CMP ₹</th><th style={{ padding: 8 }}>Current Val</th><th style={{ padding: 8 }}>CAGR %</th></tr></thead>
                    <tbody>
                      {clientHoldings.map((h) => (
                        <tr key={h.id} style={{ borderTop: "1px solid #F1F5F9", textAlign: "right" }}>
                          <td style={{ padding: 8, textAlign: "left", fontWeight: 700, color: "#4C1D95" }}>{h.symbol}</td>
                          <td style={{ padding: 8 }}>{h.days_held ?? 1}d</td>
                          <td style={{ padding: 8 }}>₹{Number(h.avg_buy_price).toFixed(2)}</td>
                          <td style={{ padding: 8 }}>₹{Number(h.cmp || h.avg_buy_price).toFixed(2)}</td>
                          <td style={{ padding: 8, fontWeight: 700 }}>₹{Number(h.current_value ?? h.quantity * h.avg_buy_price).toLocaleString("en-IN")}</td>
                          <td style={{ padding: 8, fontWeight: 700, color: Number(h.cagr_pct || 0) >= 0 ? "#059669" : "#E11D48" }}>{Number(h.cagr_pct || 0).toFixed(2)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 3. Risk Profile (Riskometer + Manual Override) */}
              {reportView === "Risk Profile" && selectedClient && (
                <div style={cardStyle}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#4C1D95", marginBottom: 12 }}>Risk Profile &amp; Riskometer — {selectedClient.full_name}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 16, alignItems: "center" }}>
                    <div style={{ background: "#F8FAFC", borderRadius: 12, padding: 16, border: "1px solid #E2E8F0" }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "#64748B", marginBottom: 8 }}>CLIENT RISKOMETER SCORE: {riskScore}/100 ({selectedClient.risk_tag})</div>
                      <div style={{ height: 14, borderRadius: 999, background: "linear-gradient(90deg,#059669 0%,#F59E0B 50%,#E11D48 100%)", position: "relative" }}>
                        <div style={{ position: "absolute", top: -4, left: `${Math.min(96, Math.max(2, riskScore))}%`, width: 10, height: 22, borderRadius: 4, background: "#1E1B4B", transform: "translateX(-50%)" }} />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "#64748B", marginTop: 6 }}>
                        <span>Low</span><span>Moderate</span><span>High / Aggressive</span>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <label style={{ fontSize: 11.5, fontWeight: 700, color: "#334155" }}>Manual Firm Override</label>
                      <div style={{ display: "flex", gap: 8 }}>
                        <select value={manualRisk} onChange={(e) => setManualRisk(e.target.value)} style={{ flex: 1, padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }}>
                          <option value="Conservative">Conservative</option>
                          <option value="Moderate">Moderate</option>
                          <option value="Growth">Growth</option>
                          <option value="Aggressive">Aggressive</option>
                        </select>
                        <button type="button" onClick={() => handleSaveManualRisk(selectedClient)} style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "linear-gradient(135deg,#4C1D95,#7C3AED)", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. Portfolio Summary (Allocation Weights) */}
              {reportView === "Portfolio Summary" && selectedClient && (
                <div style={cardStyle}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#4C1D95", marginBottom: 12 }}>Portfolio Summary &amp; Allocation — {selectedClient.full_name}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10, marginBottom: 14 }}>
                    <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 10 }}><div style={{ fontSize: 10.5, color: "#64748B", fontWeight: 700 }}>HOLDINGS</div><div style={{ fontSize: 18, fontWeight: 800 }}>{clientHoldings.length} Stocks</div></div>
                    <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 10 }}><div style={{ fontSize: 10.5, color: "#64748B", fontWeight: 700 }}>TOTAL VALUE</div><div style={{ fontSize: 18, fontWeight: 800 }}>₹{totalCurrent.toLocaleString("en-IN")}</div></div>
                    <div style={{ background: "#F8FAFC", padding: 12, borderRadius: 10 }}><div style={{ fontSize: 10.5, color: "#64748B", fontWeight: 700 }}>NET P&amp;L</div><div style={{ fontSize: 18, fontWeight: 800, color: totalPnl >= 0 ? "#059669" : "#E11D48" }}>₹{totalPnl.toLocaleString("en-IN")}</div></div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {clientHoldings.map((h) => {
                      const val = Number(h.current_value ?? h.quantity * h.avg_buy_price);
                      const wt = totalCurrent > 0 ? (val / totalCurrent) * 100 : 0;
                      return (
                        <div key={h.id}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, marginBottom: 3 }}>
                            <span>{h.symbol} ({h.quantity} qty)</span>
                            <span>{wt.toFixed(1)}% • ₹{val.toLocaleString("en-IN")}</span>
                          </div>
                          <div style={{ height: 8, borderRadius: 999, background: "#E2E8F0", overflow: "hidden" }}>
                            <div style={{ width: `${Math.min(100, wt)}%`, height: "100%", background: "linear-gradient(90deg,#4C1D95,#7C3AED)" }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 5. Fund Summary */}
              {reportView === "Fund Summary" && (
                <div style={cardStyle}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#4C1D95", marginBottom: 10 }}>Fund / Stock Summary (Across Firm Clients)</div>
                  <form onSubmit={runFundSummarySearch} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                    <input value={fundSearchQuery} onChange={(e) => setFundSearchQuery(e.target.value)} placeholder="Search stock symbol or fund name (e.g. TCS, CDSL)..." style={{ flex: 1, padding: 9, borderRadius: 10, border: "1px solid #CBD5E1", fontSize: 13 }} />
                    <button type="submit" disabled={fundLoading} style={{ padding: "9px 16px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#4C1D95,#7C3AED)", color: "#fff", fontWeight: 700, cursor: "pointer" }}>{fundLoading ? "Searching..." : "Search"}</button>
                  </form>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "right" }}><th style={{ padding: 8, textAlign: "left" }}>Client</th><th style={{ padding: 8, textAlign: "left" }}>Symbol</th><th style={{ padding: 8 }}>Qty</th><th style={{ padding: 8 }}>Buy ₹</th><th style={{ padding: 8 }}>CMP ₹</th><th style={{ padding: 8 }}>Holding Amt</th><th style={{ padding: 8 }}>Net P&amp;L</th></tr></thead>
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

              {/* 6. Transaction View */}
              {reportView === "Transaction View" && selectedClient && (
                <div style={cardStyle}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "#4C1D95", marginBottom: 10 }}>Transaction History — {selectedClient.full_name}</div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "right" }}><th style={{ padding: 8, textAlign: "left" }}>Date</th><th style={{ padding: 8, textAlign: "left" }}>Symbol</th><th style={{ padding: 8, textAlign: "left" }}>Action</th><th style={{ padding: 8 }}>Qty</th><th style={{ padding: 8 }}>Price</th><th style={{ padding: 8 }}>Realized P&amp;L</th></tr></thead>
                    <tbody>
                      {clientTxns.length === 0 ? (
                        <tr><td colSpan={6} style={{ padding: 16, textAlign: "center", color: "#64748B" }}>No transactions logged yet. Any new Buy / Add / Trim / Exit will appear here automatically.</td></tr>
                      ) : (
                        clientTxns.map((tx: any, i: number) => (
                          <tr key={tx.id || i} style={{ borderTop: "1px solid #F1F5F9", textAlign: "right" }}>
                            <td style={{ padding: 8, textAlign: "left" }}>{tx.trade_date || String(tx.executed_at || "").slice(0, 10)}</td>
                            <td style={{ padding: 8, textAlign: "left", fontWeight: 700 }}>{tx.symbol}</td>
                            <td style={{ padding: 8, textAlign: "left" }}>{tx.trade_type || tx.action}</td>
                            <td style={{ padding: 8 }}>{tx.qty_sold}</td>
                            <td style={{ padding: 8 }}>₹{tx.sell_price || tx.avg_buy_price}</td>
                            <td style={{ padding: 8, fontWeight: 700, color: Number(tx.realized_pnl || 0) >= 0 ? "#059669" : "#E11D48" }}>₹{Number(tx.realized_pnl || 0).toLocaleString("en-IN")}</td>
                          </tr>
                        ))
                      )}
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
              <input
                value={alertSearch}
                onChange={(e) => setAlertSearch(e.target.value)}
                placeholder="Search ticker, company, or news..."
                style={{ flex: 1, minWidth: 220, padding: 9, borderRadius: 10, border: "1px solid #CBD5E1" }}
              />
              <select
                value={alertSector}
                onChange={(e) => setAlertSector(e.target.value)}
                style={{ padding: 9, borderRadius: 10, border: "1px solid #CBD5E1" }}
              >
                <option value="ALL">All Sectors</option>
                <option value="PHARMA">Pharma / Healthcare</option>
                <option value="IT">IT / Tech</option>
                <option value="AUTO">Auto &amp; Ancillaries</option>
                <option value="BANK">Banking / NBFC</option>
                <option value="CHEMICAL">Chemicals</option>
                <option value="FMCG">FMCG / Food</option>
                <option value="CEMENT">Cement / Infra</option>
              </select>
            </div>

            {filteredAlerts.length === 0 ? (
              <div style={{ ...cardStyle, textAlign: "center", color: "#64748B", fontSize: 13 }}>
                No alerts match <strong>{alertSector === "ALL" ? "your search" : alertSector}</strong>. Try switching back to All Sectors.
              </div>
            ) : (
              filteredAlerts.map((a, idx) => {
                const key = a.id || a.symbol || String(idx);
                const ts = a.created_at ? new Date(a.created_at).toLocaleString("en-IN") : "Live";
                return (
                  <div key={key} style={cardStyle}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <strong style={{ color: "#5B21B6", fontSize: 14.5 }}>{a.symbol} • {a.verdict}</strong>
                        <span style={{ fontSize: 11, color: "#64748B", marginLeft: 8 }}>{ts}</span>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {flags.check_mf && (
                          <button
                            type="button"
                            onClick={() => openAlertMfCheck(a.symbol)}
                            style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #7C3AED", background: "#EDE9FE", color: "#4C1D95", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                          >
                            Check MF
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openAlertAiSummary(a)}
                          style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #A78BFA", background: "#F5F3FF", color: "#5B21B6", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                        >
                          AI Summary
                        </button>
                        <button
                          type="button"
                          onClick={() => openAlertFullNews(a.symbol)}
                          style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #CBD5E1", background: "#fff", color: "#334155", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                        >
                          Full News
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDismissAlert(a.id)}
                          style={{ padding: "5px 10px", borderRadius: 8, border: "1px solid #FECDD3", background: "#FFF1F2", color: "#BE123C", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: 12.5, color: "#334155", marginTop: 6, whiteSpace: "pre-line" }}>{a.catalyst_thesis}</div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* ==================== INSTITUTIONAL TAB ==================== */}
        {activeTab === "INSTITUTIONAL" && flags.institutional && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
              <div style={cardStyle}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>INDIA VIX</div><div style={{ fontSize: 22, fontWeight: 800 }}>{instData?.india_vix?.value ?? "--"}</div></div>
              <div style={cardStyle}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>FII NET CASH</div><div style={{ fontSize: 22, fontWeight: 800 }}>₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr</div></div>
              <div style={cardStyle}><div style={{ fontSize: 10.5, fontWeight: 700, color: "#6D28D9" }}>DII NET CASH</div><div style={{ fontSize: 22, fontWeight: 800 }}>₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr</div></div>
            </div>
            <div style={{ ...cardStyle, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95" }}><th style={{ padding: 10, textAlign: "left" }}>Sector</th>{["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <th key={tf} style={{ padding: 10, textAlign: "right" }}>{tf}</th>)}</tr></thead>
                <tbody>{(instData?.sector_matrix || []).map((r: any) => <tr key={r.sector} style={{ borderTop: "1px solid #F1F5F9" }}><td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{r.sector}</td>{["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <td key={tf} style={{ padding: 10, textAlign: "right", fontWeight: 700, color: Number(r[tf] ?? 0) >= 0 ? "#059669" : "#E11D48" }}>{r[tf]}%</td>)}</tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==================== SMART MONEY TAB (MF DIRECTORY + OVERLAP) ==================== */}
        {activeTab === "SMART_MONEY" && flags.smart_money && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ ...cardStyle, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#5B21B6" }}>Smart Money Overlap &amp; Mutual Fund Directory</div>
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

            {/* Tracked Mutual Funds Directory (with Stock Count per Fund) */}
            <div style={cardStyle}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#4C1D95", marginBottom: 10, textTransform: "uppercase" }}>
                Tracked Mutual Funds ({mfDirectory.length}) — {smCap === "ALL" ? "All Categories" : smCap}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 10 }}>
                {mfDirectory.length === 0 ? (
                  <div style={{ fontSize: 12, color: "#64748B" }}>No Mutual Funds found for this cap filter.</div>
                ) : (
                  mfDirectory.map((f: any, idx: number) => (
                    <div key={f.id || idx} style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 10, background: "#F8FAFC" }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5, color: "#1E1B4B" }}>{f.fund_name}</div>
                      <div style={{ fontSize: 11, color: "#64748B", marginTop: 3 }}>
                        {f.category || "MF"} • {f.style || "Blended"} • <strong>{f.stock_count ?? 0} stocks</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div style={{ ...cardStyle, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95" }}><th style={{ padding: 10, textAlign: "left" }}>Symbol</th><th style={{ padding: 10, textAlign: "left" }}>Cap</th><th style={{ padding: 10, textAlign: "right" }}>Funds</th><th style={{ padding: 10, textAlign: "right" }}>G / M / V</th><th style={{ padding: 10, textAlign: "right" }}>Avg Wt %</th><th style={{ padding: 10, textAlign: "left" }}>Conviction</th><th style={{ padding: 10, textAlign: "center" }}>Check</th></tr></thead>
                <tbody>
                  {smRows.map((row: any) => (
                    <tr key={row.symbol} style={{ borderTop: "1px solid #F1F5F9" }}>
                      <td style={{ padding: 10, fontWeight: 700, color: "#5B21B6" }}>{row.symbol}</td>
                      <td style={{ padding: 10, fontSize: 11, fontWeight: 700, color: "#475569" }}>{row.cap_tier || row.category || "NSE"}</td>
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

        {/* ==================== SCREENER TAB (SCREENER.IN STYLE LAYOUT) ==================== */}
        {activeTab === "SCREENER" && flags.screener && (
          <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <form onSubmit={runScreenerDossier} style={{ ...cardStyle, display: "flex", gap: 8 }}>
              <input value={scrSymbol} onChange={(e) => setScrSymbol(e.target.value)} placeholder="Enter NSE ticker (e.g. TCS, CDSL, POLYCAB)..." style={{ flex: 1, padding: 9, borderRadius: 10, border: "1px solid #CBD5E1" }} />
              <button type="submit" disabled={scrLoading} style={{ padding: "9px 18px", borderRadius: 10, border: "none", background: "linear-gradient(135deg,#4C1D95,#7C3AED)", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
                {scrLoading ? "Fetching..." : "Run Dossier"}
              </button>
            </form>

            {scrData && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={cardStyle}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
                    <h2 style={{ margin: 0, color: "#1E1B4B", fontSize: 22 }}>{scrData.symbol}</h2>
                    <div style={{ fontSize: 18, fontWeight: 800, color: "#5B21B6" }}>₹{scrData.current_price}</div>
                  </div>
                  {scrData.about && <p style={{ fontSize: 12.5, color: "#475569", marginTop: 8, lineHeight: 1.55 }}>{scrData.about}</p>}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 10, marginTop: 14 }}>
                    {[
                      ["Market Cap", `₹${Number(scrData.market_cap_cr || 0).toLocaleString("en-IN")} Cr`],
                      ["Stock P/E", scrData.pe],
                      ["PEG Ratio", scrData.peg],
                      ["ROCE", `${scrData.roce}%`],
                      ["Debt to Equity", scrData.debt_to_equity],
                      ["OPM %", `${scrData.opm}%`],
                      ["Sales Growth", `${scrData.yoy_sales_growth}%`],
                      ["Profit Growth", `${scrData.yoy_profit_growth}%`],
                      ["CFO Last Year", `₹${Number(scrData.cfo_last_year || 0).toLocaleString("en-IN")} Cr`],
                      ["PAT Last Year", `₹${Number(scrData.pat_last_year || 0).toLocaleString("en-IN")} Cr`],
                      ["Promoter Holding", `${scrData.promoter_holding_pct}%`],
                      ["Promoter Pledge", `${scrData.promoter_pledge_pct}%`],
                      ["52W High", `₹${scrData.high_52w}`],
                      ["50 DMA / 200 DMA", `₹${scrData.dma_50} / ₹${scrData.dma_200}`],
                    ].map(([k, v]) => (
                      <div key={String(k)} style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: 10 }}>
                        <div style={{ fontSize: 10.5, color: "#64748B", fontWeight: 700 }}>{k}</div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: "#0F172A", marginTop: 2 }}>{v}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {scrBench?.stocks?.[0] && (
                  <div style={{ ...cardStyle, overflowX: "auto" }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: "#4C1D95", marginBottom: 8 }}>3Y Benchmark Comparison vs Nifty 50 &amp; Sensex</div>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                      <thead><tr style={{ background: "#F5F3FF" }}><th style={{ padding: 8, textAlign: "left" }}>Ticker</th>{["1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <th key={tf} style={{ padding: 8, textAlign: "right" }}>{tf}</th>)}</tr></thead>
                      <tbody>
                        {["NIFTY_50", "SENSEX"].map((k) => <tr key={k}><td style={{ padding: 8, fontWeight: 700 }}>{k.replace("_", " ")}</td>{["1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <td key={tf} style={{ padding: 8, textAlign: "right" }}>{scrBench.benchmarks?.[k]?.[tf] ?? "—"}%</td>)}</tr>)}
                        <tr><td style={{ padding: 8, fontWeight: 800, color: "#5B21B6" }}>{scrBench.stocks[0].symbol}</td>{["1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <td key={tf} style={{ padding: 8, textAlign: "right", fontWeight: 700, color: Number(scrBench.stocks[0].returns?.[tf] ?? 0) >= 0 ? "#059669" : "#E11D48" }}>{scrBench.stocks[0].returns?.[tf] ?? "—"}%</td>)}</tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Trim / Edit Modal */}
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

      {/* Dedicated Popups: Check MF / AI Summary / Full News */}
      {infoModal && (
        <div onClick={() => setInfoModal(null)} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(15,23,42,0.72)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 620, maxHeight: "84vh", overflowY: "auto", background: "#fff", borderRadius: 16, padding: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E2E8F0", paddingBottom: 10, marginBottom: 14 }}>
              <strong style={{ fontSize: 16, color: "#1E1B4B" }}>
                {infoModal.symbol} — {infoModal.type === "MF_CHECK" ? "Mutual Fund Overlap Details" : infoModal.type === "AI_SUMMARY" ? "AI News Summary" : "Full News"}
              </strong>
              <button onClick={() => setInfoModal(null)} style={{ border: "none", background: "none", fontSize: 18, cursor: "pointer" }}>✕</button>
            </div>

            {infoModal.loading ? (
              <div style={{ padding: "24px 0", textAlign: "center", color: "#64748B" }}>Loading...</div>
            ) : infoModal.type === "MF_CHECK" ? (
              <div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, marginBottom: 14 }}>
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
                {(infoModal.data?.funds || []).length > 0 ? (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                    <thead><tr style={{ background: "#F5F3FF", color: "#4C1D95", textAlign: "left" }}><th style={{ padding: 8 }}>Mutual Fund Name</th><th style={{ padding: 8 }}>Strategy</th><th style={{ padding: 8, textAlign: "right" }}>Weight %</th></tr></thead>
                    <tbody>
                      {infoModal.data.funds.map((f: any, i: number) => (
                        <tr key={i} style={{ borderTop: "1px solid #F1F5F9" }}>
                          <td style={{ padding: 8, fontWeight: 700 }}>{f.fund_name}</td>
                          <td style={{ padding: 8 }}>{f.style || "—"}</td>
                          <td style={{ padding: 8, textAlign: "right", fontWeight: 700 }}>{f.weight_pct ?? 0}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ fontSize: 12.5, color: "#64748B" }}>No individual fund breakdown returned for this stock.</div>
                )}
              </div>
            ) : infoModal.type === "AI_SUMMARY" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
                <div style={{ background: "#ECFDF5", border: "1px solid #6EE7B7", borderRadius: 10, padding: 12 }}>
                  <strong style={{ color: "#065F46" }}>Impact: {infoModal.data?.impact_tag || "NEUTRAL"}</strong>
                  <div style={{ marginTop: 4 }}>{infoModal.data?.one_line_verdict}</div>
                </div>
                {infoModal.data?.exact_trigger_headline && <div><strong>Trigger:</strong> {infoModal.data.exact_trigger_headline}</div>}
                {infoModal.data?.what_actually_happened && <div><strong>Summary:</strong> {infoModal.data.what_actually_happened}</div>}
                {Array.isArray(infoModal.data?.why_system_flagged_it) && (
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {infoModal.data.why_system_flagged_it.map((r: string, i: number) => <li key={i}>{r}</li>)}
                  </ul>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {(infoModal.data || []).length === 0 ? (
                  <div style={{ fontSize: 12.5, color: "#64748B" }}>No recent news articles found.</div>
                ) : (
                  (infoModal.data || []).map((art: any, idx: number) => (
                    <div key={idx} style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 12, background: "#F8FAFC" }}>
                      <div style={{ fontWeight: 700, color: "#1E1B4B", fontSize: 13 }}>{art.title}</div>
                      {art.published && <div style={{ fontSize: 10.5, color: "#64748B", marginTop: 2 }}>{art.published}</div>}
                      {art.summary && <p style={{ fontSize: 12.5, color: "#334155", margin: "6px 0 0", lineHeight: 1.5 }}>{art.summary}</p>}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <GlobalFooter theme="light" />
    </div>
  );
}
