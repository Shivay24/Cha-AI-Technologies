"use client";

import React, { useState, useEffect, useCallback } from "react";
import { generateStatementPdf } from "@/lib/generateStatementPdf";
import GlobalFooter from "@/components/GlobalFooter";
import { SuperAdminTier2Tab } from "@/components/SuperAdminTier2Tab";

const ENGINE_URL =
  process.env.NEXT_PUBLIC_QUANT_ENGINE_URL || "https://cha-ai-technologies.onrender.com";

const DEFAULT_OWNER_ID = "00000000-0000-0000-0000-000000000001";

type AdminTab =
  | "COMMAND"
  | "CLIENTS"
  | "SEARCH"
  | "RESEARCH"
  | "SMART_MONEY"
  | "ALERTS"
  | "INSTITUTIONAL"
  | "COMPLIANCE"
  | "HEALTH"
  | "SECURITY"
  | "TIER2"
  | "MY_PORTFOLIO"
  | "PROFILE_ADMINS"
  | "SYSTEM";

type ClientSubTab =
  | "PNL"
  | "VALUATION"
  | "RISK"
  | "PORTFOLIO_SUMMARY"
  | "FUND_SUMMARY"
  | "TRANSACTIONS";

const SUB_ADMIN_PERM_LABELS: { key: string; label: string }[] = [
  { key: "command", label: "Command Tab" },
  { key: "clients", label: "Clients Tab" },
  { key: "search", label: "Search Tab" },
  { key: "research", label: "Research Desk" },
  { key: "alerts", label: "Alerts Tab" },
  { key: "smart_money", label: "Smart Money" },
  { key: "institutional", label: "Institutional" },
  { key: "compliance", label: "Compliance" },
  { key: "health", label: "Health Check" },
  { key: "security", label: "Security & Pen-Test" },
  { key: "tier2", label: "Tier-2 Governance" },
  { key: "my_portfolio", label: "My Portfolio" },
  { key: "system", label: "System Tab" },
  { key: "profile", label: "Profile & Admins Tab" },
  { key: "otp_actions", label: "OTP Step-Up" },
  { key: "edit_portfolio", label: "Edit Portfolio" },
];

const EMPTY_SUB_ADMIN_PERMS: Record<string, boolean> = SUB_ADMIN_PERM_LABELS.reduce(
  (acc, item) => ({ ...acc, [item.key]: false }),
  {} as Record<string, boolean>
);

const ALERT_SECTOR_KW: Record<string, string[]> = {
  CEMENT: [
    "CEMENT",
    "NUVOCO",
    "ULTRATECH",
    "AMBUJA",
    "ACC",
    "DALMIA",
    "PRISM",
    "JSW CEMENT",
    "KCP",
    "INFRA",
  ],
  PHARMA: [
    "PHARM",
    "DRUG",
    "BIO",
    "HEALTH",
    "LUPIN",
    "CIPLA",
    "SUNPHARMA",
    "DRREDDY",
    "ASTERDM",
  ],
  IT: [
    "TECH",
    "SOFTWARE",
    "TCS",
    "INFY",
    "WIPRO",
    "HCLTECH",
    "COFORGE",
    "PERSISTENT",
    "TATATECH",
    "AFFLE",
  ],
  AUTO: ["AUTO", "MOTOR", "TYRE", "MARUTI", "TATAMOTORS", "EICHER", "FORCEMOT"],
  BANK: [
    "BANK",
    "FIN",
    "NBFC",
    "HDFC",
    "ICICI",
    "SBIN",
    "KOTAK",
    "AXIS",
    "BAJFINANCE",
    "CDSL",
    "CAMS",
  ],
  CHEMICAL: [
    "CHEM",
    "FERT",
    "DEEPAKNTR",
    "ALKYLAMINE",
    "SRF",
    "PIIND",
    "HSCL",
    "FINEORG",
    "CLEAN",
  ],
  FMCG: ["FMCG", "FOOD", "BEV", "NESTLE", "BRITANNIA", "ITC", "DABUR", "MARICO"],
};

export default function SuperAdminPortal() {
  // Share Management Modal State (Trim / Sell / Update)
  const [editPos, setEditPos] = useState<any | null>(null);
  const [trimQty, setTrimQty] = useState("");
  const [trimPrice, setTrimPrice] = useState("");
  const [editSl, setEditSl] = useState("");
  const [editTgt, setEditTgt] = useState("");

  // OTP Step-Up Modal State
  const [otpModal, setOtpModal] = useState<{
    open: boolean;
    purpose: string;
    title: string;
    code: string;
    sending: boolean;
    onConfirm: (otpCode: string) => Promise<void>;
  } | null>(null);

  // Alerts Modal State (AI Summary, Full News & Check MF)
  const [alertModal, setAlertModal] = useState<{
    type: "SUMMARY" | "NEWS" | "MF_CHECK";
    symbol: string;
    loading: boolean;
    data: any;
  } | null>(null);

  // Alerts Rules & Telemetry
  const [alertRules, setAlertRules] = useState<any[]>([]);
  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleType, setNewRuleType] = useState("EXCLUDE_KEYWORD");
  const [newRulePattern, setNewRulePattern] = useState("");
  const [resyncingAlerts, setResyncingAlerts] = useState(false);
  const [newsSourcesMeta, setNewsSourcesMeta] = useState<Record<string, number>>({});
  const [alertSectorFilter, setAlertSectorFilter] = useState("ALL");
  const [alertSearchQuery, setAlertSearchQuery] = useState("");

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
  const [smPickSymbol, setSmPickSymbol] = useState("");
  const [smDetailModal, setSmDetailModal] = useState<{
    open: boolean;
    symbol: string;
    loading: boolean;
    row: any;
    check: any;
  } | null>(null);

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
  const [actorInfo, setActorInfo] = useState<{
    email: string;
    role: string;
    is_sub_admin: boolean;
    permissions: Record<string, boolean>;
  }>({
    email: "super-admin",
    role: "SUPER_ADMIN",
    is_sub_admin: false,
    permissions: {},
  });

  const canAdmin = useCallback(
    (permKey: string) => {
      if (!actorInfo.is_sub_admin) return true;
      return Boolean(actorInfo.permissions?.[permKey]);
    },
    [actorInfo]
  );

  // Default to Paynext Light SaaS Theme
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [tab, setTab] = useState<AdminTab>("COMMAND");
  const [loading, setLoading] = useState(false);

  // Clients Sidebar Analytics States
  const [clientSubTab, setClientSubTab] = useState<ClientSubTab>("PNL");
  const [clientFirmFilter, setClientFirmFilter] = useState<string>("ALL");
  const [clientGlobalSearch, setClientGlobalSearch] = useState<string>("");
  const [fundHoldersQuery, setFundHoldersQuery] = useState<string>("");
  const [fundHoldersList, setFundHoldersList] = useState<any[]>([]);
  const [fundHoldersLoading, setFundHoldersLoading] = useState(false);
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

  // Command breach notice
  const [breachNoticeMsg, setBreachNoticeMsg] = useState(
    "Rule breach alert: please review position weights and stop-loss levels."
  );

  // Research Desk (Model Portfolio + Watchlist + Screener + Dossier)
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
  const [researchBarInput, setResearchBarInput] = useState("");
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [screenerData, setScreenerData] = useState<any[]>([]);
  const [dossierSym, setDossierSym] = useState("");
  const [dossierData, setDossierData] = useState<any>(null);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierNews, setDossierNews] = useState<any[]>([]);
  const [benchSymbol, setBenchSymbol] = useState("");
  const [benchResult, setBenchResult] = useState<any>(null);
  const [benchLoading, setBenchLoading] = useState(false);

  // My Portfolio (Personal Admin Editable Holdings)
  const [myPms, setMyPms] = useState<any>(null);
  const [myPmsLoading, setMyPmsLoading] = useState(false);
  const [mySym, setMySym] = useState("");
  const [myQty, setMyQty] = useState("");
  const [myBuy, setMyBuy] = useState("");
  const [mySl, setMySl] = useState("");
  const [myTgt, setMyTgt] = useState("");
  const [myBenchResult, setMyBenchResult] = useState<any>(null);
  const [myBenchLoading, setMyBenchLoading] = useState(false);

  // Alerts & Institutional
  const [alerts, setAlerts] = useState<any[]>([]);
  const [instData, setInstData] = useState<any>(null);

  // Compliance & Violations
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [violations, setViolations] = useState<any[]>([]);
  const [compFrom, setCompFrom] = useState("");
  const [compTo, setCompTo] = useState("");

  // Security & Pen-Test
  const [securityData, setSecurityData] = useState<any>(null);
  const [secFirmFilter, setSecFirmFilter] = useState("ALL");
  const [secClientSearch, setSecClientSearch] = useState("");
  const [pentestBusy, setPentestBusy] = useState(false);

  // Profile & Multi-Admin
  const [adminProfileData, setAdminProfileData] = useState<any>(null);
  const [profName, setProfName] = useState("");
  const [profEmail, setProfEmail] = useState("");
  const [profPhone, setProfPhone] = useState("");
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPhone, setNewAdminPhone] = useState("");
  const [newAdminPass, setNewAdminPass] = useState("");
  const [newAdminPerms, setNewAdminPerms] = useState<Record<string, boolean>>(EMPTY_SUB_ADMIN_PERMS);

  // Universal Search
  const [searchFirmId, setSearchFirmId] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSymbol, setSearchSymbol] = useState("");
  const [searchDays, setSearchDays] = useState<number>(0);
  const [searchFrom, setSearchFrom] = useState("");
  const [searchTo, setSearchTo] = useState("");
  const [searchMinDeployed, setSearchMinDeployed] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [toast, setToast] = useState("");

  // Hydration-safe IST today string (prevents React #425 / #418 mismatch)
  const [istToday, setIstToday] = useState("");
  useEffect(() => {
    setIstToday(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3400);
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

  const triggerOtpAction = async (
    purpose: string,
    title: string,
    onConfirm: (otpCode: string) => Promise<void>
  ) => {
    setOtpModal({ open: true, purpose, title, code: "", sending: true, onConfirm });
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/otp/request`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ purpose, target: actorInfo.email || "super-admin" }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.provider_mode === "FIXED") {
        showToast("Sandbox OTP ready (use DEV_FIXED_OTP configured in env).");
      } else if (res.ok) {
        showToast(`OTP dispatched via ${d.provider_mode}.`);
      }
    } catch {}
    setOtpModal((prev) => (prev ? { ...prev, sending: false } : null));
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

  const calcSimpleXirrPct = (
    txns: any[],
    fallbackInvested: number,
    currentVal: number,
    days: number
  ): number => {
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

  const calcHoldingDayPnl = (h: any): { dayPnl: number; dayPnlPct: number } => {
    const qty = Number(h?.quantity || 0);
    if (qty <= 0) return { dayPnl: 0, dayPnlPct: 0 };

    const cmp = Number(h?.cmp ?? h?.avg_buy_price ?? 0);
    const avgBuy = Number(h?.avg_buy_price ?? cmp);
    const rawPrev = Number(h?.prev_close ?? 0);

    const openedRaw = String(h?.opened_at || h?.created_at || "");
    const openedIst =
      istToday && openedRaw
        ? new Date(openedRaw).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
        : "";

    const isOpenedToday = Boolean(istToday && openedIst === istToday);
    const basePrice =
      rawPrev > 0 && !isOpenedToday ? rawPrev : avgBuy > 0 ? avgBuy : rawPrev;

    if (h?.day_pnl != null && !isOpenedToday && rawPrev > 0) {
      const dp = Number(h.day_pnl);
      const pct = basePrice > 0 ? Number(((dp / (basePrice * qty)) * 100).toFixed(2)) : 0;
      return { dayPnl: dp, dayPnlPct: pct };
    }

    const dayPnl = (cmp - basePrice) * qty;
    const dayPnlPct = basePrice > 0 ? Number((((cmp - basePrice) / basePrice) * 100).toFixed(2)) : 0;
    return { dayPnl: Number(dayPnl.toFixed(2)), dayPnlPct };
  };

  const runUniversalSearch = useCallback(async () => {
    setSearchLoading(true);
    try {
      const qs = new URLSearchParams();
      if (searchFirmId && searchFirmId !== "ALL") qs.set("desk_owner_id", searchFirmId);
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
  }, [searchFirmId, searchQuery, searchSymbol, searchDays, searchFrom, searchTo, searchMinDeployed]);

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
        if (data.actor) {
          setActorInfo({
            email: data.actor.email || "super-admin",
            role: data.actor.role || "SUPER_ADMIN",
            is_sub_admin: Boolean(data.actor.is_sub_admin),
            permissions: data.actor.permissions || {},
          });
        }
        setAuthed(true);
      }
    } catch {}
    setLoading(false);
    setChecking(false);
  }, []);

  const fetchMyPortfolio = useCallback(async () => {
    setMyPmsLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/summary?owner_id=${DEFAULT_OWNER_ID}`);
      if (res.ok) setMyPms(await res.json());
    } catch {}
    setMyPmsLoading(false);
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
      const qs = new URLSearchParams({ limit: "100" });
      if (compFrom) qs.set("date_from", compFrom);
      if (compTo) qs.set("date_to", compTo);
      const res = await fetch(`${ENGINE_URL}/super-admin/api/audit-logs?${qs.toString()}`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.logs || []);
        setViolations(data.violations || []);
      }
    } catch {}
  }, [compFrom, compTo]);

  const fetchScreener = useCallback(async () => {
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
    const clean = Array.from(
      new Set(next.map((x) => x.replace(".NS", "").trim().toUpperCase()).filter(Boolean))
    );
    setWatchlist(clean);
    await fetch(`${ENGINE_URL}/watchlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner_id: DEFAULT_OWNER_ID, symbols: clean }),
    });
    showToast("Watchlist updated.");
  };

  const openStockDossier = async (symRaw: string) => {
    const sym = symRaw.replace(".NS", "").trim().toUpperCase();
    if (!sym) return;
    setDossierSym(sym);
    setDossierLoading(true);
    try {
      const [sRes, bRes, nRes] = await Promise.allSettled([
        fetch(`${ENGINE_URL}/stock/single/${encodeURIComponent(sym)}`),
        fetch(`${ENGINE_URL}/portfolio/relative-performance`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symbols: [sym] }),
        }),
        fetch(`${ENGINE_URL}/alerts/${encodeURIComponent(sym)}/full-news`),
      ]);
      if (sRes.status === "fulfilled" && sRes.value.ok) setDossierData(await sRes.value.json());
      if (bRes.status === "fulfilled" && bRes.value.ok) setBenchResult(await bRes.value.json());
      if (nRes.status === "fulfilled" && nRes.value.ok) {
        const nd = await nRes.value.json();
        setDossierNews(nd.company_articles || nd.articles || []);
      }
    } finally {
      setDossierLoading(false);
    }
  };

  const fetchAlertsAndRules = useCallback(async () => {
    try {
      const [aRes, rRes, pRes] = await Promise.allSettled([
        fetch(`${ENGINE_URL}/alerts`),
        fetch(`${ENGINE_URL}/super-admin/api/alerts/rules`, {
          headers: authHeaders(),
          credentials: "include",
        }),
        fetch(`${ENGINE_URL}/news/auto-pulse`),
      ]);
      if (aRes.status === "fulfilled" && aRes.value.ok) {
        setAlerts((await aRes.value.json()).alerts || []);
      }
      if (rRes.status === "fulfilled" && rRes.value.ok) {
        setAlertRules((await rRes.value.json()).rules || []);
      }
      if (pRes.status === "fulfilled" && pRes.value.ok) {
        const pd = await pRes.value.json();
        setNewsSourcesMeta(pd?.feed_telemetry?.sources || {});
      }
    } catch {}
  }, []);

  const handleResyncAlerts = async () => {
    setResyncingAlerts(true);
    try {
      const res = await fetch(`${ENGINE_URL}/news/auto-pulse?force=true`, { method: "POST" });
      if (res.ok) {
        const d = await res.json();
        setNewsSourcesMeta(d?.feed_telemetry?.sources || {});
        showToast("Alerts re-synced with live feeds.");
        fetchAlertsAndRules();
      }
    } finally {
      setResyncingAlerts(false);
    }
  };

  const handleAddAlertRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRulePattern.trim()) return;
    const res = await fetch(`${ENGINE_URL}/super-admin/api/alerts/rules`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({
        rule_name: newRuleName.trim() || newRulePattern.trim(),
        rule_type: newRuleType,
        pattern: newRulePattern.trim(),
        severity: "MEDIUM",
        is_active: true,
      }),
    });
    if (res.ok) {
      setNewRuleName("");
      setNewRulePattern("");
      showToast("AI News Filter rule saved.");
      fetchAlertsAndRules();
    }
  };

  const handleDeleteAlertRule = async (id: string) => {
    const res = await fetch(`${ENGINE_URL}/super-admin/api/alerts/rules/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
      credentials: "include",
    });
    if (res.ok) {
      setAlertRules((prev) => prev.filter((r) => r.id !== id));
      showToast("Rule deleted.");
    }
  };

  const fetchSecurityData = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/security/status`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.ok) setSecurityData(await res.json());
    } catch {}
  }, []);

  const fetchAdminProfileData = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/profile`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const d = await res.json();
        setAdminProfileData(d);
        setProfName(d.profile?.full_name || "Super Admin");
        setProfEmail(d.profile?.email || actorInfo.email);
        setProfPhone(d.profile?.phone_number || "");
      }
    } catch {}
  }, [actorInfo.email]);

  const fetchSmartMoneyOverlap = useCallback(
    async (cat = smCategory, sty = smStyle, vol = smWithVol) => {
      setSmLoading(true);
      try {
        const qs = new URLSearchParams({
          category: cat,
          style: sty,
          with_volatility: vol ? "true" : "false",
          max_vol_items: "150",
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

  const openSmartMoneyStockModal = async (symbolRaw: string, rowHint?: any) => {
    const sym = String(symbolRaw || "").replace(".NS", "").trim().toUpperCase();
    if (!sym) return;
    const matchedRow =
      rowHint || smOverlap.find((r: any) => String(r.symbol || "").toUpperCase() === sym) || null;

    setSmDetailModal({ open: true, symbol: sym, loading: true, row: matchedRow, check: null });
    try {
      const res = await fetch(`${ENGINE_URL}/smart-money/check/${encodeURIComponent(sym)}`);
      const checkData = res.ok ? await res.json() : null;
      setSmDetailModal({
        open: true,
        symbol: sym,
        loading: false,
        row: matchedRow,
        check: checkData,
      });
    } catch {
      setSmDetailModal({
        open: true,
        symbol: sym,
        loading: false,
        row: matchedRow,
        check: null,
      });
    }
  };

  const seedDefaultFunds = async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/smart-money/funds/seed-defaults`, { method: "POST" });
      if (res.ok) {
        const d = await res.json();
        showToast(`Seeded ${d.seeded_count || 15} default MF funds.`);
        fetchSmartMoneyOverlap();
        fetchSmFundsSummary(smFundCat);
      }
    } catch {}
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
        fetchSmartMoneyOverlap();
        fetchSmFundsSummary(smFundCat);
      }
    } finally {
      setSmSyncing(false);
    }
  };

  const handleSmCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile || !csvFundName.trim()) return;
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
      if (res.ok) {
        showToast("CSV uploaded.");
        setCsvFile(null);
        fetchSmartMoneyOverlap();
        fetchSmFundsSummary(smFundCat);
      }
    } finally {
      setCsvUploading(false);
    }
  };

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
    if (tab === "RESEARCH") {
      fetchModelTargets();
      fetchWatchlist();
      fetchScreener();
    }
    if (tab === "COMPLIANCE") fetchAuditLogs();
    if (tab === "SECURITY") fetchSecurityData();
    if (tab === "PROFILE_ADMINS") fetchAdminProfileData();
    if (tab === "MY_PORTFOLIO") fetchMyPortfolio();
    if (tab === "SMART_MONEY") {
      if (smOverlap.length === 0) fetchSmartMoneyOverlap();
      if (smFundsSummary.length === 0) fetchSmFundsSummary(smFundCat);
    }
    if (tab === "ALERTS") fetchAlertsAndRules();
    if (tab === "INSTITUTIONAL" && !instData) fetchInstitutional();
  }, [
    authed,
    tab,
    fetchModelTargets,
    fetchWatchlist,
    fetchScreener,
    fetchAuditLogs,
    fetchSecurityData,
    fetchAdminProfileData,
    fetchMyPortfolio,
    fetchSmartMoneyOverlap,
    fetchSmFundsSummary,
    fetchAlertsAndRules,
    fetchInstitutional,
    smOverlap.length,
    smFundsSummary.length,
    smFundCat,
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
      setActorInfo({
        email: "super-admin",
        role: d.role || "SUPER_ADMIN",
        is_sub_admin: Boolean(d.is_sub_admin),
        permissions: d.permissions || {},
      });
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
      }
    } catch {}
  };

  const runFundHoldersSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundHoldersQuery.trim()) return;
    setFundHoldersLoading(true);
    try {
      const qs = new URLSearchParams({ q: fundHoldersQuery.trim() });
      if (clientFirmFilter !== "ALL") qs.set("desk_owner_id", clientFirmFilter);
      const res = await fetch(`${ENGINE_URL}/super-admin/api/clients/fund-holders?${qs.toString()}`, {
        headers: authHeaders(),
        credentials: "include",
      });
      if (res.ok) setFundHoldersList((await res.json()).holders || []);
    } finally {
      setFundHoldersLoading(false);
    }
  };

  const handlePartialSell = async () => {
    if (!editPos || !trimQty || !trimPrice) return;
    const res = await fetch(`${ENGINE_URL}/portfolio/partial-sell/${editPos.id}`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        sell_qty: Number(trimQty),
        sell_price: Number(trimPrice),
        note: "Super Admin Trim/Sell",
      }),
    });
    if (res.ok) {
      showToast(`Sold ${trimQty} shares of ${editPos.symbol}`);
      setEditPos(null);
      if (tab === "MY_PORTFOLIO") fetchMyPortfolio();
      else if (selectedClient) await openClientDetail(selectedClient);
      fetchOverview();
    }
  };

  const handleUpdateLevels = async () => {
    if (!editPos) return;
    const res = await fetch(`${ENGINE_URL}/portfolio/update/${editPos.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        stop_loss: editSl !== "" ? Number(editSl) : undefined,
        target_price: editTgt !== "" ? Number(editTgt) : undefined,
      }),
    });
    if (res.ok) {
      showToast(`Updated SL/Target for ${editPos.symbol}`);
      setEditPos(null);
      if (tab === "MY_PORTFOLIO") fetchMyPortfolio();
      else if (selectedClient) await openClientDetail(selectedClient);
    }
  };

  const handleFullExit = async (pos: any) => {
    const exitP = prompt(
      `Exit price for FULL EXIT of ${pos.symbol} (${pos.quantity} qty):`,
      String(pos.cmp || pos.avg_buy_price)
    );
    if (!exitP) return;
    const res = await fetch(`${ENGINE_URL}/portfolio/close/${pos.id}?exit_price=${Number(exitP)}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    if (res.ok) {
      showToast(`Exited full position: ${pos.symbol}`);
      if (tab === "MY_PORTFOLIO") fetchMyPortfolio();
      else if (selectedClient) await openClientDetail(selectedClient);
      fetchOverview();
    }
  };

  const handleMyPortfolioBuy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mySym.trim() || !myQty || !myBuy) return;
    const res = await fetch(`${ENGINE_URL}/portfolio/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        owner_id: DEFAULT_OWNER_ID,
        symbol: mySym.trim().toUpperCase(),
        quantity: Number(myQty),
        avg_buy_price: Number(myBuy),
        stop_loss: Number(mySl) || 0,
        target_price: Number(myTgt) || 0,
      }),
    });
    if (res.ok) {
      setMySym("");
      setMyQty("");
      setMyBuy("");
      setMySl("");
      setMyTgt("");
      showToast("Added holding to personal admin portfolio.");
      fetchMyPortfolio();
    }
  };

  const handleMyPortfolioPdf = () => {
    const holdings = myPms?.holdings || [];
    const trades = myPms?.trade_history || [];
    if (!holdings.length && !trades.length) {
      showToast("No portfolio data available for PDF.");
      return;
    }
    generateStatementPdf({
      user: {
        full_name: profName || "Super Admin (Personal)",
        email: profEmail || actorInfo.email || "super-admin@cha-ai.in",
      },
      holdings,
      tradeHistory: trades,
      summary: myPms?.summary || {
        total_corpus: 0,
        invested_value: 0,
        current_value: 0,
        cash_available: 0,
        unrealized_pnl: 0,
        realized_pnl: 0,
      },
      logoUrl: typeof window !== "undefined" ? `${window.location.origin}/icon-512.png` : "/icon-512.png",
      assumedNiftyCagr: 12.0,
      onPopupBlocked: () => showToast("Popup blocked. Allow popups to download PDF."),
    });
  };

  const runMyPortfolioBenchmark = async () => {
    const syms = Array.from(
      new Set(
        (myPms?.holdings || [])
          .map((h: any) => String(h.symbol || "").replace(".NS", "").trim().toUpperCase())
          .filter(Boolean)
      )
    );
    if (!syms.length) {
      showToast("Add at least one holding to compare vs Nifty & Sensex.");
      return;
    }
    setMyBenchLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/relative-performance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbols: syms }),
      });
      if (res.ok) {
        setMyBenchResult(await res.json());
        showToast("Compared all holdings vs Nifty 50 & Sensex.");
      }
    } finally {
      setMyBenchLoading(false);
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
        data: { subject: `${alert.symbol} Update`, summary: "Failed to load summary." },
      });
    }
  };

  const openAlertFullNews = async (symbol: string) => {
    setAlertModal({ type: "NEWS", symbol, loading: true, data: null });
    try {
      const res = await fetch(`${ENGINE_URL}/alerts/${symbol}/full-news`);
      const data = await res.json();
      setAlertModal({
        type: "NEWS",
        symbol,
        loading: false,
        data: {
          company_articles: data.company_articles || data.articles || [],
          competitor_articles: data.competitor_articles || [],
        },
      });
    } catch {
      setAlertModal({
        type: "NEWS",
        symbol,
        loading: false,
        data: { company_articles: [], competitor_articles: [] },
      });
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
        typeof window !== "undefined" ? `${window.location.origin}/icon-512.png` : "/icon-512.png",
      assumedNiftyCagr: 12.0,
      onPopupBlocked: () => showToast("Popup blocked. Allow popups to download PDF."),
    });
  };

  const saveClientMetaWithOtp = () => {
    if (!selectedOwnerId) return;
    triggerOtpAction(
      "EDIT_PORTFOLIO",
      `OTP to Save Client Metadata (${selectedClient?.full_name || selectedOwnerId})`,
      async (otpCode) => {
        setSavingMeta(true);
        try {
          const res = await fetch(
            `${ENGINE_URL}/super-admin/api/client/${selectedOwnerId}/metadata`,
            {
              method: "PUT",
              headers: authHeaders({ "Content-Type": "application/json" }),
              credentials: "include",
              body: JSON.stringify({ ...metaForm, require_otp: true, otp_code: otpCode }),
            }
          );
          if (res.ok) {
            showToast("Client internal metadata saved (OTP verified).");
            fetchOverview();
          } else {
            const err = await res.json().catch(() => ({}));
            showToast(err.detail || "OTP/Save failed.");
          }
        } finally {
          setSavingMeta(false);
        }
      }
    );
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
      setModelTargets((prev) => prev.filter((x) => x.symbol !== symbol));
      showToast(`Removed ${symbol}.`);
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
    } finally {
      setBenchLoading(false);
    }
  };

  const dismissAlert = async (id: string) => {
    const res = await fetch(`${ENGINE_URL}/alerts/${id}`, { method: "DELETE" });
    if (res.ok) {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
      showToast("Alert dismissed.");
    }
  };

  const toggleClientActiveWithOtp = (profileId: string, fullName: string, nextActive: boolean) => {
    triggerOtpAction(
      "SUSPEND_ACCOUNT",
      `OTP to ${nextActive ? "Reactivate" : "Suspend"} ${fullName}`,
      async (otpCode) => {
        const res = await fetch(`${ENGINE_URL}/super-admin/api/client/${profileId}/suspend`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          credentials: "include",
          body: JSON.stringify({ is_active: nextActive, otp_code: otpCode }),
        });
        if (res.ok) {
          showToast(`Account ${nextActive ? "reactivated" : "suspended"}.`);
          fetchOverview();
          fetchSecurityData();
        } else {
          showToast("OTP verification failed.");
        }
      }
    );
  };

  const unbindDevicesWithOtp = (profileId: string, label: string) => {
    triggerOtpAction("FORCE_LOGOUT", `OTP to Force Logout ${label}`, async (otpCode) => {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/client/${profileId}/unbind-devices`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ otp_code: otpCode }),
      });
      if (res.ok) {
        showToast("Force logout executed & sessions revoked.");
        fetchOverview();
        fetchSecurityData();
      } else {
        showToast("OTP verification failed.");
      }
    });
  };

  const exportComplianceCsv = () => {
    const rows = [
      ["Timestamp", "Actor", "Action", "Target", "Details"],
      ...auditLogs.map((l: any) => [
        l.created_at || "",
        l.actor_email || "",
        l.action_type || "",
        l.target_owner_id || "",
        String(l.details || "").replace(/,/g, ";"),
      ]),
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `compliance_audit_${compFrom || "all"}_${compTo || "now"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCompliancePdfPrint = () => {
    const win = window.open("", "_blank");
    if (!win) return;
    const trs = auditLogs
      .map(
        (l: any) =>
          `<tr><td>${String(l.created_at || "").slice(0, 19)}</td><td>${l.actor_email || ""}</td><td>${l.action_type || ""}</td><td>${l.details || ""}</td></tr>`
      )
      .join("");
    win.document.write(
      `<html><head><title>Compliance Audit Report</title><style>body{font-family:Inter,sans-serif;padding:24px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}</style></head><body><h2>Cha-AI Technologies — Compliance Audit Export</h2><p>Range: ${compFrom || "Start"} to ${compTo || "Latest"}</p><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Details</th></tr></thead><tbody>${trs}</tbody></table></body></html>`
    );
    win.document.close();
    win.print();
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
      --accent-grad: linear-gradient(135deg, #4C1D95 0%, #7C3AED 100%);
      --blue: ${isDark ? "#C4B5FD" : "#5B21B6"};
      --pos: ${isDark ? "#34D399" : "#059669"};
      --neg: ${isDark ? "#FB7185" : "#E11D48"};
      --amber: ${isDark ? "#FBBF24" : "#B45309"};
      min-height: 100vh;
      background: ${isDark ? "#06090F" : "linear-gradient(180deg, #F5F3FF 0%, #FFFFFF 36%, #F8FAFC 100%)"};
      color: var(--text);
      font-family: ${isDark ? "'JetBrains Mono', ui-monospace, monospace" : "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif"};
      box-sizing: border-box;
      display: flex; flex-direction: column;
    }
    .sa-header { position: sticky; top: 0; z-index: 30; background: ${isDark ? "rgba(9, 13, 18, 0.96)" : "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #5B21B6 100%)"}; border-bottom: 1px solid ${isDark ? "#1E293B" : "rgba(221, 214, 254, 0.25)"}; padding: 14px 24px; }
    .sa-header-inner { max-width: 1440px; margin: 0 auto; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
    .sa-body { flex: 1; max-width: 1440px; width: 100%; margin: 0 auto; padding: 20px 24px; box-sizing: border-box; }
    .sa-center { min-height: 100vh; background: ${isDark ? "#06090F" : "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #6D28D9 100%)"}; color: ${isDark ? "#E2E8F0" : "#0F172A"}; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .sa-auth-box { width: 100%; max-width: 390px; background: ${isDark ? "#0D1526" : "#FFFFFF"}; border: 1px solid var(--border-strong); border-radius: 20px; padding: 30px; }
    .sa-brand { color: #FFFFFF; font-weight: 800; font-size: 16px; }
    .sa-sub { color: var(--muted); font-size: 12px; margin-top: 3px; }
    .sa-header-sub { color: #DDD6FE; font-size: 11px; margin-top: 2px; }
    .sa-input { width: 100%; box-sizing: border-box; background: ${isDark ? "#07090C" : "#F8FAFC"}; border: 1px solid ${isDark ? "#334155" : "#CBD5E1"}; color: var(--text); border-radius: 10px; padding: 9px 12px; font-size: 12.5px; }
    .sa-otp { font-size: 26px; letter-spacing: 0.45em; text-align: center; color: var(--blue); font-weight: 800; padding: 12px; margin: 18px 0; font-family: ui-monospace, monospace; }
    .sa-btn { background: var(--card-alt); color: var(--text); border: 1px solid var(--border); border-radius: 999px; padding: 7px 14px; font-size: 11.5px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; }
    .sa-btn-accent { background: var(--accent-grad); color: #FFFFFF; border-color: transparent; }
    .sa-btn-blue { background: ${isDark ? "#2E1065" : "#F5F3FF"}; color: var(--blue); border-color: #C4B5FD; }
    .sa-btn-amber { background: ${isDark ? "#451A03" : "#FFFBEB"}; color: var(--amber); border-color: #FCD34D; }
    .sa-btn-red { background: ${isDark ? "#4C0519" : "#FFF1F2"}; color: var(--neg); border-color: #FECDD3; }
    .sa-header-btn { background: rgba(255,255,255,0.12); color: #FFFFFF; border: 1px solid rgba(255,255,255,0.32); border-radius: 999px; padding: 6px 13px; font-size: 11.5px; font-weight: 700; cursor: pointer; }
    .sa-tabs { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 18px; }
    .sa-grid-5 { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .sa-grid-4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; }
    .sa-grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(235px, 1fr)); gap: 12px; }
    .sa-clients-layout { display: grid; grid-template-columns: 245px minmax(0, 1fr); gap: 14px; align-items: start; }
    @media (max-width: 900px) { .sa-clients-layout { grid-template-columns: 1fr; } }
    .sa-card { background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 18px; margin-bottom: 14px; overflow-x: auto; }
    .sa-label { font-size: 10.5px; color: ${isDark ? "#A78BFA" : "#6D28D9"}; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; }
    .sa-val { font-size: 21px; font-weight: 800; margin-top: 5px; }
    .sa-pos { color: var(--pos); } .sa-neg { color: var(--neg); } .sa-blue { color: var(--blue); } .sa-amber { color: var(--amber); }
    .sa-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .sa-table th { text-align: left; padding: 10px; background: ${isDark ? "#0F151E" : "#F5F3FF"}; color: ${isDark ? "#94A3B8" : "#4C1D95"}; font-size: 10.5px; font-weight: 700; text-transform: uppercase; border-bottom: 1px solid var(--border-strong); }
    .sa-table td { padding: 10px; border-bottom: 1px solid var(--border); }
    .sa-num { text-align: right !important; }
    .sa-toast { position: fixed; top: 18px; right: 18px; background: var(--accent-grad); color: #FFFFFF; font-weight: 700; font-size: 12px; padding: 10px 16px; border-radius: 10px; z-index: 999; }
    .sa-err { background: #FEF2F2; border: 1px solid #FECACA; color: #B91C1C; padding: 8px 10px; border-radius: 8px; font-size: 11.5px; margin-top: 10px; }
    .sa-breach { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; background: ${isDark ? "#2A0A0A" : "#FFF1F2"}; border: 1px solid #FECDD3; padding: 10px 14px; border-radius: 10px; font-size: 12px; margin-bottom: 8px; }
    .sa-chip { display: inline-flex; align-items: center; gap: 6px; background: ${isDark ? "#1E1B4B" : "#F5F3FF"}; border: 1px solid var(--border-strong); color: var(--blue); border-radius: 999px; padding: 6px 13px; font-size: 12px; font-weight: 700; }
    .sa-modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(5px); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 1000; }
    .sa-modal { width: 100%; max-width: 520px; max-height: 84vh; overflow-y: auto; background: var(--card); border: 1px solid var(--border-strong); border-radius: 16px; padding: 20px; }
    .sa-news-item { display: block; padding: 12px; border-radius: 10px; background: var(--card-alt); border: 1px solid var(--border); margin-bottom: 8px; text-decoration: none; color: inherit; }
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
            <img src="/icon-512.png" alt="Cha-AI Technologies" style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover" }} />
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
          <button type="submit" className="sa-btn sa-btn-accent" style={{ width: "100%", justifyContent: "center", padding: "12px", borderRadius: 10 }}>
            Unlock Super Admin
          </button>
        </form>
      </div>
    );
  }

  const agg = overview?.aggregate || {};
  const clients = overview?.clients || [];
  const top10Firms = overview?.top_10_firms || [];
  const breaches = overview?.breach_queue || [];
  const apiTelemetry = overview?.api_telemetry || {};
  const periods = ["1W", "1M", "3M", "6M", "1Y", "3Y"];
  const selectedHoldings = clientDetail?.holdings || clientDetail?.portfolio?.holdings || [];

  const visibleTabs: ([AdminTab, string, string] | false)[] = [
    canAdmin("command") && ["COMMAND", "Command", "command"],
    canAdmin("clients") && ["CLIENTS", "Clients", "clients"],
    canAdmin("search") && ["SEARCH", "Search", "search"],
    canAdmin("research") && ["RESEARCH", "Research Desk", "research"],
    canAdmin("alerts") && ["ALERTS", `Alerts (${alerts.length})`, "alerts"],
    canAdmin("smart_money") && ["SMART_MONEY", "Smart Money", "smart_money"],
    canAdmin("institutional") && ["INSTITUTIONAL", "Institutional", "institutional"],
    canAdmin("compliance") && ["COMPLIANCE", "Compliance", "compliance"],
    canAdmin("health") && ["HEALTH", "Health Check", "health"],
    canAdmin("security") && ["SECURITY", "Security", "security"],
    canAdmin("tier2") && ["TIER2", "Tier-2", "tier2"],
    canAdmin("my_portfolio") && ["MY_PORTFOLIO", "My Portfolio", "my_portfolio"],
    canAdmin("system") && ["SYSTEM", "System", "system"],
    canAdmin("profile") && ["PROFILE_ADMINS", "Profile & Admins", "profile"],
  ];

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
        const fundMatch = (row.funds || []).some((f: any) => String(f.fund_name || "").toUpperCase().includes(q));
        if (!symMatch && !fundMatch) return false;
      }
      if (smConvFilter !== "ALL" && row.conviction_badge !== smConvFilter) return false;
      if (smVolFilter !== "ALL" && (row.volatility?.vol_tag || "UNAVAILABLE") !== smVolFilter) return false;
      return true;
    })
    .sort((a: any, b: any) => {
      const dir = smSortDir === "asc" ? 1 : -1;
      const getVal = (r: any) => {
        switch (smSortKey) {
          case "symbol": return String(r.symbol || "");
          case "fund_count": return Number(r.fund_count || 0);
          case "avg_weight_pct": return Number(r.avg_weight_pct || 0);
          default: return Number(r.fund_count || 0);
        }
      };
      const va = getVal(a);
      const vb = getVal(b);
      return typeof va === "string" && typeof vb === "string"
        ? va.localeCompare(vb) * dir
        : (Number(va) > Number(vb) ? 1 : Number(va) < Number(vb) ? -1 : 0) * dir;
    });

  const sortArrow = (key: string) => (smSortKey === key ? (smSortDir === "asc" ? " ▲" : " ▼") : "");

  const firmMap = new Map<string, string>();
  clients.forEach((c: any) => {
    const fid = String(c.desk_owner_id || c.owner_id || "INTERNAL");
    const fname = String(c.firm_name || "Cha-AI Internal");
    if (!firmMap.has(fid)) firmMap.set(fid, fname);
  });
  const allFirmsForFilter: { id: string; name: string }[] = Array.from(
    firmMap.entries(),
    ([id, name]) => ({ id, name })
  );

  const filteredSecuritySessions = (securityData?.active_sessions || []).filter((s: any) => {
    const firmOk = secFirmFilter === "ALL" || String(s.desk_owner_id || "") === secFirmFilter;
    const q = secClientSearch.trim().toLowerCase();
    const qOk = !q || String(s.email || "").toLowerCase().includes(q) || String(s.role || "").toLowerCase().includes(q);
    return firmOk && qOk;
  });

  const filteredAlerts = (Array.isArray(alerts) ? alerts : []).filter((a: any) => {
    const combined = `${a?.symbol || ""} ${a?.company_name || ""} ${a?.forensic_badge || ""} ${a?.catalyst_thesis || ""}`.toUpperCase();
    const q = alertSearchQuery.trim().toUpperCase();
    const qOk = !q || combined.includes(q);
    if (alertSectorFilter === "ALL") return qOk;
    return qOk && (ALERT_SECTOR_KW[alertSectorFilter] || [alertSectorFilter]).some((k) => combined.includes(k));
  });

  return (
    <div className="sa-root">
      <style>{styles}</style>
      {toast && <div className="sa-toast">{toast}</div>}

      <header className="sa-header">
        <div className="sa-header-inner">
          <a href="/" style={{ display: "flex", alignItems: "center", gap: 12, textDecoration: "none", color: "inherit" }}>
            <img src="/icon-512.png" alt="Cha-AI Technologies" style={{ width: 40, height: 40, borderRadius: 10, objectFit: "cover", border: "1px solid rgba(255,255,255,0.35)" }} />
            <div>
              <div className="sa-brand">Cha-AI Technologies // Super Admin {actorInfo.is_sub_admin ? "(Sub-Admin)" : ""}</div>
              <div className="sa-header-sub">Institutional research, as simple as a cup of tea.</div>
            </div>
          </a>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button onClick={toggleTheme} className="sa-header-btn">{isDark ? "☀ Light SaaS" : "🌙 Dark Pro"}</button>
            <button onClick={fetchOverview} className="sa-header-btn">{loading ? "Syncing..." : "↻ Refresh"}</button>
          </div>
        </div>
      </header>

      <div className="sa-body">
        <div className="sa-tabs">
          {visibleTabs.filter(Boolean).map((item) => {
            const [id, label] = item as [AdminTab, string, string];
            return (
              <button key={id} onClick={() => setTab(id)} className={`sa-btn ${tab === id ? "sa-btn-accent" : ""}`}>
                {label}
              </button>
            );
          })}
        </div>

        {/* [S1] COMMAND */}
        {tab === "COMMAND" && canAdmin("command") && (
          <div>
            <div className="sa-grid-5">
              <div className="sa-card"><div className="sa-label">Total Platform AUM</div><div className="sa-val sa-blue">{fmtInr(agg.total_aum)}</div></div>
              <div className="sa-card"><div className="sa-label">Total Deployed Capital</div><div className="sa-val">{fmtInr(agg.total_invested)}</div></div>
              <div className="sa-card"><div className="sa-label">Uninvested Cash</div><div className="sa-val sa-amber">{fmtInr(agg.total_cash)}</div></div>
              <div className="sa-card"><div className="sa-label">Open Platform P&amp;L</div><div className={`sa-val ${(agg.total_open_pnl || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>{(agg.total_open_pnl || 0) >= 0 ? "+" : ""}{fmtInr(agg.total_open_pnl)}</div></div>
              <div className="sa-card"><div className="sa-label">Rule Breaches</div><div className={`sa-val ${(agg.breach_count || 0) > 0 ? "sa-neg" : "sa-pos"}`}>{agg.breach_count || 0} Alerts</div></div>
            </div>

            <div className="sa-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                <div className="sa-label">Live Rule-Breach &amp; Risk Queue</div>
                {breaches.length > 0 && (
                  <div style={{ display: "flex", gap: 8, flex: "1 1 320px", maxWidth: 520 }}>
                    <input className="sa-input" value={breachNoticeMsg} onChange={(e) => setBreachNoticeMsg(e.target.value)} />
                    <button
                      onClick={async () => {
                        const res = await fetch(`${ENGINE_URL}/super-admin/api/command/notify-breaches`, {
                          method: "POST",
                          headers: authHeaders({ "Content-Type": "application/json" }),
                          credentials: "include",
                          body: JSON.stringify({ message: breachNoticeMsg, targets: breaches }),
                        });
                        if (res.ok) showToast(`Notified ${breaches.length} breach target(s).`);
                      }}
                      className="sa-btn sa-btn-red"
                    >
                      Notify Firms
                    </button>
                  </div>
                )}
              </div>
              {breaches.length === 0 ? (
                <div className="sa-pos" style={{ fontSize: 12.5, fontWeight: 600 }}>All client portfolios within risk &amp; weight limits.</div>
              ) : (
                breaches.map((b: any, i: number) => (
                  <div key={i} className="sa-breach">
                    <div><strong className="sa-neg">{b.client}</strong> ({b.firm_name}) — {b.detail}</div>
                    <button onClick={() => openClientDetail(clients.find((x: any) => x.owner_id === b.owner_id) || { owner_id: b.owner_id, full_name: b.client })} className="sa-btn">Inspect →</button>
                  </div>
                ))
              )}
            </div>

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Top 10 Firms Health Heatmap</div>
              <div className="sa-grid-3">
                {top10Firms.map((f: any) => (
                  <div key={f.desk_owner_id} className="sa-card" style={{ margin: 0, borderColor: f.health_score >= 75 ? "#059669" : f.health_score >= 55 ? "#D97706" : "#E11D48" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800 }}>
                      <span>{f.firm_name}</span>
                      <span className={f.health_score >= 75 ? "sa-pos" : "sa-amber"}>{f.health_score}%</span>
                    </div>
                    <div className="sa-sub">AUM: {fmtInr(f.aum)} • Dep: {fmtInr(f.deployed)}</div>
                    <div className="sa-sub">P&amp;L: {f.pnl_pct >= 0 ? "+" : ""}{f.pnl_pct}% • Breaches: {f.breaches}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* [S2] CLIENTS */}
        {tab === "CLIENTS" && canAdmin("clients") && (() => {
          const filteredClientsList = clients.filter((c: any) => {
            const fid = String(c.desk_owner_id || c.owner_id || "INTERNAL");
            const firmOk = clientFirmFilter === "ALL" || fid === clientFirmFilter;
            const q = clientGlobalSearch.trim().toLowerCase();
            if (!q) return firmOk;
            return (
              firmOk &&
              (String(c.full_name || "").toLowerCase().includes(q) ||
                String(c.email || "").toLowerCase().includes(q) ||
                String(c.pan_number || "").toLowerCase().includes(q))
            );
          });

          const allClientTxns = (clientDetail?.portfolio?.trade_history || clientDetail?.transactions || []).filter((tx: any) => {
            const q = txnSearch.trim().toLowerCase();
            const tType = String(tx.trade_type || tx.action || "").toUpperCase();
            const tDate = String(tx.trade_date || tx.executed_at || "").slice(0, 10);
            if (txnTypeFilter !== "ALL" && !tType.includes(txnTypeFilter)) return false;
            if (txnDateFrom && tDate < txnDateFrom) return false;
            if (txnDateTo && tDate > txnDateTo) return false;
            if (!q) return true;
            return String(tx.symbol || "").toLowerCase().includes(q) || tType.toLowerCase().includes(q);
          });

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="sa-card" style={{ margin: 0 }}>
                <div className="sa-grid-4">
                  <label>
                    <div className="sa-label">Filter by Firm</div>
                    <select className="sa-input" value={clientFirmFilter} onChange={(e) => setClientFirmFilter(e.target.value)}>
                      <option value="ALL">All Firms ({clients.length})</option>
                      {allFirmsForFilter.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                  </label>
                  <label style={{ gridColumn: "span 2" }}>
                    <div className="sa-label">Search Client (Name, Email, PAN)</div>
                    <input className="sa-input" placeholder="Search client..." value={clientGlobalSearch} onChange={(e) => setClientGlobalSearch(e.target.value)} />
                  </label>
                  <div style={{ display: "flex", alignItems: "flex-end" }}>
                    {selectedClient && <button onClick={generateClientStatementPdf} className="sa-btn sa-btn-blue" style={{ width: "100%", justifyContent: "center" }}>📄 Statement PDF</button>}
                  </div>
                </div>
              </div>

              <div className="sa-clients-layout">
                <aside className="sa-card" style={{ margin: 0, padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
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
                    <button key={k} onClick={() => setClientSubTab(k)} className={`sa-btn ${clientSubTab === k ? "sa-btn-accent" : ""}`} style={{ width: "100%", justifyContent: "flex-start", borderRadius: 10 }}>
                      {lbl}
                    </button>
                  ))}

                  <details open style={{ marginTop: 8 }}>
                    <summary className="sa-label" style={{ cursor: "pointer", padding: "6px 8px" }}>Clients ({filteredClientsList.length})</summary>
                    <div style={{ maxHeight: 320, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }}>
                      {filteredClientsList.map((c: any) => (
                        <button key={c.profile_id || c.email} onClick={() => openClientDetail(c)} className="sa-btn" style={{ width: "100%", justifyContent: "space-between", borderRadius: 8, padding: "7px 10px", borderColor: selectedClient?.owner_id === c.owner_id ? "#7C3AED" : undefined }}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.full_name}</span>
                          <span className={c.pnl_pct >= 0 ? "sa-pos" : "sa-neg"} style={{ fontSize: 10.5 }}>{c.pnl_pct}%</span>
                        </button>
                      ))}
                    </div>
                  </details>
                </aside>

                <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
                  {clientSubTab === "PNL" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 10 }}>Reports P&amp;L — Firm Clients</div>
                      <table className="sa-table">
                        <thead><tr><th>Client</th><th>Firm</th><th className="sa-num">Invested</th><th className="sa-num">Current</th><th className="sa-num">Open P&amp;L</th><th className="sa-num">Abs %</th></tr></thead>
                        <tbody>
                          {filteredClientsList.map((c: any) => (
                            <tr key={c.profile_id || c.email} onClick={() => openClientDetail(c)} style={{ cursor: "pointer" }}>
                              <td><strong className="sa-blue">{c.full_name}</strong><div className="sa-sub">{c.email}</div></td>
                              <td>{c.firm_name}</td>
                              <td className="sa-num">{fmtInr(c.invested)}</td>
                              <td className="sa-num">{fmtInr(c.current)}</td>
                              <td className={`sa-num ${(c.pnl || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>{fmtInr(c.pnl)}</td>
                              <td className={`sa-num ${(c.pnl_pct || 0) >= 0 ? "sa-pos" : "sa-neg"}`}><strong>{c.pnl_pct}%</strong></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {clientSubTab === "VALUATION" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 10 }}>Portfolio Valuation {selectedClient ? `— ${selectedClient.full_name}` : ""}</div>
                      <table className="sa-table">
                        <thead><tr><th>Symbol</th><th className="sa-num">Qty</th><th className="sa-num">Avg Buy</th><th className="sa-num">CMP</th><th className="sa-num">Invested</th><th className="sa-num">Current</th><th className="sa-num">P&amp;L</th>{canAdmin("edit_portfolio") && <th className="sa-num">Actions</th>}</tr></thead>
                        <tbody>
                          {selectedHoldings.map((h: any) => (
                            <tr key={h.id || h.symbol}>
                              <td><strong className="sa-blue">{h.symbol}</strong></td>
                              <td className="sa-num">{h.quantity}</td>
                              <td className="sa-num">₹{Number(h.avg_buy_price || 0).toFixed(2)}</td>
                              <td className="sa-num">₹{Number(h.cmp || h.avg_buy_price || 0).toFixed(2)}</td>
                              <td className="sa-num">{fmtInr(h.invested_value)}</td>
                              <td className="sa-num"><strong>{fmtInr(h.current_value)}</strong></td>
                              <td className={`sa-num ${Number(h.pnl || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>{fmtInr(h.pnl)} ({h.pnl_pct}%)</td>
                              {canAdmin("edit_portfolio") && (
                                <td className="sa-num" style={{ whiteSpace: "nowrap" }}>
                                  <button onClick={() => { setEditPos(h); setTrimQty(""); setTrimPrice(String(h.cmp || h.avg_buy_price || "")); setEditSl(String(h.stop_loss || "")); setEditTgt(String(h.target_price || "")); }} className="sa-btn sa-btn-amber">Trim/Edit</button>
                                  <button onClick={() => handleFullExit(h)} className="sa-btn sa-btn-red" style={{ marginLeft: 4 }}>Exit</button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {clientSubTab === "RISK" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 12 }}>Risk Profile {selectedClient ? `— ${selectedClient.full_name}` : ""}</div>
                      <div className="sa-grid-4">
                        <label><div className="sa-label">KYC</div><select className="sa-input" value={metaForm.kyc_status ?? "PENDING"} onChange={(e) => setMetaForm({ ...metaForm, kyc_status: e.target.value })}><option value="PENDING">PENDING</option><option value="VERIFIED">VERIFIED</option><option value="REJECTED">REJECTED</option></select></label>
                        <label><div className="sa-label">Risk Appetite</div><select className="sa-input" value={metaForm.risk_appetite ?? "MODERATE"} onChange={(e) => setMetaForm({ ...metaForm, risk_appetite: e.target.value })}><option value="CONSERVATIVE">CONSERVATIVE</option><option value="MODERATE">MODERATE</option><option value="AGGRESSIVE">AGGRESSIVE</option></select></label>
                        <label style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 18 }}><input type="checkbox" checked={Boolean(metaForm.trading_frozen)} onChange={(e) => setMetaForm({ ...metaForm, trading_frozen: e.target.checked })} /><span className="sa-neg" style={{ fontWeight: 700, fontSize: 11.5 }}>Freeze Trading</span></label>
                      </div>
                      {canAdmin("edit_portfolio") && (
                        <button onClick={saveClientMetaWithOtp} disabled={savingMeta} className="sa-btn sa-btn-accent" style={{ marginTop: 12 }}>
                          {savingMeta ? "Saving..." : "Save Risk (OTP Protected)"}
                        </button>
                      )}
                    </div>
                  )}

                  {clientSubTab === "PORTFOLIO_SUMMARY" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 10 }}>Portfolio Summary</div>
                      <div className="sa-grid-4">
                        <div className="sa-card" style={{ margin: 0 }}><div className="sa-label">Corpus</div><div className="sa-val">{fmtInr(selectedClient?.corpus || 0)}</div></div>
                        <div className="sa-card" style={{ margin: 0 }}><div className="sa-label">Deployed</div><div className="sa-val sa-blue">{fmtInr(selectedClient?.invested || 0)}</div></div>
                        <div className="sa-card" style={{ margin: 0 }}><div className="sa-label">Est. XIRR</div><div className="sa-val sa-pos">{calcSimpleXirrPct(allClientTxns, Number(selectedClient?.invested || 0), Number(selectedClient?.current || 0), 90)}%</div></div>
                        <div className="sa-card" style={{ margin: 0 }}><div className="sa-label">Open Lots</div><div className="sa-val">{selectedHoldings.length}</div></div>
                      </div>
                    </div>
                  )}

                  {clientSubTab === "FUND_SUMMARY" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-label" style={{ marginBottom: 8 }}>Fund Summary — Cross-Client Holders Lookup</div>
                      <form onSubmit={runFundHoldersSearch} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                        <input className="sa-input" placeholder="Search stock/fund symbol (e.g. CDSL, LUPIN, TCS)..." value={fundHoldersQuery} onChange={(e) => setFundHoldersQuery(e.target.value)} />
                        <button type="submit" className="sa-btn sa-btn-accent">{fundHoldersLoading ? "Searching..." : "Search Holders"}</button>
                      </form>
                      <table className="sa-table">
                        <thead><tr><th>Client</th><th>Symbol</th><th className="sa-num">Qty</th><th className="sa-num">Buy ₹</th><th className="sa-num">Live ₹</th><th className="sa-num">Holding Amt</th><th className="sa-num">Net P&amp;L</th></tr></thead>
                        <tbody>
                          {fundHoldersList.map((h: any, idx: number) => (
                            <tr key={idx}>
                              <td><strong>{h.client_name}</strong><div className="sa-sub">{h.client_email}</div></td>
                              <td><strong className="sa-blue">{h.symbol}</strong></td>
                              <td className="sa-num">{h.quantity}</td>
                              <td className="sa-num">₹{h.buy_price}</td>
                              <td className="sa-num">₹{h.live_price}</td>
                              <td className="sa-num"><strong>{fmtInr(h.holding_amount)}</strong></td>
                              <td className={`sa-num ${h.net_pnl >= 0 ? "sa-pos" : "sa-neg"}`}>{fmtInr(h.net_pnl)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {clientSubTab === "TRANSACTIONS" && (
                    <div className="sa-card" style={{ margin: 0 }}>
                      <div className="sa-grid-4" style={{ marginBottom: 12 }}>
                        <input className="sa-input" placeholder="Search by stock symbol..." value={txnSearch} onChange={(e) => setTxnSearch(e.target.value)} />
                        <select className="sa-input" value={txnTypeFilter} onChange={(e) => setTxnTypeFilter(e.target.value)}><option value="ALL">All Types</option><option value="BUY">BUY</option><option value="SELL">SELL</option><option value="EXIT">EXIT</option></select>
                        <input type="date" className="sa-input" value={txnDateFrom} onChange={(e) => setTxnDateFrom(e.target.value)} />
                        <input type="date" className="sa-input" value={txnDateTo} onChange={(e) => setTxnDateTo(e.target.value)} />
                      </div>
                      <table className="sa-table">
                        <thead><tr><th>Date</th><th>Symbol</th><th>Action</th><th className="sa-num">Qty</th><th className="sa-num">Price</th></tr></thead>
                        <tbody>
                          {allClientTxns.map((tx: any, i: number) => (
                            <tr key={tx.id || i}>
                              <td>{tx.trade_date || String(tx.executed_at || "").slice(0, 10)}</td>
                              <td><strong className="sa-blue">{tx.symbol}</strong></td>
                              <td>{tx.trade_type || tx.action}</td>
                              <td className="sa-num">{tx.qty_sold}</td>
                              <td className="sa-num">₹{tx.sell_price || tx.avg_buy_price}</td>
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
        {tab === "SEARCH" && canAdmin("search") && (
          <div>
            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Universal Client, Holding, Trade-Date &amp; Deployment Search</div>
              <div className="sa-grid-4" style={{ marginBottom: 12 }}>
                <select className="sa-input" value={searchFirmId} onChange={(e) => setSearchFirmId(e.target.value)}>
                  <option value="ALL">All Firms</option>
                  {allFirmsForFilter.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <input className="sa-input" placeholder="Name / Email / PAN..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                <input className="sa-input" placeholder="Stock Symbol (e.g. CDSL)" value={searchSymbol} onChange={(e) => setSearchSymbol(e.target.value.toUpperCase())} />
                <div style={{ display: "flex", gap: 6 }}>
                  <input type="date" className="sa-input" value={searchFrom} onChange={(e) => { setSearchDays(0); setSearchFrom(e.target.value); }} />
                  <input type="date" className="sa-input" value={searchTo} onChange={(e) => { setSearchDays(0); setSearchTo(e.target.value); }} />
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "space-between" }}>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <span className="sa-label">Traded:</span>
                  {[[0, "All"], [3, "3D"], [7, "7D"], [10, "10D"]].map(([d, lbl]) => (
                    <button key={String(d)} onClick={() => { setSearchFrom(""); setSearchTo(""); setSearchDays(Number(d)); }} className={`sa-btn ${searchDays === Number(d) ? "sa-btn-accent" : ""}`}>{lbl}</button>
                  ))}
                  <span className="sa-label" style={{ marginLeft: 6 }}>Deployed &gt;:</span>
                  {["10", "20", "50", "75"].map((pct) => (
                    <button key={pct} onClick={() => setSearchMinDeployed(searchMinDeployed === pct ? "" : pct)} className={`sa-btn ${searchMinDeployed === pct ? "sa-btn-blue" : ""}`}>{pct}%</button>
                  ))}
                </div>
                <button onClick={runUniversalSearch} className="sa-btn sa-btn-accent">{searchLoading ? "Searching..." : "↻ Search"}</button>
              </div>
            </div>

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Matching Accounts ({searchResults.length})</div>
              <table className="sa-table">
                <thead><tr><th>Client</th><th className="sa-num">Corpus</th><th className="sa-num">Deployed %</th><th>Holdings</th><th>Action</th></tr></thead>
                <tbody>
                  {searchResults.map((r: any) => (
                    <tr key={r.profile_id || r.email}>
                      <td><strong>{r.full_name}</strong><div className="sa-sub">{r.email}</div></td>
                      <td className="sa-num">{fmtInr(r.corpus)}</td>
                      <td className="sa-num"><strong>{r.deployed_pct}%</strong></td>
                      <td style={{ fontSize: 11 }}>{(r.held_symbols || []).join(", ") || "—"}</td>
                      <td>
                        {canAdmin("edit_portfolio") ? (
                          <button onClick={() => openClientDetail(r)} className="sa-btn sa-btn-accent">Edit Portfolio</button>
                        ) : (
                          <button onClick={() => openClientDetail(r)} className="sa-btn">View</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* [S3] RESEARCH DESK */}
        {tab === "RESEARCH" && canAdmin("research") && (
          <div>
            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 8 }}>Research Desk Watchlist (Type ticker to add &amp; click to open full dossier)</div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const sym = researchBarInput.replace(".NS", "").trim().toUpperCase();
                  if (!sym) return;
                  if (!watchlist.includes(sym)) saveWatchlist([sym, ...watchlist]);
                  setResearchBarInput("");
                  openStockDossier(sym);
                }}
                style={{ display: "flex", gap: 8, marginBottom: 12 }}
              >
                <input className="sa-input" placeholder="Enter NSE ticker (e.g. CDSL, KEI, POLYCAB)..." value={researchBarInput} onChange={(e) => setResearchBarInput(e.target.value.toUpperCase())} />
                <button type="submit" className="sa-btn sa-btn-accent">+ Add &amp; Inspect</button>
              </form>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {watchlist.map((sym) => (
                  <span key={sym} className="sa-chip">
                    <button onClick={() => openStockDossier(sym)} style={{ background: "none", border: "none", color: "inherit", fontWeight: 700, cursor: "pointer" }}>{sym}</button>
                    <button onClick={() => saveWatchlist(watchlist.filter((x) => x !== sym))} style={{ background: "none", border: "none", color: "var(--neg)", cursor: "pointer", fontWeight: 800 }}>✕</button>
                  </span>
                ))}
              </div>
            </div>

            {dossierData && (
              <div className="sa-card" style={{ borderColor: "#7C3AED" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <strong>{dossierLoading ? "Loading..." : `${dossierSym} — Full Dossier`}</strong>
                  <span className="sa-blue" style={{ fontWeight: 800 }}>CMP: ₹{dossierData.current_price}</span>
                </div>
                {dossierData.about && <p className="sa-sub" style={{ marginTop: 6 }}>{dossierData.about}</p>}
                <div className="sa-grid-4" style={{ marginTop: 10, marginBottom: 12 }}>
                  <div><div className="sa-label">MCap</div><strong>₹{dossierData.market_cap_cr} Cr</strong></div>
                  <div><div className="sa-label">ROCE</div><strong>{dossierData.roce}%</strong></div>
                  <div><div className="sa-label">P/E</div><strong>{dossierData.pe}</strong></div>
                  <div><div className="sa-label">D/E</div><strong>{dossierData.debt_to_equity}</strong></div>
                </div>
                {benchResult?.stocks?.[0] && (
                  <table className="sa-table" style={{ marginBottom: 12 }}>
                    <thead><tr><th>3Y Benchmark</th>{periods.map((p) => <th key={p} className="sa-num">{p}</th>)}</tr></thead>
                    <tbody>
                      {["NIFTY_50", "SENSEX"].map((k) => (
                        <tr key={k}><td>{k.replace("_", " ")}</td>{periods.map((p) => <td key={p} className="sa-num">{benchResult.benchmarks?.[k]?.[p] ?? "—"}%</td>)}</tr>
                      ))}
                      <tr><td><strong className="sa-blue">{benchResult.stocks[0].symbol}</strong></td>{periods.map((p) => <td key={p} className="sa-num"><strong>{benchResult.stocks[0].returns?.[p] ?? "—"}%</strong></td>)}</tr>
                    </tbody>
                  </table>
                )}
                <div className="sa-label" style={{ marginBottom: 6 }}>Major Recent News</div>
                {dossierNews.slice(0, 5).map((art: any, idx: number) => (
                  <div key={idx} className="sa-news-item"><strong>{art.title}</strong><div className="sa-sub">{art.published}</div></div>
                ))}
              </div>
            )}

            <form onSubmit={saveModelTarget} className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Model Portfolio Targets</div>
              <div className="sa-grid-4" style={{ marginBottom: 10 }}>
                <input className="sa-input" placeholder="SYMBOL" value={newTarget.symbol} onChange={(e) => setNewTarget({ ...newTarget, symbol: e.target.value })} required />
                <input className="sa-input" placeholder="Sector" value={newTarget.sector} onChange={(e) => setNewTarget({ ...newTarget, sector: e.target.value })} />
                <input className="sa-input" type="number" placeholder="Target Wt %" value={newTarget.target_weight_pct} onChange={(e) => setNewTarget({ ...newTarget, target_weight_pct: e.target.value })} />
                <select className="sa-input" value={newTarget.rating} onChange={(e) => setNewTarget({ ...newTarget, rating: e.target.value })}><option value="STRONG_BUY">STRONG_BUY</option><option value="BUY">BUY</option><option value="HOLD">HOLD</option><option value="EXIT">EXIT</option></select>
              </div>
              <button type="submit" className="sa-btn sa-btn-accent">Save Target</button>
              <table className="sa-table" style={{ marginTop: 12 }}>
                <thead><tr><th>Symbol</th><th>Rating</th><th className="sa-num">Wt %</th><th>Actions</th></tr></thead>
                <tbody>
                  {modelTargets.map((m: any) => (
                    <tr key={m.symbol}>
                      <td><strong className="sa-blue">{m.symbol}</strong></td>
                      <td className="sa-pos">{m.rating}</td>
                      <td className="sa-num">{m.target_weight_pct}%</td>
                      <td style={{ display: "flex", gap: 6 }}>
                        <button type="button" onClick={() => openStockDossier(m.symbol)} className="sa-btn">Dossier</button>
                        <button type="button" onClick={() => removeModelTarget(m.symbol)} className="sa-btn sa-btn-red">Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </form>

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 8 }}>Forensic Screener Snapshot ({screenerData.length})</div>
              <table className="sa-table">
                <thead><tr><th>Symbol</th><th className="sa-num">CMP</th><th className="sa-num">ROCE %</th><th className="sa-num">P/E</th></tr></thead>
                <tbody>
                  {screenerData.slice(0, 25).map((r: any) => (
                    <tr key={r.symbol} onClick={() => openStockDossier(r.symbol)} style={{ cursor: "pointer" }}>
                      <td><strong className="sa-blue">{r.symbol}</strong></td>
                      <td className="sa-num">₹{r.current_price}</td>
                      <td className="sa-num">{r.roce}%</td>
                      <td className="sa-num">{r.pe}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ALERTS (Merged News Telemetry + Sector Filter + Re-Sync + AI Filter Rules) */}
        {tab === "ALERTS" && canAdmin("alerts") && (
          <div>
            <div className="sa-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <div className="sa-label">Live News Sources Telemetry</div>
                  <div className="sa-sub" style={{ marginTop: 4 }}>
                    {Object.keys(newsSourcesMeta).length === 0
                      ? "No source telemetry yet — click Re-Sync Alerts."
                      : Object.entries(newsSourcesMeta).map(([k, v]) => `${k}: ${v}`).join(" • ")}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={handleResyncAlerts} disabled={resyncingAlerts} className="sa-btn sa-btn-accent">{resyncingAlerts ? "Re-Syncing..." : "⚡ Re-Sync Alerts"}</button>
                  <button onClick={fetchAlertsAndRules} className="sa-btn">↻ Refresh</button>
                </div>
              </div>
            </div>

            <form onSubmit={handleAddAlertRule} className="sa-card">
              <div className="sa-label" style={{ marginBottom: 8 }}>AI News Filtering Rules (Noise vs Important)</div>
              <div className="sa-grid-4">
                <input className="sa-input" placeholder="Rule Name" value={newRuleName} onChange={(e) => setNewRuleName(e.target.value)} />
                <select className="sa-input" value={newRuleType} onChange={(e) => setNewRuleType(e.target.value)}>
                  <option value="EXCLUDE_KEYWORD">Exclude Noise Keyword</option>
                  <option value="INCLUDE_KEYWORD">Boost Important Keyword</option>
                </select>
                <input className="sa-input" placeholder="Pattern (e.g. trading window)" value={newRulePattern} onChange={(e) => setNewRulePattern(e.target.value)} required />
                <button type="submit" className="sa-btn sa-btn-accent">+ Add Rule</button>
              </div>
              {alertRules.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  {alertRules.map((r: any) => (
                    <span key={r.id} className="sa-chip">
                      {r.rule_type}: {r.pattern}
                      <button type="button" onClick={() => handleDeleteAlertRule(r.id)} style={{ background: "none", border: "none", color: "var(--neg)", cursor: "pointer" }}>✕</button>
                    </span>
                  ))}
                </div>
              )}
            </form>

            <div className="sa-card">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                <input
                  className="sa-input"
                  style={{ flex: "1 1 240px" }}
                  placeholder="Search ticker, company, or news text..."
                  value={alertSearchQuery}
                  onChange={(e) => setAlertSearchQuery(e.target.value)}
                />
                <select
                  className="sa-input"
                  style={{ width: 200 }}
                  value={alertSectorFilter}
                  onChange={(e) => setAlertSectorFilter(e.target.value)}
                >
                  <option value="ALL">All Sectors</option>
                  <option value="CEMENT">Cement / Infra</option>
                  <option value="PHARMA">Pharma / Healthcare</option>
                  <option value="IT">IT / Tech</option>
                  <option value="AUTO">Auto &amp; Ancillaries</option>
                  <option value="BANK">Banking / NBFC</option>
                  <option value="CHEMICAL">Chemicals</option>
                  <option value="FMCG">FMCG / Food</option>
                </select>
              </div>

              <div className="sa-label" style={{ marginBottom: 10 }}>
                CIO Approved Alerts ({filteredAlerts.length} / {alerts.length})
              </div>
              {filteredAlerts.length === 0 ? (
                <div className="sa-sub">No alerts match the selected sector or search query.</div>
              ) : (
                filteredAlerts.map((a: any) => (
                  <div key={a.id} style={{ padding: 14, border: "1px solid var(--border-strong)", borderRadius: 12, marginBottom: 10, background: "var(--card-alt)" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <strong className="sa-blue">{a.symbol} — {a.verdict}</strong>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button onClick={() => openAlertSummary(a)} className="sa-btn sa-btn-accent">AI Summary</button>
                        <button onClick={() => openAlertMfCheck(a.symbol)} className="sa-btn sa-btn-amber">Check MF</button>
                        <button onClick={() => openAlertFullNews(a.symbol)} className="sa-btn sa-btn-blue">Full News</button>
                        <button onClick={() => dismissAlert(a.id)} className="sa-btn sa-btn-red">Dismiss</button>
                      </div>
                    </div>
                    <div style={{ fontSize: 12.5, marginTop: 6, whiteSpace: "pre-line" }}>{a.catalyst_thesis}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* SMART MONEY */}
        {tab === "SMART_MONEY" && canAdmin("smart_money") && (
          <div>
            <div className="sa-card">
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <div className="sa-label">Mutual Fund / Smart Money Overlap Desk</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <select className="sa-input" style={{ width: 130 }} value={smCategory} onChange={(e) => { setSmCategory(e.target.value); fetchSmartMoneyOverlap(e.target.value, smStyle, smWithVol); }}>
                    <option value="ALL">All Caps</option><option value="MIDCAP">Mid Cap</option><option value="SMALLCAP">Small Cap</option><option value="SIF">SIF</option>
                  </select>
                  <select className="sa-input" style={{ width: 130 }} value={smStyle} onChange={(e) => { setSmStyle(e.target.value); fetchSmartMoneyOverlap(smCategory, e.target.value, smWithVol); }}>
                    <option value="ALL">All Styles</option><option value="GROWTH">Growth</option><option value="MOMENTUM">Momentum</option><option value="VALUE">Value</option>
                  </select>
                  <button onClick={seedDefaultFunds} className="sa-btn sa-btn-blue">Seed 15 Funds</button>
                  <button onClick={() => fetchSmartMoneyOverlap()} className="sa-btn sa-btn-accent">{smLoading ? "Loading..." : "↻ Refresh"}</button>
                </div>
              </div>
            </div>

            <div className="sa-card">
              <form onSubmit={handleSmCsvUpload} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1.5fr auto", gap: 8 }}>
                <input className="sa-input" value={csvFundName} onChange={(e) => setCsvFundName(e.target.value)} required />
                <select className="sa-input" value={csvCategory} onChange={(e) => setCsvCategory(e.target.value)}><option value="MIDCAP">MIDCAP</option><option value="SMALLCAP">SMALLCAP</option></select>
                <select className="sa-input" value={csvStyle} onChange={(e) => setCsvStyle(e.target.value)}><option value="GROWTH">GROWTH</option><option value="MOMENTUM">MOMENTUM</option><option value="VALUE">VALUE</option></select>
                <input type="file" accept=".csv,.xlsx,.xls" className="sa-input" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} />
                <button type="submit" disabled={csvUploading} className="sa-btn sa-btn-accent">Upload CSV</button>
              </form>
              <button onClick={runSmAutoSync} disabled={smSyncing} className="sa-btn sa-btn-amber" style={{ marginTop: 10 }}>{smSyncing ? "Syncing..." : "⚡ Auto-Sync Holdings"}</button>
            </div>

            {/* Stock Overlap Checker */}
            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 8 }}>
                Pick a Stock — Check Fund Overlap &amp; Conviction
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <select
                  className="sa-input"
                  style={{ flex: "1 1 260px" }}
                  value={smPickSymbol}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSmPickSymbol(v);
                    if (v) openSmartMoneyStockModal(v);
                  }}
                >
                  <option value="">Select stock from tracked overlap...</option>
                  {smOverlap.map((r: any) => (
                    <option key={r.symbol} value={r.symbol}>
                      {r.symbol} — {r.fund_count} funds ({r.avg_weight_pct}% avg)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="sa-btn sa-btn-accent"
                  onClick={() => smPickSymbol && openSmartMoneyStockModal(smPickSymbol)}
                >
                  Inspect Overlap
                </button>
              </div>
            </div>

            {/* Overlap Table */}
            <div className="sa-card">
              <input className="sa-input" style={{ maxWidth: 300, marginBottom: 10 }} placeholder="Search stock or fund..." value={smSearch} onChange={(e) => setSmSearch(e.target.value)} />
              <table className="sa-table">
                <thead>
                  <tr>
                    <th onClick={() => toggleSmSort("symbol")}>Symbol{sortArrow("symbol")}</th>
                    <th className="sa-num" onClick={() => toggleSmSort("fund_count")}>Funds{sortArrow("fund_count")}</th>
                    <th className="sa-num" onClick={() => toggleSmSort("avg_weight_pct")}>Avg Wt %{sortArrow("avg_weight_pct")}</th>
                    <th>Conviction</th>
                    <th>Vol Tag</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSmOverlap.map((row: any) => (
                    <tr
                      key={row.symbol}
                      onClick={() => openSmartMoneyStockModal(row.symbol, row)}
                      style={{ cursor: "pointer" }}
                    >
                      <td><strong className="sa-blue">{row.symbol}</strong></td>
                      <td className="sa-num">{row.fund_count}</td>
                      <td className="sa-num">{row.avg_weight_pct}%</td>
                      <td>{row.conviction_badge}</td>
                      <td className={volTagColor(row.volatility?.vol_tag)}>{row.volatility?.vol_tag || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Fund-Type Explorer (MIDCAP / SMALLCAP / ALL) */}
            <div className="sa-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                <div>
                  <div className="sa-label">Fund-Type Explorer (Click fund for Top 15 by Weight %)</div>
                  {smStockCounts && (
                    <div className="sa-sub">
                      Unique Stocks: {smStockCounts.total_unique_stocks} • Midcap: {smStockCounts.midcap_stocks} • Smallcap: {smStockCounts.smallcap_stocks}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  {["MIDCAP", "SMALLCAP", "ALL"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`sa-btn ${smFundCat === cat ? "sa-btn-accent" : ""}`}
                      onClick={() => {
                        setSmFundCat(cat);
                        fetchSmFundsSummary(cat);
                      }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {smFundsLoading ? (
                <div className="sa-sub">Loading funds...</div>
              ) : (
                <div className="sa-grid-3">
                  {smFundsSummary.map((f: any) => (
                    <button
                      key={f.fund_name}
                      type="button"
                      onClick={() =>
                        setSelectedFund({
                          ...f,
                          holdings: (f.all_holdings || f.holdings || []).slice(0, 15),
                        })
                      }
                      className="sa-card"
                      style={{ margin: 0, textAlign: "left", cursor: "pointer" }}
                    >
                      <div style={{ fontWeight: 800, color: "var(--blue)" }}>{f.fund_name}</div>
                      <div className="sa-sub">
                        {f.category} • {f.style} • {f.total_stocks} stocks
                      </div>
                      <div className="sa-sub">
                        Shared: {f.shared_stocks} • Avg MF Backing: {f.avg_mf_backing}x
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* INSTITUTIONAL (AS-IS) */}
        {tab === "INSTITUTIONAL" && canAdmin("institutional") && (
          <div>
            <div className="sa-grid-3" style={{ marginBottom: 14 }}>
              <div className="sa-card"><div className="sa-label">India VIX</div><div className="sa-val sa-blue">{instData?.india_vix?.value ?? "—"}</div></div>
              <div className="sa-card"><div className="sa-label">FII Net Cash</div><div className="sa-val">₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr</div></div>
              <div className="sa-card"><div className="sa-label">DII Net Cash</div><div className="sa-val">₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr</div></div>
            </div>
            <div className="sa-card">
              <table className="sa-table">
                <thead><tr><th>Sector</th><th className="sa-num">1D</th><th className="sa-num">1W</th><th className="sa-num">1M</th><th className="sa-num">3M</th><th className="sa-num">1Y</th></tr></thead>
                <tbody>
                  {(instData?.sector_matrix || []).map((s: any) => (
                    <tr key={s.sector}><td><strong>{s.sector}</strong></td>{["1D", "1W", "1M", "3M", "1Y"].map((k) => <td key={k} className="sa-num">{s[k]}%</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* [S4] COMPLIANCE */}
        {tab === "COMPLIANCE" && canAdmin("compliance") && (
          <div>
            <div className="sa-card">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input type="date" className="sa-input" value={compFrom} onChange={(e) => setCompFrom(e.target.value)} />
                  <input type="date" className="sa-input" value={compTo} onChange={(e) => setCompTo(e.target.value)} />
                  <button onClick={fetchAuditLogs} className="sa-btn">Filter</button>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={exportComplianceCsv} className="sa-btn sa-btn-blue">Export Excel/CSV</button>
                  <button onClick={exportCompliancePdfPrint} className="sa-btn sa-btn-accent">Export PDF</button>
                </div>
              </div>
            </div>

            {violations.length > 0 && (
              <div className="sa-card">
                <div className="sa-label" style={{ marginBottom: 8 }}>Compliance Violation Alerts ({violations.length})</div>
                {violations.map((v: any) => (
                  <div key={v.id} className="sa-breach">
                    <div><strong className="sa-neg">{v.firm_name || v.desk_owner_id}</strong> — Rule: <strong>{v.rule_violated}</strong> ({v.details})</div>
                    <button
                      onClick={() =>
                        triggerOtpAction("SUSPEND_FIRM", `OTP to Suspend Firm ${v.firm_name || v.desk_owner_id}`, async (otpCode) => {
                          const res = await fetch(`${ENGINE_URL}/super-admin/api/compliance/violations/${v.id}/suspend-firm`, {
                            method: "POST",
                            headers: authHeaders({ "Content-Type": "application/json" }),
                            credentials: "include",
                            body: JSON.stringify({ desk_owner_id: v.desk_owner_id, otp_code: otpCode }),
                          });
                          if (res.ok) {
                            showToast("Firm suspended.");
                            fetchAuditLogs();
                          }
                        })
                      }
                      className="sa-btn sa-btn-red"
                    >
                      Suspend Firm
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Audit Trail ({auditLogs.length})</div>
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
          </div>
        )}

        {/* [HEALTH] */}
        {tab === "HEALTH" && canAdmin("health") && (() => {
          const hc = overview?.health_check || {};
          const tel = hc.telemetry_summary || {};
          const inv = hc.services_inventory || [];
          return (
            <div>
              <div className="sa-grid-4" style={{ marginBottom: 14 }}>
                <div className="sa-card"><div className="sa-label">Stage-1 Calls</div><div className="sa-val sa-pos">{tel.gemini_calls ?? apiTelemetry.gemini_calls ?? 0}</div><div className="sa-sub">{tel.gemini_tokens_est ?? apiTelemetry.gemini_tokens_est ?? 0} tok</div></div>
                <div className="sa-card"><div className="sa-label">Stage-2 CIO Calls</div><div className="sa-val sa-blue">{tel.grok_calls ?? apiTelemetry.grok_calls ?? 0}</div><div className="sa-sub">{tel.grok_tokens_est ?? apiTelemetry.grok_tokens_est ?? 0} tok</div></div>
                <div className="sa-card"><div className="sa-label">Est. Daily AI Burn</div><div className="sa-val sa-amber">₹{tel.est_daily_ai_burn_inr ?? 0}</div><div className="sa-sub">Last: {tel.last_scan_at || apiTelemetry.last_scan_at || "—"}</div></div>
                <div className="sa-card"><div className="sa-label">FCM Pushes / Scans</div><div className="sa-val">{tel.fcm_pushes ?? apiTelemetry.fcm_pushes ?? 0}</div><div className="sa-sub">{tel.scans_run ?? apiTelemetry.scans_run ?? 0} pulses</div></div>
              </div>

              <div className="sa-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                  <div>
                    <div className="sa-label">System, API &amp; Credits Inventory</div>
                    <div className="sa-sub">Live probes + all connected APIs, env keys, calls &amp; credits telemetry.</div>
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
                          showToast(`Health: ${d.overall}`);
                        }
                      } finally {
                        setLoading(false);
                      }
                    }}
                    className="sa-btn sa-btn-accent"
                  >
                    ⚡ Run Health Check
                  </button>
                </div>

                {inv.length > 0 && (
                  <table className="sa-table" style={{ marginBottom: 16 }}>
                    <thead>
                      <tr>
                        <th>API / Service</th>
                        <th>Category &amp; Role</th>
                        <th>Env Key</th>
                        <th>Status</th>
                        <th className="sa-num">Calls / Credits</th>
                        <th>Daily Limit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inv.map((s: any) => {
                        const st = String(s.status || "");
                        const cls = ["LOADED", "ARMED", "CONNECTED", "ACTIVE (FREE)", "SECURED"].includes(st)
                          ? "sa-pos"
                          : st === "CHECK KEY" || st === "PARTIAL"
                          ? "sa-amber"
                          : "sa-neg";
                        return (
                          <tr key={s.service}>
                            <td><strong>{s.service}</strong></td>
                            <td className="sa-sub">{s.category_role}</td>
                            <td><code>{s.env_key}</code></td>
                            <td><strong className={cls}>{st}</strong></td>
                            <td className="sa-num"><strong>{s.credits_or_tokens}</strong></td>
                            <td className="sa-sub">{s.daily_limit}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                <div className="sa-grid-3">
                  {(hc.checks || []).map((c: any) => (
                    <div key={c.name} className="sa-card" style={{ margin: 0, borderColor: c.status === "OK" ? "#059669" : "#E11D48" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                        <span>{c.name}</span>
                        <span className={c.status === "OK" ? "sa-pos" : "sa-neg"}>{c.status}</span>
                      </div>
                      <div className="sa-sub">{c.latency_ms} ms • {c.detail}</div>
                      {c.error_payload && <div className="sa-err">{c.error_payload}</div>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* [SECURITY] */}
        {tab === "SECURITY" && canAdmin("security") && (
          <div>
            <div className="sa-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                <div className="sa-label">Firewall Layers &amp; Monthly Penetration Testing</div>
                <button
                  disabled={pentestBusy}
                  onClick={async () => {
                    setPentestBusy(true);
                    try {
                      const res = await fetch(`${ENGINE_URL}/super-admin/api/security/pentest/run`, {
                        method: "POST",
                        headers: authHeaders({ "Content-Type": "application/json" }),
                        credentials: "include",
                        body: JSON.stringify({}),
                      });
                      if (res.ok) {
                        showToast("Monthly pen-test report generated.");
                        fetchSecurityData();
                      }
                    } finally {
                      setPentestBusy(false);
                    }
                  }}
                  className="sa-btn sa-btn-accent"
                >
                  {pentestBusy ? "Running..." : "🛡 Run Monthly Pen-Test"}
                </button>
              </div>
              <div className="sa-grid-4">
                {(securityData?.firewalls || []).map((fw: any) => (
                  <div key={fw.layer} className="sa-card" style={{ margin: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>{fw.layer}</div>
                    <div className="sa-pos" style={{ fontSize: 11, fontWeight: 800, marginTop: 4 }}>{fw.status}</div>
                    <div className="sa-sub">{fw.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 8 }}>Monthly Pen-Test Reports</div>
              {(securityData?.pentest_reports || []).map((r: any) => (
                <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                  <div><strong>{r.report_month}</strong> — Score: <span className="sa-pos">{r.overall_score}/100</span></div>
                  <a href={`${ENGINE_URL}/super-admin/api/security/pentest/${r.id}/download`} target="_blank" rel="noreferrer" className="sa-btn sa-btn-blue">Download Report</a>
                </div>
              ))}
            </div>

            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>Active Sessions (OTP-Protected Force Logout &amp; Suspend)</div>
              <div className="sa-grid-4" style={{ marginBottom: 12 }}>
                <select className="sa-input" value={secFirmFilter} onChange={(e) => setSecFirmFilter(e.target.value)}>
                  <option value="ALL">All Firms</option>
                  {allFirmsForFilter.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <input className="sa-input" placeholder="Search email / role..." value={secClientSearch} onChange={(e) => setSecClientSearch(e.target.value)} />
              </div>
              <table className="sa-table">
                <thead><tr><th>Email</th><th>Role</th><th>IP</th><th>Actions</th></tr></thead>
                <tbody>
                  {filteredSecuritySessions.map((s: any) => {
                    const matchedProf = clients.find((c: any) => String(c.email || "").toLowerCase() === String(s.email || "").toLowerCase());
                    return (
                      <tr key={s.id}>
                        <td><strong>{s.email}</strong></td>
                        <td>{s.role}</td>
                        <td className="sa-sub">{s.ip_address || "—"}</td>
                        <td style={{ display: "flex", gap: 6 }}>
                          {matchedProf?.profile_id && (
                            <>
                              <button onClick={() => unbindDevicesWithOtp(matchedProf.profile_id, s.email)} className="sa-btn sa-btn-red">Force Logout</button>
                              <button onClick={() => toggleClientActiveWithOtp(matchedProf.profile_id, s.email, matchedProf.is_suspended)} className="sa-btn sa-btn-amber">
                                {matchedProf.is_suspended ? "Reactivate" : "Suspend"}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* [TIER-2] */}
        {tab === "TIER2" && canAdmin("tier2") && <SuperAdminTier2Tab />}

        {/* [MY_PORTFOLIO] Personal Admin A-to-Z Portfolio Kundli */}
        {tab === "MY_PORTFOLIO" && canAdmin("my_portfolio") && (() => {
          const myHoldings: any[] = myPms?.holdings || [];
          const myTxns: any[] = myPms?.trade_history || [];
          const mySum = myPms?.summary || {};

          const exitedTxns = myTxns.filter((t: any) => {
            const act = String(t.trade_type || t.action || "").toUpperCase();
            return act.includes("SELL") || act.includes("TRIM") || act.includes("EXIT");
          });

          const totalUnrealized = myHoldings.reduce((s, h) => s + Number(h.pnl || 0), 0);
          const totalInvested = myHoldings.reduce((s, h) => s + Number(h.invested_value || 0), 0);
          const totalCurrent = myHoldings.reduce((s, h) => s + Number(h.current_value || 0), 0);
          const totalRealized = Number(
            mySum.realized_pnl ??
              myHoldings.reduce((s, h) => s + Number(h.realized_pnl || 0), 0)
          );
          const netTotalPnl = totalUnrealized + totalRealized;
          const avgHoldingDays = myHoldings.length
            ? Math.round(
                myHoldings.reduce((s, h) => s + calcHoldingDays(h), 0) / myHoldings.length
              )
            : 0;

          const dayPnlById: Record<string, { dayPnl: number; dayPnlPct: number }> = {};
          let totalPrevBase = 0;
          let computedDayPnl = 0;

          myHoldings.forEach((h: any) => {
            const qty = Number(h?.quantity || 0);
            const cmp = Number(h?.cmp ?? h?.avg_buy_price ?? 0);
            const avgBuy = Number(h?.avg_buy_price ?? cmp);
            const rawPrev = Number(h?.prev_close ?? 0);
            const { dayPnl, dayPnlPct } = calcHoldingDayPnl(h);
            dayPnlById[String(h.id || h.symbol)] = { dayPnl, dayPnlPct };
            computedDayPnl += dayPnl;

            const openedIst =
              istToday && h?.opened_at
                ? new Date(String(h.opened_at)).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
                : "";
            const basePrice = rawPrev > 0 && (!istToday || openedIst !== istToday) ? rawPrev : avgBuy;
            totalPrevBase += Math.max(0, basePrice * qty);
          });

          const totalDayPnl =
            mySum.day_pnl != null && Object.keys(dayPnlById).length === 0
              ? Number(mySum.day_pnl)
              : Number(computedDayPnl.toFixed(2));
          const totalDayPnlPct =
            totalPrevBase > 0 ? Number(((totalDayPnl / totalPrevBase) * 100).toFixed(2)) : 0;

          const realizedBySym: Record<string, number> = {};
          exitedTxns.forEach((t: any) => {
            const sym = String(t.symbol || "").toUpperCase();
            if (!sym) return;
            realizedBySym[sym] = (realizedBySym[sym] || 0) + Number(t.realized_pnl || 0);
          });
          myHoldings.forEach((h: any) => {
            const sym = String(h.symbol || "").toUpperCase();
            if (sym && h.realized_pnl != null) {
              realizedBySym[sym] = Number(h.realized_pnl || 0);
            }
          });

          const pastOnlySyms = Object.keys(realizedBySym).filter(
            (sym) => !myHoldings.some((h) => String(h.symbol || "").toUpperCase() === sym)
          );

          return (
            <div>
              {/* Top Action Bar */}
              <div className="sa-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                  <div>
                    <div className="sa-label">Personal Admin Portfolio Kundli (A to Z)</div>
                    <div className="sa-sub">Active holdings, Day&apos;s P&amp;L, realized/unrealized P&amp;L, holding days, past exits &amp; benchmark comparison.</div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" onClick={runMyPortfolioBenchmark} disabled={myBenchLoading} className="sa-btn sa-btn-blue">
                      {myBenchLoading ? "Comparing..." : "📊 Compare vs Nifty 50 & Sensex"}
                    </button>
                    <button type="button" onClick={handleMyPortfolioPdf} className="sa-btn sa-btn-accent">
                      📄 Statement PDF
                    </button>
                    <button type="button" onClick={fetchMyPortfolio} className="sa-btn">
                      {myPmsLoading ? "Syncing..." : "↻ Refresh"}
                    </button>
                  </div>
                </div>

                {/* KPI Strip */}
                <div className="sa-grid-5" style={{ marginBottom: 14 }}>
                  <div className="sa-card" style={{ margin: 0 }}>
                    <div className="sa-label">Invested / Current</div>
                    <div className="sa-val" style={{ fontSize: 16 }}>{fmtInr(totalInvested)}</div>
                    <div className="sa-sub">CMP Val: {fmtInr(totalCurrent)}</div>
                  </div>
                  <div className="sa-card" style={{ margin: 0 }}>
                    <div className="sa-label">Day&apos;s P&amp;L</div>
                    <div className={`sa-val ${totalDayPnl >= 0 ? "sa-pos" : "sa-neg"}`}>
                      {totalDayPnl >= 0 ? "+" : ""}{fmtInr(totalDayPnl)}
                    </div>
                    <div className={`sa-sub ${totalDayPnlPct >= 0 ? "sa-pos" : "sa-neg"}`}>
                      {totalDayPnlPct >= 0 ? "+" : ""}{totalDayPnlPct.toFixed(2)}%
                    </div>
                  </div>
                  <div className="sa-card" style={{ margin: 0 }}>
                    <div className="sa-label">Unrealized P&amp;L</div>
                    <div className={`sa-val ${totalUnrealized >= 0 ? "sa-pos" : "sa-neg"}`}>
                      {totalUnrealized >= 0 ? "+" : ""}{fmtInr(totalUnrealized)}
                    </div>
                  </div>
                  <div className="sa-card" style={{ margin: 0 }}>
                    <div className="sa-label">Realized / Booked P&amp;L</div>
                    <div className={`sa-val ${totalRealized >= 0 ? "sa-pos" : "sa-neg"}`}>
                      {totalRealized >= 0 ? "+" : ""}{fmtInr(totalRealized)}
                    </div>
                  </div>
                  <div className="sa-card" style={{ margin: 0 }}>
                    <div className="sa-label">Net Total P&amp;L</div>
                    <div className={`sa-val ${netTotalPnl >= 0 ? "sa-pos" : "sa-neg"}`}>
                      {netTotalPnl >= 0 ? "+" : ""}{fmtInr(netTotalPnl)}
                    </div>
                    <div className="sa-sub">Avg Hold: {avgHoldingDays} Days</div>
                  </div>
                </div>

                {/* Quick Buy / Add Form */}
                <form onSubmit={handleMyPortfolioBuy} className="sa-grid-4">
                  <input required className="sa-input" placeholder="Symbol (e.g. CDSL)" value={mySym} onChange={(e) => setMySym(e.target.value.toUpperCase())} />
                  <input required type="number" className="sa-input" placeholder="Qty" value={myQty} onChange={(e) => setMyQty(e.target.value)} />
                  <input required type="number" step="0.01" className="sa-input" placeholder="Buy ₹" value={myBuy} onChange={(e) => setMyBuy(e.target.value)} />
                  <input type="number" step="0.01" className="sa-input" placeholder="SL ₹" value={mySl} onChange={(e) => setMySl(e.target.value)} />
                  <input type="number" step="0.01" className="sa-input" placeholder="Target ₹" value={myTgt} onChange={(e) => setMyTgt(e.target.value)} />
                  <button type="submit" className="sa-btn sa-btn-accent">+ Add / Buy</button>
                </form>
              </div>

              {/* Benchmark Comparison Result */}
              {myBenchResult && (
                <div className="sa-card" style={{ borderColor: "#7C3AED" }}>
                  <div className="sa-label" style={{ marginBottom: 8 }}>Portfolio Stocks vs Nifty 50 &amp; Sensex (%)</div>
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Asset</th>
                        {["1W", "1M", "3M", "6M", "1Y", "3Y"].map((p) => (
                          <th key={p} className="sa-num">{p}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {["NIFTY_50", "SENSEX"].map((idx) => (
                        <tr key={idx}>
                          <td><strong>{idx.replace("_", " ")}</strong></td>
                          {["1W", "1M", "3M", "6M", "1Y", "3Y"].map((p) => {
                            const v = myBenchResult.benchmarks?.[idx]?.[p];
                            return (
                              <td key={p} className={`sa-num ${v >= 0 ? "sa-pos" : "sa-neg"}`}>
                                {v == null ? "—" : `${v >= 0 ? "+" : ""}${v}%`}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      {(myBenchResult.stocks || []).map((st: any) => (
                        <tr key={st.symbol}>
                          <td><strong className="sa-blue">{st.symbol}</strong></td>
                          {["1W", "1M", "3M", "6M", "1Y", "3Y"].map((p) => {
                            const v = st.returns?.[p];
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
                </div>
              )}

              {/* Active Holdings Kundli */}
              <div className="sa-card">
                <div className="sa-label" style={{ marginBottom: 8 }}>Active Holdings — Day&apos;s P&amp;L, Per-Stock P&amp;L &amp; Holding Days</div>
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th>Symbol</th>
                      <th className="sa-num">Days</th>
                      <th className="sa-num">Qty</th>
                      <th className="sa-num">Avg Buy</th>
                      <th className="sa-num">CMP</th>
                      <th className="sa-num">Day P&amp;L</th>
                      <th className="sa-num">Unrealized</th>
                      <th className="sa-num">Realized</th>
                      <th className="sa-num">Total P&amp;L</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myHoldings.map((h: any) => {
                      const sym = String(h.symbol || "").toUpperCase();
                      const days = calcHoldingDays(h);
                      const dp = dayPnlById[String(h.id || h.symbol)] || { dayPnl: 0, dayPnlPct: 0 };
                      const unr = Number(h.pnl || 0);
                      const real = Number(realizedBySym[sym] ?? h.realized_pnl ?? 0);
                      const tot = unr + real;
                      return (
                        <tr key={h.id}>
                          <td><strong className="sa-blue">{sym}</strong></td>
                          <td className="sa-num">{days}d</td>
                          <td className="sa-num">{h.quantity}</td>
                          <td className="sa-num">₹{Number(h.avg_buy_price || 0).toFixed(2)}</td>
                          <td className="sa-num">₹{Number(h.cmp || h.avg_buy_price || 0).toFixed(2)}</td>
                          <td className={`sa-num ${dp.dayPnl >= 0 ? "sa-pos" : "sa-neg"}`}>
                            <strong>{dp.dayPnl >= 0 ? "+" : ""}{fmtInr(dp.dayPnl)}</strong>
                            <div className="sa-sub">{dp.dayPnlPct >= 0 ? "+" : ""}{dp.dayPnlPct.toFixed(2)}%</div>
                          </td>
                          <td className={`sa-num ${unr >= 0 ? "sa-pos" : "sa-neg"}`}>{unr >= 0 ? "+" : ""}{fmtInr(unr)}</td>
                          <td className={`sa-num ${real >= 0 ? "sa-pos" : "sa-neg"}`}>{real >= 0 ? "+" : ""}{fmtInr(real)}</td>
                          <td className={`sa-num ${tot >= 0 ? "sa-pos" : "sa-neg"}`}><strong>{tot >= 0 ? "+" : ""}{fmtInr(tot)}</strong></td>
                          <td style={{ display: "flex", gap: 6 }}>
                            <button onClick={() => { setEditPos(h); setTrimQty(""); setTrimPrice(String(h.cmp || h.avg_buy_price || "")); setEditSl(String(h.stop_loss || "")); setEditTgt(String(h.target_price || "")); }} className="sa-btn sa-btn-amber">Trim/Edit</button>
                            <button onClick={() => handleFullExit(h)} className="sa-btn sa-btn-red">Exit</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Past / Exited Stocks Ledger */}
              <div className="sa-card">
                <div className="sa-label" style={{ marginBottom: 8 }}>
                  Past / Exited Stocks &amp; Realized Loss/Gain Ledger ({exitedTxns.length} Trades)
                </div>
                {pastOnlySyms.length > 0 && (
                  <div className="sa-sub" style={{ marginBottom: 8 }}>
                    Fully Exited Symbols Realized P&amp;L:{" "}
                    {pastOnlySyms.map((s) => `${s}: ${realizedBySym[s] >= 0 ? "+" : ""}${fmtInr(realizedBySym[s])}`).join(" • ")}
                  </div>
                )}
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Symbol</th>
                      <th>Action</th>
                      <th className="sa-num">Sold Qty</th>
                      <th className="sa-num">Buy ₹</th>
                      <th className="sa-num">Exit ₹</th>
                      <th className="sa-num">Realized P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exitedTxns.length === 0 ? (
                      <tr><td colSpan={7} className="sa-sub">No past sell/exit trades recorded yet.</td></tr>
                    ) : (
                      exitedTxns.map((t: any, i: number) => {
                        const rp = Number(t.realized_pnl || 0);
                        return (
                          <tr key={t.id || i}>
                            <td>{t.trade_date || String(t.executed_at || "").slice(0, 10)}</td>
                            <td><strong className="sa-blue">{t.symbol}</strong></td>
                            <td>{t.trade_type || t.action}</td>
                            <td className="sa-num">{t.qty_sold ?? t.quantity ?? 0}</td>
                            <td className="sa-num">₹{Number(t.avg_buy_price || 0).toFixed(2)}</td>
                            <td className="sa-num">₹{Number(t.sell_price || 0).toFixed(2)}</td>
                            <td className={`sa-num ${rp >= 0 ? "sa-pos" : "sa-neg"}`}>
                              <strong>{rp >= 0 ? "+" : ""}{fmtInr(rp)}</strong>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {/* [PROFILE_ADMINS] */}
        {tab === "PROFILE_ADMINS" && canAdmin("profile") && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="sa-card">
              <div className="sa-label" style={{ marginBottom: 10 }}>My Profile &amp; Last Login Session</div>
              <div className="sa-grid-4" style={{ marginBottom: 12 }}>
                <input className="sa-input" value={profName} onChange={(e) => setProfName(e.target.value)} placeholder="Full Name" />
                <input className="sa-input" value={profEmail} onChange={(e) => setProfEmail(e.target.value)} placeholder="Email" />
                <input className="sa-input" value={profPhone} onChange={(e) => setProfPhone(e.target.value)} placeholder="Phone" />
                <button
                  onClick={async () => {
                    const res = await fetch(`${ENGINE_URL}/super-admin/api/profile`, {
                      method: "PATCH",
                      headers: authHeaders({ "Content-Type": "application/json" }),
                      credentials: "include",
                      body: JSON.stringify({ full_name: profName, phone_number: profPhone }),
                    });
                    if (res.ok) showToast("Profile saved.");
                  }}
                  className="sa-btn sa-btn-accent"
                >
                  Save Profile
                </button>
              </div>
              {adminProfileData?.last_login_session && (
                <div className="sa-sub">
                  Last Login: {adminProfileData.last_login_session.created_at} • IP: {adminProfileData.last_login_session.ip_address || "—"}
                </div>
              )}
            </div>

            {!actorInfo.is_sub_admin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch(`${ENGINE_URL}/super-admin/api/admins`, {
                    method: "POST",
                    headers: authHeaders({ "Content-Type": "application/json" }),
                    credentials: "include",
                    body: JSON.stringify({
                      full_name: newAdminName,
                      email: newAdminEmail,
                      phone_number: newAdminPhone,
                      password: newAdminPass,
                      sub_admin_permissions: newAdminPerms,
                    }),
                  });
                  if (res.ok) {
                    setNewAdminName("");
                    setNewAdminEmail("");
                    setNewAdminPhone("");
                    setNewAdminPass("");
                    setNewAdminPerms(EMPTY_SUB_ADMIN_PERMS);
                    showToast("Secondary Super Admin created (ALL toggles OFF by default).");
                    fetchAdminProfileData();
                  } else {
                    const err = await res.json().catch(() => ({}));
                    showToast(err.detail || "Failed to create secondary admin.");
                  }
                }}
                className="sa-card"
              >
                <div className="sa-label" style={{ marginBottom: 10 }}>Add Secondary Super Admin / Sub-Admin (Default = ALL OFF)</div>
                <div className="sa-grid-4" style={{ marginBottom: 12 }}>
                  <input required className="sa-input" placeholder="Name" value={newAdminName} onChange={(e) => setNewAdminName(e.target.value)} />
                  <input required type="email" className="sa-input" placeholder="Email" value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} />
                  <input className="sa-input" placeholder="Phone" value={newAdminPhone} onChange={(e) => setNewAdminPhone(e.target.value)} />
                  <input required type="password" className="sa-input" placeholder="Password (min 6)" value={newAdminPass} onChange={(e) => setNewAdminPass(e.target.value)} />
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                  {SUB_ADMIN_PERM_LABELS.map((p) => (
                    <label key={p.key} className="sa-chip" style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(newAdminPerms[p.key])}
                        onChange={(e) => setNewAdminPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
                <button type="submit" className="sa-btn sa-btn-accent">+ Create Secondary Admin</button>
              </form>
            )}
          </div>
        )}

        {/* [S5] SYSTEM */}
        {tab === "SYSTEM" && canAdmin("system") && (
          <div className="sa-grid-4">
            <div className="sa-card"><div className="sa-label">Gemini / Stage-1</div><div className="sa-val sa-pos">{apiTelemetry.gemini_calls || 0}</div></div>
            <div className="sa-card"><div className="sa-label">Grok / Stage-2</div><div className="sa-val sa-blue">{apiTelemetry.grok_calls || 0}</div></div>
            <div className="sa-card"><div className="sa-label">FCM Pushes</div><div className="sa-val sa-amber">{apiTelemetry.fcm_pushes || 0}</div></div>
            <div className="sa-card"><div className="sa-label">Last Scan</div><div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 8 }}>{apiTelemetry.last_scan_at || "N/A"}</div></div>
          </div>
        )}
      </div>

      {/* OTP Step-Up Modal */}
      {otpModal?.open && (
        <div className="sa-modal-backdrop" onClick={() => setOtpModal(null)}>
          <div className="sa-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <strong style={{ fontSize: 15 }}>{otpModal.title}</strong>
              <button onClick={() => setOtpModal(null)} className="sa-btn">✕</button>
            </div>
            <div className="sa-sub">
              {otpModal.sending ? "Issuing OTP..." : "Enter 6-digit OTP (uses DEV_FIXED_OTP in FIXED sandbox mode)."}
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              className="sa-input sa-otp"
              value={otpModal.code}
              onChange={(e) => setOtpModal((prev) => (prev ? { ...prev, code: e.target.value.replace(/\D/g, "") } : null))}
              placeholder="000000"
            />
            <button
              onClick={async () => {
                const fn = otpModal.onConfirm;
                const code = otpModal.code;
                setOtpModal(null);
                await fn(code);
              }}
              className="sa-btn sa-btn-accent"
              style={{ width: "100%", justifyContent: "center", padding: 11 }}
            >
              Verify OTP &amp; Execute
            </button>
          </div>
        </div>
      )}

      {/* MODAL 1: Trim / Sell / Update SL & Target */}
      {editPos && (
        <div className="sa-modal-backdrop" onClick={() => setEditPos(null)}>
          <div className="sa-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <strong style={{ fontSize: 15 }}>Manage {editPos.symbol} ({editPos.quantity} qty)</strong>
              <button onClick={() => setEditPos(null)} className="sa-btn">✕</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
              <input type="number" placeholder="Qty to sell" value={trimQty} onChange={(e) => setTrimQty(e.target.value)} className="sa-input" />
              <input type="number" placeholder="Sell price ₹" value={trimPrice} onChange={(e) => setTrimPrice(e.target.value)} className="sa-input" />
            </div>
            <button onClick={handlePartialSell} className="sa-btn sa-btn-amber" style={{ width: "100%", justifyContent: "center", marginBottom: 12 }}>Execute Trim / Sell</button>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
              <input type="number" placeholder="Stop Loss ₹" value={editSl} onChange={(e) => setEditSl(e.target.value)} className="sa-input" />
              <input type="number" placeholder="Target ₹" value={editTgt} onChange={(e) => setEditTgt(e.target.value)} className="sa-input" />
            </div>
            <button onClick={handleUpdateLevels} className="sa-btn sa-btn-accent" style={{ width: "100%", justifyContent: "center" }}>Save SL / Target</button>
          </div>
        </div>
      )}

      {/* MODAL 2: Upgraded AI Summary (Subject + Summary), Check MF (Fund Name + %) & Split Full News */}
      {alertModal && (
        <div className="sa-modal-backdrop" onClick={() => setAlertModal(null)}>
          <div className="sa-modal" style={{ maxWidth: 660 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border)", paddingBottom: 12, marginBottom: 14 }}>
              <strong style={{ fontSize: 16, color: "var(--blue)" }}>
                {alertModal.symbol} —{" "}
                {alertModal.type === "SUMMARY"
                  ? "AI News Summary"
                  : alertModal.type === "MF_CHECK"
                  ? "Mutual Fund Holdings & Weightage"
                  : "Full News (Company vs Competitors)"}
              </strong>
              <button onClick={() => setAlertModal(null)} className="sa-btn">✕</button>
            </div>

            {alertModal.loading ? (
              <div className="sa-sub" style={{ textAlign: "center", padding: "24px 0" }}>Loading latest data...</div>
            ) : alertModal.type === "SUMMARY" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ background: "var(--card-alt)", border: "1px solid var(--border-strong)", borderRadius: 12, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <span className="sa-label">Subject</span>
                    <span
                      className={
                        alertModal.data?.impact_tag === "GOOD"
                          ? "sa-pos"
                          : alertModal.data?.impact_tag === "BAD"
                          ? "sa-neg"
                          : "sa-amber"
                      }
                      style={{ fontSize: 11, fontWeight: 800 }}
                    >
                      ● {alertModal.data?.impact_tag || "NEUTRAL"}
                    </span>
                  </div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.45 }}>
                    {alertModal.data?.subject ||
                      alertModal.data?.exact_trigger_headline ||
                      alertModal.data?.one_line_verdict ||
                      `${alertModal.symbol} Market Update`}
                  </div>
                </div>
                <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, padding: 14 }}>
                  <div className="sa-label" style={{ marginBottom: 6 }}>Summary</div>
                  <div style={{ fontSize: 13, lineHeight: 1.65, color: "var(--text)" }}>
                    {alertModal.data?.summary ||
                      alertModal.data?.what_actually_happened ||
                      alertModal.data?.one_line_verdict ||
                      "No detailed summary available. Open Full News for the complete story."}
                  </div>
                </div>
              </div>
            ) : alertModal.type === "MF_CHECK" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="sa-grid-4">
                  <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Funds</div><div className="sa-val">{alertModal.data?.fund_count ?? 0}</div></div>
                  <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Growth</div><div className="sa-val sa-pos">{alertModal.data?.growth_count ?? 0}</div></div>
                  <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Momentum</div><div className="sa-val sa-blue">{alertModal.data?.momentum_count ?? 0}</div></div>
                  <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Value</div><div className="sa-val sa-amber">{alertModal.data?.value_count ?? 0}</div></div>
                </div>
                {(alertModal.data?.funds || []).length === 0 ? (
                  <div className="sa-sub">No tracked mutual funds currently report holding {alertModal.symbol}.</div>
                ) : (
                  <table className="sa-table">
                    <thead>
                      <tr>
                        <th>Mutual Fund Name</th>
                        <th>Style</th>
                        <th className="sa-num">Weightage %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alertModal.data.funds.map((f: any, i: number) => (
                        <tr key={i}>
                          <td><strong>{f.fund_name}</strong></td>
                          <td>{f.style || "BLEND"}</td>
                          <td className="sa-num"><strong className="sa-blue">{Number(f.weight_pct || 0).toFixed(2)}%</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <div className="sa-label" style={{ marginBottom: 8 }}>
                    {alertModal.symbol} Company News ({(alertModal.data?.company_articles || []).length})
                  </div>
                  {(alertModal.data?.company_articles || []).length === 0 ? (
                    <div className="sa-sub">No direct articles found specifically mentioning {alertModal.symbol}.</div>
                  ) : (
                    (alertModal.data.company_articles || []).map((art: any, idx: number) => (
                      <div key={idx} className="sa-news-item">
                        <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--text)" }}>{art.title}</div>
                        {art.published && <div className="sa-sub" style={{ fontSize: 10.5, marginTop: 2 }}>{art.published}</div>}
                        {art.summary && <div style={{ fontSize: 12.5, lineHeight: 1.55, marginTop: 6, color: "var(--muted)" }}>{art.summary}</div>}
                        {art.link && (
                          <div style={{ marginTop: 8 }}>
                            <a href={art.link} target="_blank" rel="noreferrer" className="sa-blue" style={{ fontSize: 11.5, fontWeight: 700, textDecoration: "none" }}>
                              Read Full Article ↗
                            </a>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                  <div className="sa-label" style={{ marginBottom: 8 }}>
                    Competitor / Sector Peer News ({(alertModal.data?.competitor_articles || []).length})
                  </div>
                  {(alertModal.data?.competitor_articles || []).length === 0 ? (
                    <div className="sa-sub">No competing/peer company articles detected.</div>
                  ) : (
                    (alertModal.data.competitor_articles || []).map((art: any, idx: number) => (
                      <div key={idx} className="sa-news-item" style={{ borderColor: "var(--border-strong)" }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: "var(--text)" }}>{art.title}</div>
                        {art.published && <div className="sa-sub" style={{ fontSize: 10.5, marginTop: 2 }}>{art.published}</div>}
                        {art.summary && <div style={{ fontSize: 12, lineHeight: 1.5, marginTop: 6, color: "var(--muted)" }}>{art.summary}</div>}
                        {art.link && (
                          <div style={{ marginTop: 8 }}>
                            <a href={art.link} target="_blank" rel="noreferrer" className="sa-blue" style={{ fontSize: 11.5, fontWeight: 700, textDecoration: "none" }}>
                              Read Source ↗
                            </a>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 2B: Rich Smart Money Overlap & Risk Modal */}
      {smDetailModal?.open && (
        <div className="sa-modal-backdrop" onClick={() => setSmDetailModal(null)}>
          <div className="sa-modal" style={{ maxWidth: 700 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border)", paddingBottom: 12, marginBottom: 14 }}>
              <strong style={{ fontSize: 16, color: "var(--blue)" }}>
                {smDetailModal.symbol} — Smart Money Overlap &amp; Risk
              </strong>
              <button onClick={() => setSmDetailModal(null)} className="sa-btn">✕</button>
            </div>

            {smDetailModal.loading ? (
              <div className="sa-sub" style={{ textAlign: "center", padding: "24px 0" }}>Loading overlap...</div>
            ) : (() => {
              const d = smDetailModal.check || smDetailModal.row || {};
              const vol = d.volatility || smDetailModal.row?.volatility || {};
              const funds = d.funds || [];
              return (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div className="sa-grid-4">
                    <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Funds</div><div className="sa-val">{d.fund_count ?? 0}</div></div>
                    <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Growth</div><div className="sa-val sa-pos">{d.growth_count ?? 0}</div></div>
                    <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Momentum</div><div className="sa-val sa-blue">{d.momentum_count ?? 0}</div></div>
                    <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Value</div><div className="sa-val sa-amber">{d.value_count ?? 0}</div></div>
                  </div>

                  <div className="sa-grid-4">
                    <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Avg Wt %</div><div className="sa-val" style={{ fontSize: 16 }}>{Number(d.avg_weight_pct || 0).toFixed(2)}%</div></div>
                    <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Max / Min Wt</div><div className="sa-val" style={{ fontSize: 15 }}>{Number(d.max_weight_pct || 0).toFixed(2)}% / {Number(d.min_weight_pct || 0).toFixed(2)}%</div></div>
                    <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">Vol Tag</div><div className={`sa-val ${volTagColor(vol.vol_tag)}`} style={{ fontSize: 14 }}>{vol.vol_tag || "—"}</div></div>
                    <div className="sa-card" style={{ margin: 0, padding: 12 }}><div className="sa-label">14D ATR / Ann Vol</div><div className="sa-val" style={{ fontSize: 15 }}>{vol.atr_pct_14d ?? "—"}% / {vol.annual_vol_pct ?? "—"}%</div></div>
                  </div>

                  {funds.length === 0 ? (
                    <div className="sa-sub">No tracked MF holdings found for {smDetailModal.symbol}.</div>
                  ) : (
                    <table className="sa-table">
                      <thead>
                        <tr>
                          <th>Mutual Fund Name</th>
                          <th>Category</th>
                          <th>Style</th>
                          <th className="sa-num">Weightage %</th>
                          <th className="sa-num">1M Chg %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {funds.map((f: any, idx: number) => (
                          <tr key={idx}>
                            <td><strong>{f.fund_name}</strong></td>
                            <td>{f.category || "—"}</td>
                            <td>{f.style || "BLEND"}</td>
                            <td className="sa-num"><strong className="sa-blue">{Number(f.weight_pct || 0).toFixed(2)}%</strong></td>
                            <td className={`sa-num ${Number(f.month_change_pct || 0) >= 0 ? "sa-pos" : "sa-neg"}`}>
                              {Number(f.month_change_pct || 0) >= 0 ? "+" : ""}{Number(f.month_change_pct || 0).toFixed(2)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* MODAL 3: Fund Drill-Down (Top 15 by Weight %) */}
      {selectedFund && (
        <div className="sa-modal-backdrop" onClick={() => setSelectedFund(null)}>
          <div className="sa-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <strong>{selectedFund.fund_name} — Top 15 Holdings (by Weight %)</strong>
              <button onClick={() => setSelectedFund(null)} className="sa-btn">✕</button>
            </div>
            <table className="sa-table">
              <thead><tr><th>Symbol</th><th className="sa-num">Wt %</th><th>Consensus</th></tr></thead>
              <tbody>
                {(selectedFund.holdings || []).map((st: any) => (
                  <tr key={st.symbol}><td><strong>{st.symbol}</strong></td><td className="sa-num">{st.weight_pct}%</td><td>{st.consensus_tag}</td></tr>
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
