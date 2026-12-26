"use client";

import React, { useState, useEffect, useCallback } from "react";
import { generateStatementPdf } from "@/lib/generateStatementPdf";
import GlobalFooter from "@/components/GlobalFooter";
import { SuperAdminTier2Tab } from "@/components/SuperAdminTier2Tab";
const ENGINE_URL =
  process.env.NEXT_PUBLIC_QUANT_ENGINE_URL || "https://cha-ai-technologies.onrender.com";

type AdminTab =
  | "COMMAND"
  | "CLIENTS"
  | "SEARCH"
  | "RESEARCH"
  | "SCREENER"
  | "SMART_MONEY"
  | "WATCHLIST"
  | "NEWS"
  | "ALERTS"
  | "INSTITUTIONAL"
  | "COMPLIANCE"
  | "HEALTH"
  | "SECURITY"
  | "TIER2"
  | "SYSTEM";

type ClientSubTab =
  | "PNL"
  | "VALUATION"
  | "RISK"
  | "PORTFOLIO_SUMMARY"
  | "FUND_SUMMARY"
  | "TRANSACTIONS";

export default function SuperAdminPortal() {
  // Share Management Modal State (Trim / Sell / Update)
  const [editPos, setEditPos] = useState<any | null>(null);
  const [trimQty, setTrimQty] = useState("");
  const [trimPrice, setTrimPrice] = useState("");
  const [editSl, setEditSl] = useState("");
  const [editTgt, setEditTgt] = useState("");

  // Alerts Modal State (AI Summary, Full News & Check MF)
  const [alertModal, setAlertModal] = useState<{
    type: "SUMMARY" | "NEWS" | "MF_CHECK";
    symbol: string;
    loading: boolean;
    data: any;
  } | null>(null);

  // Smart Money (MF Overlap + Volatility) States
  const [smOverlap, setSmOverlap] = useState<any[]>([]);
  const [smCategory, setSmCategory] = useState("ALL");
  const [smStyle, setSmStyle] = useState("ALL");
  const [smWithVol, setSmWithVol] = useState(true);
  const [smLoading, setSmLoading] = useState(false);

  // Auto-Sync & CSV Fallback States
  const [smSyncing, setSmSyncing] = useState(false);
  const [smSyncReport, setSmSyncReport] = useState<any | null>(null);
  const [csvFundName, setCsvFundName] = useState("Motilal Oswal Midcap Fund");
  const [csvCategory, setCsvCategory] = useState("MIDCAP");
  const [csvStyle, setCsvStyle] = useState("GROWTH");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvUploading, setCsvUploading] = useState(false);

  // Fund-wise Conviction & Category Explorer States
  const [smFundCat, setSmFundCat] = useState("MIDCAP");
  const [smFundsSummary, setSmFundsSummary] = useState<any[]>([]);
  const [smStockCounts, setSmStockCounts] = useState<any>(null);
  const [selectedFund, setSelectedFund] = useState<any | null>(null);
  const [smFundsLoading, setSmFundsLoading] = useState(false);

  // Smart Money Overlap Table: Search, Filters & Multi-Column Sorting
  const [smSearch, setSmSearch] = useState("");
  const [smConvFilter, setSmConvFilter] = useState("ALL");
  const [smVolFilter, setSmVolFilter] = useState("ALL");
  const [smSortKey, setSmSortKey] = useState<string>("fund_count");
  const [smSortDir, setSmSortDir] = useState<"asc" | "desc">("desc");

  const toggleSmSort = (key: string) => {
    if (smSortKey === key) {
      setSmSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSmSortKey(key);
      setSmSortDir(
        key === "symbol" || key === "conviction_badge" || key === "vol_tag" ? "asc" : "desc"
      );
    }
  };

  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [totpCode, setTotpCode] = useState("");
  const [authError, setAuthError] = useState("");

  // Default to Paynext Light SaaS Theme
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [tab, setTab] = useState<AdminTab>("COMMAND");
  const [loading, setLoading] = useState(false);

  // Clients Sidebar Analytics States
  const [clientSubTab, setClientSubTab] = useState<ClientSubTab>("PNL");
  const [clientFirmFilter, setClientFirmFilter] = useState<string>("ALL");
  const [clientGlobalSearch, setClientGlobalSearch] = useState<string>("");
  const [txnSearch, setTxnSearch] = useState<string>("");
  const [txnTypeFilter, setTxnTypeFilter] = useState<string>("ALL");
  const [txnDateFrom, setTxnDateFrom] = useState<string>("");
  const [txnDateTo, setTxnDateTo] = useState<string>("");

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
  
  const calcHoldingDays = (row: any): number => {
    const raw = row?.opened_at || row?.trade_date || row?.created_at;
    if (!raw) return 30;
    const diff = Math.round((Date.now() - new Date(raw).getTime()) / 86400000);
    return Math.max(1, diff);
  };

  const calcCagrPct = (invested: number, current: number, days: number): number => {
    if (!invested || invested <= 0 || !current || current <= 0) return 0;
    const years = Math.max(days / 365, 1 / 365);
    const val = (Math.pow(current / invested, 1 / years) - 1) * 100;
    return Number.isFinite(val) ? Number(val.toFixed(2)) : 0;
  };

  // Approx XIRR using Newton-Raphson on BUY/SELL cashflows + current value as terminal inflow
  const calcSimpleXirrPct = (txns: any[], fallbackInvested: number, currentVal: number, days: number): number => {
    const flows: { amt: number; t: number }[] = [];
    const nowMs = Date.now();
    (txns || []).forEach((tx: any) => {
      const dStr = tx.trade_date || tx.executed_at;
      const tMs = dStr ? new Date(dStr).getTime() : nowMs - days * 86400000;
      const yearsAgo = (nowMs - tMs) / (365 * 86400000);
      const tType = String(tx.trade_type || tx.action || "").toUpperCase();
      const qty = Number(tx.qty_sold ?? tx.quantity ?? 0);
      const price = Number(tx.sell_price ?? tx.avg_buy_price ?? 0);
      if (qty > 0 && price > 0) {
        if (tType.includes("SELL") || tType.includes("EXIT")) {
          flows.push({ amt: qty * price, t: -yearsAgo });
        } else {
          flows.push({ amt: -(qty * price), t: -yearsAgo });
        }
      }
    });
    if (flows.length === 0 && fallbackInvested > 0) {
      flows.push({ amt: -fallbackInvested, t: -(Math.max(days, 1) / 365) });
    }
    flows.push({ amt: Math.max(0, currentVal), t: 0 });
    if (flows.length < 2) return 0;

    let rate = 0.15;
    for (let i = 0; i < 25; i++) {
      let f = 0;
      let df = 0;
      for (const fl of flows) {
        const denom = Math.pow(1 + rate, -fl.t);
        if (!Number.isFinite(denom) || denom === 0) continue;
        f += fl.amt / denom;
        df += (fl.t * fl.amt) / (denom * (1 + rate));
      }
      if (Math.abs(df) < 1e-8) break;
      const next = rate - f / df;
      if (!Number.isFinite(next) || next <= -0.99 || next > 50) break;
      if (Math.abs(next - rate) < 1e-5) return Number((next * 100).toFixed(2));
      rate = next;
    }
    return calcCagrPct(fallbackInvested, currentVal, days);
  };
  const runUniversalSearch = useCallback(async () => {
    setSearchLoading(true);
    try {
      const qs = new URLSearchParams();
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());
      if (searchSymbol.trim()) qs.set("symbol", searchSymbol.trim());
      if (searchDays > 0) qs.set("days", String(searchDays));
      if (searchFrom) qs.set("date_from", searchFrom);
      if (searchTo) qs.set("date_to", searchTo);
      if (Number(searchMinDeployed) > 0)
        qs.set("min_deployed_pct", String(Number(searchMinDeployed)));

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

  const fetchSmartMoneyOverlap = useCallback(
    async (cat = smCategory, sty = smStyle, vol = smWithVol) => {
      setSmLoading(true);
      try {
        const qs = new URLSearchParams({
          category: cat,
          style: sty,
          with_volatility: vol ? "true" : "false",
        });
        const res = await fetch(`${ENGINE_URL}/smart-money/overlap?${qs.toString()}`);
        if (res.ok) {
          const d = await res.json();
          setSmOverlap(d.overlap || []);
        } else {
          showToast("Smart Money API error.");
        }
      } catch {
        showToast("Unable to reach Smart Money endpoint.");
      }
      setSmLoading(false);
    },
    [smCategory, smStyle, smWithVol]
  );

  const fetchSmFundsSummary = useCallback(
    async (cat = smFundCat) => {
      setSmFundsLoading(true);
      try {
        const res = await fetch(
          `${ENGINE_URL}/smart-money/funds/summary?category=${encodeURIComponent(cat)}`
        );
        if (res.ok) {
          const d = await res.json();
          setSmFundsSummary(d.funds || []);
          setSmStockCounts(d.stock_counts || null);
        }
      } catch {}
      setSmFundsLoading(false);
    },
    [smFundCat]
  );

  const seedDefaultFunds = async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/smart-money/funds/seed-defaults`, {
        method: "POST",
      });
      if (res.ok) {
        const d = await res.json();
        showToast(`Seeded ${d.seeded_count || 15} default MF funds.`);
        fetchSmartMoneyOverlap();
        fetchSmFundsSummary(smFundCat);
      } else {
        showToast("Failed to seed default funds.");
      }
    } catch {
      showToast("Error seeding funds.");
    }
  };

  const runSmAutoSync = async () => {
    setSmSyncing(true);
    setSmSyncReport(null);
    try {
      const res = await fetch(`${ENGINE_URL}/smart-money/holdings/auto-sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const d = await res.json();
      setSmSyncReport(d);
      if ((d.synced_count || 0) > 0) {
        showToast(`Synced ${d.synced_count} fund(s).`);
        fetchSmartMoneyOverlap();
        fetchSmFundsSummary(smFundCat);
      } else {
        showToast("Auto-sync needs CSV upload fallback.");
      }
    } catch {
      showToast("Auto-sync request failed.");
    }
    setSmSyncing(false);
  };

  const handleSmCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile || !csvFundName.trim()) {
      showToast("Select a CSV/Excel file and enter fund name.");
      return;
    }
    setCsvUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", csvFile);
      fd.append("fund_name", csvFundName.trim());
      fd.append("category", csvCategory);
      fd.append("style", csvStyle);
      const res = await fetch(`${ENGINE_URL}/smart-money/holdings/upload-csv`, {
        method: "POST",
        body: fd,
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.detail || "Upload failed");
      showToast(`Uploaded ${d.saved_rows} rows for ${d.fund_name}.`);
      setCsvFile(null);
      fetchSmartMoneyOverlap();
      fetchSmFundsSummary(smFundCat);
    } catch (err: any) {
      showToast(`CSV Error: ${err.message}`);
    }
    setCsvUploading(false);
  };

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
      if (res.ok) setInstData(await res.json());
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
    if (tab === "SMART_MONEY") {
      if (smOverlap.length === 0) fetchSmartMoneyOverlap();
      if (smFundsSummary.length === 0) fetchSmFundsSummary(smFundCat);
    }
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
    fetchSmartMoneyOverlap,
    fetchSmFundsSummary,
    fetchWatchlist,
    fetchNews,
    fetchAlerts,
    fetchInstitutional,
    screenerData.length,
    smOverlap.length,
    smFundsSummary.length,
    smFundCat,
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

  const handlePartialSell = async () => {
    if (!editPos || !trimQty || !trimPrice) return;
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/partial-sell/${editPos.id}`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          sell_qty: Number(trimQty),
          sell_price: Number(trimPrice),
          note: "Super Admin Trim/Sell",
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      showToast(`Sold ${trimQty} shares of ${editPos.symbol}`);
      setEditPos(null);
      if (selectedClient) await openClientDetail(selectedClient);
      fetchOverview();
    } catch (e: any) {
      showToast(`Sell Error: ${e.message}`);
    }
  };

  const handleUpdateLevels = async () => {
    if (!editPos) return;
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/update/${editPos.id}`, {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          stop_loss: editSl !== "" ? Number(editSl) : undefined,
          target_price: editTgt !== "" ? Number(editTgt) : undefined,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      showToast(`Updated SL/Target for ${editPos.symbol}`);
      setEditPos(null);
      if (selectedClient) await openClientDetail(selectedClient);
    } catch (e: any) {
      showToast(`Update Error: ${e.message}`);
    }
  };

  const handleFullExit = async (pos: any) => {
    const exitP = prompt(
      `Exit price for FULL EXIT of ${pos.symbol} (${pos.quantity} qty):`,
      String(pos.cmp || pos.avg_buy_price)
    );
    if (!exitP) return;
    try {
      const res = await fetch(
        `${ENGINE_URL}/portfolio/close/${pos.id}?exit_price=${Number(exitP)}`,
        { method: "DELETE", headers: authHeaders() }
      );
      if (!res.ok) throw new Error(await res.text());
      showToast(`Exited full position: ${pos.symbol}`);
      if (selectedClient) await openClientDetail(selectedClient);
      fetchOverview();
    } catch (e: any) {
      showToast(`Exit Error: ${e.message}`);
    }
  };

  const openAlertSummary = async (alert: any) => {
    setAlertModal({ type: "SUMMARY", symbol: alert.symbol, loading: true, data: null });
    try {
      const res = await fetch(`${ENGINE_URL}/alerts/${alert.symbol}/ai-summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ catalyst_thesis: alert.catalyst_thesis || "" }),
      });
      const data = await res.json();
      setAlertModal({ type: "SUMMARY", symbol: alert.symbol, loading: false, data: data.summary });
    } catch {
      setAlertModal({
        type: "SUMMARY",
        symbol: alert.symbol,
        loading: false,
        data: { overview: "Failed to load AI summary." },
      });
    }
  };

  const openAlertFullNews = async (symbol: string) => {
    setAlertModal({ type: "NEWS", symbol, loading: true, data: null });
    try {
      const res = await fetch(`${ENGINE_URL}/alerts/${symbol}/full-news`);
      const data = await res.json();
      setAlertModal({ type: "NEWS", symbol, loading: false, data: data.articles || [] });
    } catch {
      setAlertModal({ type: "NEWS", symbol, loading: false, data: [] });
    }
  };

  const openAlertMfCheck = async (symbol: string) => {
    setAlertModal({ type: "MF_CHECK", symbol, loading: true, data: null });
    try {
      const res = await fetch(`${ENGINE_URL}/smart-money/check/${symbol}`);
      const data = await res.json();
      setAlertModal({ type: "MF_CHECK", symbol, loading: false, data });
    } catch {
      setAlertModal({ type: "MF_CHECK", symbol, loading: false, data: { fund_count: 0, funds: [] } });
    }
  };

  const generateClientStatementPdf = () => {
    if (!selectedClient || !clientDetail) {
      showToast("Please select a client first.");
      return;
    }
    generateStatementPdf({
      user: {
        full_name: selectedClient.full_name || selectedClient.email || "Portfolio Owner",
        email: selectedClient.email || "",
      },
      holdings: clientDetail.holdings || clientDetail.portfolio?.holdings || [],
      tradeHistory: Array.isArray(clientDetail.portfolio?.trade_history)
        ? clientDetail.portfolio.trade_history
        : [],
      summary: clientDetail.portfolio?.summary || {
        total_corpus: selectedClient.corpus,
        invested_value: selectedClient.invested,
        current_value: selectedClient.current,
        cash_available: selectedClient.cash,
        unrealized_pnl: selectedClient.pnl,
      },
      logoUrl:
        typeof window !== "undefined"
          ? `${window.location.origin}/icon-512.png`
          : "/icon-512.png",
      assumedNiftyCagr: 12.0,
      onPopupBlocked: () => showToast("Popup blocked. Allow popups to download PDF."),
    });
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
      if (res.ok) setBenchResult(await res.json());
      else showToast("Benchmark test failed.");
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
      --bg: ${isDark ? "#06090F" : "#F5F3FF"};
      --card: ${isDark ? "#0D1526" : "#FFFFFF"};
      --card-alt: ${isDark ? "#111C33" : "#F8FAFC"};
      --border: ${isDark ? "#1E293B" : "#E2E8F0"};
      --border-strong: ${isDark ? "#334155" : "#DDD6FE"};
      --text: ${isDark ? "#E2E8F0" : "#0F172A"};
      --muted: ${isDark ? "#94A3B8" : "#475569"};
      --accent: ${isDark ? "#7C3AED" : "#5B21B6"};
      --accent-grad: linear-gradient(135deg, #4C1D95 0%, #7C3AED 100%);
      --accent-text: #FFFFFF;
      --blue: ${isDark ? "#C4B5FD" : "#5B21B6"};
      --pos: ${isDark ? "#34D399" : "#059669"};
      --neg: ${isDark ? "#FB7185" : "#E11D48"};
      --amber: ${isDark ? "#FBBF24" : "#B45309"};
      min-height: 100vh;
      background: ${isDark ? "#06090F" : "linear-gradient(180deg, #F5F3FF 0%, #FFFFFF 36%, #F8FAFC 100%)"};
      color: var(--text);
      font-family: ${isDark ? "'JetBrains Mono', ui-monospace, monospace" : "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif"};
      box-sizing: border-box;
      transition: background 0.2s, color 0.2s;
      display: flex;
      flex-direction: column;
    }
    .sa-header {
      position: sticky; top: 0; z-index: 30;
      background: ${isDark ? "rgba(9, 13, 18, 0.96)" : "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #5B21B6 100%)"};
      border-bottom: 1px solid ${isDark ? "#1E293B" : "rgba(221, 214, 254, 0.25)"};
      padding: 14px 24px;
      box-shadow: 0 8px 24px rgba(30, 27, 75, 0.18);
    }
    .sa-header-inner {
      max-width: 1440px; margin: 0 auto;
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;
    }
    .sa-body {
      flex: 1; max-width: 1440px; width: 100%; margin: 0 auto;
      padding: 20px 24px; box-sizing: border-box;
    }
    .sa-center {
      min-height: 100vh;
      background: ${isDark ? "#06090F" : "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #6D28D9 100%)"};
      color: ${isDark ? "#E2E8F0" : "#0F172A"};
      display: flex; align-items: center; justify-content: center; padding: 16px;
      font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
    }
    .sa-auth-box {
      width: 100%; max-width: 390px;
      background: ${isDark ? "#0D1526" : "#FFFFFF"};
      border: 1px solid ${isDark ? "#1E293B" : "#DDD6FE"};
      border-radius: 20px; padding: 30px;
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.32);
    }
    .sa-brand { color: #FFFFFF; font-weight: 800; font-size: 16px; letter-spacing: -0.01em; }
    .sa-sub { color: var(--muted); font-size: 12px; margin-top: 3px; }
    .sa-header-sub { color: #DDD6FE; font-size: 11px; margin-top: 2px; }
    .sa-input {
      width: 100%; box-sizing: border-box;
      background: ${isDark ? "#07090C" : "#F8FAFC"};
      border: 1px solid ${isDark ? "#334155" : "#CBD5E1"};
      color: var(--text); border-radius: 10px; padding: 9px 12px; font-size: 12.5px;
    }
    .sa-otp {
      font-size: 26px; letter-spacing: 0.45em; text-align: center;
      color: ${isDark ? "#C4B5FD" : "#5B21B6"}; font-weight: 800;
      padding: 12px; margin: 18px 0; font-family: ui-monospace, monospace;
    }
    .sa-btn {
      background: var(--card-alt); color: var(--text);
      border: 1px solid var(--border); border-radius: 999px;
      padding: 7px 14px; font-size: 11.5px; font-weight: 700;
      cursor: pointer; display: inline-flex; align-items: center; gap: 5px; transition: 0.16s;
    }
    .sa-btn:hover { border-color: var(--border-strong); }
    .sa-btn-accent { background: var(--accent-grad); color: #FFFFFF; border-color: transparent; box-shadow: 0 4px 12px rgba(91,33,182,0.22); }
    .sa-btn-blue { background: ${isDark ? "#2E1065" : "#F5F3FF"}; color: var(--blue); border-color: ${isDark ? "#5B21B6" : "#C4B5FD"}; }
    .sa-btn-amber { background: ${isDark ? "#451A03" : "#FFFBEB"}; color: var(--amber); border-color: ${isDark ? "#B45309" : "#FCD34D"}; }
    .sa-btn-red { background: ${isDark ? "#4C0519" : "#FFF1F2"}; color: var(--neg); border-color: ${isDark ? "#9F1239" : "#FECDD3"}; }
    .sa-header-btn {
      background: rgba(255,255,255,0.12); color: #FFFFFF;
      border: 1px solid rgba(255,255,255,0.32); border-radius: 999px;
      padding: 6px 13px; font-size: 11.5px; font-weight: 700; cursor: pointer;
    }
    .sa-tabs { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 18px; }
    .sa-grid-5 { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .sa-grid-4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; }
    .sa-grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(235px, 1fr)); gap: 12px; }
    .sa-clients-layout {
      display: grid;
      grid-template-columns: 245px minmax(0, 1fr);
      gap: 14px;
      align-items: start;
    }
    @media (max-width: 900px) {
      .sa-clients-layout {
        grid-template-columns: 1fr;
      }
    }
    .sa-card {
      background: var(--card); border: 1px solid var(--border);
      border-radius: 16px; padding: 18px; margin-bottom: 14px; overflow-x: auto;
      box-shadow: ${isDark ? "none" : "0 8px 26px rgba(30, 27, 75, 0.05)"};
    }
    .sa-label { font-size: 10.5px; color: ${isDark ? "#A78BFA" : "#6D28D9"}; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; }
    .sa-val { font-size: 21px; font-weight: 800; margin-top: 5px; }
    .sa-pos { color: var(--pos); }
    .sa-neg { color: var(--neg); }
    .sa-blue { color: var(--blue); }
    .sa-amber { color: var(--amber); }
    .sa-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .sa-table th {
      text-align: left; padding: 10px 10px;
      background: ${isDark ? "#0F151E" : "#F5F3FF"};
      color: ${isDark ? "#94A3B8" : "#4C1D95"};
      font-size: 10.5px; font-weight: 700; text-transform: uppercase;
      border-bottom: 1px solid var(--border-strong);
    }
    .sa-table td { padding: 10px 10px; border-bottom: 1px solid var(--border); }
    .sa-num { text-align: right !important; }
    .sa-toast { position: fixed; top: 18px; right: 18px; background: var(--accent-grad); color: #FFFFFF; font-weight: 700; font-size: 12px; padding: 10px 16px; border-radius: 10px; z-index: 999; box-shadow: 0 10px 25px rgba(30,27,75,0.28); }
    .sa-err { background: #FEF2F2; border: 1px solid #FECACA; color: #B91C1C; padding: 8px 10px; border-radius: 8px; font-size: 11.5px; margin-top: 10px; }
    .sa-breach { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; background: ${isDark ? "#2A0A0A" : "#FFF1F2"}; border: 1px solid ${isDark ? "#7F1D1D" : "#FECDD3"}; padding: 10px 14px; border-radius: 10px; font-size: 12px; margin-bottom: 8px; }
    .sa-chip { display: inline-flex; align-items: center; gap: 6px; background: ${isDark ? "#1E1B4B" : "#F5F3FF"}; border: 1px solid var(--border-strong); color: var(--blue); border-radius: 999px; padding: 6px 13px; font-size: 12px; font-weight: 700; }
    .sa-modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(5px); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 1000; }
    .sa-modal { width: 100%; max-width: 520px; max-height: 84vh; overflow-y: auto; background: var(--card); border: 1px solid var(--border-strong); border-radius: 16px; padding: 20px; box-shadow: 0 24px 60px rgba(30,27,75,0.35); }
    .sa-news-item { display: block; padding: 11px; border-radius: 10px; background: var(--card-alt); border: 1px solid var(--border); margin-bottom: 8px; text-decoration: none; color: inherit; }
  `;

  if (checking) {
    return (
      <div className="sa-center">
        <style>{styles}</style>
        <div style={{ color: "#FFFFFF", fontWeight: 700 }}>Verifying Super Admin 2FA session...</div>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="sa-center">
        <style>{styles}</style>
        <form onSubmit={handleTotpSubmit} className="sa-auth-box">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 8, marginBottom: 6 }}>
            <img
              src="/icon-512.png"
              alt="Cha-AI Technologies"
              style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover" }}
            />
            <div style={{ fontWeight: 800, fontSize: 19, color: isDark ? "#FFFFFF" : "#1E1B4B" }}>
              Cha-AI <span style={{ color: "#6D28D9" }}>Technologies</span>
            </div>
            <div style={{ fontSize: 11.5, color: "#64748B" }}>Super Admin • 2FA Security Gate</div>
          </div>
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
          <button
            type="submit"
            className="sa-btn sa-btn-accent"
            style={{ width: "100%", justifyContent: "center", padding: "12px", borderRadius: 10 }}
          >
            Unlock Super Admin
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

  const volTagColor = (tag?: string) => {
    if (tag === "CALM_COMPOUNDER") return "sa-pos";
    if (tag === "MODERATE_SWING") return "sa-amber";
    if (tag === "HIGH_BETA_WILD") return "sa-neg";
    return "sa-sub";
  };

  const filteredSmOverlap = [...smOverlap]
    .filter((row: any) => {
      const q = smSearch.trim().toUpperCase();
      if (q) {
        const symMatch = String(row.symbol || "").toUpperCase().includes(q);
        const fundMatch = (row.funds || []).some((f: any) =>
          String(f.fund_name || "").toUpperCase().includes(q)
        );
        if (!symMatch && !fundMatch) return false;
      }
      if (smConvFilter !== "ALL" && row.conviction_badge !== smConvFilter) return false;
      if (smVolFilter !== "ALL") {
        const vTag = row.volatility?.vol_tag || "UNAVAILABLE";
        if (vTag !== smVolFilter) return false;
      }
      return true;
    })
    .sort((a: any, b: any) => {
      const dir = smSortDir === "asc" ? 1 : -1;
      const getVal = (r: any) => {
        switch (smSortKey) {
          case "symbol":
            return String(r.symbol || "");
          case "fund_count":
            return Number(r.fund_count || 0);
          case "gmv":
            return (
              Number(r.growth_count || 0) * 100 +
              Number(r.momentum_count || 0) * 10 +
              Number(r.value_count || 0)
            );
          case "avg_weight_pct":
            return Number(r.avg_weight_pct || 0);
          case "conviction_badge":
            return String(r.conviction_badge || "");
          case "atr_pct_14d":
            return r.volatility?.atr_pct_14d ?? -999;
          case "annual_vol_pct":
            return r.volatility?.annual_vol_pct ?? -999;
          case "vol_tag":
            return String(r.volatility?.vol_tag || "ZZZ");
          default:
            return Number(r.fund_count || 0);
        }
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === "string" && typeof vb === "string") return va.localeCompare(vb) * dir;
      return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
    });

  const sortArrow = (key: string) =>
    smSortKey === key ? (smSortDir === "asc" ? " ▲" : " ▼") : "";

  return (
    <div className="sa-root">
      <style>{styles}</style>
      {toast && <div className="sa-toast">{toast}</div>}

      {/* PAYNEXT-STYLE GRADIENT HEADER */}
      <header className="sa-header">
        <div className="sa-header-inner">
          <a href="/" style={{ display: "flex", alignItems: "center", gap: 12, textDecoration: "none", color: "inherit" }}>
            <img
              src="/icon-512.png"
              alt="Cha-AI Technologies"
              style={{ width: 40, height: 40, borderRadius: 10, objectFit: "cover", border: "1px solid rgba(255,255,255,0.35)" }}
            />
            <div>
              <div className="sa-brand">Cha-AI Technologies // Super Admin</div>
              <div className="sa-header-sub">Institutional research, as simple as a cup of tea.</div>
            </div>
          </a>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button onClick={toggleTheme} className="sa-header-btn">
              {isDark ? "☀ Light SaaS" : "🌙 Dark Pro"}
            </button>
            <button onClick={fetchOverview} className="sa-header-btn">
              {loading ? "Syncing..." : "↻ Refresh"}
            </button>
          </div>
        </div>
      </header>

      <div className="sa-body">
        {/* Native Unified Tab Bar */}
        <div className="sa-tabs">
          {(
            [
              ["COMMAND", "Command"],
              ["CLIENTS", "Clients"],
              ["SEARCH", "Search"],
              ["RESEARCH", "Research Desk"],
              ["SCREENER", "Screener"],
              ["SMART_MONEY", "Smart Money"],
              ["WATCHLIST", "Watchlist"],
              ["NEWS", "News"],
              ["ALERTS", `Alerts (${alerts.length})`],
              ["INSTITUTIONAL", "Institutional"],
              ["COMPLIANCE", "Compliance"],
              ["HEALTH", "Health Check"],
              ["SECURITY", "Security"],
              ["TIER2", "Tier-2"],
              ["SYSTEM", "System"],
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
                  {agg.breach_count || 0} Alerts
                </div>
              </div>
            </div>

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Live Rule-Breach &amp; Risk Queue</div>
              {breaches.length === 0 ? (
                <div className="sa-pos" style={{ fontSize: 12.5, fontWeight: 600 }}>All client portfolios within risk &amp; weight limits.</div>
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
                      Inspect →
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
                      margin: 0, textAlign: "left", cursor: "pointer",
                      borderColor: c.health === "RED" ? "#E11D48" : c.health === "YELLOW" ? "#D97706" : "#059669",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 13.5 }}>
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

        {/* [S2] CLIENTS — SIDEBAR ANALYTICS & CROSS-CLIENT COMPARISON */}
        {tab === "CLIENTS" && (() => {
          const allFirms: string[] = Array.from(
            new Set(clients.map((c: any) => String(c.firm_name || "Cha-AI Internal")))
          );

          const filteredClientsList = clients.filter((c: any) => {
            const firmOk =
              clientFirmFilter === "ALL" ||
              String(c.firm_name || "Cha-AI Internal") === clientFirmFilter;
            const q = clientGlobalSearch.trim().toLowerCase();
            if (!q) return firmOk;
            return (
              firmOk &&
              (String(c.full_name || "").toLowerCase().includes(q) ||
                String(c.email || "").toLowerCase().includes(q) ||
                String(c.pan_number || "").toLowerCase().includes(q) ||
                String(c.mobile || c.phone || "").toLowerCase().includes(q))
            );
          });

          const allClientTxns = (
            clientDetail?.portfolio?.trade_history ||
            clientDetail?.transactions ||
            []
          ).filter((tx: any) => {
            const q = txnSearch.trim().toLowerCase();
            const tType = String(tx.trade_type || tx.action || "").toUpperCase();
            const tDate = String(tx.trade_date || tx.executed_at || "").slice(0, 10);
            if (txnTypeFilter !== "ALL" && !tType.includes(txnTypeFilter)) return false;
            if (txnDateFrom && tDate < txnDateFrom) return false;
            if (txnDateTo && tDate > txnDateTo) return false;
            if (!q) return true;
            return (
              String(tx.symbol || "").toLowerCase().includes(q) ||
              tType.toLowerCase().includes(q) ||
              tDate.includes(q) ||
              String(tx.note || "").toLowerCase().includes(q)
            );
          });

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Top Filter & Client Search Bar */}
              <div className="sa-card" style={{ margin: 0 }}>
                <div className="sa-grid-4">
                  <label>
                    <div className="sa-label">Filter by Firm</div>
                    <select
                      className="sa-input"
                      value={clientFirmFilter}
                      onChange={(e) => setClientFirmFilter(e.target.value)}
                    >
                      <option value="ALL">All Firms ({clients.length})</option>
                      {allFirms.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </label>
                  <label style={{ gridColumn: "span 2" }}>
                    <div className="sa-label">Search Client (Name, PAN, Mobile, Email)</div>
                    <input
                      className="sa-input"
                      placeholder="Type client name, PAN, phone number or email..."
                      value={clientGlobalSearch}
                      onChange={(e) => setClientGlobalSearch(e.target.value)}
                    />
                  </label>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
                    {selectedClient && (
                      <button
                        onClick={generateClientStatementPdf}
                        className="sa-btn sa-btn-blue"
                        style={{ width: "100%", justifyContent: "center" }}
                      >
                        📄 Statement PDF
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Left Sidebar + Right Analytics Panel */}
              <div className="sa-clients-layout">
                {/* LEFT SIDEBAR */}
                <aside
                  className="sa-card"
                  style={{ margin: 0, padding: 12, display: "flex", flexDirection: "column", gap: 6 }}
                >
                  <div className="sa-label" style={{ padding: "4px 8px" }}>Client Reports</div>
                  {(
                    [
                      ["PNL", "Reports P&L"],
                      ["VALUATION", "Portfolio Valuation"],
                      ["RISK", "Risk Profile"],
                      ["PORTFOLIO_SUMMARY", "Portfolio Summary"],
                      ["FUND_SUMMARY", "Fund Summary"],
                      ["TRANSACTIONS", "Transaction View"],
                    ] as [ClientSubTab, string][]
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      onClick={() => setClientSubTab(k)}
                      className={`sa-btn ${clientSubTab === k ? "sa-btn-accent" : ""}`}
                      style={{ width: "100%", justifyContent: "flex-start", borderRadius: 10 }}
                    >
                      {lbl}
                    </button>
                  ))}

                  <div
                    className="sa-label"
                    style={{ padding: "12px 8px 4px", borderTop: "1px solid var(--border)", marginTop: 6 }}
                  >
                    Select Client ({filteredClientsList.length})
                  </div>
                  <div style={{ maxHeight: 360, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
                    {filteredClientsList.map((c: any) => (
                      <button
                        key={c.profile_id || c.email}
                        onClick={() => openClientDetail(c)}
                        className="sa-btn"
                        style={{
                          width: "100%",
                          justifyContent: "space-between",
                          borderRadius: 8,
                          padding: "7px 10px",
                          background:
                            selectedClient?.owner_id === c.owner_id
                              ? isDark
                                ? "rgba(124,58,237,0.22)"
                                : "#F5F3FF"
                              : undefined,
                          borderColor:
                            selectedClient?.owner_id === c.owner_id ? "#7C3AED" : undefined,
                        }}
                      >
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {c.full_name}
                        </span>
                        <span className={c.pnl_pct >= 0 ? "sa-pos" : "sa-neg"} style={{ fontSize: 10.5 }}>
                          {c.pnl_pct >= 0 ? "+" : ""}{c.pnl_pct}%
                        </span>
                      </button>
                    ))}
                  </div>
                </aside>

                {/* RIGHT CONTENT PANEL */}
                <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
                  {clientSubTab === "PNL" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                      <div className="sa-card" style={{ margin: 0 }}>
                        <div className="sa-label" style={{ marginBottom: 10 }}>
                          Reports P&amp;L — All Clients Overview
                        </div>
                        <table className="sa-table">
                          <thead>
                            <tr>
                              <th>Client / Account</th>
                              <th className="sa-num">Invested</th>
                              <th className="sa-num">Current Value</th>
                              <th className="sa-num">Open P&amp;L</th>
                              <th className="sa-num">Booked P&amp;L</th>
                              <th className="sa-num">Absolute %</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredClientsList.map((c: any) => (
                              <tr key={c.profile_id || c.email} onClick={() => openClientDetail(c)} style={{ cursor: "pointer" }}>
                                <td><strong className="sa-blue">{c.full_name}</strong><div className="sa-sub">{c.email}</div></td>
                                <td className="sa-num">{fmtInr(c.invested)}</td>
                                <td className="sa-num">{fmtInr(c.current)}</td>
                                <td className={`sa-num ${(c.pnl || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>{fmtInr(c.pnl)}</td>
                                <td className="sa-num">{fmtInr(c.realized_pnl || 0)}</td>
                                <td className={`sa-num ${(c.pnl_pct || 0) >= 0 ? "sa-pos" : "sa-neg"}`}><strong>{c.pnl_pct}%</strong></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {selectedHoldings.length > 0 && (
                        <div className="sa-card" style={{ margin: 0 }}>
                          <div className="sa-label" style={{ marginBottom: 10 }}>
                            Stock-Wise P&amp;L, Shares, Rate &amp; CAGR — {selectedClient?.full_name}
                          </div>
                          <table className="sa-table">
                            <thead>
                              <tr>
                                <th>Symbol</th>
                                <th className="sa-num">Shares (Qty)</th>
                                <th className="sa-num">Avg Rate</th>
                                <th className="sa-num">Live Rate (CMP)</th>
                                <th className="sa-num">Invested</th>
                                <th className="sa-num">Current</th>
                                <th className="sa-num">Absolute P&amp;L</th>
                                <th className="sa-num">CAGR %</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedHoldings.map((h: any) => {
                                const days = calcHoldingDays(h);
                                const cagr = calcCagrPct(Number(h.invested_value || 0), Number(h.current_value || 0), days);
                                const pnlVal = Number(h.pnl || 0);
                                const pnlPct = Number(h.pnl_pct || 0);
                                return (
                                  <tr key={h.id || h.symbol}>
                                    <td><strong className="sa-blue">{h.symbol}</strong><div className="sa-sub">~{days}d held</div></td>
                                    <td className="sa-num"><strong>{h.quantity}</strong></td>
                                    <td className="sa-num">₹{Number(h.avg_buy_price || 0).toFixed(2)}</td>
                                    <td className="sa-num">₹{Number(h.cmp || h.avg_buy_price || 0).toFixed(2)}</td>
                                    <td className="sa-num">{fmtInr(h.invested_value)}</td>
                                    <td className="sa-num"><strong>{fmtInr(h.current_value)}</strong></td>
                                    <td className={`sa-num ${pnlVal >= 0 ? "sa-pos" : "sa-neg"}`}>
                                      <strong>{pnlVal >= 0 ? "+" : ""}{fmtInr(pnlVal)}</strong>
                                      <div className="sa-sub">{pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%</div>
                                    </td>
                                    <td className={`sa-num ${cagr >= 0 ? "sa-pos" : "sa-neg"}`}>
                                      <strong>{cagr >= 0 ? "+" : ""}{cagr}%</strong>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                  {clientSubTab === "VALUATION" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 10 }}>
                        Portfolio Valuation {selectedClient ? `— ${selectedClient.full_name}` : "(Select a client from left)"}
                      </div>
                      {selectedHoldings.length === 0 ? (
                        <div className="sa-sub">Select a client on the left sidebar to inspect live share valuation.</div>
                      ) : (
                        <table className="sa-table">
                          <thead>
                            <tr>
                              <th>Symbol</th><th className="sa-num">Qty</th><th className="sa-num">Avg Buy</th>
                              <th className="sa-num">CMP</th><th className="sa-num">Invested</th>
                              <th className="sa-num">Current</th><th className="sa-num">P&amp;L (₹ / %)</th><th className="sa-num">Actions</th>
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
                                  <td className="sa-num"><strong>{fmtInr(h.current_value)}</strong></td>
                                  <td className={`sa-num ${pnlVal >= 0 ? "sa-pos" : "sa-neg"}`}>
                                    <strong>{pnlVal >= 0 ? "+" : ""}{fmtInr(pnlVal)} ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%)</strong>
                                  </td>
                                  <td className="sa-num" style={{ whiteSpace: "nowrap" }}>
                                    <button
                                      onClick={() => {
                                        setEditPos(h);
                                        setTrimQty("");
                                        setTrimPrice(String(h.cmp || h.avg_buy_price || ""));
                                        setEditSl(String(h.stop_loss || ""));
                                        setEditTgt(String(h.target_price || ""));
                                      }}
                                      className="sa-btn sa-btn-amber"
                                      style={{ padding: "4px 9px", fontSize: 10.5 }}
                                    >
                                      Trim / Edit
                                    </button>
                                    <button
                                      onClick={() => handleFullExit(h)}
                                      className="sa-btn sa-btn-red"
                                      style={{ padding: "4px 9px", fontSize: 10.5, marginLeft: 5 }}
                                    >
                                      Exit
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}

                  {clientSubTab === "RISK" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 12 }}>
                        Risk Profile &amp; Guardrails {selectedClient ? `— ${selectedClient.full_name}` : ""}
                      </div>
                      <div className="sa-grid-4">
                        <label><div className="sa-label">Mgmt Fee (% p.a.)</div><input type="number" step="0.1" className="sa-input" value={metaForm.management_fee_pct ?? 2} onChange={(e) => setMetaForm({ ...metaForm, management_fee_pct: e.target.value })} /></label>
                        <label><div className="sa-label">Perf Fee (%)</div><input type="number" step="0.5" className="sa-input" value={metaForm.performance_fee_pct ?? 0} onChange={(e) => setMetaForm({ ...metaForm, performance_fee_pct: e.target.value })} /></label>
                        <label><div className="sa-label">Max Sector Wt (%)</div><input type="number" className="sa-input" value={metaForm.max_sector_weight_pct ?? 25} onChange={(e) => setMetaForm({ ...metaForm, max_sector_weight_pct: e.target.value })} /></label>
                        <label><div className="sa-label">KYC Status</div><select className="sa-input" value={metaForm.kyc_status ?? "PENDING"} onChange={(e) => setMetaForm({ ...metaForm, kyc_status: e.target.value })}><option value="PENDING">PENDING</option><option value="VERIFIED">VERIFIED</option><option value="REJECTED">REJECTED</option></select></label>
                        <label><div className="sa-label">Risk Appetite</div><select className="sa-input" value={metaForm.risk_appetite ?? "MODERATE"} onChange={(e) => setMetaForm({ ...metaForm, risk_appetite: e.target.value })}><option value="CONSERVATIVE">CONSERVATIVE</option><option value="MODERATE">MODERATE</option><option value="AGGRESSIVE">AGGRESSIVE</option></select></label>
                        <label><div className="sa-label">Carried STCL (₹)</div><input type="number" className="sa-input" value={metaForm.carried_forward_stcl ?? 0} onChange={(e) => setMetaForm({ ...metaForm, carried_forward_stcl: e.target.value })} /></label>
                        <label><div className="sa-label">Carried LTCL (₹)</div><input type="number" className="sa-input" value={metaForm.carried_forward_ltcl ?? 0} onChange={(e) => setMetaForm({ ...metaForm, carried_forward_ltcl: e.target.value })} /></label>
                        <label style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 18 }}><input type="checkbox" checked={Boolean(metaForm.trading_frozen)} onChange={(e) => setMetaForm({ ...metaForm, trading_frozen: e.target.checked })} /><span className="sa-neg" style={{ fontSize: 11.5, fontWeight: 700 }}>FREEZE TRADING</span></label>
                      </div>
                      <label style={{ display: "block", marginTop: 12 }}>
                        <div className="sa-label">RM Internal Notes (Hidden from Client)</div>
                        <textarea rows={2} className="sa-input" value={metaForm.rm_internal_notes ?? ""} onChange={(e) => setMetaForm({ ...metaForm, rm_internal_notes: e.target.value })} />
                      </label>
                      <button onClick={saveClientMeta} disabled={savingMeta} className="sa-btn sa-btn-accent" style={{ marginTop: 12 }}>
                        {savingMeta ? "Saving..." : "Save Risk Parameters"}
                      </button>
                    </div>
                  )}

                  {clientSubTab === "PORTFOLIO_SUMMARY" && (() => {
                    const partialWithdrawals = allClientTxns.filter((tx: any) => {
                      const t = String(tx.trade_type || tx.action || "").toUpperCase();
                      return t.includes("SELL") || t.includes("TRIM") || t.includes("EXIT");
                    });
                    const totalInv = Number(selectedClient?.invested || 0);
                    const totalCur = Number(selectedClient?.current || 0);
                    const absRetPct = totalInv > 0 ? Number((((totalCur - totalInv) / totalInv) * 100).toFixed(2)) : 0;
                    const avgDays = selectedHoldings.length
                      ? Math.round(selectedHoldings.reduce((s: number, h: any) => s + calcHoldingDays(h), 0) / selectedHoldings.length)
                      : 30;
                    const estXirr = selectedClient
                      ? calcSimpleXirrPct(allClientTxns, totalInv, totalCur, avgDays)
                      : 0;

                    return (
                      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                        {selectedClient && (
                          <div className="sa-grid-4">
                            <div className="sa-card" style={{ margin: 0 }}>
                              <div className="sa-label">Partial Withdrawals</div>
                              <div className="sa-val sa-amber">{partialWithdrawals.length} Times</div>
                            </div>
                            <div className="sa-card" style={{ margin: 0 }}>
                              <div className="sa-label">Absolute Return</div>
                              <div className={`sa-val ${absRetPct >= 0 ? "sa-pos" : "sa-neg"}`}>
                                {absRetPct >= 0 ? "+" : ""}{absRetPct}%
                              </div>
                            </div>
                            <div className="sa-card" style={{ margin: 0 }}>
                              <div className="sa-label">Estimated XIRR</div>
                              <div className={`sa-val ${estXirr >= 0 ? "sa-pos" : "sa-neg"}`}>
                                {estXirr >= 0 ? "+" : ""}{estXirr}%
                              </div>
                            </div>
                            <div className="sa-card" style={{ margin: 0 }}>
                              <div className="sa-label">Avg Holding Duration</div>
                              <div className="sa-val sa-blue">~{avgDays} Days</div>
                            </div>
                          </div>
                        )}

                        <div className="sa-card" style={{ margin: 0 }}>
                          <div className="sa-label" style={{ marginBottom: 10 }}>
                            Cross-Client Share Comparison ({filteredClientsList.length} Accounts)
                          </div>
                          <table className="sa-table">
                            <thead>
                              <tr><th>Client</th><th>Firm</th><th className="sa-num">Corpus</th><th className="sa-num">Deployed</th><th className="sa-num">Cash</th><th className="sa-num">Abs %</th><th className="sa-num">Breaches</th></tr>
                            </thead>
                            <tbody>
                              {filteredClientsList.map((c: any) => (
                                <tr key={c.profile_id || c.email} onClick={() => openClientDetail(c)} style={{ cursor: "pointer" }}>
                                  <td><strong className="sa-blue">{c.full_name}</strong></td>
                                  <td>{c.firm_name || "Cha-AI Internal"}</td>
                                  <td className="sa-num">{fmtInr(c.corpus)}</td>
                                  <td className="sa-num">{fmtInr(c.invested)}</td>
                                  <td className="sa-num">{fmtInr(c.cash)}</td>
                                  <td className={`sa-num ${(c.pnl_pct || 0) >= 0 ? "sa-pos" : "sa-neg"}`}><strong>{c.pnl_pct}%</strong></td>
                                  <td className="sa-num"><span className={c.breaches?.length ? "sa-neg" : "sa-pos"}>{c.breaches?.length || 0}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}

                  {clientSubTab === "FUND_SUMMARY" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 10 }}>
                        Fund Summary — Share Additions, Withdrawals, XIRR &amp; Absolute Return {selectedClient ? `(${selectedClient.full_name})` : ""}
                      </div>
                      {selectedHoldings.length === 0 ? (
                        <div className="sa-sub">Select a client on the left sidebar to view per-share addition/reduction history.</div>
                      ) : (
                        selectedHoldings.map((h: any) => {
                          const txns = Array.isArray(h.transactions) ? h.transactions : [];
                          const withdrawCount = txns.filter((tx: any) => {
                            const t = String(tx.trade_type || tx.action || "").toUpperCase();
                            return t.includes("SELL") || t.includes("TRIM") || t.includes("EXIT");
                          }).length;
                          const days = calcHoldingDays(h);
                          const absPct = Number(h.pnl_pct || 0);
                          const shareXirr = calcSimpleXirrPct(txns, Number(h.invested_value || 0), Number(h.current_value || 0), days);
                          return (
                            <div key={h.id || h.symbol} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 12, marginBottom: 10, background: "var(--card-alt)" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
                                <span className="sa-blue">{h.symbol} — Current Qty: {h.quantity}</span>
                                <span style={{ fontSize: 11.5 }}>
                                  Withdrawals: <strong className="sa-amber">{withdrawCount}</strong> • Sold: <strong>{h.sold_qty || 0}</strong> • Abs:{" "}
                                  <strong className={absPct >= 0 ? "sa-pos" : "sa-neg"}>{absPct >= 0 ? "+" : ""}{absPct.toFixed(2)}%</strong> • XIRR:{" "}
                                  <strong className={shareXirr >= 0 ? "sa-pos" : "sa-neg"}>{shareXirr >= 0 ? "+" : ""}{shareXirr}%</strong>
                                </span>
                              </div>
                              <table className="sa-table">
                                <thead><tr><th>Date</th><th>Action</th><th className="sa-num">Qty</th><th className="sa-num">Price</th></tr></thead>
                                <tbody>
                                  {txns.map((tx: any, i: number) => (
                                    <tr key={tx.id || i}>
                                      <td>{tx.trade_date || String(tx.executed_at || "").slice(0, 10)}</td>
                                      <td style={{ fontWeight: 700 }}>{tx.trade_type || tx.action}</td>
                                      <td className="sa-num">{tx.qty_sold ?? tx.quantity}</td>
                                      <td className="sa-num">₹{tx.sell_price || tx.avg_buy_price}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {clientSubTab === "TRANSACTIONS" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 10 }}>
                        Transaction View ({allClientTxns.length} Total Transactions)
                      </div>
                      <div className="sa-grid-4" style={{ marginBottom: 12 }}>
                        <input className="sa-input" placeholder="Search symbol, type, note..." value={txnSearch} onChange={(e) => setTxnSearch(e.target.value)} />
                        <select className="sa-input" value={txnTypeFilter} onChange={(e) => setTxnTypeFilter(e.target.value)}>
                          <option value="ALL">All Types</option>
                          <option value="BUY">BUY / ADD</option>
                          <option value="SELL">SELL / TRIM</option>
                          <option value="EXIT">EXIT</option>
                        </select>
                        <input type="date" className="sa-input" value={txnDateFrom} onChange={(e) => setTxnDateFrom(e.target.value)} />
                        <input type="date" className="sa-input" value={txnDateTo} onChange={(e) => setTxnDateTo(e.target.value)} />
                      </div>
                      <table className="sa-table">
                        <thead><tr><th>Date</th><th>Symbol</th><th>Action</th><th className="sa-num">Qty</th><th className="sa-num">Price</th><th className="sa-num">Realized P&amp;L</th></tr></thead>
                        <tbody>
                          {allClientTxns.map((tx: any, i: number) => (
                            <tr key={tx.id || i}>
                              <td>{tx.trade_date || String(tx.executed_at || "").slice(0, 10)}</td>
                              <td><strong className="sa-blue">{tx.symbol}</strong></td>
                              <td>{tx.trade_type || tx.action}</td>
                              <td className="sa-num">{tx.qty_sold}</td>
                              <td className="sa-num">₹{tx.sell_price || tx.avg_buy_price}</td>
                              <td className="sa-num">{tx.realized_pnl != null ? fmtInr(tx.realized_pnl) : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* UNIVERSAL SEARCH */}
        {tab === "SEARCH" && (
          <div>
            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>
                Universal Client, Holding, Trade-Date &amp; Deployment Search
              </div>
              <div className="sa-grid-4" style={{ marginBottom: 12 }}>
                <label><div className="sa-label">Name / Email / PAN</div><input className="sa-input" placeholder="Search name, email, PAN..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} /></label>
                <label><div className="sa-label">Holding Stock Symbol</div><input className="sa-input" placeholder="e.g. BLS, LUPIN" value={searchSymbol} onChange={(e) => setSearchSymbol(e.target.value.toUpperCase())} /></label>
                <label><div className="sa-label">From Date</div><input type="date" className="sa-input" value={searchFrom} onChange={(e) => { setSearchDays(0); setSearchFrom(e.target.value); }} /></label>
                <label><div className="sa-label">To Date</div><input type="date" className="sa-input" value={searchTo} onChange={(e) => { setSearchDays(0); setSearchTo(e.target.value); }} /></label>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                  <span className="sa-label">Traded in:</span>
                  {[[0, "All"], [3, "3D"], [7, "7D"], [10, "10D"]].map(([d, lbl]) => (
                    <button key={String(d)} onClick={() => { setSearchFrom(""); setSearchTo(""); setSearchDays(Number(d)); }} className={`sa-btn ${searchDays === Number(d) && !searchFrom && !searchTo ? "sa-btn-accent" : ""}`}>{lbl}</button>
                  ))}
                  <span className="sa-label" style={{ marginLeft: 8 }}>Deployed &gt;:</span>
                  {["10", "20", "50", "75"].map((pct) => (
                    <button key={pct} onClick={() => setSearchMinDeployed(searchMinDeployed === pct ? "" : pct)} className={`sa-btn ${searchMinDeployed === pct ? "sa-btn-blue" : ""}`}>{pct}%</button>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={() => { setSearchQuery(""); setSearchSymbol(""); setSearchDays(0); setSearchFrom(""); setSearchTo(""); setSearchMinDeployed(""); }} className="sa-btn">Clear</button>
                  <button onClick={runUniversalSearch} className="sa-btn sa-btn-accent">{searchLoading ? "Searching..." : "↻ Search"}</button>
                </div>
              </div>
            </div>

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Matching Accounts ({searchResults.length})</div>
              {searchResults.length === 0 ? (
                <div className="sa-sub">No accounts match the selected filters.</div>
              ) : (
                <table className="sa-table">
                  <thead>
                    <tr><th>Client / PAN</th><th className="sa-num">Corpus</th><th className="sa-num">Deployed %</th><th>Holdings</th><th>Matched Trades</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {searchResults.map((r: any) => (
                      <tr key={r.profile_id || r.email}>
                        <td><strong className="sa-blue">{r.full_name}</strong><div className="sa-sub">{r.email} • PAN: {r.pan_number}</div></td>
                        <td className="sa-num">{fmtInr(r.corpus)}</td>
                        <td className="sa-num"><strong className={r.deployed_pct >= 50 ? "sa-pos" : "sa-amber"}>{r.deployed_pct}%</strong><div className="sa-sub">{fmtInr(r.invested)}</div></td>
                        <td style={{ maxWidth: 260, fontSize: 11 }}>{r.held_symbols?.length ? r.held_symbols.join(", ") : "—"}</td>
                        <td>{r.matched_trades_count > 0 ? `${r.matched_trades_count} trade(s)` : "—"}</td>
                        <td><button onClick={() => openClientDetail(r)} className="sa-btn sa-btn-accent">Edit / View</button></td>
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
              <button type="submit" className="sa-btn sa-btn-accent">Save to Model Portfolio</button>
            </form>

            <div className="sa-card" style={{ borderColor: "#C4B5FD" }}>
              <div className="sa-label" style={{ marginBottom: 8 }}>Benchmark Comparison Test (Nifty 50 &amp; Sensex)</div>
              <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
                <input className="sa-input" style={{ maxWidth: 240 }} placeholder="Enter NSE Symbol (e.g. KEI, CDSL)" value={benchSymbol} onChange={(e) => setBenchSymbol(e.target.value.toUpperCase())} />
                <button onClick={() => runBenchmarkTest(benchSymbol)} className="sa-btn sa-btn-accent">{benchLoading ? "Testing..." : "Test vs Nifty & Sensex"}</button>
              </div>
              {benchResult && (
                <table className="sa-table">
                  <thead><tr><th>Asset</th>{periods.map((p) => <th key={p} className="sa-num">{p}</th>)}</tr></thead>
                  <tbody>
                    {(benchResult.stocks || []).map((st: any) => (
                      <tr key={st.symbol}>
                        <td><strong className="sa-blue">{st.symbol}</strong></td>
                        {periods.map((p) => { const v = st.returns?.[p]; return <td key={p} className={`sa-num ${v >= 0 ? "sa-pos" : "sa-neg"}`}><strong>{v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`}</strong></td>; })}
                      </tr>
                    ))}
                    {["NIFTY_50", "SENSEX"].map((idx) => (
                      <tr key={idx}>
                        <td><strong>{idx.replace("_", " ")}</strong></td>
                        {periods.map((p) => { const v = benchResult.benchmarks?.[idx]?.[p]; return <td key={p} className={`sa-num ${v >= 0 ? "sa-pos" : "sa-neg"}`}>{v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`}</td>; })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 8 }}>Model Portfolio Targets ({modelTargets.length})</div>
              <table className="sa-table">
                <thead><tr><th>Symbol</th><th>Sector</th><th>Rating</th><th className="sa-num">Target Wt %</th><th className="sa-num">SL</th><th className="sa-num">1Y Target</th><th>Actions</th></tr></thead>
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
                        <button onClick={() => runBenchmarkTest(m.symbol)} className="sa-btn">Test</button>
                        <button onClick={() => removeModelTarget(m.symbol)} className="sa-btn sa-btn-red">Remove</button>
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
              <button onClick={fetchScreener} className="sa-btn sa-btn-accent">{loading ? "Scanning..." : "↻ Run Scan"}</button>
            </div>
            <table className="sa-table">
              <thead><tr><th>Symbol</th><th className="sa-num">CMP</th><th className="sa-num">MCap (Cr)</th><th className="sa-num">ROCE %</th><th className="sa-num">P/E</th><th className="sa-num">PEG</th><th className="sa-num">Score</th></tr></thead>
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

        {/* SMART MONEY */}
        {tab === "SMART_MONEY" && (
          <div>
            <div className="sa-card">
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <div>
                  <div className="sa-label">Mutual Fund / Smart Money Overlap &amp; Volatility Desk</div>
                  <div className="sa-sub">Tri-Style Confluence (Growth / Momentum / Value) + 14D ATR &amp; Drawdown</div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <select className="sa-input" style={{ width: 130 }} value={smCategory} onChange={(e) => { setSmCategory(e.target.value); fetchSmartMoneyOverlap(e.target.value, smStyle, smWithVol); }}>
                    <option value="ALL">All Caps</option><option value="MIDCAP">Mid Cap</option><option value="SMALLCAP">Small Cap</option><option value="SIF">SIF</option>
                  </select>
                  <select className="sa-input" style={{ width: 130 }} value={smStyle} onChange={(e) => { setSmStyle(e.target.value); fetchSmartMoneyOverlap(smCategory, e.target.value, smWithVol); }}>
                    <option value="ALL">All Styles</option><option value="GROWTH">Growth</option><option value="MOMENTUM">Momentum</option><option value="VALUE">Value</option>
                  </select>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700 }}>
                    <input type="checkbox" checked={smWithVol} onChange={(e) => { setSmWithVol(e.target.checked); fetchSmartMoneyOverlap(smCategory, smStyle, e.target.checked); }} /> Volatility
                  </label>
                  <button onClick={seedDefaultFunds} className="sa-btn sa-btn-blue">Seed 15 Funds</button>
                  <button onClick={() => fetchSmartMoneyOverlap()} className="sa-btn sa-btn-accent">{smLoading ? "Loading..." : "↻ Refresh"}</button>
                </div>
              </div>
            </div>

            <div className="sa-card">
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <div>
                  <div className="sa-label">Hybrid Holdings Sync (Auto-Fetch + CSV Fallback)</div>
                  <div className="sa-sub">Upload CSV/XLSX directly if any scheme structure changes.</div>
                </div>
                <button onClick={runSmAutoSync} disabled={smSyncing} className="sa-btn sa-btn-amber">{smSyncing ? "Auto-Syncing..." : "⚡ Auto-Sync Holdings"}</button>
              </div>
              <form onSubmit={handleSmCsvUpload} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1.5fr auto", gap: 8, alignItems: "center" }}>
                <input className="sa-input" placeholder="Fund Name" value={csvFundName} onChange={(e) => setCsvFundName(e.target.value)} required />
                <select className="sa-input" value={csvCategory} onChange={(e) => setCsvCategory(e.target.value)}><option value="MIDCAP">MIDCAP</option><option value="SMALLCAP">SMALLCAP</option><option value="LARGECAP">LARGECAP</option><option value="FLEXICAP">FLEXICAP</option><option value="SIF">SIF</option></select>
                <select className="sa-input" value={csvStyle} onChange={(e) => setCsvStyle(e.target.value)}><option value="GROWTH">GROWTH</option><option value="MOMENTUM">MOMENTUM</option><option value="VALUE">VALUE</option><option value="BLEND">BLEND</option></select>
                <input type="file" accept=".csv,.xlsx,.xls" className="sa-input" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} />
                <button type="submit" disabled={csvUploading} className="sa-btn sa-btn-accent">{csvUploading ? "Uploading..." : "Upload CSV"}</button>
              </form>
            </div>

            <div className="sa-card">
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <div className="sa-label">MF Category Explorer</div>
                <div style={{ display: "flex", gap: 8 }}>
                  <select className="sa-input" style={{ width: 145 }} value={smFundCat} onChange={(e) => { setSmFundCat(e.target.value); fetchSmFundsSummary(e.target.value); }}>
                    <option value="MIDCAP">Mid Cap MFs</option><option value="SMALLCAP">Small Cap MFs</option><option value="ALL">All Tracked MFs</option>
                  </select>
                  <button onClick={() => fetchSmFundsSummary(smFundCat)} className="sa-btn sa-btn-blue">{smFundsLoading ? "Loading..." : "↻ Load MFs"}</button>
                </div>
              </div>
              {smStockCounts && (
                <div className="sa-grid-4" style={{ marginBottom: 14 }}>
                  <div className="sa-card" style={{ margin: 0 }}><div className="sa-label">Unique Stocks</div><div className="sa-val sa-blue">{smStockCounts.total_unique_stocks}</div></div>
                  <div className="sa-card" style={{ margin: 0 }}><div className="sa-label">Mid-Cap MFs</div><div className="sa-val sa-pos">{smStockCounts.midcap_stocks}</div></div>
                  <div className="sa-card" style={{ margin: 0 }}><div className="sa-label">Small-Cap MFs</div><div className="sa-val sa-amber">{smStockCounts.smallcap_stocks}</div></div>
                  <div className="sa-card" style={{ margin: 0 }}><div className="sa-label">Both Mid &amp; Small</div><div className="sa-val">{smStockCounts.both_mid_and_small}</div></div>
                </div>
              )}
              {smFundsSummary.length > 0 && (
                <table className="sa-table">
                  <thead><tr><th>Mutual Fund ({smFundsSummary.length})</th><th>Style</th><th className="sa-num">Total</th><th className="sa-num">Shared</th><th className="sa-num">Unique</th><th className="sa-num">Avg Backing</th><th>Inspect</th></tr></thead>
                  <tbody>
                    {smFundsSummary.map((f: any) => (
                      <tr key={f.fund_name}>
                        <td><strong className="sa-blue">{f.fund_name}</strong></td>
                        <td>{f.style}</td>
                        <td className="sa-num"><strong>{f.total_stocks}</strong></td>
                        <td className="sa-num sa-pos"><strong>{f.shared_stocks}</strong></td>
                        <td className="sa-num sa-amber">{f.unique_stocks}</td>
                        <td className="sa-num"><strong>{f.avg_mf_backing}x</strong></td>
                        <td><button onClick={() => setSelectedFund(f)} className="sa-btn sa-btn-accent" style={{ padding: "4px 9px", fontSize: 10 }}>Open</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="sa-card">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <input className="sa-input" style={{ flex: "1 1 220px", maxWidth: 300 }} placeholder="Search stock or fund..." value={smSearch} onChange={(e) => setSmSearch(e.target.value)} />
                <span className="sa-sub" style={{ fontWeight: 700 }}>{filteredSmOverlap.length} / {smOverlap.length}</span>
              </div>
              {filteredSmOverlap.length > 0 && (
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th style={{ cursor: "pointer" }} onClick={() => toggleSmSort("symbol")}>Symbol{sortArrow("symbol")}</th>
                      <th className="sa-num" style={{ cursor: "pointer" }} onClick={() => toggleSmSort("fund_count")}>Funds{sortArrow("fund_count")}</th>
                      <th className="sa-num">G / M / V</th>
                      <th className="sa-num" style={{ cursor: "pointer" }} onClick={() => toggleSmSort("avg_weight_pct")}>Avg Wt %{sortArrow("avg_weight_pct")}</th>
                      <th>Conviction</th>
                      <th className="sa-num">ATR %</th>
                      <th>Vol Tag</th>
                      <th>Check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSmOverlap.map((row: any) => {
                      const v = row.volatility || {};
                      return (
                        <tr key={row.symbol}>
                          <td><strong className="sa-blue">{row.symbol}</strong></td>
                          <td className="sa-num"><strong>{row.fund_count}</strong></td>
                          <td className="sa-num"><span className="sa-pos">{row.growth_count}</span> / <span className="sa-blue">{row.momentum_count}</span> / <span className="sa-amber">{row.value_count}</span></td>
                          <td className="sa-num">{row.avg_weight_pct}%</td>
                          <td style={{ fontWeight: 700, fontSize: 11 }}>{row.conviction_badge}</td>
                          <td className="sa-num">{v.atr_pct_14d != null ? `${v.atr_pct_14d}%` : "—"}</td>
                          <td className={volTagColor(v.vol_tag)} style={{ fontWeight: 700, fontSize: 11 }}>{v.vol_tag || "—"}</td>
                          <td><button onClick={() => openAlertMfCheck(row.symbol)} className="sa-btn" style={{ padding: "4px 8px", fontSize: 10 }}>Details</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* WATCHLIST */}
        {tab === "WATCHLIST" && (
          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: 10 }}>Shared Research Watchlist ({watchlist.length})</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <input className="sa-input" style={{ maxWidth: 240 }} placeholder="Add Symbol (e.g. KEI)" value={newWatchSym} onChange={(e) => setNewWatchSym(e.target.value.toUpperCase())} />
              <button onClick={() => { const s = newWatchSym.trim().toUpperCase(); if (s && !watchlist.includes(s)) saveWatchlist([...watchlist, s]); setNewWatchSym(""); }} className="sa-btn sa-btn-accent">+ Add</button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {watchlist.map((sym) => (
                <span key={sym} className="sa-chip">
                  {sym}
                  <button onClick={() => saveWatchlist(watchlist.filter((x) => x !== sym))} style={{ background: "none", border: "none", color: "var(--neg)", cursor: "pointer", fontWeight: 800 }}>✕</button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* NEWS */}
        {tab === "NEWS" && (
          <div className="sa-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div className="sa-label">Live Auto-Pulse Market Headlines ({newsItems.length})</div>
              <button onClick={fetchNews} className="sa-btn sa-btn-accent">{loading ? "Loading..." : "↻ Refresh"}</button>
            </div>
            {newsItems.map((n: any, idx: number) => (
              <div key={idx} style={{ padding: "11px 0", borderBottom: "1px solid var(--border)" }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{n.title || n.headline || n.symbol}</div>
                <div className="sa-sub">{n.source || "NEWS"} {n.summary ? `— ${String(n.summary).slice(0, 180)}` : ""}</div>
              </div>
            ))}
          </div>
        )}

        {/* ALERTS */}
        {tab === "ALERTS" && (
          <div className="sa-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div className="sa-label">CIO Approved Alerts ({alerts.length})</div>
              <button onClick={fetchAlerts} className="sa-btn sa-btn-accent">↻ Refresh</button>
            </div>
            {alerts.length === 0 ? (
              <div className="sa-sub">No active CIO alerts right now.</div>
            ) : (
              alerts.map((a: any) => (
                <div key={a.id} style={{ padding: "14px", border: "1px solid var(--border-strong)", borderRadius: 12, marginBottom: 10, background: "var(--card-alt)" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <strong className="sa-blue">{a.symbol} — {a.verdict}</strong>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button onClick={() => openAlertSummary(a)} className="sa-btn sa-btn-accent" style={{ padding: "4px 10px", fontSize: 10.5 }}>AI Summary</button>
                      <button onClick={() => openAlertMfCheck(a.symbol)} className="sa-btn sa-btn-amber" style={{ padding: "4px 10px", fontSize: 10.5 }}>Check MF</button>
                      <button onClick={() => openAlertFullNews(a.symbol)} className="sa-btn sa-btn-blue" style={{ padding: "4px 10px", fontSize: 10.5 }}>Full News</button>
                      <button onClick={() => dismissAlert(a.id)} className="sa-btn sa-btn-red" style={{ padding: "4px 10px", fontSize: 10.5 }}>Dismiss</button>
                    </div>
                  </div>
                  <div className="sa-sub" style={{ marginTop: 4 }}>CMP: ₹{a.cmp} | Buy: {a.buy_zone} | SL: {a.hard_stop_loss} | Target: {a.target_1y}</div>
                  <div style={{ fontSize: 12.5, marginTop: 6, whiteSpace: "pre-line" }}>{a.catalyst_thesis}</div>
                </div>
              ))
            )}
          </div>
        )}

        {/* INSTITUTIONAL */}
        {tab === "INSTITUTIONAL" && (
          <div>
            <div className="sa-grid-3" style={{ marginBottom: 14 }}>
              <div className="sa-card"><div className="sa-label">India VIX</div><div className="sa-val sa-blue">{instData?.india_vix?.value ?? "—"} ({instData?.india_vix?.regime ?? "NORMAL"})</div></div>
              <div className="sa-card"><div className="sa-label">FII Net Cash</div><div className={`sa-val ${(instData?.fii_dii?.fii_net_cr || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr</div></div>
              <div className="sa-card"><div className="sa-label">DII Net Cash</div><div className={`sa-val ${(instData?.fii_dii?.dii_net_cr || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr</div></div>
            </div>
            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 8 }}>Sector Rotation Matrix</div>
              <table className="sa-table">
                <thead><tr><th>Sector</th><th className="sa-num">1D</th><th className="sa-num">1W</th><th className="sa-num">1M</th><th className="sa-num">3M</th><th className="sa-num">1Y</th></tr></thead>
                <tbody>
                  {(instData?.sector_matrix || []).map((s: any) => (
                    <tr key={s.sector}>
                      <td><strong>{s.sector}</strong></td>
                      {["1D", "1W", "1M", "3M", "1Y"].map((k) => <td key={k} className={`sa-num ${(s[k] || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>{s[k]}%</td>)}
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

        {/* [HEALTH] ALL-IN-ONE API & DATA HEALTH CHECK */}
        {tab === "HEALTH" && (
          <div className="sa-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
              <div>
                <div className="sa-label">System &amp; API Health Diagnostics</div>
                <div className="sa-sub">Real-time status of Supabase DB, MF Snapshot, FII/DII, Yahoo Finance, NSE &amp; Env Keys.</div>
              </div>
              <button
                onClick={async () => {
                  setLoading(true);
                  try {
                    const res = await fetch(`${ENGINE_URL}/super-admin/api/health-check`, {
                      headers: authHeaders(),
                      credentials: "include",
                    });
                    if (res.ok) {
                      const d = await res.json();
                      setOverview((prev: any) => ({ ...prev, health_check: d }));
                      showToast(`Health Check: ${d.overall}`);
                    } else {
                      showToast("Health endpoint returned an error or is not yet deployed.");
                    }
                  } catch {
                    showToast("Unable to reach health-check endpoint.");
                  }
                  setLoading(false);
                }}
                className="sa-btn sa-btn-accent"
              >
                {loading ? "Checking..." : "⚡ Run Health Check"}
              </button>
            </div>
            <div className="sa-grid-3">
              {(overview?.health_check?.checks || []).length === 0 ? (
                <div className="sa-sub">Click <strong>Run Health Check</strong> to probe all APIs and data feeds.</div>
              ) : (
                (overview?.health_check?.checks || []).map((c: any) => (
                  <div key={c.name} className="sa-card" style={{ margin: 0, borderColor: c.status === "OK" ? "#059669" : c.status === "WARN" ? "#D97706" : "#E11D48" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 13 }}>
                      <span>{c.name}</span>
                      <span className={c.status === "OK" ? "sa-pos" : c.status === "WARN" ? "sa-amber" : "sa-neg"}>{c.status}</span>
                    </div>
                    <div className="sa-sub" style={{ marginTop: 4 }}>{c.category} • {c.latency_ms} ms</div>
                    <div style={{ fontSize: 11.5, marginTop: 6 }}>{c.detail}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* [SECURITY] DEDICATED SECURITY & ACCESS AUDIT */}
        {tab === "SECURITY" && (
          <div>
            <div className="sa-grid-4" style={{ marginBottom: 14 }}>
              <div className="sa-card"><div className="sa-label">Role Isolation (RLS)</div><div className="sa-val sa-pos">ACTIVE</div></div>
              <div className="sa-card"><div className="sa-label">2FA Super Admin Gate</div><div className="sa-val sa-pos">TOTP ON</div></div>
              <div className="sa-card"><div className="sa-label">Bound Devices</div><div className="sa-val sa-blue">{clients.reduce((sum: number, c: any) => sum + Number(c.trusted_devices_count || 0), 0)}</div></div>
              <div className="sa-card"><div className="sa-label">Key Rotation Status</div><div className="sa-val sa-amber">MANUAL</div></div>
            </div>
            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Active Client Sessions &amp; Force Logout</div>
              <table className="sa-table">
                <thead><tr><th>Account</th><th>Status</th><th>Devices</th><th>Security Action</th></tr></thead>
                <tbody>
                  {clients.map((c: any) => (
                    <tr key={c.profile_id || c.email}>
                      <td><strong>{c.full_name}</strong><div className="sa-sub">{c.email}</div></td>
                      <td><strong className={c.is_active ? "sa-pos" : "sa-neg"}>{c.is_active ? "ACTIVE" : "SUSPENDED"}</strong></td>
                      <td>{c.trusted_devices_count} device(s)</td>
                      <td><button onClick={() => unbindDevices(c.profile_id)} className="sa-btn sa-btn-red">Force Logout All</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* [TIER-2] MFD / PARTNER DESKS & FEATURE GATES */}
        {tab === "TIER2" && <SuperAdminTier2Tab />}

        {/* [S5] SYSTEM */}
        {tab === "SYSTEM" && (
          <div>
            <div className="sa-grid-4" style={{ marginBottom: 14 }}>
              <div className="sa-card"><div className="sa-label">Gemini / Stage-1 Calls</div><div className="sa-val sa-pos">{apiTelemetry.gemini_calls || 0}</div></div>
              <div className="sa-card"><div className="sa-label">Grok / Stage-2 Calls</div><div className="sa-val sa-blue">{apiTelemetry.grok_calls || 0}</div></div>
              <div className="sa-card"><div className="sa-label">FCM Pushes Sent</div><div className="sa-val sa-amber">{apiTelemetry.fcm_pushes || 0}</div></div>
              <div className="sa-card"><div className="sa-label">Last Scan</div><div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 8 }}>{apiTelemetry.last_scan_at || "N/A"}</div></div>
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
                        <button onClick={() => toggleClientActive(c.profile_id, !c.is_active)} className="sa-btn">{c.is_active ? "Suspend" : "Activate"}</button>
                        <button onClick={() => unbindDevices(c.profile_id)} className="sa-btn sa-btn-red">Unbind Devices</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: Trim / Sell / Update SL & Target */}
      {editPos && (
        <div className="sa-modal-backdrop" onClick={() => setEditPos(null)}>
          <div className="sa-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <strong style={{ fontSize: 15 }}>Manage {editPos.symbol} ({editPos.quantity} qty)</strong>
              <button onClick={() => setEditPos(null)} className="sa-btn" style={{ padding: "3px 9px" }}>✕</button>
            </div>
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, marginBottom: 14 }}>
              <div className="sa-label sa-amber" style={{ marginBottom: 8 }}>Partial Sell / Trim</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                <input type="number" placeholder="Qty to sell" value={trimQty} onChange={(e) => setTrimQty(e.target.value)} className="sa-input" />
                <input type="number" placeholder="Sell price ₹" value={trimPrice} onChange={(e) => setTrimPrice(e.target.value)} className="sa-input" />
              </div>
              <button onClick={handlePartialSell} className="sa-btn sa-btn-amber" style={{ width: "100%", justifyContent: "center" }}>Execute Trim / Sell</button>
            </div>
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
              <div className="sa-label sa-blue" style={{ marginBottom: 8 }}>Update SL / Target</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                <input type="number" placeholder="Stop Loss ₹" value={editSl} onChange={(e) => setEditSl(e.target.value)} className="sa-input" />
                <input type="number" placeholder="Target ₹" value={editTgt} onChange={(e) => setEditTgt(e.target.value)} className="sa-input" />
              </div>
              <button onClick={handleUpdateLevels} className="sa-btn sa-btn-accent" style={{ width: "100%", justifyContent: "center" }}>Save SL / Target</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Alert AI Summary, Full News & Check MF */}
      {alertModal && (
        <div className="sa-modal-backdrop" onClick={() => setAlertModal(null)}>
          <div className="sa-modal" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border)", paddingBottom: 10, marginBottom: 12 }}>
              <strong style={{ fontSize: 15 }}>
                {alertModal.symbol} — {alertModal.type === "SUMMARY" ? "AI Research Summary" : alertModal.type === "MF_CHECK" ? "Smart Money MF Overlap" : "Full News Feed"}
              </strong>
              <button onClick={() => setAlertModal(null)} className="sa-btn" style={{ padding: "3px 9px" }}>✕</button>
            </div>
            {alertModal.loading ? (
              <div className="sa-sub" style={{ textAlign: "center", padding: "24px 0" }}>Loading...</div>
            ) : alertModal.type === "SUMMARY" ? (
              <div style={{ fontSize: 13, lineHeight: 1.6 }}>{alertModal.data?.one_line_verdict || alertModal.data?.what_actually_happened || alertModal.data?.overview}</div>
            ) : alertModal.type === "MF_CHECK" ? (
              <div>
                <div className="sa-grid-4" style={{ marginBottom: 12 }}>
                  <div className="sa-card" style={{ margin: 0, padding: 10 }}><div className="sa-label">Funds</div><div className="sa-val">{alertModal.data?.fund_count ?? 0}</div></div>
                  <div className="sa-card" style={{ margin: 0, padding: 10 }}><div className="sa-label">Growth</div><div className="sa-val sa-pos">{alertModal.data?.growth_count ?? 0}</div></div>
                  <div className="sa-card" style={{ margin: 0, padding: 10 }}><div className="sa-label">Momentum</div><div className="sa-val sa-blue">{alertModal.data?.momentum_count ?? 0}</div></div>
                  <div className="sa-card" style={{ margin: 0, padding: 10 }}><div className="sa-label">Value</div><div className="sa-val sa-amber">{alertModal.data?.value_count ?? 0}</div></div>
                </div>
                {(alertModal.data?.funds || []).length > 0 && (
                  <table className="sa-table">
                    <thead><tr><th>Fund Name</th><th>Style</th><th className="sa-num">Wt %</th></tr></thead>
                    <tbody>
                      {alertModal.data.funds.map((f: any, i: number) => (
                        <tr key={i}><td><strong>{f.fund_name}</strong></td><td>{f.style}</td><td className="sa-num">{f.weight_pct}%</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              <div>
                {(alertModal.data || []).map((art: any, idx: number) => (
                  <a key={idx} href={art.link} target="_blank" rel="noreferrer" className="sa-news-item">
                    <div className="sa-blue" style={{ fontWeight: 700, fontSize: 12.5 }}>{art.title}</div>
                    <div className="sa-sub" style={{ fontSize: 10.5, marginTop: 3 }}>{art.published}</div>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 3: Fund Drill-Down */}
      {selectedFund && (
        <div className="sa-modal-backdrop" onClick={() => setSelectedFund(null)}>
          <div className="sa-modal" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border)", paddingBottom: 10, marginBottom: 12 }}>
              <div>
                <strong className="sa-blue" style={{ fontSize: 15 }}>{selectedFund.fund_name}</strong>
                <div className="sa-sub">{selectedFund.category} • {selectedFund.style}</div>
              </div>
              <button onClick={() => setSelectedFund(null)} className="sa-btn" style={{ padding: "3px 9px" }}>✕</button>
            </div>
            <table className="sa-table">
              <thead><tr><th>Stock Symbol</th><th className="sa-num">Fund Wt %</th><th className="sa-num">Held by MFs</th><th>Consensus</th></tr></thead>
              <tbody>
                {(selectedFund.holdings || []).map((st: any) => (
                  <tr key={st.symbol}>
                    <td><strong className="sa-blue">{st.symbol}</strong></td>
                    <td className="sa-num">{st.weight_pct}%</td>
                    <td className="sa-num"><strong>{st.held_by_total_mfs} MFs</strong></td>
                    <td style={{ fontWeight: 700, fontSize: 11 }}>{st.consensus_tag}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <GlobalFooter theme={theme} />
    </div>
  );
}
