"use client";

import React, { useState, useEffect, useCallback } from "react";
import { generateStatementPdf } from "@/lib/generateStatementPdf";
import { BiometricAuth } from "@aparajita/capacitor-biometric-auth";
import GlobalFooter from "@/components/GlobalFooter";
import DemoWatermark from "@/components/DemoWatermark";

const ENGINE_URL = "https://cha-ai-technologies.onrender.com";
const DEFAULT_OWNER_ID = "00000000-0000-0000-0000-000000000001";
const DESK_ROLES = new Set(["DESK", "PARTNER", "MFD", "RIA", "RA", "PMS"]);

const getOrCreateDeviceId = (): string => {
  if (typeof window === "undefined") return "";
  let devId = localStorage.getItem("CHA_AI_DEVICE_ID");
  if (!devId) {
    devId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem("CHA_AI_DEVICE_ID", devId);
  }
  return devId;
};

interface AuthProfile {
  id?: string;
  email: string;
  full_name: string;
  role: string;
  owner_id: string;
  desk_owner_id?: string | null;
  phone_number?: string;
  rm_name?: string;
  registered_by?: string;
  firm_name?: string;
  firm_phone?: string;
  is_demo?: boolean;
}

interface StockRow {
  symbol: string;
  market_cap_cr: number;
  roce: number;
  debt_to_equity: number;
  promoter_pledge_pct: number;
  yoy_sales_growth: number;
  yoy_profit_growth: number;
  opm: number;
  cfo_last_year: number;
  pat_last_year: number;
  pe: number;
  peg: number;
  current_price: number;
  high_52w: number;
  dma_200: number;
  about?: string;
}

interface HoldingRow {
  id: string;
  symbol: string;
  quantity: number;
  avg_buy_price: number;
  cmp: number;
  invested_value: number;
  current_value: number;
  pnl: number;
  pnl_pct: number;
  day_pnl?: number;
  day_pnl_pct?: number;
  weight_pct: number;
  realized_pnl?: number;
  sold_qty?: number;
  transactions?: any[];
}

interface PmsData {
  config: {
    total_corpus_inr: number;
    max_stock_weight_pct: number;
    risk_per_trade_pct: number;
  };
  summary: {
    total_corpus: number;
    invested_value: number;
    current_value: number;
    cash_available: number;
    unrealized_pnl: number;
    unrealized_pnl_pct: number;
    realized_pnl?: number;
    net_total_pnl?: number;
    day_pnl?: number;
    day_pnl_pct?: number;
    open_positions: number;
  };
  holdings: HoldingRow[];
  trade_history?: any[];
}

const SECTOR_MAP: Record<string, string> = {
  HSCL: "CHEMICALS", FINEORG: "CHEMICALS", DEEPAKNTR: "CHEMICALS",
  ALKYLAMINE: "CHEMICALS", CLEAN: "CHEMICALS", PIIND: "AGROCHEM",
  FORCEMOT: "AUTO", LUPIN: "PHARMA", ASTERDM: "HEALTHCARE",
  BLSIN: "SERVICES", KEI: "ELECTRICALS", POLYCAB: "ELECTRICALS",
  SUPREMEIND: "PIPES", ASTRAL: "PIPES", CAMS: "CAP_MKTS",
  CDSL: "CAP_MKTS", KPITTECH: "IT_ER&D", TATATECH: "IT_ER&D",
  AFFLE: "ADTECH", KAYNES: "EMS_TECH", SOLARINDS: "DEFENCE",
};

const TIMEFRAMES_3Y = ["1W", "1M", "3M", "6M", "1Y", "3Y"] as const;
const INST_TIMEFRAMES_3Y = ["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"] as const;

type ClientTabKey = "SCANNER" | "PMS" | "WATCH" | "INSTITUTIONAL" | "FACTSHEET" | "PROFILE";

const CLIENT_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    background: #F5F3FF;
    color: #0F172A;
    font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 13.5px;
    overflow-x: hidden;
  }
  .cha-app {
    min-height: 100vh;
    background: linear-gradient(180deg, #F5F3FF 0%, #FFFFFF 38%, #F8FAFC 100%);
    color: #0F172A;
    padding-bottom: 84px;
  }
  .cha-header {
    position: sticky; top: 0; z-index: 30;
    background: linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #5B21B6 100%);
    border-bottom: 1px solid rgba(221, 214, 254, 0.25);
    padding: 12px 18px;
    box-shadow: 0 8px 24px rgba(30, 27, 75, 0.18);
  }
  .cha-container { max-width: 1400px; margin: 0 auto; }
  .cha-header-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
  .cha-brand { display: flex; align-items: center; gap: 10px; }
  .cha-title { font-size: 15px; font-weight: 800; color: #FFFFFF; }
  .cha-subtitle { font-size: 10.5px; color: #DDD6FE; font-weight: 500; }
  .cha-nav-desktop { display: none; flex-wrap: wrap; gap: 6px; }
  .cha-tab {
    padding: 7px 13px; font-size: 11.5px; font-weight: 700;
    border-radius: 999px; border: 1px solid rgba(255,255,255,0.22);
    background: rgba(255,255,255,0.08); color: #EDE9FE; cursor: pointer;
  }
  .cha-tab.active {
    background: #FFFFFF; border-color: #FFFFFF; color: #4C1D95;
    box-shadow: 0 4px 14px rgba(15, 23, 42, 0.18);
  }
  .cha-main { max-width: 1400px; margin: 0 auto; padding: 18px; display: flex; flex-direction: column; gap: 16px; }
  .cha-kpi-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
  .cha-panel {
    background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px;
    padding: 16px; box-shadow: 0 8px 26px rgba(30, 27, 75, 0.05);
  }
  .cha-kpi-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.05em; color: #6D28D9; text-transform: uppercase; }
  .cha-kpi-val { font-size: 18px; font-weight: 800; margin-top: 5px; color: #0F172A; }
  .cha-kpi-sub { font-size: 11px; color: #64748B; margin-top: 4px; }
  .cha-field {
    background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px;
    padding: 9px 12px; color: #0F172A; font-family: inherit; font-size: 13px; width: 100%;
  }
  .cha-btn {
    padding: 8px 14px; border-radius: 10px; font-family: inherit; font-size: 12px; font-weight: 700;
    cursor: pointer; border: 1px solid transparent; transition: 0.15s;
  }
  .cha-btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .cha-btn-primary { background: linear-gradient(135deg, #4C1D95 0%, #7C3AED 100%); color: #FFFFFF; }
  .cha-btn-soft { background: #F5F3FF; border-color: #C4B5FD; color: #5B21B6; }
  .cha-btn-ghost { background: #FFFFFF; border-color: #CBD5E1; color: #334155; }
  .cha-btn-danger { background: #FFF1F2; border-color: #FECDD3; color: #BE123C; }
  .cha-table-scroll { overflow-x: auto; width: 100%; }
  .cha-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .cha-table th {
    background: #F5F3FF; border-bottom: 1px solid #DDD6FE; padding: 10px;
    font-size: 10.5px; color: #4C1D95; font-weight: 700; text-align: right; text-transform: uppercase;
  }
  .cha-table th:first-child, .cha-table td:first-child { text-align: left; }
  .cha-table td { padding: 10px; border-bottom: 1px solid #F1F5F9; text-align: right; }
  .cha-sector-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
  .cha-dock {
    position: fixed; bottom: 0; left: 0; right: 0; z-index: 40;
    background: #1E1B4B; border-top: 1px solid rgba(255,255,255,0.18);
    display: flex; overflow-x: auto; padding: 8px 4px; gap: 2px;
  }
  .cha-dock-btn {
    flex: 1 0 58px; background: transparent; border: none; color: #C4B5FD;
    font-size: 10px; font-weight: 700; display: flex; flex-direction: column;
    align-items: center; gap: 2px; cursor: pointer;
  }
  .cha-dock-btn.active { color: #FFFFFF; }
  @media (min-width: 768px) {
    .cha-app { padding-bottom: 24px; }
    .cha-nav-desktop { display: flex; }
    .cha-dock { display: none; }
  }
  @media (min-width: 1024px) {
    .cha-kpi-grid { grid-template-columns: repeat(4, 1fr); }
  }
`;

export default function ClientPortalPage() {
  const [authUser, setAuthUser] = useState<AuthProfile | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [isMobileBioDevice, setIsMobileBioDevice] = useState(false);
  const [biometricPending, setBiometricPending] = useState(false);

  // Anti-leak Book a Demo modal state
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [demoStep, setDemoStep] = useState<"REQUEST" | "OTP">("REQUEST");
  const [demoName, setDemoName] = useState("");
  const [demoEmail, setDemoEmail] = useState("");
  const [demoPhone, setDemoPhone] = useState("");
  const [demoFirm, setDemoFirm] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [demoMsg, setDemoMsg] = useState("");

  const [activeTab, setActiveTab] = useState<ClientTabKey>("SCANNER");
  const [sectorFilter, setSectorFilter] = useState("ALL");
  const [allStocks, setAllStocks] = useState<StockRow[]>([]);
  const [loadingScan, setLoadingScan] = useState(false);

  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [newWatchTicker, setNewWatchTicker] = useState("");
  const [stockDetailsModal, setStockDetailsModal] = useState<StockRow | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [pms, setPms] = useState<PmsData>({
    config: { total_corpus_inr: 1000000, max_stock_weight_pct: 10, risk_per_trade_pct: 1.5 },
    summary: {
      total_corpus: 1000000, invested_value: 0, current_value: 0, cash_available: 1000000,
      unrealized_pnl: 0, unrealized_pnl_pct: 0, realized_pnl: 0, net_total_pnl: 0,
      day_pnl: 0, day_pnl_pct: 0, open_positions: 0,
    },
    holdings: [],
    trade_history: [],
  });
  const [loadingPms, setLoadingPms] = useState(false);
  const [expandedStockTx, setExpandedStockTx] = useState<string | null>(null);

  const [instData, setInstData] = useState<any>(null);
  const [instLoading, setInstLoading] = useState(false);

  const [relPerf, setRelPerf] = useState<{
    benchmarks: Record<string, Record<string, number | null>>;
    stocks: any[];
  } | null>(null);
  const [relLoading, setRelLoading] = useState(false);

  const activeOwnerId = authUser?.owner_id || DEFAULT_OWNER_ID;

  // ---------- Auth Verification (No Silent Bypass) ----------
  const verifyExistingSession = useCallback(async () => {
    if (typeof window === "undefined") return;
    const savedToken = localStorage.getItem("CHA_AI_SESSION_TOKEN") || "";
    const savedProfRaw = localStorage.getItem("CHA_AI_SAVED_PROFILE") || "";

    if (!savedToken) {
      setAuthChecking(false);
      return;
    }

    try {
      const res = await fetch(`${ENGINE_URL}/auth/v2/verify-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_token: savedToken }),
      });
      const data = await res.json();
      if (data.valid && !DESK_ROLES.has(String(data.role || "").toUpperCase())) {
        const cached = savedProfRaw ? JSON.parse(savedProfRaw) : {};
        setAuthUser({
          email: data.email,
          full_name: cached.full_name || data.email,
          role: data.role,
          owner_id: data.owner_id,
          phone_number: cached.phone_number || "",
          rm_name: cached.rm_name || "",
          registered_by: cached.registered_by || "",
          firm_name: cached.firm_name || "",
          firm_phone: cached.firm_phone || "",
          is_demo: Boolean(data.is_demo),
        });
      } else {
        // Stale or revoked token -> wipe immediately
        localStorage.removeItem("CHA_AI_SESSION_TOKEN");
        localStorage.removeItem("CHA_AI_SAVED_PROFILE");
      }
    } catch {
      localStorage.removeItem("CHA_AI_SESSION_TOKEN");
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    const checkBio = async () => {
      try {
        const cap = (window as any).Capacitor;
        if (cap?.isNativePlatform?.()) {
          const r = await BiometricAuth.checkBiometry();
          setIsMobileBioDevice(Boolean(r.isAvailable));
        }
      } catch {
        setIsMobileBioDevice(false);
      }
    };
    checkBio();
    verifyExistingSession();
  }, [verifyExistingSession]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginSubmitting(true);
    setLoginError("");
    try {
      const res = await fetch(`${ENGINE_URL}/auth/v2/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail.trim().toLowerCase(),
          password: loginPass,
          device_id: getOrCreateDeviceId(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.detail || "Invalid email or password.");
        return;
      }
      if (data.requires_totp_pairing || data.requires_totp) {
        window.location.href = "/desk";
        return;
      }
      if (!data.authenticated) {
        setLoginError(data.message || "Authentication failed.");
        return;
      }

      const role = String(data.profile?.role || "").toUpperCase();
      if (DESK_ROLES.has(role)) {
        window.location.href = "/desk";
        return;
      }

      localStorage.setItem("CHA_AI_SESSION_TOKEN", data.session_token);
      localStorage.setItem("CHA_AI_SAVED_PROFILE", JSON.stringify(data.profile));
      localStorage.setItem("CHA_AI_SAVED_EMAIL", data.profile.email);
      setAuthUser(data.profile);
    } catch (err: any) {
      setLoginError(`Login error: ${err.message}`);
    } finally {
      setLoginSubmitting(false);
    }
  };

  // Biometric allowed ONLY for Tier-1 End Clients with a valid server session token
  const handleClientBiometricUnlock = async () => {
    const savedToken = localStorage.getItem("CHA_AI_SESSION_TOKEN") || "";
    if (!savedToken) {
      setLoginError("Please sign in with your password first.");
      return;
    }
    setBiometricPending(true);
    setLoginError("");
    try {
      await BiometricAuth.authenticate({
        reason: "Unlock Cha-AI Client Portal",
        cancelTitle: "Use Password",
        allowDeviceCredential: true,
      });
      await verifyExistingSession();
    } catch {
      setLoginError("Fingerprint cancelled. Enter password to sign in.");
    } finally {
      setBiometricPending(false);
    }
  };

  const handleLogout = async () => {
    const tok = localStorage.getItem("CHA_AI_SESSION_TOKEN") || "";
    if (tok) {
      fetch(`${ENGINE_URL}/auth/v2/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tok}` },
      }).catch(() => {});
    }
    localStorage.removeItem("CHA_AI_SESSION_TOKEN");
    localStorage.removeItem("CHA_AI_SAVED_PROFILE");
    setAuthUser(null);
    setLoginPass("");
  };

  const submitDemoRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoMsg("");
    try {
      const res = await fetch(`${ENGINE_URL}/auth/v2/demo/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prospect_name: demoName,
          prospect_email: demoEmail,
          prospect_phone: demoPhone,
          firm_name: demoFirm,
        }),
      });
      const data = await res.json();
      if (!res.ok) setDemoMsg(data.detail || "Request failed");
      else {
        setDemoStep("OTP");
        setDemoMsg("Request sent to Super Admin. Once approved, enter your 5-minute OTP below.");
      }
    } catch (err: any) {
      setDemoMsg(err.message);
    }
  };

  const submitDemoOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoMsg("");
    try {
      const res = await fetch(`${ENGINE_URL}/auth/v2/demo/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prospect_email: demoEmail, otp_code: demoOtp }),
      });
      const data = await res.json();
      if (!res.ok) setDemoMsg(data.detail || "Invalid or expired OTP");
      else {
        localStorage.setItem("CHA_AI_SESSION_TOKEN", data.session_token);
        const demoProf: AuthProfile = {
          email: demoEmail,
          full_name: demoName || "Demo Prospect",
          role: "DEMO",
          owner_id: DEFAULT_OWNER_ID,
          is_demo: true,
        };
        localStorage.setItem("CHA_AI_SAVED_PROFILE", JSON.stringify(demoProf));
        setShowDemoModal(false);
        setAuthUser(demoProf);
      }
    } catch (err: any) {
      setDemoMsg(err.message);
    }
  };

  // ---------- Data Loaders ----------
  const fetchPmsSummary = useCallback(async () => {
    setLoadingPms(true);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/summary?owner_id=${activeOwnerId}`);
      if (res.ok) setPms(await res.json());
    } finally {
      setLoadingPms(false);
    }
  }, [activeOwnerId]);

  const runScreener = useCallback(async (symbolsOverride?: string[]) => {
    setLoadingScan(true);
    try {
      const syms = symbolsOverride ?? watchlist;
      const res = await fetch(`${ENGINE_URL}/screen/master`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(syms.length > 0 ? { symbols: syms } : {}),
      });
      if (res.ok) {
        const data = await res.json();
        setAllStocks(Array.isArray(data.universe_scanned) ? data.universe_scanned : []);
      }
    } finally {
      setLoadingScan(false);
    }
  }, [watchlist]);

  const fetchWatchlist = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/watchlist?owner_id=${encodeURIComponent(activeOwnerId)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.symbols)) {
          setWatchlist(data.symbols);
          runScreener(data.symbols);
        }
      }
    } catch {}
  }, [activeOwnerId, runScreener]);

  const saveWatchlist = (next: string[]) => {
    const clean = Array.from(new Set(next.map((s) => s.replace(".NS", "").trim().toUpperCase()).filter(Boolean)));
    setWatchlist(clean);
    fetch(`${ENGINE_URL}/watchlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner_id: activeOwnerId, symbols: clean }),
    }).catch(() => {});
  };

  const fetchStockDetails = async (symbol: string) => {
    setDetailsLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/stock/single/${encodeURIComponent(symbol)}`);
      if (res.ok) {
        const row: StockRow = await res.json();
        setStockDetailsModal(row);
        setAllStocks((prev) =>
          prev.some((p) => p.symbol === row.symbol) ? prev.map((p) => (p.symbol === row.symbol ? row : p)) : [row, ...prev]
        );
      }
    } finally {
      setDetailsLoading(false);
    }
  };

  const loadInstitutionalData = useCallback(async () => {
    setInstLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/institutional/overview`);
      if (res.ok) setInstData(await res.json());
    } finally {
      setInstLoading(false);
    }
  }, []);

  const fetchRelativePerf = useCallback(async () => {
    const syms = pms.holdings.map((h) => h.symbol);
    if (syms.length === 0) return;
    setRelLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/relative-performance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbols: syms }),
      });
      if (res.ok) setRelPerf(await res.json());
    } finally {
      setRelLoading(false);
    }
  }, [pms.holdings]);

  useEffect(() => {
    if (!authUser) return;
    fetchPmsSummary();
    fetchWatchlist();
    loadInstitutionalData();
  }, [authUser, fetchPmsSummary, fetchWatchlist, loadInstitutionalData]);

  const downloadPdf = () => {
    generateStatementPdf({
      user: { full_name: authUser?.full_name || "Client", email: authUser?.email || "" },
      holdings: pms.holdings || [],
      tradeHistory: Array.isArray(pms.trade_history) ? pms.trade_history : [],
      summary: pms.summary || {},
      logoUrl: typeof window !== "undefined" ? `${window.location.origin}/icon-512.png` : "/icon-512.png",
      assumedNiftyCagr: 12.0,
      onPopupBlocked: () => alert("Please allow popups to download your PMS PDF statement."),
    });
  };

  // ---------- Computed Totals (F2 PMS View-Only) ----------
  const totalUnrealized = Number(pms.summary.unrealized_pnl || 0);
  const totalRealized = Number(
    pms.summary.realized_pnl ??
      pms.holdings.reduce((sum, h) => sum + Number(h.realized_pnl || 0), 0)
  );
  const netTotalPnl = Number(pms.summary.net_total_pnl ?? totalUnrealized + totalRealized);

  const sectorStats = Object.entries(
    allStocks.reduce((acc, s) => {
      const sec = SECTOR_MAP[s.symbol] || "OTHER";
      if (!acc[sec]) acc[sec] = { count: 0, avgRoce: 0 };
      acc[sec].count += 1;
      acc[sec].avgRoce += Number(s.roce || 0);
      return acc;
    }, {} as Record<string, { count: number; avgRoce: number }>)
  );

  const filteredStocks =
    sectorFilter === "ALL" ? allStocks : allStocks.filter((s) => (SECTOR_MAP[s.symbol] || "OTHER") === sectorFilter);

  const TABS: { key: ClientTabKey; label: string; short: string }[] = [
    { key: "SCANNER", label: "F1 Scanner", short: "F1" },
    { key: "PMS", label: "F2 PMS", short: "F2" },
    { key: "WATCH", label: "F3 Watch", short: "F3" },
    { key: "INSTITUTIONAL", label: "F4 Institutional", short: "F4" },
    { key: "FACTSHEET", label: "F5 Factsheet", short: "F5" },
    { key: "PROFILE", label: "F6 Profile", short: "F6" },
  ];

  // ---------- Loading Gate ----------
  if (authChecking) {
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg,#1E1B4B,#5B21B6)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
        Verifying secure session...
      </div>
    );
  }

  // ---------- Login Screen ----------
  if (!authUser) {
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg,#1E1B4B 0%,#3B0764 48%,#6D28D9 100%)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
        <style dangerouslySetInnerHTML={{ __html: CLIENT_CSS }} />
        <div style={{ width: "100%", maxWidth: 410, background: "#fff", borderRadius: 20, padding: 28, boxShadow: "0 24px 60px rgba(15,23,42,0.35)", display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ textAlign: "center" }}>
            <img src="/icon-512.png" alt="Cha-AI Technologies" style={{ width: 52, height: 52, borderRadius: 12, marginBottom: 8 }} />
            <div style={{ fontSize: 20, fontWeight: 800, color: "#1E1B4B" }}>Cha-AI <span style={{ color: "#6D28D9" }}>Technologies</span></div>
            <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>Client Portal (View-Only)</div>
          </div>

          {isMobileBioDevice && typeof window !== "undefined" && localStorage.getItem("CHA_AI_SESSION_TOKEN") && (
            <button type="button" onClick={handleClientBiometricUnlock} disabled={biometricPending} className="cha-btn cha-btn-soft" style={{ width: "100%" }}>
              {biometricPending ? "Scanning Fingerprint..." : "Unlock with Fingerprint"}
            </button>
          )}

          {loginError && (
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#B91C1C", padding: "8px 10px", borderRadius: 8, fontSize: 12 }}>
              {loginError}
            </div>
          )}

          <form onSubmit={handlePasswordLogin} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#475569", display: "block", marginBottom: 4 }}>Registered Email</label>
              <input required type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} className="cha-field" placeholder="client@example.com" />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#475569", display: "block", marginBottom: 4 }}>Password</label>
              <input required type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} className="cha-field" placeholder="••••••••" />
            </div>
            <button type="submit" disabled={loginSubmitting} className="cha-btn cha-btn-primary" style={{ padding: "12px", background: "linear-gradient(135deg,#4C1D95 0%,#7C3AED 100%)", color: "#FFFFFF", border: "none", borderRadius: 10, fontWeight: 700, cursor: "pointer" }}>
              {loginSubmitting ? "Verifying..." : "Sign In"}
            </button>
          </form>

          <button
            type="button"
            onClick={() => { setShowDemoModal(true); setDemoStep("REQUEST"); setDemoMsg(""); }}
            className="cha-btn cha-btn-ghost"
            style={{ width: "100%" }}
          >
            Book a Demo
          </button>
        </div>

        {showDemoModal && (
          <div onClick={() => setShowDemoModal(false)} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(15,23,42,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 400, background: "#fff", borderRadius: 16, padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ color: "#1E1B4B", fontSize: 16 }}>Book a Demo</strong>
                <button onClick={() => setShowDemoModal(false)} className="cha-btn cha-btn-danger" style={{ padding: "4px 8px" }}>✕</button>
              </div>
              {demoMsg && <div style={{ fontSize: 12, background: "#F5F3FF", border: "1px solid #DDD6FE", color: "#4C1D95", padding: 8, borderRadius: 8 }}>{demoMsg}</div>}
              {demoStep === "REQUEST" ? (
                <form onSubmit={submitDemoRequest} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <input required placeholder="Full Name" value={demoName} onChange={(e) => setDemoName(e.target.value)} className="cha-field" />
                  <input required type="email" placeholder="Work Email" value={demoEmail} onChange={(e) => setDemoEmail(e.target.value)} className="cha-field" />
                  <input placeholder="Phone Number" value={demoPhone} onChange={(e) => setDemoPhone(e.target.value)} className="cha-field" />
                  <input placeholder="Firm / Organization Name" value={demoFirm} onChange={(e) => setDemoFirm(e.target.value)} className="cha-field" />
                  <button type="submit" className="cha-btn cha-btn-primary">Send Demo Request</button>
                  <button type="button" onClick={() => setDemoStep("OTP")} className="cha-btn cha-btn-ghost">Already Approved? Enter OTP</button>
                </form>
              ) : (
                <form onSubmit={submitDemoOtpLogin} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <input required type="email" placeholder="Registered Demo Email" value={demoEmail} onChange={(e) => setDemoEmail(e.target.value)} className="cha-field" />
                  <input required placeholder="6-Digit Demo OTP (Valid 5 min)" value={demoOtp} onChange={(e) => setDemoOtp(e.target.value)} className="cha-field" />
                  <button type="submit" className="cha-btn cha-btn-primary">Enter Demo Workspace</button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="cha-app">
      <style dangerouslySetInnerHTML={{ __html: CLIENT_CSS }} />
      {authUser.is_demo && <DemoWatermark email={authUser.email} />}

      <header className="cha-header">
        <div className="cha-container cha-header-inner">
          <div className="cha-brand">
            <img src="/icon-512.png" alt="Cha-AI Technologies" style={{ width: 38, height: 38, borderRadius: 10 }} />
            <div>
              <div className="cha-title">Cha-AI Technologies</div>
              <div className="cha-subtitle">Client Portal • View-Only</div>
            </div>
          </div>

          <nav className="cha-nav-desktop">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => setActiveTab(t.key)} className={`cha-tab ${activeTab === t.key ? "active" : ""}`}>
                {t.label}
              </button>
            ))}
          </nav>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button onClick={() => { fetchPmsSummary(); runScreener(); }} className="cha-tab">↻ Refresh</button>
            <button onClick={handleLogout} className="cha-btn cha-btn-danger" style={{ padding: "6px 12px", borderRadius: 999 }}>Logout</button>
          </div>
        </div>
      </header>

      <main className="cha-main">
        {/* ==================== F1 — SCANNER ==================== */}
        {activeTab === "SCANNER" && (
          <>
            <div className="cha-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <div className="cha-kpi-label">F1 • Watchlist Scanner &amp; Sector Heatmap</div>
                <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>View-only live metrics for your tracked stocks</div>
              </div>
              <button onClick={() => runScreener()} disabled={loadingScan} className="cha-btn cha-btn-primary">
                {loadingScan ? "Refreshing..." : "↻ Refresh Scanner"}
              </button>
            </div>

            <div className="cha-panel">
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                <span className="cha-kpi-label">Sector Heatmap</span>
                {sectorFilter !== "ALL" && (
                  <button onClick={() => setSectorFilter("ALL")} className="cha-btn cha-btn-ghost" style={{ padding: "3px 8px", fontSize: 11 }}>Reset Filter</button>
                )}
              </div>
              <div className="cha-sector-grid">
                {sectorStats.map(([sec, st]) => (
                  <button
                    key={sec}
                    onClick={() => setSectorFilter(sectorFilter === sec ? "ALL" : sec)}
                    className="cha-btn"
                    style={{
                      textAlign: "left",
                      background: sectorFilter === sec ? "#EDE9FE" : "#F8FAFC",
                      borderColor: sectorFilter === sec ? "#7C3AED" : "#E2E8F0",
                      color: "#0F172A",
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 12 }}>{sec} ({st.count})</div>
                    <div style={{ fontSize: 10.5, color: "#64748B", marginTop: 2 }}>Avg ROCE: {(st.avgRoce / Math.max(1, st.count)).toFixed(1)}%</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="cha-panel cha-table-scroll" style={{ padding: 0 }}>
              <table className="cha-table">
                <thead>
                  <tr><th>Ticker</th><th>Sector</th><th>CMP (₹)</th><th>MCap (Cr)</th><th>ROCE %</th><th>P/E</th><th>D/E</th></tr>
                </thead>
                <tbody>
                  {filteredStocks.map((s) => (
                    <tr key={s.symbol}>
                      <td style={{ fontWeight: 700, color: "#5B21B6" }}>{s.symbol}</td>
                      <td>{SECTOR_MAP[s.symbol] || "NSE"}</td>
                      <td style={{ fontWeight: 700 }}>₹{Number(s.current_price || 0).toLocaleString("en-IN")}</td>
                      <td>{Math.round(Number(s.market_cap_cr || 0)).toLocaleString("en-IN")}</td>
                      <td style={{ fontWeight: 700, color: Number(s.roce) >= 20 ? "#059669" : undefined }}>{s.roce}%</td>
                      <td>{s.pe}</td>
                      <td>{s.debt_to_equity}</td>
                    </tr>
                  ))}
                  {filteredStocks.length === 0 && (
                    <tr><td colSpan={7} style={{ textAlign: "center", color: "#64748B", padding: 20 }}>No stocks loaded yet. Add tickers in F3 Watch.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ==================== F2 — PMS (STRICTLY VIEW-ONLY) ==================== */}
        {activeTab === "PMS" && (
          <>
            <section className="cha-kpi-grid">
              <div className="cha-panel">
                <div className="cha-kpi-label">Current Value / Invested</div>
                <div className="cha-kpi-val">₹{Number(pms.summary.current_value || 0).toLocaleString("en-IN")}</div>
                <div className="cha-kpi-sub">Invested: ₹{Number(pms.summary.invested_value || 0).toLocaleString("en-IN")}</div>
              </div>
              <div className="cha-panel">
                <div className="cha-kpi-label">Unrealized P&amp;L</div>
                <div className="cha-kpi-val" style={{ color: totalUnrealized >= 0 ? "#059669" : "#E11D48" }}>
                  {totalUnrealized >= 0 ? "+" : ""}₹{totalUnrealized.toLocaleString("en-IN")}
                </div>
                <div className="cha-kpi-sub">{pms.summary.unrealized_pnl_pct || 0}% on open lots</div>
              </div>
              <div className="cha-panel">
                <div className="cha-kpi-label">Realized P&amp;L</div>
                <div className="cha-kpi-val" style={{ color: totalRealized >= 0 ? "#059669" : "#E11D48" }}>
                  {totalRealized >= 0 ? "+" : ""}₹{totalRealized.toLocaleString("en-IN")}
                </div>
                <div className="cha-kpi-sub">Booked from partial/full exits</div>
              </div>
              <div className="cha-panel">
                <div className="cha-kpi-label">Total P&amp;L</div>
                <div className="cha-kpi-val" style={{ color: netTotalPnl >= 0 ? "#059669" : "#E11D48" }}>
                  {netTotalPnl >= 0 ? "+" : ""}₹{netTotalPnl.toLocaleString("en-IN")}
                </div>
                <div className="cha-kpi-sub">Unrealized + Realized</div>
              </div>
            </section>

            <div className="cha-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <div className="cha-kpi-label">F2 • Allocated Stocks &amp; Transaction History (View-Only)</div>
                <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>{pms.holdings.length} active positions</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={fetchPmsSummary} disabled={loadingPms} className="cha-btn cha-btn-soft">{loadingPms ? "Syncing..." : "↻ Refresh"}</button>
                <button onClick={downloadPdf} className="cha-btn cha-btn-primary">Download PMS PDF Statement</button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
              {pms.holdings.map((h) => {
                const unreal = Number(h.pnl || 0);
                const real = Number(h.realized_pnl || 0);
                const tot = unreal + real;
                return (
                  <div key={h.id} className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <strong style={{ fontSize: 15, color: "#5B21B6" }}>{h.symbol}</strong>
                        <span style={{ fontSize: 11.5, color: "#64748B", marginLeft: 8 }}>Qty {h.quantity} @ ₹{h.avg_buy_price}</span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700 }}>CMP: ₹{h.cmp}</span>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, fontSize: 11.5, background: "#F8FAFC", padding: 10, borderRadius: 10 }}>
                      <div>Current Val: <strong>₹{Number(h.current_value || 0).toLocaleString("en-IN")}</strong></div>
                      <div>Unrealized: <strong style={{ color: unreal >= 0 ? "#059669" : "#E11D48" }}>{unreal >= 0 ? "+" : ""}₹{unreal.toLocaleString("en-IN")}</strong></div>
                      <div>Realized: <strong style={{ color: real >= 0 ? "#059669" : "#E11D48" }}>{real >= 0 ? "+" : ""}₹{real.toLocaleString("en-IN")}</strong></div>
                      <div>Total P&amp;L: <strong style={{ color: tot >= 0 ? "#059669" : "#E11D48" }}>{tot >= 0 ? "+" : ""}₹{tot.toLocaleString("en-IN")}</strong></div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedStockTx(expandedStockTx === h.id ? null : h.id)}
                      className="cha-btn cha-btn-soft"
                      style={{ fontSize: 11, padding: "6px 10px", alignSelf: "flex-start" }}
                    >
                      {expandedStockTx === h.id ? "Hide Transaction History" : `Transaction History (${(h.transactions || []).length})`}
                    </button>

                    {expandedStockTx === h.id && (
                      <div className="cha-table-scroll" style={{ border: "1px solid #E2E8F0", borderRadius: 8 }}>
                        <table className="cha-table" style={{ fontSize: 11 }}>
                          <thead>
                            <tr><th>Date</th><th>Action</th><th>Qty</th><th>Price</th></tr>
                          </thead>
                          <tbody>
                            {(h.transactions || []).map((tx: any, i: number) => (
                              <tr key={tx.id || i}>
                                <td>{tx.trade_date || String(tx.executed_at || "").slice(0, 10)}</td>
                                <td>{tx.trade_type || tx.action}</td>
                                <td>{tx.qty_sold}</td>
                                <td>₹{tx.sell_price || tx.avg_buy_price}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* ==================== F3 — WATCHLIST ==================== */}
        {activeTab === "WATCH" && (
          <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="cha-kpi-label">F3 • Watchlist ({watchlist.length})</div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sym = newWatchTicker.replace(".NS", "").trim().toUpperCase();
                if (sym && !watchlist.includes(sym)) saveWatchlist([sym, ...watchlist]);
                setNewWatchTicker("");
              }}
              style={{ display: "flex", gap: 8 }}
            >
              <input value={newWatchTicker} onChange={(e) => setNewWatchTicker(e.target.value)} placeholder="Add NSE symbol (e.g. TCS, TITAN)..." className="cha-field" />
              <button type="submit" className="cha-btn cha-btn-primary">+ Add</button>
            </form>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
              {watchlist.map((sym) => {
                const live = allStocks.find((s) => s.symbol === sym);
                return (
                  <div key={sym} style={{ border: "1px solid #DDD6FE", background: "#F8FAFC", borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: 15, color: "#5B21B6" }}>{sym}</strong>
                      <button onClick={() => saveWatchlist(watchlist.filter((w) => w !== sym))} className="cha-btn cha-btn-danger" style={{ padding: "3px 8px", fontSize: 11 }}>✕</button>
                    </div>
                    <div style={{ fontSize: 12.5 }}>
                      CMP: <strong>{live ? `₹${Number(live.current_price).toLocaleString("en-IN")}` : "—"}</strong> •{" "}
                      ROCE: <strong style={{ color: live && live.roce >= 20 ? "#059669" : undefined }}>{live ? `${live.roce}%` : "—"}</strong>
                    </div>
                    <button onClick={() => fetchStockDetails(sym)} disabled={detailsLoading} className="cha-btn cha-btn-soft" style={{ width: "100%" }}>
                      Fetch Stock Details
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== F4 — INSTITUTIONAL (NO 5Y) ==================== */}
        {activeTab === "INSTITUTIONAL" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="cha-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div>
                <div className="cha-kpi-label">F4 • Institutional Flows &amp; Sector Rotation (Up to 3Y)</div>
                <div style={{ fontSize: 12, color: "#64748B" }}>Date: {instData?.fii_dii?.flow_date || "Latest"}</div>
              </div>
              <button onClick={loadInstitutionalData} disabled={instLoading} className="cha-btn cha-btn-primary">{instLoading ? "Syncing..." : "↻ Refresh"}</button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <div className="cha-panel">
                <div className="cha-kpi-label">India VIX</div>
                <div className="cha-kpi-val" style={{ color: "#5B21B6" }}>{instData?.india_vix?.value ?? "--"}</div>
                <div className="cha-kpi-sub">{instData?.india_vix?.regime ?? "NORMAL"}</div>
              </div>
              <div className="cha-panel">
                <div className="cha-kpi-label">FII Net Cash</div>
                <div className="cha-kpi-val" style={{ color: (instData?.fii_dii?.fii_net_cr ?? 0) >= 0 ? "#059669" : "#E11D48" }}>
                  ₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr
                </div>
              </div>
              <div className="cha-panel">
                <div className="cha-kpi-label">DII Net Cash</div>
                <div className="cha-kpi-val" style={{ color: (instData?.fii_dii?.dii_net_cr ?? 0) >= 0 ? "#059669" : "#E11D48" }}>
                  ₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr
                </div>
              </div>
            </div>

            <div className="cha-panel cha-table-scroll">
              <div className="cha-kpi-label" style={{ marginBottom: 10 }}>NSE Sector Rotation Matrix (% Returns)</div>
              <table className="cha-table">
                <thead>
                  <tr><th>Sector</th>{INST_TIMEFRAMES_3Y.map((tf) => <th key={tf}>{tf}</th>)}</tr>
                </thead>
                <tbody>
                  {(instData?.sector_matrix || []).map((row: any) => (
                    <tr key={row.sector}>
                      <td style={{ fontWeight: 700, color: "#5B21B6" }}>{row.sector}</td>
                      {INST_TIMEFRAMES_3Y.map((tf) => {
                        const v = Number(row[tf] ?? 0);
                        return <td key={tf} style={{ fontWeight: 700, color: v >= 0 ? "#059669" : "#E11D48" }}>{v >= 0 ? `+${v}%` : `${v}%`}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== F5 — FACTSHEET (UP TO 3Y ONLY) ==================== */}
        {activeTab === "FACTSHEET" && (
          <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <span className="cha-kpi-label">F5 • Portfolio vs Nifty 50 &amp; Sensex (Up to 3Y)</span>
              <button onClick={fetchRelativePerf} disabled={relLoading} className="cha-btn cha-btn-primary">
                {relLoading ? "Calculating..." : "Compare vs Nifty 50 & Sensex"}
              </button>
            </div>
            <div className="cha-table-scroll">
              <table className="cha-table">
                <thead>
                  <tr><th>Ticker</th>{TIMEFRAMES_3Y.map((tf) => <th key={tf}>{tf}</th>)}</tr>
                </thead>
                <tbody>
                  {["NIFTY_50", "SENSEX"].map((bKey) => (
                    <tr key={bKey} style={{ background: "#F5F3FF" }}>
                      <td style={{ fontWeight: 800, color: "#4C1D95" }}>{bKey.replace("_", " ")}</td>
                      {TIMEFRAMES_3Y.map((tf) => {
                        const v = relPerf?.benchmarks?.[bKey]?.[tf];
                        return <td key={tf} style={{ fontWeight: 700 }}>{v === null || v === undefined ? "—" : `${v >= 0 ? "+" : ""}${v}%`}</td>;
                      })}
                    </tr>
                  ))}
                  {(relPerf?.stocks || []).map((row: any) => (
                    <tr key={row.symbol}>
                      <td style={{ fontWeight: 700, color: "#5B21B6" }}>{row.symbol}</td>
                      {TIMEFRAMES_3Y.map((tf) => {
                        const sv = row.returns?.[tf];
                        const nv = relPerf?.benchmarks?.NIFTY_50?.[tf];
                        if (sv === null || sv === undefined) return <td key={tf}>—</td>;
                        const beats = nv !== null && nv !== undefined ? sv >= nv : sv >= 0;
                        return <td key={tf} style={{ fontWeight: 700, color: beats ? "#059669" : "#E11D48" }}>{sv >= 0 ? "+" : ""}{sv}%</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== F6 — PROFILE ==================== */}
        {activeTab === "PROFILE" && (
          <div className="cha-panel" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
            <div>
              <div className="cha-kpi-label" style={{ marginBottom: 10 }}>F6 • Client Details</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                <div><strong>Name:</strong> {authUser.full_name}</div>
                <div><strong>Email:</strong> {authUser.email}</div>
                <div><strong>Phone:</strong> {authUser.phone_number || "Not added"}</div>
                <div><strong>Registered By:</strong> {authUser.registered_by || "Firm Desk"}</div>
              </div>
            </div>
            <div>
              <div className="cha-kpi-label" style={{ marginBottom: 10 }}>Assigned Advisory Firm &amp; Contact</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                <div><strong>Firm Name:</strong> {authUser.firm_name || "Cha-AI Partner Desk"}</div>
                <div><strong>Relationship Manager:</strong> {authUser.rm_name || "Assigned RM"}</div>
                <div><strong>Firm Phone:</strong> {authUser.firm_phone || "Contact Firm"}</div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== STOCK DETAILS MODAL (F3) ==================== */}
        {stockDetailsModal && (
          <div onClick={() => setStockDetailsModal(null)} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(15,23,42,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14 }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 520, background: "#fff", borderRadius: 16, padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 18, color: "#5B21B6" }}>{stockDetailsModal.symbol}</strong>
                <button onClick={() => setStockDetailsModal(null)} className="cha-btn cha-btn-danger" style={{ padding: "4px 8px" }}>✕</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8, fontSize: 12.5, background: "#F8FAFC", padding: 12, borderRadius: 10 }}>
                <div>CMP: <strong>₹{stockDetailsModal.current_price}</strong></div>
                <div>ROCE: <strong>{stockDetailsModal.roce}%</strong></div>
                <div>P/E: <strong>{stockDetailsModal.pe}</strong></div>
                <div>PEG: <strong>{stockDetailsModal.peg}</strong></div>
                <div>Market Cap: <strong>₹{Math.round(stockDetailsModal.market_cap_cr).toLocaleString("en-IN")} Cr</strong></div>
                <div>D/E: <strong>{stockDetailsModal.debt_to_equity}</strong></div>
              </div>
              {stockDetailsModal.about && (
                <div style={{ fontSize: 12.5, color: "#334155", lineHeight: 1.5 }}>{stockDetailsModal.about}</div>
              )}
            </div>
          </div>
        )}
      </main>

      <GlobalFooter theme="light" />

      <nav className="cha-dock">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setActiveTab(t.key)} className={`cha-dock-btn ${activeTab === t.key ? "active" : ""}`}>
            <span>{t.short}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
