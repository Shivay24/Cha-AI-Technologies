"use client";

import React, { useState, useEffect, useCallback } from "react";

const ENGINE_URL =
  process.env.NEXT_PUBLIC_QUANT_ENGINE_URL || "https://cha-ai-technologies.onrender.com";

type AdminTab =
  | "COMMAND"
  | "CLIENTS"
  | "SEARCH"
  | "RESEARCH"
  | "SCREENER"
  | "WATCHLIST"
  | "NEWS"
  | "ALERTS"
  | "INSTITUTIONAL"
  | "COMPLIANCE"
  | "SYSTEM";

export default function SuperAdminPortal() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [totpCode, setTotpCode] = useState("");
  const [authError, setAuthError] = useState("");

  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [tab, setTab] = useState<AdminTab>("COMMAND");
  const [loading, setLoading] = useState(false);

  // S1-S5 States
  const [overview, setOverview] = useState<any>(null);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>("");
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [clientDetail, setClientDetail] = useState<any>(null);
  const [metaForm, setMetaForm] = useState<any>({});
  const [savingMeta, setSavingMeta] = useState(false);

  const [modelTargets, setModelTargets] = useState<any[]>([]);
  const [newTarget, setNewTarget] = useState({
    symbol: "",
    sector: "OTHER",
    target_weight_pct: "5",
    rating: "BUY",
    buy_zone: "",
    hard_stop_loss: "0",
    target_1y: "0",
    client_thesis: "",
    internal_notes: "",
  });

  // Benchmark Test inside Research Desk
  const [benchSymbol, setBenchSymbol] = useState("");
  const [benchResult, setBenchResult] = useState<any>(null);
  const [benchLoading, setBenchLoading] = useState(false);

  // Native F1, F5, F6, F7, F8 States
  const [screenerData, setScreenerData] = useState<any[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [newWatchSym, setNewWatchSym] = useState("");
  const [newsItems, setNewsItems] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [instData, setInstData] = useState<any>(null);

  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSymbol, setSearchSymbol] = useState("");
  const [searchDays, setSearchDays] = useState<number>(0);
  const [searchFrom, setSearchFrom] = useState("");
  const [searchTo, setSearchTo] = useState("");
  const [searchMinDeployed, setSearchMinDeployed] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const runUniversalSearch = useCallback(async () => {
    setSearchLoading(true);
    try {
      const qs = new URLSearchParams();
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());
      if (searchSymbol.trim()) qs.set("symbol", searchSymbol.trim());
      if (searchDays > 0) qs.set("days", String(searchDays));
      if (searchFrom) qs.set("date_from", searchFrom);
      if (searchTo) qs.set("date_to", searchTo);
      if (Number(searchMinDeployed) > 0) qs.set("min_deployed_pct", String(Number(searchMinDeployed)));

      const res = await fetch(`${ENGINE_URL}/super-admin/api/search?${qs.toString()}`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const d = await res.json();
        setSearchResults(d.results || []);
      }
    } catch {}
    setSearchLoading(false);
  }, [searchQuery, searchSymbol, searchDays, searchFrom, searchTo, searchMinDeployed]);

  useEffect(() => {
    if (!authed || tab !== "SEARCH") return;
    const t = setTimeout(() => {
      runUniversalSearch();
    }, 250);
    return () => clearTimeout(t);
  }, [authed, tab, runUniversalSearch]);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("CHA_SA_THEME");
      if (saved === "light" || saved === "dark") setTheme(saved);
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (typeof window !== "undefined") localStorage.setItem("CHA_SA_THEME", next);
  };

  const getToken = () =>
    typeof window !== "undefined" ? sessionStorage.getItem("CHA_SUPER_ADMIN_TOKEN") || "" : "";

  const authHeaders = (extra: Record<string, string> = {}) => {
    const t = getToken();
    return {
      ...extra,
      ...(t ? { Authorization: `Bearer ${t}` } : {}),
    };
  };

  const fmtInr = (v: number) =>
    `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/overview`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.status === 401) {
        if (typeof window !== "undefined") sessionStorage.removeItem("CHA_SUPER_ADMIN_TOKEN");
        setAuthed(false);
        setChecking(false);
        setLoading(false);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setOverview(data);
        setAuthed(true);
      }
    } catch {}
    setLoading(false);
    setChecking(false);
  }, []);

  const fetchModelTargets = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/model-portfolio`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setModelTargets(data.targets || []);
      }
    } catch {}
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/audit-logs?limit=60`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.logs || []);
      }
    } catch {}
  }, []);

  const fetchScreener = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/screen/master`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const d = await res.json();
        setScreenerData(d.context_passed || d.passed || d.universe_scanned || []);
      }
    } catch {}
    setLoading(false);
  }, []);

  const fetchWatchlist = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/watchlist`);
      if (res.ok) {
        const d = await res.json();
        setWatchlist(Array.isArray(d.symbols) ? d.symbols : []);
      }
    } catch {}
  }, []);

  const saveWatchlist = async (next: string[]) => {
    setWatchlist(next);
    await fetch(`${ENGINE_URL}/watchlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbols: next }),
    });
    showToast("Watchlist updated.");
  };

  const fetchNews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/news/auto-pulse`);
      if (res.ok) {
        const d = await res.json();
        setNewsItems(d.raw_headlines || d.stage1_candidates || []);
      }
    } catch {}
    setLoading(false);
  }, []);

  const fetchAlerts = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/alerts`);
      if (res.ok) {
        const d = await res.json();
        setAlerts(d.alerts || []);
      }
    } catch {}
  }, []);

  const fetchInstitutional = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/institutional/overview`);
      if (res.ok) {
        setInstData(await res.json());
      }
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (!authed) return;
    if (tab === "RESEARCH") fetchModelTargets();
    if (tab === "COMPLIANCE") fetchAuditLogs();
    if (tab === "SCREENER" && screenerData.length === 0) fetchScreener();
    if (tab === "WATCHLIST") fetchWatchlist();
    if (tab === "NEWS" && newsItems.length === 0) fetchNews();
    if (tab === "ALERTS") fetchAlerts();
    if (tab === "INSTITUTIONAL" && !instData) fetchInstitutional();
  }, [
    authed,
    tab,
    fetchModelTargets,
    fetchAuditLogs,
    fetchScreener,
    fetchWatchlist,
    fetchNews,
    fetchAlerts,
    fetchInstitutional,
    screenerData.length,
    newsItems.length,
    instData,
  ]);

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/verify-totp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(d.detail || "Invalid 6-digit TOTP code.");
        return;
      }
      if (d.token && typeof window !== "undefined") {
        sessionStorage.setItem("CHA_SUPER_ADMIN_TOKEN", d.token);
      }
      setAuthed(true);
      setTotpCode("");
      await fetchOverview();
    } catch {
      setAuthError("Unable to reach Render backend.");
    }
  };

  const openClientDetail = async (clientRow: any) => {
    const ownerId = clientRow.owner_id;
    const profileId = clientRow.profile_id || "";
    setSelectedOwnerId(ownerId);
    setSelectedClient(clientRow);
    setTab("CLIENTS");
    try {
      const qs = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : "";
      const res = await fetch(`${ENGINE_URL}/super-admin/api/client/${ownerId}${qs}`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setClientDetail(data);
        setMetaForm(data.internal_metadata || {});
      } else {
        setClientDetail({ holdings: [], internal_metadata: {}, portfolio: { summary: {} } });
      }
    } catch {
      setClientDetail({ holdings: [], internal_metadata: {}, portfolio: { summary: {} } });
    }
  };

  const generateClientStatementPdf = () => {
    if (!selectedClient || !clientDetail) {
      showToast("Please select a client first.");
      return;
    }

    const holdings: any[] = clientDetail.holdings || clientDetail.portfolio?.holdings || [];
    const tradeHistory: any[] = clientDetail.portfolio?.trade_history || [];
    const summary: any = clientDetail.portfolio?.summary || {};
    const cName = selectedClient.full_name || selectedClient.email || "Portfolio Owner";
    const cEmail = selectedClient.email || "";
    const now = new Date();
    const stmtDate = now.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    const fmt2 = (v: number) =>
      `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmtSign = (v: number) => `${v >= 0 ? "+" : "-"}${fmt2(Math.abs(v))}`;

    const corpus = Number(summary.total_corpus ?? selectedClient.corpus ?? 0);
    const invested = Number(summary.invested_value ?? selectedClient.invested ?? 0);
    const current = Number(summary.current_value ?? selectedClient.current ?? 0);
    const cash = Number(summary.cash_available ?? selectedClient.cash ?? corpus - invested);
    const uPnl = Number(summary.unrealized_pnl ?? selectedClient.pnl ?? current - invested);
    const uPnlPct = invested > 0 ? (uPnl / invested) * 100 : 0;
    const uCapPct = corpus > 0 ? (uPnl / corpus) * 100 : 0;
    const realizedPnl = Number(summary.realized_pnl ?? 0);
    const dayPnl = Number(summary.day_pnl ?? holdings.reduce((s, h) => s + Number(h.day_pnl || 0), 0));
    const dayPnlPct = current > 0 ? (dayPnl / current) * 100 : 0;
    const deployedPct = corpus > 0 ? Math.round((invested / corpus) * 100) : 0;

    // Average holding days
    const daysList = holdings.map((h) => {
      const d = h.opened_at || h.trade_date;
      if (!d) return 30;
      const diff = Math.max(1, Math.round((now.getTime() - new Date(d).getTime()) / 86400000));
      return diff;
    });
    const avgDays = daysList.length ? Math.round(daysList.reduce((a, b) => a + b, 0) / daysList.length) : 0;

    // Tax & Charges Simulation (FY 2026-27: STCG 20% + 4% Cess, LTCG 12.5% above 1.25L + 4% Cess)
    let totalCharges = 0;
    let totalStcg = 0;
    let totalLtcg = 0;
    const taxRows = holdings.map((h) => {
      const opened = h.opened_at || h.trade_date;
      const heldDays = opened ? Math.max(1, Math.round((now.getTime() - new Date(opened).getTime()) / 86400000)) : 30;
      const isLtcg = heldDays >= 365;
      const grossPnl = Number(h.pnl || 0);
      const val = Number(h.current_value || 0);
      const estCharges = Math.round((val * 0.002 + 15.93) * 100) / 100;
      totalCharges += estCharges;
      if (isLtcg) totalLtcg += grossPnl;
      else totalStcg += grossPnl;
      const standaloneTax =
        grossPnl > 0 ? grossPnl * (isLtcg ? 0.13 : 0.208) : 0;
      const netPnl = grossPnl - estCharges - standaloneTax;
      return {
        symbol: h.symbol,
        heldDays,
        gainClass: isLtcg ? "LTCG (12.5%)" : "STCG (20%)",
        grossPnl,
        estCharges,
        standaloneTax,
        netPnl,
      };
    });

    const netSettledPnl = uPnl + realizedPnl;
    const taxableStcg = Math.max(0, totalStcg + Math.min(0, realizedPnl));
    const taxableLtcg = Math.max(0, totalLtcg - 125000);
    const estTotalTax = (taxableStcg * 0.2 + taxableLtcg * 0.125) * 1.04;
    const finalNetInHand = netSettledPnl - totalCharges - estTotalTax;

    const realizedGain = tradeHistory.reduce((s, t) => s + (Number(t.realized_pnl || 0) > 0 ? Number(t.realized_pnl) : 0), 0);
    const realizedLoss = tradeHistory.reduce((s, t) => s + (Number(t.realized_pnl || 0) < 0 ? Number(t.realized_pnl) : 0), 0);

    const activeRowsHtml = holdings
      .map((h) => {
        const entryDate = (h.opened_at || h.trade_date || "").toString().slice(0, 10) || "—";
        const wt = corpus > 0 ? ((Number(h.current_value || 0) / corpus) * 100).toFixed(1) : "0.0";
        const pnl = Number(h.pnl || 0);
        const pnlPct = Number(h.pnl_pct || 0);
        const dPnl = Number(h.day_pnl || 0);
        const pCol = pnl >= 0 ? "#059669" : "#dc2626";
        const dCol = dPnl >= 0 ? "#059669" : "#dc2626";
        return `
          <tr>
            <td>${entryDate}</td>
            <td><strong>${h.symbol}</strong><div style="font-size:9px;color:#64748b;">${(h.thesis_note || "NSE").slice(0, 32)}</div></td>
            <td class="num">${h.quantity}</td>
            <td class="num">${fmt2(h.avg_buy_price)}</td>
            <td class="num">${fmt2(h.cmp || h.avg_buy_price)}</td>
            <td class="num">${fmt2(h.invested_value)}</td>
            <td class="num">${fmt2(h.current_value)}</td>
            <td class="num">${wt}%</td>
            <td class="num" style="color:${pCol};font-weight:700;">${fmtSign(pnl)}<br/><span style="font-size:9px;">(${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%)</span></td>
            <td class="num" style="color:${dCol};font-weight:700;">${fmtSign(dPnl)}</td>
          </tr>`;
      })
      .join("");

    const ledgerRowsHtml =
      tradeHistory.length === 0
        ? `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:12px;">No trade executions recorded yet.</td></tr>`
        : tradeHistory
            .map((t) => {
              const rp = Number(t.realized_pnl || 0);
              const col = rp < 0 ? "#dc2626" : rp > 0 ? "#059669" : "#475569";
              return `
                <tr>
                  <td>${(t.trade_date || t.executed_at || "").toString().slice(0, 10) || "—"}</td>
                  <td><strong>${t.symbol}</strong></td>
                  <td>${t.action || t.trade_type || "TRADE"}</td>
                  <td class="num">${t.qty_sold ?? t.quantity ?? 0}</td>
                  <td class="num">${fmt2(t.avg_buy_price)}</td>
                  <td class="num">${fmt2(t.sell_price ?? t.avg_buy_price)}</td>
                  <td class="num" style="color:${col};font-weight:700;">${fmtSign(rp)}</td>
                </tr>`;
            })
            .join("");

    const taxRowsHtml = taxRows
      .map(
        (r) => `
          <tr>
            <td><strong>${r.symbol}</strong></td>
            <td class="num">${r.heldDays}d</td>
            <td>${r.gainClass}</td>
            <td class="num" style="color:${r.grossPnl >= 0 ? "#059669" : "#dc2626"};font-weight:700;">${fmtSign(r.grossPnl)}</td>
            <td class="num" style="color:#dc2626;">-${fmt2(r.estCharges)}</td>
            <td class="num" style="color:#dc2626;">-${fmt2(r.standaloneTax)}</td>
            <td class="num" style="color:${r.netPnl >= 0 ? "#059669" : "#dc2626"};font-weight:700;">${fmtSign(r.netPnl)}</td>
          </tr>`
      )
      .join("");

    const win = window.open("", "_blank", "width=1050,height=800");
    if (!win) {
      showToast("Popup blocked. Allow popups to download PDF.");
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Cha-AI PMS Tech — P&L, Analytics & Tax Statement (${cName})</title>
        <style>
          body { font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: #0f172a; margin: 22px 26px; font-size: 11px; }
          .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
          .brand { font-size: 18px; font-weight: 900; color: #0f172a; letter-spacing: 0.02em; }
          .tag { font-size: 9px; font-weight: 800; color: #059669; letter-spacing: 0.12em; text-transform: uppercase; margin-top: 2px; }
          .sub { font-size: 10px; color: #475569; margin-top: 2px; }
          .kpi-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 14px; }
          .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 9px; background: #f8fafc; }
          .kpi .lbl { font-size: 8.5px; color: #64748b; font-weight: 800; text-transform: uppercase; }
          .kpi .val { font-size: 13px; font-weight: 900; margin-top: 3px; }
          .kpi .note { font-size: 8.5px; color: #475569; margin-top: 2px; }
          .sec-hdr { font-size: 11px; font-weight: 900; text-transform: uppercase; color: #0f172a; margin: 14px 0 6px; display: flex; justify-content: space-between; border-left: 3px solid #059669; padding-left: 7px; }
          table { width: 100%; border-collapse: collapse; font-size: 9.5px; margin-bottom: 10px; }
          th { background: #0f172a; color: #fff; padding: 6px 6px; text-align: left; font-size: 8.5px; text-transform: uppercase; }
          td { padding: 5.5px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
          .num { text-align: right; }
          .tot-row td { background: #f1f5f9; font-weight: 800; border-top: 1.5px solid #0f172a; }
          .tax-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 8px 0 10px; }
          .footer { margin-top: 16px; font-size: 9px; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 8px; display: flex; justify-content: space-between; }
          @media print { .no-print { display: none; } body { margin: 12px; } }
        </style>
      </head>
      <body>
        <div class="no-print" style="margin-bottom:10px;text-align:right;">
          <button onclick="window.print()" style="background:#059669;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;cursor:pointer;">
            🖨️ Print / Save as PDF
          </button>
        </div>

        <div class="hdr">
          <div>
            <div class="brand">CHA-AI PMS TECH</div>
            <div class="tag">AS SIMPLE AS A CUP OF TEA</div>
            <div class="sub">Official Portfolio Valuation, Benchmark Alpha &amp; Post-Tax P&amp;L Statement</div>
          </div>
          <div style="text-align:right;">
            <div class="sub"><strong>Account:</strong> ${cName} (${cEmail})</div>
            <div class="sub"><strong>Statement Date:</strong> ${stmtDate} IST</div>
            <div class="sub">Avg Holding: ~${avgDays} days | Positions: ${holdings.length} | KYC: ${metaForm.kyc_status || selectedClient.kyc_status || "PENDING"}</div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi">
            <div class="lbl">Total Corpus (AUM)</div>
            <div class="val">${fmt2(corpus)}</div>
            <div class="note">Deployed: ${deployedPct}% | Cash: ${fmt2(cash)}</div>
          </div>
          <div class="kpi">
            <div class="lbl">Current Value</div>
            <div class="val">${fmt2(current)}</div>
            <div class="note">Cost Basis: ${fmt2(invested)}</div>
          </div>
          <div class="kpi">
            <div class="lbl">Unrealized (Open) P&amp;L</div>
            <div class="val" style="color:${uPnl >= 0 ? "#059669" : "#dc2626"};">${fmtSign(uPnl)}</div>
            <div class="note">Dep: ${uPnlPct >= 0 ? "+" : ""}${uPnlPct.toFixed(2)}% | Cap: ${uCapPct >= 0 ? "+" : ""}${uCapPct.toFixed(2)}%</div>
          </div>
          <div class="kpi">
            <div class="lbl">Realized (Booked) P&amp;L</div>
            <div class="val" style="color:${realizedPnl >= 0 ? "#059669" : "#dc2626"};">${fmtSign(realizedPnl)}</div>
            <div class="note">1D: ${fmtSign(dayPnl)} (${dayPnlPct.toFixed(2)}%)</div>
          </div>
          <div class="kpi">
            <div class="lbl">Post-Tax Net In-Hand</div>
            <div class="val" style="color:${finalNetInHand >= 0 ? "#059669" : "#dc2626"};">${fmtSign(finalNetInHand)}</div>
            <div class="note">After Set-Off, Tax &amp; Charges</div>
          </div>
          <div class="kpi">
            <div class="lbl">Risk / Return Profile</div>
            <div class="val" style="color:#0284c7;">${uPnlPct >= 0 ? "+" : ""}${uPnlPct.toFixed(2)}%</div>
            <div class="note">${metaForm.risk_appetite || selectedClient.risk_appetite || "GROWTH"}</div>
          </div>
        </div>

        <div class="sec-hdr">
          <span>1. ACTIVE PORTFOLIO HOLDINGS (${holdings.length})</span>
          <span style="font-weight:600;color:#64748b;font-size:9px;">Mark-to-Market Live NSE Valuation</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Entry Date</th>
              <th>Instrument / Sector</th>
              <th class="num">Qty</th>
              <th class="num">Avg Buy</th>
              <th class="num">Live CMP</th>
              <th class="num">Invested</th>
              <th class="num">Market Value</th>
              <th class="num">Wt %</th>
              <th class="num">Unrealized P&amp;L</th>
              <th class="num">1D P&amp;L</th>
            </tr>
          </thead>
          <tbody>
            ${activeRowsHtml}
            <tr class="tot-row">
              <td colspan="5">TOTAL ACTIVE PORTFOLIO</td>
              <td class="num">${fmt2(invested)}</td>
              <td class="num">${fmt2(current)}</td>
              <td class="num">${deployedPct}%</td>
              <td class="num" style="color:${uPnl >= 0 ? "#059669" : "#dc2626"};">${fmtSign(uPnl)}</td>
              <td class="num" style="color:${dayPnl >= 0 ? "#059669" : "#dc2626"};">${fmtSign(dayPnl)}</td>
            </tr>
          </tbody>
        </table>

        <div class="sec-hdr">
          <span>2. REALIZED PROFIT &amp; LOSS EXECUTION LEDGER (${tradeHistory.length})</span>
          <span style="font-weight:600;color:#64748b;font-size:9px;">Gain: ${fmtSign(realizedGain)} | Loss: ${fmtSign(realizedLoss)}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Execution Date</th>
              <th>Symbol</th>
              <th>Action</th>
              <th class="num">Qty</th>
              <th class="num">Avg Cost</th>
              <th class="num">Exit / Price</th>
              <th class="num">Realized P&amp;L</th>
            </tr>
          </thead>
          <tbody>
            ${ledgerRowsHtml}
            <tr class="tot-row">
              <td colspan="6">NET BOOKED REALIZED P&amp;L</td>
              <td class="num" style="color:${realizedPnl >= 0 ? "#059669" : "#dc2626"};">${fmtSign(realizedPnl)}</td>
            </tr>
          </tbody>
        </table>

        <div class="sec-hdr">
          <span>3. TAX &amp; BROKERAGE EXIT SIMULATION (FY 2026-27 INDIAN TAX LAWS)</span>
          <span style="font-weight:600;color:#64748b;font-size:9px;">STCG 20% + 4% Cess | LTCG 12.5% above ₹1.25L + 4% Cess</span>
        </div>
        <div class="tax-grid">
          <div class="kpi"><div class="lbl">Gross Settled P&amp;L</div><div class="val">${fmtSign(netSettledPnl)}</div></div>
          <div class="kpi"><div class="lbl">Est. Statutory &amp; DP Charges</div><div class="val" style="color:#dc2626;">-${fmt2(totalCharges)}</div></div>
          <div class="kpi"><div class="lbl">Est. Tax (Post Set-Off)</div><div class="val" style="color:#dc2626;">-${fmt2(estTotalTax)}</div></div>
          <div class="kpi"><div class="lbl">Final Net In-Hand Profit</div><div class="val" style="color:${finalNetInHand >= 0 ? "#059669" : "#dc2626"};">${fmtSign(finalNetInHand)}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Symbol</th>
              <th class="num">Held</th>
              <th>Gain Class</th>
              <th class="num">Gross P&amp;L</th>
              <th class="num">Est. Charges</th>
              <th class="num">Standalone Tax</th>
              <th class="num">Net P&amp;L (After Tax)</th>
            </tr>
          </thead>
          <tbody>
            ${taxRowsHtml}
            <tr class="tot-row">
              <td colspan="3">COLLECTIVE SETTLED</td>
              <td class="num">${fmtSign(netSettledPnl)}</td>
              <td class="num" style="color:#dc2626;">-${fmt2(totalCharges)}</td>
              <td class="num" style="color:#dc2626;">-${fmt2(estTotalTax)}</td>
              <td class="num" style="color:${finalNetInHand >= 0 ? "#059669" : "#dc2626"};">${fmtSign(finalNetInHand)}</td>
            </tr>
          </tbody>
        </table>

        <div class="footer">
          <span>Generated by Cha-AI PMS Tech Quantitative Workstation</span>
          <span>*Tax estimate assumes 0 delivery brokerage &amp; FY 2026-27 resident individual rates. Verify with a CA before ITR filing.</span>
        </div>
        <script>setTimeout(() => { window.print(); }, 450);</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  const saveClientMeta = async () => {
    if (!selectedOwnerId) return;
    setSavingMeta(true);
    try {
      const res = await fetch(
        `${ENGINE_URL}/super-admin/api/client/${selectedOwnerId}/metadata`,
        {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          credentials: "include",
          body: JSON.stringify(metaForm),
        }
      );
      if (res.ok) {
        showToast("Client internal metadata saved.");
        fetchOverview();
      } else {
        showToast("Failed to save metadata.");
      }
    } finally {
      setSavingMeta(false);
    }
  };

  const saveModelTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTarget.symbol.trim()) return;
    const res = await fetch(`${ENGINE_URL}/super-admin/api/model-portfolio`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({
        ...newTarget,
        target_weight_pct: Number(newTarget.target_weight_pct || 0),
        hard_stop_loss: Number(newTarget.hard_stop_loss || 0),
        target_1y: Number(newTarget.target_1y || 0),
      }),
    });
    if (res.ok) {
      showToast(`Saved ${newTarget.symbol.toUpperCase()} to Model Portfolio.`);
      setNewTarget({
        symbol: "",
        sector: "OTHER",
        target_weight_pct: "5",
        rating: "BUY",
        buy_zone: "",
        hard_stop_loss: "0",
        target_1y: "0",
        client_thesis: "",
        internal_notes: "",
      });
      fetchModelTargets();
    }
  };

  const removeModelTarget = async (symbol: string) => {
    const res = await fetch(`${ENGINE_URL}/super-admin/api/model-portfolio/${symbol}`, {
      method: "DELETE",
      headers: authHeaders(),
      credentials: "include",
    });
    if (res.ok) {
      showToast(`Removed ${symbol} from Model Portfolio.`);
      setModelTargets((prev) => prev.filter((x) => x.symbol !== symbol));
    } else {
      showToast(`Failed to remove ${symbol}.`);
    }
  };

  const runBenchmarkTest = async (symToTest: string) => {
    const clean = symToTest.replace(".NS", "").trim().toUpperCase();
    if (!clean) return;
    setBenchSymbol(clean);
    setBenchLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/relative-performance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbols: [clean] }),
      });
      if (res.ok) {
        const d = await res.json();
        setBenchResult(d);
      } else {
        showToast("Benchmark test failed.");
      }
    } catch {
      showToast("Error reaching benchmark API.");
    }
    setBenchLoading(false);
  };

  const dismissAlert = async (id: string) => {
    const res = await fetch(`${ENGINE_URL}/alerts/${id}`, { method: "DELETE" });
    if (res.ok) {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      showToast("Alert dismissed.");
    }
  };

  const toggleClientActive = async (profileId: string, nextActive: boolean) => {
    const res = await fetch(
      `${ENGINE_URL}/super-admin/api/client/${profileId}/suspend`,
      {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ is_active: nextActive }),
      }
    );
    if (res.ok) {
      showToast(`Account ${nextActive ? "reactivated" : "suspended"}.`);
      fetchOverview();
    }
  };

  const unbindDevices = async (profileId: string) => {
    const res = await fetch(
      `${ENGINE_URL}/super-admin/api/client/${profileId}/unbind-devices`,
      { method: "POST", headers: authHeaders(), credentials: "include" }
    );
    if (res.ok) {
      showToast("All trusted devices unbound (force logout).");
      fetchOverview();
    }
  };

  const isDark = theme === "dark";
  const styles = `
    .sa-root {
      --bg: ${isDark ? "#060b14" : "#f1f5f9"};
      --card: ${isDark ? "#0d1526" : "#ffffff"};
      --card-alt: ${isDark ? "#111c33" : "#f8fafc"};
      --border: ${isDark ? "#1e293b" : "#cbd5e1"};
      --text: ${isDark ? "#e2e8f0" : "#0f172a"};
      --muted: ${isDark ? "#94a3b8" : "#475569"};
      --accent: ${isDark ? "#10b981" : "#059669"};
      --accent-text: ${isDark ? "#05080f" : "#ffffff"};
      --blue: ${isDark ? "#38bdf8" : "#0284c7"};
      --pos: ${isDark ? "#34d399" : "#059669"};
      --neg: ${isDark ? "#f87171" : "#dc2626"};
      --amber: ${isDark ? "#fbbf24" : "#d97706"};
      min-height: 100vh;
      background: var(--bg);
      color: var(--text);
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      padding: 20px 24px;
      box-sizing: border-box;
      transition: background 0.2s, color 0.2s;
    }
    .sa-center { min-height: 100vh; background: ${isDark ? "#060b14" : "#f1f5f9"}; color: ${isDark ? "#e2e8f0" : "#0f172a"}; display: flex; align-items: center; justify-content: center; padding: 16px; font-family: ui-sans-serif, system-ui, sans-serif; }
    .sa-auth-box { width: 100%; max-width: 360px; background: ${isDark ? "#0d1526" : "#ffffff"}; border: 1px solid ${isDark ? "#1e293b" : "#cbd5e1"}; border-radius: 14px; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,0.25); }
    .sa-brand { color: var(--accent); font-weight: 800; font-size: 17px; letter-spacing: 0.04em; }
    .sa-sub { color: var(--muted); font-size: 12px; margin-top: 3px; }
    .sa-input { width: 100%; box-sizing: border-box; background: var(--bg); border: 1px solid var(--border); color: var(--text); border-radius: 8px; padding: 9px 11px; font-size: 12px; }
    .sa-otp { font-size: 24px; letter-spacing: 0.45em; text-align: center; color: ${isDark ? "#10b981" : "#059669"}; padding: 12px; margin: 16px 0; font-family: ui-monospace, monospace; }
    .sa-btn { background: var(--card-alt); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 7px 12px; font-size: 11px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; }
    .sa-btn-accent { background: var(--accent); color: var(--accent-text); border-color: var(--accent); }
    .sa-btn-blue { background: ${isDark ? "#0c4a6e" : "#e0f2fe"}; color: var(--blue); border-color: ${isDark ? "#0284c7" : "#7dd3fc"}; }
    .sa-btn-red { background: ${isDark ? "#450a0a" : "#fee2e2"}; color: var(--neg); border-color: ${isDark ? "#991b1b" : "#fca5a5"}; }
    .sa-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; border-bottom: 1px solid var(--border); padding-bottom: 14px; margin-bottom: 16px; }
    .sa-tabs { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 18px; }
    .sa-grid-5 { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .sa-grid-4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
    .sa-grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
    .sa-card { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 15px; margin-bottom: 14px; overflow-x: auto; }
    .sa-label { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; }
    .sa-val { font-size: 20px; font-weight: 800; margin-top: 5px; }
    .sa-pos { color: var(--pos); }
    .sa-neg { color: var(--neg); }
    .sa-blue { color: var(--blue); }
    .sa-amber { color: var(--amber); }
    .sa-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .sa-table th { text-align: left; padding: 9px 10px; background: var(--card-alt); color: var(--muted); font-size: 10px; text-transform: uppercase; border-bottom: 1px solid var(--border); }
    .sa-table td { padding: 9px 10px; border-bottom: 1px solid var(--border); }
    .sa-num { text-align: right !important; }
    .sa-toast { position: fixed; top: 16px; right: 16px; background: var(--accent); color: var(--accent-text); font-weight: 800; font-size: 12px; padding: 10px 14px; border-radius: 8px; z-index: 999; box-shadow: 0 8px 24px rgba(0,0,0,0.2); }
    .sa-err { background: #450a0a; border: 1px solid #991b1b; color: #fca5a5; padding: 8px 10px; border-radius: 6px; font-size: 11px; margin-top: 10px; }
    .sa-breach { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; background: ${isDark ? "#2a0a0a" : "#fef2f2"}; border: 1px solid ${isDark ? "#7f1d1d" : "#fecaca"}; padding: 9px 12px; border-radius: 8px; font-size: 12px; margin-bottom: 8px; }
    .sa-chip { display: inline-flex; align-items: center; gap: 6px; background: var(--card-alt); border: 1px solid var(--border); border-radius: 20px; padding: 6px 12px; font-size: 12px; font-weight: 700; }
  `;

  if (checking) {
    return (
      <div className="sa-center">
        <style>{styles}</style>
        <div>Verifying Super Admin 2FA session...</div>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="sa-center">
        <style>{styles}</style>
        <form onSubmit={handleTotpSubmit} className="sa-auth-box">
          <div style={{ fontWeight: 800, fontSize: 16, color: "#10b981" }}>CHA-AI SUPER ADMIN</div>
          <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>INSTITUTIONAL DESK // 2FA GATE</div>
          {authError && <div className="sa-err">{authError}</div>}
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            required
            className="sa-input sa-otp"
          />
          <button type="submit" className="sa-btn sa-btn-accent" style={{ width: "100%", justifyContent: "center", padding: "11px" }}>
            UNLOCK SUPER ADMIN
          </button>
        </form>
      </div>
    );
  }

  const agg = overview?.aggregate || {};
  const clients = overview?.clients || [];
  const breaches = overview?.breach_queue || [];
  const apiTelemetry = overview?.api_telemetry || {};
  const periods = ["1W", "1M", "3M", "6M", "1Y", "3Y"];
  const selectedHoldings = clientDetail?.holdings || clientDetail?.portfolio?.holdings || [];

  return (
    <div className="sa-root">
      <style>{styles}</style>
      {toast && <div className="sa-toast">{toast}</div>}

      <div className="sa-header">
        <div>
          <div className="sa-brand">CHA-AI SUPER ADMIN // INSTITUTIONAL COMMAND</div>
          <div className="sa-sub">Native Multi-Client Governance, Research Desk, Screener &amp; Alerts</div>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button onClick={toggleTheme} className="sa-btn">
            {isDark ? "☀ LIGHT MODE" : "🌙 DARK MODE"}
          </button>
          <button onClick={fetchOverview} className="sa-btn">
            {loading ? "SYNCING..." : "↻ REFRESH"}
          </button>
        </div>
      </div>

      {/* Native Unified Tab Bar */}
      <div className="sa-tabs">
        {(
          [
            ["COMMAND", "COMMAND"],
            ["CLIENTS", "CLIENTS"],
            ["SEARCH", "SEARCH"],
            ["RESEARCH", "RESEARCH DESK"],
            ["SCREENER", "SCREENER"],
            ["WATCHLIST", "WATCHLIST"],
            ["NEWS", "NEWS"],
            ["ALERTS", `ALERTS (${alerts.length})`],
            ["INSTITUTIONAL", "INSTITUTIONAL"],
            ["COMPLIANCE", "COMPLIANCE"],
            ["SYSTEM", "SYSTEM"],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`sa-btn ${tab === id ? "sa-btn-accent" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* [S1] COMMAND */}
      {tab === "COMMAND" && (
        <div>
          <div className="sa-grid-5">
            <div className="sa-card">
              <div className="sa-label">Total Platform AUM</div>
              <div className="sa-val sa-blue">{fmtInr(agg.total_aum)}</div>
            </div>
            <div className="sa-card">
              <div className="sa-label">Deployed Capital</div>
              <div className="sa-val">{fmtInr(agg.total_invested)}</div>
            </div>
            <div className="sa-card">
              <div className="sa-label">Uninvested Cash</div>
              <div className="sa-val sa-amber">{fmtInr(agg.total_cash)}</div>
            </div>
            <div className="sa-card">
              <div className="sa-label">Open Platform P&amp;L</div>
              <div className={`sa-val ${(agg.total_open_pnl || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>
                {(agg.total_open_pnl || 0) >= 0 ? "+" : ""}{fmtInr(agg.total_open_pnl)}
              </div>
            </div>
            <div className="sa-card">
              <div className="sa-label">Rule Breaches</div>
              <div className={`sa-val ${(agg.breach_count || 0) > 0 ? "sa-neg" : "sa-pos"}`}>
                {agg.breach_count || 0} ALERTS
              </div>
            </div>
          </div>

          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: 10 }}>Live Rule-Breach &amp; Risk Queue</div>
            {breaches.length === 0 ? (
              <div className="sa-pos" style={{ fontSize: 12 }}>All client portfolios within risk &amp; weight limits.</div>
            ) : (
              breaches.map((b: any, i: number) => (
                <div key={i} className="sa-breach">
                  <div><strong className="sa-neg">{b.client}</strong> — {b.detail}</div>
                  <button
                    onClick={() => {
                      const matched = clients.find((x: any) => x.owner_id === b.owner_id);
                      openClientDetail(matched || { owner_id: b.owner_id, full_name: b.client });
                    }}
                    className="sa-btn"
                  >
                    INSPECT →
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: 10 }}>Client Health Heatmap ({clients.length})</div>
            <div className="sa-grid-3">
              {clients.map((c: any) => (
                <button
                  key={c.profile_id || c.email}
                  onClick={() => openClientDetail(c)}
                  className="sa-card"
                  style={{
                    margin: 0,
                    textAlign: "left",
                    cursor: "pointer",
                    borderColor: c.health === "RED" ? "#dc2626" : c.health === "YELLOW" ? "#d97706" : "#059669",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 13 }}>
                    <span>{c.full_name}</span>
                    <span className={c.pnl_pct >= 0 ? "sa-pos" : "sa-neg"}>{c.pnl_pct >= 0 ? "+" : ""}{c.pnl_pct}%</span>
                  </div>
                  <div className="sa-sub">AUM: {fmtInr(c.corpus)} | Dep: {fmtInr(c.invested)}</div>
                  <div className="sa-sub" style={{ fontSize: 11 }}>KYC: {c.kyc_status} • Breaches: {c.breaches.length}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* [S2] CLIENTS */}
      {tab === "CLIENTS" && (
        <div>
          <div className="sa-card">
            <table className="sa-table">
              <thead>
                <tr><th>Client</th><th className="sa-num">Corpus</th><th className="sa-num">Deployed</th><th className="sa-num">P&amp;L %</th><th>Risk</th><th>KYC</th><th>Action</th></tr>
              </thead>
              <tbody>
                {clients.map((c: any) => (
                  <tr key={c.profile_id || c.email}>
                    <td><strong className="sa-blue">{c.full_name}</strong><div className="sa-sub">{c.email}</div></td>
                    <td className="sa-num">{fmtInr(c.corpus)}</td>
                    <td className="sa-num">{fmtInr(c.invested)}</td>
                    <td className={`sa-num ${c.pnl_pct >= 0 ? "sa-pos" : "sa-neg"}`}><strong>{c.pnl_pct >= 0 ? "+" : ""}{c.pnl_pct}%</strong></td>
                    <td>{c.risk_appetite}</td>
                    <td>{c.kyc_status}</td>
                    <td><button onClick={() => openClientDetail(c)} className="sa-btn sa-btn-accent">EDIT / VIEW</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {clientDetail && (
            <div className="sa-card" style={{ borderColor: "var(--accent)" }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <div className="sa-brand" style={{ fontSize: 14 }}>
                  INTERNAL PARAMETERS — {selectedClient?.full_name || selectedClient?.email || clientDetail.profile?.full_name || selectedOwnerId}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button onClick={generateClientStatementPdf} className="sa-btn sa-btn-blue">
                    📄 STATEMENT PDF
                  </button>
                  <button onClick={saveClientMeta} disabled={savingMeta} className="sa-btn sa-btn-accent">
                    {savingMeta ? "SAVING..." : "SAVE PARAMETERS"}
                  </button>
                </div>
              </div>
              <div className="sa-grid-4">
                <label><div className="sa-label">Mgmt Fee (% p.a.)</div><input type="number" step="0.1" className="sa-input" value={metaForm.management_fee_pct ?? 2} onChange={(e) => setMetaForm({ ...metaForm, management_fee_pct: e.target.value })} /></label>
                <label><div className="sa-label">Perf Fee (%)</div><input type="number" step="0.5" className="sa-input" value={metaForm.performance_fee_pct ?? 0} onChange={(e) => setMetaForm({ ...metaForm, performance_fee_pct: e.target.value })} /></label>
                <label><div className="sa-label">Max Sector Wt (%)</div><input type="number" className="sa-input" value={metaForm.max_sector_weight_pct ?? 25} onChange={(e) => setMetaForm({ ...metaForm, max_sector_weight_pct: e.target.value })} /></label>
                <label><div className="sa-label">KYC Status</div><select className="sa-input" value={metaForm.kyc_status ?? "PENDING"} onChange={(e) => setMetaForm({ ...metaForm, kyc_status: e.target.value })}><option value="PENDING">PENDING</option><option value="VERIFIED">VERIFIED</option><option value="REJECTED">REJECTED</option></select></label>
                <label><div className="sa-label">Risk Appetite</div><select className="sa-input" value={metaForm.risk_appetite ?? "MODERATE"} onChange={(e) => setMetaForm({ ...metaForm, risk_appetite: e.target.value })}><option value="CONSERVATIVE">CONSERVATIVE</option><option value="MODERATE">MODERATE</option><option value="AGGRESSIVE">AGGRESSIVE</option></select></label>
                <label><div className="sa-label">Carried STCL (₹)</div><input type="number" className="sa-input" value={metaForm.carried_forward_stcl ?? 0} onChange={(e) => setMetaForm({ ...metaForm, carried_forward_stcl: e.target.value })} /></label>
                <label><div className="sa-label">Carried LTCL (₹)</div><input type="number" className="sa-input" value={metaForm.carried_forward_ltcl ?? 0} onChange={(e) => setMetaForm({ ...metaForm, carried_forward_ltcl: e.target.value })} /></label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 16 }}><input type="checkbox" checked={Boolean(metaForm.trading_frozen)} onChange={(e) => setMetaForm({ ...metaForm, trading_frozen: e.target.checked })} /><span className="sa-neg" style={{ fontSize: 11, fontWeight: 700 }}>FREEZE TRADING</span></label>
              </div>
              <label style={{ display: "block", marginTop: 12 }}><div className="sa-label">RM Internal Notes (Hidden from Client)</div><textarea rows={2} className="sa-input" value={metaForm.rm_internal_notes ?? ""} onChange={(e) => setMetaForm({ ...metaForm, rm_internal_notes: e.target.value })} /></label>

              {/* Allocated Stocks & Live P&L Table */}
              <div style={{ marginTop: 18, borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                <div className="sa-label" style={{ marginBottom: 8 }}>
                  Allocated Stocks &amp; Live P&amp;L — {selectedClient?.full_name || selectedClient?.email} ({selectedHoldings.length} Holdings)
                </div>
                {selectedHoldings.length === 0 ? (
                  <div className="sa-sub">इस आईडी में कोई ओपन स्टॉक नहीं मिला (Verify owner_id matches pms_positions in Supabase).</div>
                ) : (
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Symbol</th>
                        <th className="sa-num">Qty</th>
                        <th className="sa-num">Avg Buy</th>
                        <th className="sa-num">CMP</th>
                        <th className="sa-num">Invested</th>
                        <th className="sa-num">Current</th>
                        <th className="sa-num">P&amp;L (₹ / %)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedHoldings.map((h: any) => {
                        const pnlVal = Number(h.pnl || 0);
                        const pnlPct = Number(h.pnl_pct || 0);
                        return (
                          <tr key={h.id || h.symbol}>
                            <td><strong className="sa-blue">{h.symbol}</strong></td>
                            <td className="sa-num">{h.quantity}</td>
                            <td className="sa-num">₹{Number(h.avg_buy_price || 0).toFixed(2)}</td>
                            <td className="sa-num">₹{Number(h.cmp || h.avg_buy_price || 0).toFixed(2)}</td>
                            <td className="sa-num">{fmtInr(h.invested_value)}</td>
                            <td className="sa-num">{fmtInr(h.current_value)}</td>
                            <td className={`sa-num ${pnlVal >= 0 ? "sa-pos" : "sa-neg"}`}>
                              <strong>{pnlVal >= 0 ? "+" : ""}{fmtInr(pnlVal)} ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%)</strong>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* UNIVERSAL SEARCH & FILTER DESK */}
      {tab === "SEARCH" && (
        <div>
          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: 10 }}>
              Universal Client, Stock Holding, Trade-Date &amp; Capital Deployment Search
            </div>
            <div className="sa-grid-4" style={{ marginBottom: 12 }}>
              <label>
                <div className="sa-label">Name / Email / PAN / ID</div>
                <input
                  className="sa-input"
                  placeholder="Search Anshu, email, ABCDE1234F..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </label>
              <label>
                <div className="sa-label">Holding Stock Symbol</div>
                <input
                  className="sa-input"
                  placeholder="e.g. BLS, LUPIN, FINEORG"
                  value={searchSymbol}
                  onChange={(e) => setSearchSymbol(e.target.value.toUpperCase())}
                />
              </label>
              <label>
                <div className="sa-label">From Date</div>
                <input
                  type="date"
                  className="sa-input"
                  value={searchFrom}
                  onChange={(e) => {
                    setSearchDays(0);
                    setSearchFrom(e.target.value);
                  }}
                />
              </label>
              <label>
                <div className="sa-label">To Date</div>
                <input
                  type="date"
                  className="sa-input"
                  value={searchTo}
                  onChange={(e) => {
                    setSearchDays(0);
                    setSearchTo(e.target.value);
                  }}
                />
              </label>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                <span className="sa-label">Traded in:</span>
                {[
                  [0, "ALL"],
                  [3, "LAST 3D"],
                  [7, "LAST 7D"],
                  [10, "LAST 10D"],
                ].map(([d, lbl]) => (
                  <button
                    key={String(d)}
                    onClick={() => {
                      setSearchFrom("");
                      setSearchTo("");
                      setSearchDays(Number(d));
                    }}
                    className={`sa-btn ${searchDays === Number(d) && !searchFrom && !searchTo ? "sa-btn-accent" : ""}`}
                  >
                    {lbl}
                  </button>
                ))}

                <span className="sa-label" style={{ marginLeft: 10 }}>Deployed &gt;:</span>
                {["10", "20", "50", "75"].map((pct) => (
                  <button
                    key={pct}
                    onClick={() => setSearchMinDeployed(searchMinDeployed === pct ? "" : pct)}
                    className={`sa-btn ${searchMinDeployed === pct ? "sa-btn-blue" : ""}`}
                  >
                    {pct}%
                  </button>
                ))}
                <input
                  type="number"
                  className="sa-input"
                  style={{ width: 80 }}
                  placeholder="Custom %"
                  value={searchMinDeployed}
                  onChange={(e) => setSearchMinDeployed(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 6 }}>
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setSearchSymbol("");
                    setSearchDays(0);
                    setSearchFrom("");
                    setSearchTo("");
                    setSearchMinDeployed("");
                  }}
                  className="sa-btn"
                >
                  CLEAR
                </button>
                <button onClick={runUniversalSearch} className="sa-btn sa-btn-accent">
                  {searchLoading ? "SEARCHING..." : "↻ SEARCH"}
                </button>
              </div>
            </div>
          </div>

          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: 10 }}>
              Matching Accounts ({searchResults.length})
            </div>
            {searchResults.length === 0 ? (
              <div className="sa-sub">No accounts match the selected filters.</div>
            ) : (
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Client / PAN</th>
                    <th className="sa-num">Corpus</th>
                    <th className="sa-num">Deployed %</th>
                    <th>Holdings ({searchSymbol || "ALL"})</th>
                    <th>Matched Trades</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {searchResults.map((r: any) => (
                    <tr key={r.profile_id || r.email}>
                      <td>
                        <strong className="sa-blue">{r.full_name}</strong>
                        <div className="sa-sub">{r.email} • PAN: {r.pan_number}</div>
                      </td>
                      <td className="sa-num">{fmtInr(r.corpus)}</td>
                      <td className="sa-num">
                        <strong className={r.deployed_pct >= 50 ? "sa-pos" : "sa-amber"}>
                          {r.deployed_pct}%
                        </strong>
                        <div className="sa-sub">{fmtInr(r.invested)}</div>
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        <div style={{ fontSize: 11 }}>
                          {r.held_symbols?.length ? r.held_symbols.join(", ") : "—"}
                        </div>
                      </td>
                      <td>
                        {r.matched_trades_count > 0 ? (
                          <div style={{ fontSize: 11 }}>
                            <strong>{r.matched_trades_count} trade(s)</strong>
                            <div className="sa-sub">
                              {r.recent_matched_trades?.[0]?.trade_date} • {r.recent_matched_trades?.[0]?.symbol}
                            </div>
                          </div>
                        ) : (
                          <span className="sa-sub">—</span>
                        )}
                      </td>
                      <td>
                        <button onClick={() => openClientDetail(r)} className="sa-btn sa-btn-accent">
                          EDIT / VIEW
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* [S3] RESEARCH DESK */}
      {tab === "RESEARCH" && (
        <div>
          <form onSubmit={saveModelTarget} className="sa-card">
            <div className="sa-label" style={{ marginBottom: 10 }}>Add / Update Model Portfolio Stock</div>
            <div className="sa-grid-4" style={{ marginBottom: 10 }}>
              <input className="sa-input" placeholder="SYMBOL (e.g. CDSL)" value={newTarget.symbol} onChange={(e) => setNewTarget({ ...newTarget, symbol: e.target.value })} required />
              <input className="sa-input" placeholder="Sector" value={newTarget.sector} onChange={(e) => setNewTarget({ ...newTarget, sector: e.target.value })} />
              <input className="sa-input" type="number" placeholder="Target Wt %" value={newTarget.target_weight_pct} onChange={(e) => setNewTarget({ ...newTarget, target_weight_pct: e.target.value })} />
              <select className="sa-input" value={newTarget.rating} onChange={(e) => setNewTarget({ ...newTarget, rating: e.target.value })}><option value="STRONG_BUY">STRONG_BUY</option><option value="BUY">BUY</option><option value="HOLD">HOLD</option><option value="EXIT">EXIT</option></select>
              <input className="sa-input" type="number" placeholder="SL ₹" value={newTarget.hard_stop_loss} onChange={(e) => setNewTarget({ ...newTarget, hard_stop_loss: e.target.value })} />
              <input className="sa-input" type="number" placeholder="1Y Target ₹" value={newTarget.target_1y} onChange={(e) => setNewTarget({ ...newTarget, target_1y: e.target.value })} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
              <input className="sa-input" placeholder="Client-facing thesis..." value={newTarget.client_thesis} onChange={(e) => setNewTarget({ ...newTarget, client_thesis: e.target.value })} />
              <input className="sa-input" placeholder="Internal desk notes (hidden)..." value={newTarget.internal_notes} onChange={(e) => setNewTarget({ ...newTarget, internal_notes: e.target.value })} />
            </div>
            <button type="submit" className="sa-btn sa-btn-accent">SAVE TO MODEL PORTFOLIO</button>
          </form>

          <div className="sa-card" style={{ borderColor: "var(--blue)" }}>
            <div className="sa-label" style={{ marginBottom: 8 }}>Benchmark Comparison Test (Nifty 50 &amp; Sensex — 1W to 3Y)</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
              <input
                className="sa-input"
                style={{ maxWidth: 240 }}
                placeholder="Enter NSE Symbol (e.g. KEI, CDSL)"
                value={benchSymbol}
                onChange={(e) => setBenchSymbol(e.target.value.toUpperCase())}
              />
              <button onClick={() => runBenchmarkTest(benchSymbol)} className="sa-btn sa-btn-accent">
                {benchLoading ? "TESTING..." : "TEST vs NIFTY 50 & SENSEX"}
              </button>
            </div>

            {benchResult && (
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Asset</th>
                    {periods.map((p) => <th key={p} className="sa-num">{p}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {(benchResult.stocks || []).map((st: any) => (
                    <tr key={st.symbol}>
                      <td><strong className="sa-blue">{st.symbol}</strong></td>
                      {periods.map((p) => {
                        const v = st.returns?.[p];
                        return (
                          <td key={p} className={`sa-num ${v >= 0 ? "sa-pos" : "sa-neg"}`}>
                            <strong>{v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`}</strong>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {["NIFTY_50", "SENSEX"].map((idx) => (
                    <tr key={idx}>
                      <td><strong>{idx.replace("_", " ")}</strong></td>
                      {periods.map((p) => {
                        const v = benchResult.benchmarks?.[idx]?.[p];
                        return (
                          <td key={p} className={`sa-num ${v >= 0 ? "sa-pos" : "sa-neg"}`}>
                            {v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: 8 }}>Model Portfolio Targets ({modelTargets.length})</div>
            <table className="sa-table">
              <thead>
                <tr><th>Symbol</th><th>Sector</th><th>Rating</th><th className="sa-num">Target Wt %</th><th className="sa-num">SL</th><th className="sa-num">1Y Target</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {modelTargets.map((m: any) => (
                  <tr key={m.symbol}>
                    <td><strong className="sa-blue">{m.symbol}</strong></td>
                    <td>{m.sector}</td>
                    <td className="sa-pos"><strong>{m.rating}</strong></td>
                    <td className="sa-num">{m.target_weight_pct}%</td>
                    <td className="sa-num">₹{m.hard_stop_loss}</td>
                    <td className="sa-num">₹{m.target_1y}</td>
                    <td style={{ display: "flex", gap: 6 }}>
                      <button onClick={() => runBenchmarkTest(m.symbol)} className="sa-btn">TEST</button>
                      <button onClick={() => removeModelTarget(m.symbol)} className="sa-btn sa-btn-red">REMOVE</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* NATIVE SCREENER */}
      {tab === "SCREENER" && (
        <div className="sa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <div className="sa-label">Forensic &amp; Context-Aware Screener ({screenerData.length} Stocks)</div>
            <button onClick={fetchScreener} className="sa-btn sa-btn-accent">{loading ? "SCANNING..." : "↻ RUN SCAN"}</button>
          </div>
          <table className="sa-table">
            <thead>
              <tr><th>Symbol</th><th className="sa-num">CMP</th><th className="sa-num">MCap (Cr)</th><th className="sa-num">ROCE %</th><th className="sa-num">P/E</th><th className="sa-num">PEG</th><th className="sa-num">Score</th></tr>
            </thead>
            <tbody>
              {screenerData.map((r: any) => (
                <tr key={r.symbol}>
                  <td><strong className="sa-blue">{r.symbol}</strong></td>
                  <td className="sa-num">₹{r.current_price}</td>
                  <td className="sa-num">{Math.round(r.market_cap_cr || 0)}</td>
                  <td className="sa-num">{r.roce}%</td>
                  <td className="sa-num">{r.pe}</td>
                  <td className="sa-num">{r.peg}</td>
                  <td className="sa-num sa-pos"><strong>{r.score ?? r.context_audit?.score ?? "—"}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* NATIVE WATCHLIST */}
      {tab === "WATCHLIST" && (
        <div className="sa-card">
          <div className="sa-label" style={{ marginBottom: 10 }}>Shared Research Watchlist ({watchlist.length})</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            <input className="sa-input" style={{ maxWidth: 220 }} placeholder="Add Symbol (e.g. KEI)" value={newWatchSym} onChange={(e) => setNewWatchSym(e.target.value.toUpperCase())} />
            <button
              onClick={() => {
                const s = newWatchSym.trim().toUpperCase();
                if (s && !watchlist.includes(s)) saveWatchlist([...watchlist, s]);
                setNewWatchSym("");
              }}
              className="sa-btn sa-btn-accent"
            >
              + ADD
            </button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {watchlist.map((sym) => (
              <span key={sym} className="sa-chip">
                {sym}
                <button
                  onClick={() => saveWatchlist(watchlist.filter((x) => x !== sym))}
                  style={{ background: "none", border: "none", color: "var(--neg)", cursor: "pointer", fontWeight: 800 }}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* NATIVE NEWS */}
      {tab === "NEWS" && (
        <div className="sa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <div className="sa-label">Live Auto-Pulse Market Headlines ({newsItems.length})</div>
            <button onClick={fetchNews} className="sa-btn">{loading ? "LOADING..." : "↻ REFRESH"}</button>
          </div>
          {newsItems.map((n: any, idx: number) => (
            <div key={idx} style={{ padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{n.title || n.headline || n.symbol}</div>
              <div className="sa-sub">{n.source || "NEWS"} {n.summary ? `— ${String(n.summary).slice(0, 180)}` : ""}</div>
            </div>
          ))}
        </div>
      )}

      {/* NATIVE ALERTS */}
      {tab === "ALERTS" && (
        <div className="sa-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <div className="sa-label">CIO Approved Alerts ({alerts.length})</div>
            <button onClick={fetchAlerts} className="sa-btn">↻ REFRESH</button>
          </div>
          {alerts.length === 0 ? (
            <div className="sa-sub">No active CIO alerts right now.</div>
          ) : (
            alerts.map((a: any) => (
              <div key={a.id} style={{ padding: "12px", border: "1px solid var(--border)", borderRadius: 8, marginBottom: 10, background: "var(--card-alt)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong className="sa-blue">{a.symbol} — {a.verdict}</strong>
                  <button onClick={() => dismissAlert(a.id)} className="sa-btn sa-btn-red">DISMISS</button>
                </div>
                <div className="sa-sub" style={{ marginTop: 4 }}>CMP: ₹{a.cmp} | Buy: {a.buy_zone} | SL: {a.hard_stop_loss} | Target: {a.target_1y}</div>
                <div style={{ fontSize: 12, marginTop: 6 }}>{a.catalyst_thesis}</div>
              </div>
            ))
          )}
        </div>
      )}

      {/* NATIVE INSTITUTIONAL */}
      {tab === "INSTITUTIONAL" && (
        <div>
          <div className="sa-grid-3" style={{ marginBottom: 14 }}>
            <div className="sa-card">
              <div className="sa-label">India VIX</div>
              <div className="sa-val sa-amber">{instData?.india_vix?.value ?? "—"} ({instData?.india_vix?.regime ?? "NORMAL"})</div>
            </div>
            <div className="sa-card">
              <div className="sa-label">FII Net Cash</div>
              <div className={`sa-val ${(instData?.fii_dii?.fii_net_cr || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr</div>
            </div>
            <div className="sa-card">
              <div className="sa-label">DII Net Cash</div>
              <div className={`sa-val ${(instData?.fii_dii?.dii_net_cr || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr</div>
            </div>
          </div>
          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: 8 }}>Sector Rotation Matrix</div>
            <table className="sa-table">
              <thead>
                <tr><th>Sector</th><th className="sa-num">1D</th><th className="sa-num">1W</th><th className="sa-num">1M</th><th className="sa-num">3M</th><th className="sa-num">1Y</th></tr>
              </thead>
              <tbody>
                {(instData?.sector_matrix || []).map((s: any) => (
                  <tr key={s.sector}>
                    <td><strong>{s.sector}</strong></td>
                    {["1D", "1W", "1M", "3M", "1Y"].map((k) => (
                      <td key={k} className={`sa-num ${(s[k] || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>{s[k]}%</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* [S4] COMPLIANCE */}
      {tab === "COMPLIANCE" && (
        <div className="sa-card">
          <div className="sa-label" style={{ marginBottom: 10 }}>Platform Audit Trail ({auditLogs.length})</div>
          <table className="sa-table">
            <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Details</th></tr></thead>
            <tbody>
              {auditLogs.map((l: any) => (
                <tr key={l.id}>
                  <td className="sa-sub">{String(l.created_at || "").slice(0, 19).replace("T", " ")}</td>
                  <td><strong>{l.actor_email}</strong></td>
                  <td className="sa-amber">{l.action_type}</td>
                  <td>{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* [S5] SYSTEM */}
      {tab === "SYSTEM" && (
        <div>
          <div className="sa-grid-4" style={{ marginBottom: 14 }}>
            <div className="sa-card"><div className="sa-label">Gemini / Stage-1 Calls</div><div className="sa-val sa-pos">{apiTelemetry.gemini_calls || 0}</div></div>
            <div className="sa-card"><div className="sa-label">Grok / Stage-2 Calls</div><div className="sa-val sa-blue">{apiTelemetry.grok_calls || 0}</div></div>
            <div className="sa-card"><div className="sa-label">FCM Pushes Sent</div><div className="sa-val sa-amber">{apiTelemetry.fcm_pushes || 0}</div></div>
            <div className="sa-card"><div className="sa-label">Last Scan</div><div style={{ fontSize: 12, fontWeight: 700, marginTop: 8 }}>{apiTelemetry.last_scan_at || "N/A"}</div></div>
          </div>

          <div className="sa-card">
            <table className="sa-table">
              <thead><tr><th>Client</th><th>Status</th><th>Bound Devices</th><th>Controls</th></tr></thead>
              <tbody>
                {clients.map((c: any) => (
                  <tr key={c.profile_id || c.email}>
                    <td><strong>{c.full_name}</strong><div className="sa-sub">{c.email}</div></td>
                    <td><strong className={c.is_active ? "sa-pos" : "sa-neg"}>{c.is_active ? "ACTIVE" : "SUSPENDED"}</strong></td>
                    <td>{c.trusted_devices_count} device(s)</td>
                    <td style={{ display: "flex", gap: 8 }}>
                      <button onClick={() => toggleClientActive(c.profile_id, !c.is_active)} className="sa-btn">{c.is_active ? "SUSPEND" : "ACTIVATE"}</button>
                      <button onClick={() => unbindDevices(c.profile_id)} className="sa-btn sa-btn-red">UNBIND DEVICES</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
