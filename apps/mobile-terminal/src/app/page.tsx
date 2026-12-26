"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { generateStatementPdf } from "@/lib/generateStatementPdf";
import { BiometricAuth } from "@aparajita/capacitor-biometric-auth";
import GlobalFooter from "@/components/GlobalFooter";

const ENGINE_URL = "https://cha-ai-technologies.onrender.com";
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
const DEFAULT_OWNER_ID = "00000000-0000-0000-0000-000000000001";

interface StockRow {
  symbol: string;
  market_cap_cr: number;
  roce: number;
  roce_3y_avg: number;
  debt_to_equity: number;
  promoter_pledge_pct: number;
  promoter_holding_pct: number;
  yoy_sales_growth: number;
  yoy_profit_growth: number;
  opm: number;
  cfo_last_year: number;
  pat_last_year: number;
  other_income: number;
  pbt: number;
  pe: number;
  peg: number;
  current_price: number;
  high_52w: number;
  dma_200: number;
}

interface HoldingRow {
  id: string;
  symbol: string;
  quantity: number;
  avg_buy_price: number;
  stop_loss: number;
  target_price: number;
  thesis_note?: string;
  cmp: number;
  prev_close?: number;
  invested_value: number;
  current_value: number;
  pnl: number;
  pnl_pct: number;
  day_pnl?: number;
  day_pnl_pct?: number;
  weight_pct: number;
  sl_dist_pct: number | null;
  risk_flag: string | null;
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
    day_pnl?: number;
    day_pnl_pct?: number;
    open_positions: number;
  };
  holdings: HoldingRow[];
}

interface CioApprovedSetup {
  id?: string;
  symbol: string;
  company_name: string;
  verdict: string;
  conviction_score: number;
  cmp: number;
  buy_zone: string;
  hard_stop_loss: string;
  target_1y: string;
  expected_upside_pct: number;
  risk_reward: string;
  forensic_badge: string;
  catalyst_thesis: string;
  invalidation_trigger: string;
  created_at?: string;
}

interface Stage1Candidate {
  symbol: string;
  company_name: string;
  is_watchlist: boolean;
  catalyst_type: string;
  headline: string;
  source: string;
  cmp: number;
  dma_200: number;
  forensic_status: string;
  forensic_notes: string;
  estimated_1y_upside_pct: number;
}

interface NewsItem {
  id: string;
  symbol: string;
  source?: string;
  headline: string;
  summary: string;
  sentiment: string;
  materiality: string;
  thesis_impact: string;
  impact_score?: number;
  affected_sector?: string;
  affected_stocks?: string[];
  affects_portfolio?: boolean;
  ts: string;
}

const DEFAULT_WATCHLIST: string[] = [];

const SECTOR_MAP: Record<string, string> = {
  HSCL: "CHEMICALS", FINEORG: "CHEMICALS", DEEPAKNTR: "CHEMICALS",
  ALKYLAMINE: "CHEMICALS", CLEAN: "CHEMICALS", PIIND: "AGROCHEM",
  FORCEMOT: "AUTO", LUPIN: "PHARMA", ASTERDM: "HEALTHCARE",
  BLSIN: "SERVICES", KEI: "ELECTRICALS", POLYCAB: "ELECTRICALS",
  SUPREMEIND: "PIPES", ASTRAL: "PIPES", CAMS: "CAP_MKTS",
  CDSL: "CAP_MKTS", KPITTECH: "IT_ER&D", TATATECH: "IT_ER&D",
  AFFLE: "ADTECH", KAYNES: "EMS_TECH", SOLARINDS: "DEFENCE",
};

function parseInrNumber(raw: string | number | undefined): number {
  if (typeof raw === "number") return raw;
  if (!raw) return 0;
  const matches = String(raw).replace(/,/g, "").match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return 0;
  if (matches.length >= 2) {
    return (parseFloat(matches[0]) + parseFloat(matches[1])) / 2;
  }
  return parseFloat(matches[0]);
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const TERMINAL_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    background: #F5F3FF;
    color: #0F172A;
    -webkit-text-size-adjust: 100% !important;
    text-size-adjust: 100% !important;
    font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
    font-size: 13.5px;
    overflow-x: hidden;
    max-width: 100vw;
  }

  /* PAYNEXT-STYLE LIGHT SAAS THEME (DEFAULT) */
  .cha-app {
    min-height: 100vh;
    background: linear-gradient(180deg, #F5F3FF 0%, #FFFFFF 36%, #F8FAFC 100%);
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
  .cha-container { max-width: 1440px; margin: 0 auto; }
  .cha-header-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
  .cha-brand { display: flex; align-items: center; gap: 10px; }
  .cha-title { font-size: 15px; font-weight: 800; letter-spacing: -0.01em; color: #FFFFFF; }
  .cha-subtitle { font-size: 10.5px; color: #DDD6FE; font-weight: 500; }
  .cha-dot { width: 8px; height: 8px; border-radius: 50%; background: #34D399; box-shadow: 0 0 8px #34D399; display: inline-block; }

  .cha-nav-desktop { display: none; flex-wrap: wrap; gap: 6px; }
  .cha-tab {
    padding: 6px 12px; font-size: 11px; font-weight: 700; letter-spacing: 0.02em;
    border-radius: 999px; border: 1px solid rgba(255,255,255,0.22);
    background: rgba(255,255,255,0.08); color: #EDE9FE; cursor: pointer; transition: 0.18s;
  }
  .cha-tab:hover { background: rgba(255,255,255,0.18); color: #FFFFFF; }
  .cha-tab.active {
    background: #FFFFFF; border-color: #FFFFFF; color: #4C1D95;
    box-shadow: 0 4px 14px rgba(15, 23, 42, 0.18);
  }

  .cha-telemetry { display: flex; align-items: center; gap: 10px; font-size: 11.5px; color: #EDE9FE; font-weight: 600; }
  .cha-clock {
    padding: 4px 10px; border-radius: 999px;
    background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.25); color: #FFFFFF; font-size: 11px;
  }

  .cha-main { max-width: 1440px; margin: 0 auto; padding: 18px 18px 24px; display: flex; flex-direction: column; gap: 16px; }

  .cha-kpi-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
  .cha-panel {
    background: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 16px;
    padding: 16px;
    box-shadow: 0 8px 26px rgba(30, 27, 75, 0.05);
  }
  .cha-kpi-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.05em; color: #6D28D9; text-transform: uppercase; }
  .cha-kpi-val { font-size: 19px; font-weight: 800; margin-top: 5px; color: #0F172A; }
  .cha-kpi-sub { font-size: 11px; color: #64748B; margin-top: 4px; font-weight: 500; }

  .cha-cmd-bar { display: flex; flex-direction: column; gap: 10px; }
  .cha-input-wrap {
    flex: 1; display: flex; align-items: center;
    background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 8px 12px;
  }
  .cha-input { width: 100%; background: transparent; border: none; outline: none; color: #0F172A; font-family: inherit; font-size: 13px; }
  .cha-field {
    background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px;
    padding: 8px 12px; color: #0F172A; font-family: inherit; font-size: 12.5px; width: 100%;
  }

  .cha-btn {
    padding: 8px 14px; border-radius: 10px; font-family: inherit; font-size: 11.5px; font-weight: 700;
    letter-spacing: 0.02em; cursor: pointer; border: 1px solid transparent; transition: 0.16s;
  }
  .cha-btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .cha-btn-green {
    background: linear-gradient(135deg, #4C1D95 0%, #7C3AED 100%);
    color: #FFFFFF; box-shadow: 0 4px 12px rgba(91, 33, 182, 0.25);
  }
  .cha-btn-green:hover { opacity: 0.94; }
  .cha-btn-amber { background: #F5F3FF; border-color: #C4B5FD; color: #5B21B6; }
  .cha-btn-ghost { background: #FFFFFF; border-color: #CBD5E1; color: #334155; }
  .cha-btn-ghost.active { background: #EDE9FE; border-color: #7C3AED; color: #4C1D95; }
  .cha-btn-alloc { background: #F5F3FF; border-color: #A78BFA; color: #5B21B6; padding: 5px 9px; font-size: 10.5px; }
  .cha-btn-audit { background: #EEF2FF; border-color: #A5B4FC; color: #3730A3; padding: 5px 9px; font-size: 10.5px; }
  .cha-btn-exit { background: #FFF1F2; border-color: #FECDD3; color: #BE123C; padding: 5px 9px; font-size: 10.5px; }

  .cha-visual-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
  .cha-quadrant-svg { width: 100%; height: 210px; display: block; background: #F8FAFC; border-radius: 12px; border: 1px solid #E2E8F0; }
  .cha-sector-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .cha-sector-btn {
    padding: 10px; border-radius: 10px; border: 1px solid #E2E8F0; background: #F8FAFC;
    text-align: left; cursor: pointer; font-family: inherit;
  }
  .cha-sector-btn.has-pass { background: #ECFDF5; border-color: #6EE7B7; }
  .cha-sector-btn.selected { background: #EDE9FE; border-color: #7C3AED; }

  .cha-mobile-cards { display: grid; grid-template-columns: 1fr; gap: 12px; }
  .cha-holdings-grid {
    display: grid !important; grid-template-columns: minmax(0, 1fr) !important;
    gap: 14px !important; width: 100% !important; max-width: 100% !important; overflow: hidden !important;
  }
  .cha-holdings-grid > * { min-width: 0 !important; max-width: 100% !important; overflow: hidden !important; }

  .cha-desktop-table-wrap { display: none; overflow-x: auto; }
  .cha-table { width: 100%; border-collapse: collapse; font-size: 12px; }
  .cha-table th {
    background: #F5F3FF; border-bottom: 1px solid #DDD6FE; padding: 11px 10px;
    font-size: 10.5px; color: #4C1D95; font-weight: 700; text-align: right; text-transform: uppercase;
  }
  .cha-table th:first-child, .cha-table th:nth-child(2) { text-align: left; }
  .cha-table td { padding: 10px; border-bottom: 1px solid #F1F5F9; text-align: right; color: #1E293B; }
  .cha-table td:first-child, .cha-table td:nth-child(2) { text-align: left; }
  .cha-table tr:hover { background: #F8FAFC; }

  .cha-badge-pass { background: #ECFDF5; color: #047857; border: 1px solid #6EE7B7; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; }
  .cha-badge-scan { background: #F1F5F9; color: #475569; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; }

  .cha-pms-top { display: grid; grid-template-columns: 1fr; gap: 14px; }
  .cha-form-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .cha-audit-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }

  .cha-console {
    background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 16px;
    display: flex; flex-direction: column; gap: 10px; box-shadow: 0 8px 26px rgba(30, 27, 75, 0.05);
  }
  .cha-stdout {
    background: #0F172A; border-radius: 10px; padding: 10px 12px; height: 112px;
    overflow-y: auto; font-size: 11px; color: #CBD5E1; font-family: 'JetBrains Mono', monospace;
    display: flex; flex-direction: column; gap: 4px;
  }

  .cha-dock {
    position: fixed; bottom: 0; left: 0; right: 0; z-index: 40;
    background: #1E1B4B; border-top: 1px solid rgba(255,255,255,0.18);
    display: flex; overflow-x: auto; padding: 8px 4px; gap: 2px;
  }
  .cha-dock-btn {
    flex: 1 0 58px; background: transparent; border: none; color: #C4B5FD;
    font-family: inherit; font-size: 9.5px; font-weight: 700;
    display: flex; flex-direction: column; align-items: center; gap: 2px; cursor: pointer;
  }
  .cha-dock-btn.active { color: #FFFFFF; }

  .cha-toggle { width: 42px; height: 22px; border-radius: 11px; border: 1px solid #CBD5E1; background: #E2E8F0; position: relative; cursor: pointer; transition: 0.2s; }
  .cha-toggle.on { background: #6D28D9; border-color: #5B21B6; }
  .cha-toggle-knob { width: 16px; height: 16px; border-radius: 50%; background: #FFFFFF; position: absolute; top: 2px; left: 2px; transition: 0.2s; box-shadow: 0 1px 3px rgba(0,0,0,0.2); }
  .cha-toggle.on .cha-toggle-knob { left: 22px; }

  /* Re-style inline dark boxes cleanly in Light Paynext SaaS Mode */
  .cha-app:not(.theme-dark) div[style*="#07090C"],
  .cha-app:not(.theme-dark) div[style*="#0C1016"],
  .cha-app:not(.theme-dark) div[style*="#070B14"],
  .cha-app:not(.theme-dark) pre[style*="#07090C"] {
    background: #F8FAFC !important;
    border-color: #E2E8F0 !important;
    color: #0F172A !important;
  }
  .cha-app:not(.theme-dark) svg text { fill: #1E293B !important; font-weight: 700; }

  /* DARK PRO TERMINAL MODE (OPTIONAL TOGGLE) */
  .cha-app.theme-dark {
    background: #06090F;
    color: #E2E8F0;
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  }
  .cha-app.theme-dark .cha-header {
    background: rgba(9, 13, 18, 0.96);
    border-bottom-color: #1E293B;
  }
  .cha-app.theme-dark .cha-panel,
  .cha-app.theme-dark .cha-console {
    background: #0C1016;
    border-color: #1E293B;
    box-shadow: none;
  }
  .cha-app.theme-dark .cha-kpi-label { color: #94A3B8; }
  .cha-app.theme-dark .cha-kpi-val { color: #F1F5F9; }
  .cha-app.theme-dark .cha-input-wrap,
  .cha-app.theme-dark .cha-field {
    background: #07090C; border-color: #1E293B; color: #E2E8F0;
  }
  .cha-app.theme-dark .cha-input { color: #E2E8F0; }
  .cha-app.theme-dark .cha-table th { background: #0F151E; border-bottom-color: #1E293B; color: #94A3B8; }
  .cha-app.theme-dark .cha-table td { border-bottom-color: #141C27; color: #E2E8F0; }
  .cha-app.theme-dark .cha-table tr:hover { background: #111823; }
  .cha-app.theme-dark .cha-quadrant-svg { background: #07090C; border-color: #1E293B; }
  .cha-app.theme-dark .cha-sector-btn { background: #07090C; border-color: #1E293B; color: #E2E8F0; }
  .cha-app.theme-dark .cha-btn-ghost { background: #090D12; border-color: #1E293B; color: #94A3B8; }

  @media (min-width: 768px) {
    .cha-app { padding-bottom: 24px; }
    .cha-nav-desktop { display: flex; }
    .cha-dock { display: none; }
    .cha-cmd-bar { flex-direction: row; }
    .cha-sector-grid { grid-template-columns: repeat(3, 1fr); }
    .cha-mobile-cards { grid-template-columns: repeat(2, 1fr); }
    .cha-holdings-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    .cha-form-grid { grid-template-columns: repeat(3, 1fr); }
  }
  @media (min-width: 1024px) {
    .cha-kpi-grid { grid-template-columns: repeat(4, 1fr); }
    .cha-visual-grid { grid-template-columns: 1.15fr 0.85fr; }
    .cha-mobile-cards { display: none; }
    .cha-desktop-table-wrap { display: block; }
    .cha-pms-top { grid-template-columns: 1fr 2fr; }
    .cha-form-grid { grid-template-columns: repeat(6, 1fr); }
    .cha-audit-grid { grid-template-columns: 1fr 2fr; }
    .cha-holdings-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
  }
  /* =========================================================
     MOBILE KPI ALIGNMENT FIX (BOTH LIGHT & DARK THEMES)
     ========================================================= */
  .cha-kpi-grid > .cha-panel {
    min-width: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .cha-kpi-val {
    word-break: break-word;
    overflow-wrap: anywhere;
    line-height: 1.25;
  }

  @media (max-width: 767px) {
    .cha-kpi-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      gap: 10px !important;
    }
    .cha-kpi-grid > .cha-panel {
      padding: 12px 11px !important;
    }
    .cha-kpi-label {
      font-size: 9.5px !important;
      line-height: 1.3;
    }
    .cha-kpi-val {
      font-size: 14px !important;
      margin-top: 6px !important;
    }
    .cha-kpi-sub {
      font-size: 10px !important;
      line-height: 1.35;
    }
  }

  /* =========================================================
     STICKY FIRST COLUMN LOCK (SECTOR & TICKER TABLES)
     ========================================================= */
  .cha-table-scroll {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    width: 100%;
    position: relative;
  }

  .cha-table-sticky th:first-child,
  .cha-table-sticky td:first-child {
    position: sticky;
    left: 0;
    z-index: 2;
    min-width: 112px;
    max-width: 135px;
    white-space: nowrap;
    box-shadow: 2px 0 6px -2px rgba(15, 23, 42, 0.14);
  }

  /* Header cell needs higher z-index */
  .cha-table-sticky thead th:first-child {
    z-index: 3;
    background: #F5F3FF !important;
  }

  /* Solid background in Light SaaS Mode so scrolling text doesn't bleed through */
  .cha-app:not(.theme-dark) .cha-table-sticky tbody td:first-child {
    background: #FFFFFF !important;
  }

  /* Solid background in Dark Pro Mode */
  .cha-app.theme-dark .cha-table-sticky thead th:first-child {
    background: #0F151E !important;
  }
  .cha-app.theme-dark .cha-table-sticky tbody td:first-child {
    background: #0C1016 !important;
    box-shadow: 2px 0 8px -2px rgba(0, 0, 0, 0.65);
  }
`;

type TabKey = "SCREENER" | "PMS" | "AUDIT" | "VAULT" | "WATCHLIST" | "NEWS" | "ALERTS" | "INSTITUTIONAL" | "RESEARCH" | "BENCHMARK";

export default function ChaAiTechnologiesWorkstation() {
  const [authUser, setAuthUser] = useState<{ email: string; full_name: string; role: string; owner_id: string } | null>(null);
  const activeOwnerId = authUser?.owner_id || DEFAULT_OWNER_ID;
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [loginEmail, setLoginEmail] = useState<string>("");
  const [loginPass, setLoginPass] = useState<string>("");
  const [loginError, setLoginError] = useState<string>("");
  const [loginSubmitting, setLoginSubmitting] = useState<boolean>(false);
  const [isMobileBiometricDevice, setIsMobileBiometricDevice] = useState<boolean>(false);
  const [biometricPending, setBiometricPending] = useState<boolean>(false);

  const [liveCoreRules, setLiveCoreRules] = useState<any[]>([]);
  const [ruleProposals, setRuleProposals] = useState<any[]>([]);
  const [ruleFeedbackInput, setRuleFeedbackInput] = useState("");
  const [ruleProposing, setRuleProposing] = useState(false);

  const fetchLiveRulesAndProposals = async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/rules/live`);
      if (res.ok) {
        const data = await res.json();
        setLiveCoreRules(data.active_rules || []);
        setRuleProposals(data.pending_proposals || []);
      }
    } catch {}
  };

  const handleProposeRuleFromFeedback = async () => {
    if (!ruleFeedbackInput.trim()) return;
    setRuleProposing(true);
    try {
      const res = await fetch(`${ENGINE_URL}/rules/propose`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "FORENSIC",
          title: "Manager Feedback Calibration",
          feedback_context: ruleFeedbackInput.trim(),
        }),
      });
      if (res.ok) {
        setRuleFeedbackInput("");
        await fetchLiveRulesAndProposals();
      }
    } finally {
      setRuleProposing(false);
    }
  };

  const handleResolveRuleProposal = async (proposalId: string, decision: "APPROVED" | "REJECTED") => {
    try {
      const res = await fetch(`${ENGINE_URL}/rules/proposals/${proposalId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (res.ok) await fetchLiveRulesAndProposals();
    } catch {}
  };

  const triggerHardwareBiometric = useCallback(async (emailLabel: string): Promise<boolean> => {
    try {
      if (typeof window === "undefined") return false;
      const cap = (window as any).Capacitor;
      if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
        const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
        await BiometricAuth.authenticate({
          reason: `Unlock Cha-AI Technologies (${emailLabel || "Portal"})`,
          cancelTitle: "Use Password",
          allowDeviceCredential: true,
          androidTitle: "Cha-AI Technologies Lock",
          androidSubtitle: "Verify fingerprint to access portal",
        });
        return true;
      }

      if (!window.PublicKeyCredential) return false;
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "Cha-AI Technologies" },
          user: {
            id: new TextEncoder().encode(emailLabel || "cha-ai-user"),
            name: emailLabel || "cha-ai-user",
            displayName: emailLabel || "Cha-AI User",
          },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
          },
          timeout: 60000,
        },
      });
      return Boolean(cred);
    } catch {
      return false;
    }
  }, []);

  const verifySavedMobileBiometric = useCallback(
    async (savedEmail: string, _devId?: string) => {
      setBiometricPending(true);
      setLoginError("");
      try {
        const bioOk = await triggerHardwareBiometric(savedEmail);
        if (!bioOk) {
          setBiometricPending(false);
          setAuthChecking(false);
          setLoginError("Fingerprint cancelled. Tap Fingerprint Unlock or enter password.");
          return;
        }
        const cachedProfRaw = localStorage.getItem("CHA_AI_SAVED_PROFILE");
        if (cachedProfRaw) {
          try {
            const cachedProf = JSON.parse(cachedProfRaw);
            if (cachedProf?.email) {
              setAuthUser(cachedProf);
              return;
            }
          } catch {}
        }
        setAuthUser({
          email: savedEmail,
          full_name: savedEmail.split("@")[0] || "Owner",
          role: "OWNER",
          owner_id: DEFAULT_OWNER_ID,
        });
      } catch {
        setLoginError("Biometric unlock failed. Please sign in with password.");
      } finally {
        setBiometricPending(false);
        setAuthChecking(false);
      }
    },
    [triggerHardwareBiometric]
  );

  useEffect(() => {
    const initDeviceAuth = async () => {
      if (typeof window === "undefined") return;
      const savedEmail = (localStorage.getItem("CHA_AI_SAVED_EMAIL") || "").trim().toLowerCase();
      const bioTrusted = localStorage.getItem("CHA_AI_BIO_TRUSTED") === "1";
      if (savedEmail) setLoginEmail(savedEmail);
      if (savedEmail && bioTrusted) {
        setIsMobileBiometricDevice(true);
        setAuthChecking(false);
        verifySavedMobileBiometric(savedEmail);
        return;
      }
      let mobileBioAvailable = false;
      try {
        const cap = (window as any).Capacitor;
        if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
          const check = await BiometricAuth.checkBiometry();
          mobileBioAvailable = Boolean(check.isAvailable || (check as any).deviceIsSecure);
        } else {
          const isMobileOrTablet =
            /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
          if (
            isMobileOrTablet &&
            window.PublicKeyCredential &&
            typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function"
          ) {
            mobileBioAvailable =
              await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
          }
        }
      } catch {
        mobileBioAvailable = false;
      }
      const showBio = mobileBioAvailable || bioTrusted;
      setIsMobileBiometricDevice(showBio);
      setAuthChecking(false);
      if (savedEmail && showBio) verifySavedMobileBiometric(savedEmail);
    };
    initDeviceAuth();
  }, [verifySavedMobileBiometric]);

  const handleProfileLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginSubmitting(true);
    setLoginError("");
    try {
      const devId = getOrCreateDeviceId();
      const res = await fetch(`${ENGINE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail.trim().toLowerCase(),
          password: loginPass,
          device_id: devId,
          device_label: navigator.userAgent.slice(0, 60),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        setLoginError(data.detail || "Invalid Email or Password.");
      } else {
        const role = String(data.profile?.role || "").toUpperCase();
        const isFirmDesk = ["DESK", "PARTNER", "MFD", "RIA", "RA", "PMS"].includes(role);

        localStorage.setItem("CHA_AI_SAVED_EMAIL", data.profile.email);
        localStorage.setItem("CHA_AI_SAVED_PROFILE", JSON.stringify(data.profile));
        if (isMobileBiometricDevice) localStorage.setItem("CHA_AI_BIO_TRUSTED", "1");

        if (isFirmDesk) {
          // Tier 2: Registered Firm / Partner Desk
          window.location.href = "/desk";
          return;
        }

        // Tier 3: Client Portal
        setAuthUser(data.profile);
      }
    } catch (err: any) {
      setLoginError(`Auth Server Error: ${err.message}`);
    } finally {
      setLoginSubmitting(false);
    }
  };
  const handleManualLock = () => {
    if (typeof window !== "undefined" && !isMobileBiometricDevice) {
      localStorage.removeItem("CHA_AI_SAVED_EMAIL");
    }
    setAuthUser(null);
    setLoginPass("");
  };

  const [activeTab, setActiveTab] = useState<TabKey>("SCREENER");
  const [focusedItemId, setFocusedItemId] = useState<string>("");
  const [inspectAlert, setInspectAlert] = useState<CioApprovedSetup | null>(null);
  const [inspectProfile, setInspectProfile] = useState<any>(null);
  const [inspectCleanSummary, setInspectCleanSummary] = useState<string>("");
  const [inspectLoading, setInspectLoading] = useState(false);

  const [selectedHorizon, setSelectedHorizon] = useState<string>("");
  const [stressTestResult, setStressTestResult] = useState<any>(null);
  const [stressTestLoading, setStressTestLoading] = useState<boolean>(false);
  const [researchData, setResearchData] = useState<{
    telemetry: {
      total_sandbox_trades: number;
      active_trades: number;
      closed_trades: number;
      ai_win_rate_pct: number;
      learned_rules_count: number;
    };
    trades: any[];
    learned_rules: any[];
  }>({
    telemetry: { total_sandbox_trades: 0, active_trades: 0, closed_trades: 0, ai_win_rate_pct: 0, learned_rules_count: 0 },
    trades: [],
    learned_rules: [],
  });
  const [loadingResearch, setLoadingResearch] = useState<boolean>(false);
  const [debriefTradeId, setDebriefTradeId] = useState<string | null>(null);
  const [debriefExitPrice, setDebriefExitPrice] = useState<string>("");
  const [debriefStatus, setDebriefStatus] = useState<string>("CLOSED");
  const [debriefNote, setDebriefNote] = useState<string>("");
  const [submittingDebrief, setSubmittingDebrief] = useState<boolean>(false);

  const fetchResearchTrades = useCallback(async () => {
    setLoadingResearch(true);
    try {
      const res = await fetch(`${ENGINE_URL}/research/trades`);
      if (res.ok) {
        const data = await res.json();
        setResearchData({
          telemetry: data.telemetry || { total_sandbox_trades: 0, active_trades: 0, closed_trades: 0, ai_win_rate_pct: 0, learned_rules_count: 0 },
          trades: Array.isArray(data.trades) ? data.trades : [],
          learned_rules: Array.isArray(data.learned_rules) ? data.learned_rules : [],
        });
      }
    } catch {}
    setLoadingResearch(false);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const rawTab = (params.get("tab") || "F1").toUpperCase();
    const isSaBypass = params.get("sa_bypass") === "1";

    const TAB_MAP: Record<string, TabKey> = {
      F1: "SCREENER", F2: "PMS", F3: "AUDIT", F4: "VAULT", F5: "WATCHLIST",
      F6: "NEWS", F7: "ALERTS", F8: "INSTITUTIONAL", F9: "RESEARCH", F10: "BENCHMARK",
      SCREENER: "SCREENER", PMS: "PMS", AUDIT: "AUDIT", VAULT: "VAULT",
      WATCHLIST: "WATCHLIST", NEWS: "NEWS", ALERTS: "ALERTS",
      INSTITUTIONAL: "INSTITUTIONAL", RESEARCH: "RESEARCH", BENCHMARK: "BENCHMARK",
    };

    const mappedTab = TAB_MAP[rawTab] || "SCREENER";
    if (isSaBypass) {
      const saToken =
        localStorage.getItem("CHA_SA_PERSONAL_BYPASS") ||
        sessionStorage.getItem("CHA_SUPER_ADMIN_TOKEN");
      if (saToken) {
        setAuthUser({
          email: "owner@cha-ai.internal",
          full_name: "Anshu Garg (Owner)",
          role: "OWNER",
          owner_id: DEFAULT_OWNER_ID,
        });
        setActiveTab(mappedTab);
        window.history.replaceState({}, "", "/");
        return;
      }
    }
    if (params.get("tab") && TAB_MAP[rawTab]) setActiveTab(mappedTab);
  }, []);

  const runHorizonStressTest = async (symbol: string, recHorizon: string, chosenHorizon: string, catalyst: string = "") => {
    setStressTestLoading(true);
    setStressTestResult(null);
    try {
      const res = await fetch(`${ENGINE_URL}/research/horizon-stress-test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol, recommended_horizon: recHorizon, chosen_horizon: chosenHorizon, catalyst }),
      });
      if (res.ok) setStressTestResult(await res.json());
    } catch {}
    setStressTestLoading(false);
  };

  const lockSetupToF9Research = async (payload: any) => {
    try {
      const res = await fetch(`${ENGINE_URL}/research/lock-trade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      pushLog(`F9_LOCK :: ${payload.symbol} LOCKED FOR ${payload.selected_horizon} FORWARD-TEST`);
      setInspectAlert(null);
      setActiveTab("RESEARCH");
      await fetchResearchTrades();
    } catch (e: any) {
      setAlertMsg(`F9 Lock Error: ${e.message}`);
    }
  };

  const submitDebriefLesson = async (tradeId: string, symbol: string) => {
    if (!debriefNote.trim()) {
      alert("Enter your post-trade debrief feedback so the AI can learn from this trade.");
      return;
    }
    setSubmittingDebrief(true);
    try {
      const res = await fetch(`${ENGINE_URL}/research/debrief/${tradeId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exit_price: Number(debriefExitPrice) || null,
          status: debriefStatus,
          debrief_note: debriefNote.trim(),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      pushLog(`AI_SELF_LEARNED :: [${symbol}] ${data.extracted_rule}`);
      setDebriefTradeId(null);
      setDebriefNote("");
      await fetchResearchTrades();
    } catch (e: any) {
      setAlertMsg(`Debrief Error: ${e.message}`);
    } finally {
      setSubmittingDebrief(false);
    }
  };

  const openAlertDossier = useCallback(async (setup: CioApprovedSetup) => {
    setInspectAlert(setup);
    setInspectProfile(null);
    setInspectCleanSummary("");
    const recH = String((setup as any).recommended_horizon || "1Y").toUpperCase();
    setSelectedHorizon(recH);
    setStressTestResult(null);
    const sym = String(setup.symbol || "").replace(".NS", "").trim().toUpperCase();
    if (!sym || sym === "FII-DII" || sym === "FII-VIX") return;
    setInspectLoading(true);
    const rawText = String(setup.catalyst_thesis || "")
      .replace(/•\s*\[\d{1,2}:\d{2}\s*(?:AM|PM)\]\s*/gi, "")
      .replace(/\[MARKET-WIDE NEWS\]\s*/gi, "")
      .split("| Raw:")[0]
      .split("| Audit:")[0]
      .trim();
    try {
      const [profRes, sumRes] = await Promise.allSettled([
        fetch(`${ENGINE_URL}/stock/single/${sym}`),
        fetch(`${ENGINE_URL}/news/triage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            headline: `Summarize why ${sym} (${setup.company_name}) is a BUY in 45-55 words`,
            summary: `Convert this raw news/catalyst into a clean 50-word investor summary explaining the business impact and +${setup.expected_upside_pct}% 1Y upside: ${rawText}`,
          }),
        }),
      ]);
      if (profRes.status === "fulfilled" && profRes.value.ok) {
        const prof = await profRes.value.json();
        setInspectProfile(prof);
      }
      if (sumRes.status === "fulfilled" && sumRes.value.ok) {
        const sData = await sumRes.value.json();
        const distilled = String(sData.thesis_impact || sData.summary || "").trim();
        if (distilled && distilled.length > 20) setInspectCleanSummary(distilled);
      }
    } catch {}
    setInspectLoading(false);
  }, []);

  const [customTickers, setCustomTickers] = useState("");
  const [instData, setInstData] = useState<any>(null);
  const [instLoading, setInstLoading] = useState(false);
  const [sectorToggles, setSectorToggles] = useState<Record<string, boolean>>({
    "1D": true, "1W": true, "1M": true, "3M": false, "6M": false, "1Y": true, "3Y": false,
  });

  const loadInstitutionalData = useCallback(async () => {
    setInstLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/institutional/overview`);
      if (res.ok) setInstData(await res.json());
    } catch {}
    setInstLoading(false);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("cha_sector_toggles");
      if (saved) setSectorToggles(JSON.parse(saved));
    } catch {}
  }, []);

  useEffect(() => {
    if (activeTab === "INSTITUTIONAL" && !instData) loadInstitutionalData();
  }, [activeTab, instData, loadInstitutionalData]);

  // Default to Paynext Light SaaS Mode
  const [terminalTheme, setTerminalTheme] = useState<"dark" | "light">("light");
  const isDark = terminalTheme === "dark";
  const [scanFilter, setScanFilter] = useState<"ALL" | "PASSED">("ALL");
  const [sectorFilter, setSectorFilter] = useState<string>("ALL");

  const [passedStocks, setPassedStocks] = useState<StockRow[]>([]);
  const [allStocks, setAllStocks] = useState<StockRow[]>([]);
  const [loadingScan, setLoadingScan] = useState(false);

  const [watchlist, setWatchlist] = useState<string[]>(() => {
    if (typeof window === "undefined") return DEFAULT_WATCHLIST;
    try {
      const saved = localStorage.getItem("CHA_AI_WATCHLIST");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return DEFAULT_WATCHLIST;
  });
  const [newWatchTicker, setNewWatchTicker] = useState("");

  const [newsSymbol, setNewsSymbol] = useState("CDSL");
  const [newsHeadline, setNewsHeadline] = useState("");
  const [newsSummary, setNewsSummary] = useState("");
  const [triagingNews, setTriagingNews] = useState(false);
  const [autoPulseLoading, setAutoPulseLoading] = useState(false);
  const [autoPulseEnabled, setAutoPulseEnabled] = useState(true);
  const [lastPulseTs, setLastPulseTs] = useState<string>("");
  const [syncBadge, setSyncBadge] = useState<string>("SYNCED");
  const [marketPulseSummary, setMarketPulseSummary] = useState<string>("");
  const [cioRegimeNote, setCioRegimeNote] = useState<string>("");
  const [feedTelemetry, setFeedTelemetry] = useState<{
    total_raw_items: number;
    deduplicated_items: number;
    sources: Record<string, number>;
  } | null>(null);
  const [stage1Candidates, setStage1Candidates] = useState<Stage1Candidate[]>([]);
  const [rejectedTickers, setRejectedTickers] = useState<{ symbol: string; reason: string }[]>([]);
  const [newsFeed, setNewsFeed] = useState<NewsItem[]>([]);

  const [persistedAlerts, setPersistedAlerts] = useState<CioApprovedSetup[]>([]);
  const [alertHoursFilter, setAlertHoursFilter] = useState<number | null>(null);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [pushStatus, setPushStatus] = useState<"IDLE" | "SUBSCRIBING" | "ACTIVE" | "UNSUPPORTED">("IDLE");

  const pendingDossierSymbolRef = useRef<string>("");

  const routeToAlertDossier = useCallback(
    (rawSym: string, autoOpen: boolean = true) => {
      const sym = String(rawSym || "").replace(".NS", "").trim().toUpperCase();
      setActiveTab("ALERTS");
      if (!sym || sym === "FII-DII" || sym === "FII-VIX") return;
      setFocusedItemId(sym);
      if (autoOpen) pendingDossierSymbolRef.current = sym;
      const match = persistedAlerts.find(
        (a) => String(a.symbol || "").replace(".NS", "").trim().toUpperCase() === sym
      );
      if (match && autoOpen) {
        pendingDossierSymbolRef.current = "";
        openAlertDossier(match);
      }
      setTimeout(() => {
        document.getElementById(`focus-${sym}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 400);
    },
    [persistedAlerts, openAlertDossier]
  );

  useEffect(() => {
    const targetSym = pendingDossierSymbolRef.current;
    if (!targetSym || persistedAlerts.length === 0) return;
    const match = persistedAlerts.find(
      (a) => String(a.symbol || "").replace(".NS", "").trim().toUpperCase() === targetSym
    );
    if (match) {
      pendingDossierSymbolRef.current = "";
      setActiveTab("ALERTS");
      setFocusedItemId(targetSym);
      openAlertDossier(match);
    }
  }, [persistedAlerts, openAlertDossier]);

  const [notifPrefs, setNotifPrefs] = useState({
    slHit: true,
    targetHit: true,
    overweightAlert: true,
    forensicRedFlag: true,
    grokNewsAlert: true,
  });

  const [selectedStock, setSelectedStock] = useState<StockRow | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<any>(null);

  const [pms, setPms] = useState<PmsData>({
    config: { total_corpus_inr: 1000000, max_stock_weight_pct: 10, risk_per_trade_pct: 1.5 },
    summary: {
      total_corpus: 1000000, invested_value: 0, current_value: 0, cash_available: 1000000,
      unrealized_pnl: 0, unrealized_pnl_pct: 0, day_pnl: 0, day_pnl_pct: 0, open_positions: 0,
    },
    holdings: [],
  });
  const [loadingPms, setLoadingPms] = useState(false);

  const [relPerf, setRelPerf] = useState<{
    benchmarks: Record<string, Record<string, number | null>>;
    stocks: any[];
  } | null>(null);
  const [relLoading, setRelLoading] = useState(false);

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

  const [ordSymbol, setOrdSymbol] = useState("");
  const [ordBuy, setOrdBuy] = useState("");
  const [ordQty, setOrdQty] = useState("");
  const [ordSl, setOrdSl] = useState("");
  const [ordTarget, setOrdTarget] = useState("");
  const [ordDate, setOrdDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [ordThesis, setOrdThesis] = useState("");
  const [expandedLedgerId, setExpandedLedgerId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [sellingId, setSellingId] = useState<string | null>(null);
  const [sellQty, setSellQty] = useState<string>("");
  const [sellPrice, setSellPrice] = useState<string>("");
  const [sellDate, setSellDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [sellNote, setSellNote] = useState<string>("");
  const [submittingSell, setSubmittingSell] = useState<boolean>(false);

  const startPartialSell = (h: any) => {
    setEditingId(null);
    setSellingId(h.id);
    setSellQty(String(Math.max(1, Math.floor(Number(h.quantity || 1) * 0.25))));
    setSellPrice(String(h.cmp || h.avg_buy_price || ""));
    setSellDate(new Date().toISOString().slice(0, 10));
    setSellNote("");
  };

  const executePartialSell = async (h: any) => {
    const qtyNum = Number(sellQty);
    const priceNum = Number(sellPrice);
    if (!qtyNum || qtyNum <= 0 || qtyNum > Number(h.quantity)) {
      alert(`Enter valid quantity between 1 and ${h.quantity}`);
      return;
    }
    if (!priceNum || priceNum <= 0) {
      alert("Enter valid sell price");
      return;
    }
    setSubmittingSell(true);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/partial-sell/${h.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sell_qty: qtyNum, sell_price: priceNum,
          trade_date: sellDate || new Date().toISOString().slice(0, 10),
          note: sellNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) alert(data.detail || "Partial sell failed");
      else {
        setSellingId(null);
        await fetchPmsSummary();
      }
    } catch (e: any) {
      alert(`Sell Error: ${e.message}`);
    } finally {
      setSubmittingSell(false);
    }
  };

  const [editQty, setEditQty] = useState("");
  const [editBuy, setEditBuy] = useState("");
  const [editSl, setEditSl] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editThesis, setEditThesis] = useState("");

  const [cfgCorpus, setCfgCorpus] = useState("1000000");
  const [cfgMaxWt, setCfgMaxWt] = useState("10");
  const [cfgRisk, setCfgRisk] = useState("1.5");

  const [bioUnlocked, setBioUnlocked] = useState(true);
  const [xaiKeyInput, setXaiKeyInput] = useState("");
  const [vaultStatus, setVaultStatus] = useState("LOCAL_FORENSIC_ENGINE (₹0 MODE)");

  const [cliInput, setCliInput] = useState("");
  const [sysLogs, setSysLogs] = useState<string[]>([
    "[BOOT] CHA-AI TECHNOLOGIES :: PAYNEXT FINTECH UI ONLINE",
    "[TLS ] UPLINK -> cha-ai-technologies.onrender.com [200 OK]",
    "[AI  ] [F6] GEMINI FORENSIC WIRE | [F7] GROK/GROQ CIO PERSISTENT QUEUE",
  ]);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);
  const [clock, setClock] = useState<string>("");

  const pushLog = useCallback((msg: string) => {
    const ts = new Date().toLocaleTimeString("en-IN", { hour12: false });
    setSysLogs((prev) => [...prev.slice(-22), `[${ts}] ${msg}`]);
  }, []);

  const fetchPersistedAlerts = useCallback(
    async (hours: number | null = alertHoursFilter) => {
      setLoadingAlerts(true);
      try {
        const url =
          hours !== null && hours > 0
            ? `${ENGINE_URL}/alerts?hours=${hours}`
            : `${ENGINE_URL}/alerts`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          setPersistedAlerts(Array.isArray(data.alerts) ? data.alerts : []);
        }
      } catch (e: any) {
        pushLog(`ERR :: ALERTS_FETCH -> ${e.message}`);
      } finally {
        setLoadingAlerts(false);
      }
    },
    [alertHoursFilter, pushLog]
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedTheme = localStorage.getItem("CHA_AI_THEME");
      if (savedTheme === "light" || savedTheme === "dark") setTerminalTheme(savedTheme);
      const savedKey = localStorage.getItem("CHA_AI_XAI_KEY");
      if (savedKey) {
        setXaiKeyInput(savedKey);
        setVaultStatus("BYOK_XAI_GROK_ARMED");
      }
      const savedWl = localStorage.getItem("CHA_AI_WATCHLIST");
      if (savedWl) {
        try {
          const parsed = JSON.parse(savedWl);
          if (Array.isArray(parsed)) {
            setWatchlist(parsed);
            const joined = parsed.join(", ");
            setCustomTickers(joined);
            runScreener(joined);
          }
        } catch {}
      }
      const savedNotifs = localStorage.getItem("CHA_AI_NOTIFS");
      if (savedNotifs) {
        try { setNotifPrefs((prev) => ({ ...prev, ...JSON.parse(savedNotifs) })); } catch {}
      }
      const savedFcm = localStorage.getItem("CHA_AI_ANDROID_FCM");
      if (savedFcm || ("Notification" in window && Notification.permission === "granted")) {
        setPushStatus("ACTIVE");
      }
    }
    const tick = () => setClock(new Date().toLocaleTimeString("en-IN", { hour12: false }) + " IST");
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistWatchlist = useCallback(
    (next: string[]) => {
      const clean = Array.from(
        new Set(next.map((s) => s.replace(".NS", "").trim().toUpperCase()).filter(Boolean))
      );
      setWatchlist(clean);
      setCustomTickers(clean.join(", "));
      if (typeof window !== "undefined") localStorage.setItem("CHA_AI_WATCHLIST", JSON.stringify(clean));
      fetch(`${ENGINE_URL}/watchlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner_id: activeOwnerId, symbols: clean }),
      }).catch(() => {});
    },
    [activeOwnerId]
  );

  

  const toggleNotif = (key: keyof typeof notifPrefs) => {
    const updated = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(updated);
    if (typeof window !== "undefined") localStorage.setItem("CHA_AI_NOTIFS", JSON.stringify(updated));
    pushLog(`ALERT_CFG :: ${key.toUpperCase()} = ${updated[key] ? "ENABLED" : "MUTED"}`);
  };

  const toggleTerminalTheme = () => {
    const next = terminalTheme === "dark" ? "light" : "dark";
    setTerminalTheme(next);
    if (typeof window !== "undefined") localStorage.setItem("CHA_AI_THEME", next);
  };

  const recordCioFeedback = async (setup: any, action: "ACCEPTED" | "REJECTED") => {
    if (!setup?.symbol) return;
    try {
      await fetch(`${ENGINE_URL}/alerts/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: String(setup.symbol).toUpperCase(),
          catalyst_summary: String(setup.catalyst_thesis || "").slice(0, 180),
          action,
        }),
      });
    } catch {}
  };

  const handleMarkAlertRead = async (id?: string, skipRejectLog = false) => {
    if (!id) return;
    const target = persistedAlerts.find((a) => a.id === id);
    if (target && !skipRejectLog) recordCioFeedback(target, "REJECTED");
    setPersistedAlerts((prev) => prev.filter((a) => a.id !== id));
    pushLog(`ALERT_READ :: DELETED ${id.slice(0, 8)} FROM SUPABASE`);
    try { await fetch(`${ENGINE_URL}/alerts/${id}`, { method: "DELETE" }); } catch {}
  };

  const handleAddAlertToWatchlist = async (setup: any) => {
    const sym = String(setup.symbol || "").replace(".NS", "").trim().toUpperCase();
    if (!sym) return;
    await recordCioFeedback(setup, "ACCEPTED");
    const updatedWatchlist = watchlist.includes(sym) ? watchlist : [sym, ...watchlist];
    persistWatchlist(updatedWatchlist);
    const joined = updatedWatchlist.join(", ");
    setCustomTickers(joined);
    runScreener(joined);
    pushLog(`WATCHLIST :: ADDED ${sym}`);
    if (setup.id) await handleMarkAlertRead(setup.id, true);
  };

  const enableNativePhonePush = async () => {
    if (typeof window === "undefined") return;

    const cap = (window as any).Capacitor;
    // 1. Native Android APK Path (Firebase FCM via Capacitor)
    if (cap?.isNativePlatform?.()) {
      setPushStatus("SUBSCRIBING");
      setAlertMsg(null);
      try {
        const { PushNotifications } = await import("@capacitor/push-notifications");

        // Ensure Android 13+ notification channel matches notification_service.py
        await PushNotifications.createChannel({
          id: "cha_ai_max_sound_v2",
          name: "Cha-AI High Priority Alerts",
          description: "Institutional CIO & Portfolio Alerts",
          importance: 5,
          sound: "default",
          vibration: true,
        });

        let permStatus = await PushNotifications.checkPermissions();
        if (permStatus.receive === "prompt") {
          permStatus = await PushNotifications.requestPermissions();
        }
        if (permStatus.receive !== "granted") {
          setPushStatus("IDLE");
          setAlertMsg("Notification permission denied. Enable it in Android App Settings.");
          return;
        }

        // Attach listeners once before registering
        await PushNotifications.removeAllListeners();
        await PushNotifications.addListener("registration", async (token) => {
          try {
            await fetch(`${ENGINE_URL}/push/fcm-register`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                token: token.value,
                owner_id: activeOwnerId,
                device_id: getOrCreateDeviceId(),
              }),
            });
            localStorage.setItem("CHA_AI_ANDROID_FCM", token.value);
            setPushStatus("ACTIVE");
            setAlertMsg(null);
            pushLog("FCM_OK :: ANDROID NATIVE PUSH ARMED");
          } catch (err: any) {
            setPushStatus("IDLE");
            setAlertMsg(`FCM Sync Error: ${err.message}`);
          }
        });

        await PushNotifications.addListener("registrationError", (err) => {
          setPushStatus("IDLE");
          setAlertMsg(`FCM Registration Error: ${JSON.stringify(err)}`);
        });

        await PushNotifications.register();
      } catch (e: any) {
        setPushStatus("IDLE");
        setAlertMsg(`Native Push Error: ${e?.message || "Check @capacitor/push-notifications"}`);
      }
      return;
    }

    // 2. Web Browser / PWA Fallback (Web Push)
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushStatus("UNSUPPORTED");
      setAlertMsg("Browser Push not supported here.");
      return;
    }
    setPushStatus("SUBSCRIBING");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushStatus("IDLE");
        setAlertMsg("Notification permission denied.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const keyRes = await fetch(`${ENGINE_URL}/push/vapid-public-key`);
      const keyData = await keyRes.json();
      const pubKey = (keyData.publicKey || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
      if (!pubKey) {
        setPushStatus("IDLE");
        setAlertMsg("VAPID_PUBLIC_KEY missing.");
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(pubKey),
      });
      await fetch(`${ENGINE_URL}/push/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      setPushStatus("ACTIVE");
      pushLog("PUSH_OK :: NATIVE BACKGROUND NOTIFICATIONS ARMED");
    } catch (e: any) {
      setPushStatus("IDLE");
      setAlertMsg(`Push Setup Error: ${e.message}`);
    }
  };
  const resolveAnyStock = async (rawSymbol: string): Promise<StockRow | null> => {
    const sym = rawSymbol.replace(".NS", "").trim().toUpperCase();
    const existing = allStocks.find((s) => s.symbol === sym);
    if (existing) return existing;
    try {
      const res = await fetch(`${ENGINE_URL}/stock/single/${sym}`);
      if (res.ok) {
        const row: StockRow = await res.json();
        setAllStocks((prev) => (prev.some((p) => p.symbol === row.symbol) ? prev : [row, ...prev]));
        return row;
      }
    } catch {}
    return null;
  };

  const fetchPmsSummary = useCallback(async () => {
    setLoadingPms(true);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/summary?owner_id=${activeOwnerId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: PmsData = await res.json();
      setPms(data);
      setCfgCorpus(String(data.config.total_corpus_inr));
      setCfgMaxWt(String(data.config.max_stock_weight_pct));
      setCfgRisk(String(data.config.risk_per_trade_pct));
    } catch (e: any) {
      setAlertMsg(`PMS SYNC ERR: ${e.message}`);
    } finally {
      setLoadingPms(false);
    }
  }, [activeOwnerId]);

  const runScreener = useCallback(
  async (overrideTickers?: string, forceFresh: boolean = false) => {
    setLoadingScan(true);
    setAlertMsg(null);
    const sourceStr = overrideTickers ?? customTickers;
    const symbols = sourceStr
      .split(",")
      .map((s) => s.replace(".NS", "").trim().toUpperCase())
      .filter(Boolean);
    const isCustom = symbols.length > 0;
    try {
      const res = await fetch(`${ENGINE_URL}/screen/master${forceFresh ? "?force=true" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isCustom ? { symbols } : {}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const scanned: StockRow[] = Array.isArray(data.universe_scanned) ? data.universe_scanned : [];
      const passed: StockRow[] = Array.isArray(data.passed) ? data.passed : [];

      setPassedStocks(passed);
      setAllStocks(scanned);
      if (scanned.length > 0) setSelectedStock((prev) => prev || passed[0] || scanned[0]);
    } catch (e: any) {
      setAlertMsg(`SCANNER ERR: ${e.message}`);
    } finally {
      setLoadingScan(false);
    }
  },
  [customTickers]
);
  const fetchSyncedWatchlist = useCallback(async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/watchlist?owner_id=${encodeURIComponent(activeOwnerId)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.symbols) && data.symbols.length > 0) {
        const joined = data.symbols.join(", ");
        setWatchlist(data.symbols);
        setCustomTickers(joined);
        if (typeof window !== "undefined") {
          localStorage.setItem("CHA_AI_WATCHLIST", JSON.stringify(data.symbols));
        }
        // Supabase ki fresh watchlist par seedha screener run karo
        runScreener(joined);
      }
    } catch {}
  }, [activeOwnerId, runScreener]);

  const runAutoNewsPulse = useCallback(
    async (forceScan: boolean = false) => {
      setAutoPulseLoading(true);
      try {
        const res = await fetch(`${ENGINE_URL}/news/auto-pulse?force=${forceScan ? "true" : "false"}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ watchlist }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (typeof data.sync_meta?.auto_poll_enabled === "boolean") setAutoPulseEnabled(data.sync_meta.auto_poll_enabled);
        const displayTime = new Date().toLocaleTimeString("en-IN", { hour12: false });
        setLastPulseTs(displayTime);
        setSyncBadge(data.sync_meta?.source === "SYNCED_CACHE" ? "CACHED" : "FRESH LIVE SCAN");
        if (data.feed_telemetry) setFeedTelemetry(data.feed_telemetry);
        if (data.market_pulse_summary) setMarketPulseSummary(data.market_pulse_summary);
        if (data.cio_regime_note) setCioRegimeNote(data.cio_regime_note);
        setStage1Candidates(Array.isArray(data.stage1_candidates) ? data.stage1_candidates : []);
        setRejectedTickers(Array.isArray(data.rejected_tickers) ? data.rejected_tickers : []);
        const rawList = Array.isArray(data.raw_headlines) ? data.raw_headlines : [];
        const heldSet = new Set(pms.holdings.map((h) => h.symbol));
        setNewsFeed(
          rawList.slice(0, 25).map((r: any, idx: number) => {
            const matchedSym =
              (Array.isArray(r.symbols) && r.symbols[0]) ||
              watchlist.find((w) => String(r.title || "").toUpperCase().includes(w)) ||
              "NSE/BSE";
            return {
              id: r.id || `raw-${idx}-${matchedSym}`,
              symbol: matchedSym,
              source: r.source || "EXCHANGE_FEED",
              headline: r.title || "",
              summary: r.summary || "",
              sentiment: heldSet.has(matchedSym) ? "Bullish" : "Neutral",
              materiality: r.source?.includes("BSE") || r.source?.includes("NSE") ? "Official Exchange Filing" : "Market Feed",
              thesis_impact: r.summary || "Ingested via Cha-AI Feed Harvester.",
              impact_score: heldSet.has(matchedSym) ? 8 : 5,
              affected_sector: SECTOR_MAP[matchedSym] || "NSE",
              affects_portfolio: heldSet.has(matchedSym),
              ts: displayTime,
            };
          })
        );
        await fetchPersistedAlerts();
      } catch (e: any) {
        pushLog(`ERR :: NEWS_PULSE -> ${e.message}`);
      } finally {
        setAutoPulseLoading(false);
      }
    },
    [watchlist, pms.holdings, fetchPersistedAlerts, pushLog]
  );

  useEffect(() => {
    Promise.allSettled([fetchPmsSummary(), fetchPersistedAlerts(), fetchSyncedWatchlist()]);
    const bgTimer = setTimeout(() => {
      fetchResearchTrades();
      fetchLiveRulesAndProposals();
    }, 600);
    return () => clearTimeout(bgTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const syncAllScreensNow = useCallback(async (manualClick: boolean = false) => {
    if (manualClick) {
      await Promise.allSettled([
        fetchPmsSummary(), fetchPersistedAlerts(), fetchResearchTrades(), fetchLiveRulesAndProposals(), runScreener(undefined, true),
      ]);
      pushLog("SYNC_OK :: ALL SCREENS SYNCHRONIZED");
    }
  }, [fetchPmsSummary, fetchPersistedAlerts, fetchResearchTrades, fetchLiveRulesAndProposals, runScreener, pushLog]);

  const runForensicAudit = async (stock: StockRow) => {
    setSelectedStock(stock);
    setActiveTab("AUDIT");
    setAuditLoading(true);
    setAuditResult(null);
    setSelectedHorizon("");
    setStressTestResult(null);
    try {
      const res = await fetch(`${ENGINE_URL}/research/deep`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: stock.symbol,
          financials: stock,
          extra_context: "Run full institutional cash-flow conversion, promoter governance, and margin-of-safety audit.",
          owner_id: activeOwnerId,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setAuditResult(data);
      setSelectedHorizon(String(data?.recommended_horizon || "").toUpperCase());
    } catch (e: any) {
      setAlertMsg(`AUDIT ERR: ${e.message}`);
    } finally {
      setAuditLoading(false);
    }
  };

  const openAllocateTicket = (stock: StockRow) => {
    const corpus = pms.summary.total_corpus || 1000000;
    const maxWt = pms.config.max_stock_weight_pct || 10;
    const suggestedQty = stock.current_price > 0 ? Math.max(1, Math.floor((corpus * maxWt) / 100 / stock.current_price)) : 1;
    setOrdSymbol(stock.symbol);
    setOrdBuy(stock.current_price.toFixed(2));
    setOrdQty(String(suggestedQty));
    setOrdSl((stock.dma_200 > 0 ? Math.min(stock.dma_200, stock.current_price * 0.92) : stock.current_price * 0.9).toFixed(2));
    setOrdTarget((stock.current_price * 1.35).toFixed(2));
    setOrdThesis(`ROCE ${stock.roce}% | PEG ${stock.peg}`);
    setActiveTab("PMS");
  };

  const openCioAllocateTicket = (setup: CioApprovedSetup) => {
    const corpus = pms.summary.total_corpus || 1000000;
    const maxWt = pms.config.max_stock_weight_pct || 10;
    const buyPrice = parseInrNumber(setup.buy_zone) || setup.cmp || 0;
    setOrdSymbol(setup.symbol);
    setOrdBuy(buyPrice > 0 ? buyPrice.toFixed(2) : "");
    setOrdQty(String(buyPrice > 0 ? Math.max(1, Math.floor((corpus * maxWt) / 100 / buyPrice)) : 1));
    setOrdSl(String(parseInrNumber(setup.hard_stop_loss) || ""));
    setOrdTarget(String(parseInrNumber(setup.target_1y) || ""));
    setOrdThesis(`[CIO ${setup.verdict} +${setup.expected_upside_pct}% 1Y] ${setup.catalyst_thesis}`);
    setActiveTab("PMS");
  };

  const submitPmsPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertMsg(null);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner_id: activeOwnerId,
          symbol: ordSymbol.trim().toUpperCase(),
          quantity: Number(ordQty),
          avg_buy_price: Number(ordBuy),
          stop_loss: Number(ordSl) || 0,
          target_price: Number(ordTarget) || 0,
          trade_date: ordDate || new Date().toISOString().slice(0, 10),
          thesis_note: ordThesis,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setOrdSymbol(""); setOrdBuy(""); setOrdQty(""); setOrdSl(""); setOrdTarget(""); setOrdThesis("");
      await fetchPmsSummary();
    } catch (e: any) {
      setAlertMsg(`ORDER REJECTED: ${e.message}`);
    }
  };

  const startEditHolding = (h: HoldingRow) => {
    setEditingId(h.id);
    setEditQty(String(h.quantity));
    setEditBuy(String(h.avg_buy_price));
    setEditSl(String(h.stop_loss || 0));
    setEditTarget(String(h.target_price || 0));
    setEditThesis(h.thesis_note || "");
  };

  const saveEditHolding = async (id: string, symbol: string) => {
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/update/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: Number(editQty), avg_buy_price: Number(editBuy),
          stop_loss: Number(editSl), target_price: Number(editTarget), thesis_note: editThesis,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setEditingId(null);
      pushLog(`PATCH_OK :: ${symbol}`);
      await fetchPmsSummary();
    } catch (e: any) {
      setAlertMsg(`UPDATE ERR: ${e.message}`);
    }
  };

  const closePosition = async (h: HoldingRow) => {
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/close/${h.id}?exit_price=${h.cmp}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchPmsSummary();
    } catch (e: any) {
      setAlertMsg(`EXIT ERR: ${e.message}`);
    }
  };

  const downloadPmsPdfStatement = () => {
    generateStatementPdf({
      user: { full_name: authUser?.full_name || "Portfolio Owner", email: authUser?.email || "Owner" },
      holdings: pms.holdings || [],
      tradeHistory: Array.isArray((pms as any).trade_history) ? (pms as any).trade_history : [],
      summary: pms.summary || {},
      logoUrl: typeof window !== "undefined" ? `${window.location.origin}/icon-512.png` : "/icon-512.png",
      assumedNiftyCagr: 12.0,
      onPopupBlocked: () => alert("Please allow popups to generate the PDF statement."),
    });
  };

  const saveCapitalRules = async () => {
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner_id: activeOwnerId,
          total_corpus_inr: Number(cfgCorpus),
          max_stock_weight_pct: Number(cfgMaxWt),
          risk_per_trade_pct: Number(cfgRisk),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchPmsSummary();
    } catch (e: any) {
      setAlertMsg(`CONFIG ERR: ${e.message}`);
    }
  };

  const runNewsTriageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsHeadline.trim()) return;
    setTriagingNews(true);
    try {
      const res = await fetch(`${ENGINE_URL}/news/triage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ headline: `[${newsSymbol.toUpperCase()}] ${newsHeadline}`, summary: newsSummary || newsHeadline }),
      });
      const data = res.ok ? await res.json() : { sentiment: "Neutral", materiality: "Market Noise", thesis_impact: "Logged." };
      setNewsFeed((prev) => [{
        id: String(Date.now()), symbol: newsSymbol.toUpperCase(), source: "MANUAL FILING",
        headline: newsHeadline, summary: newsSummary, sentiment: data.sentiment || "Neutral",
        materiality: data.materiality || "Market Noise", thesis_impact: data.thesis_impact || "Monitored.",
        impact_score: 6, affected_sector: SECTOR_MAP[newsSymbol.toUpperCase()] || "NSE",
        affects_portfolio: pms.holdings.some((h) => h.symbol === newsSymbol.toUpperCase()),
        ts: new Date().toLocaleTimeString("en-IN", { hour12: false }),
      }, ...prev]);
      setNewsHeadline(""); setNewsSummary("");
    } finally {
      setTriagingNews(false);
    }
  };

  const handleCliSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cliInput.trim();
    if (!raw) return;
    setCliInput("");
    pushLog(`cha-ai:~$ ${raw}`);
    const parts = raw.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = (parts[1] || "").replace(".NS", "").toUpperCase();
    if (cmd === "clear") setSysLogs([]);
    else if (cmd === "scan") { setActiveTab("SCREENER"); runScreener(); }
    else if (cmd === "pulse") { setActiveTab("NEWS"); runAutoNewsPulse(true); }
    else if (cmd === "pms") { setActiveTab("PMS"); fetchPmsSummary(); }
    else if (cmd === "alerts") { setActiveTab("ALERTS"); fetchPersistedAlerts(); }
    else if (cmd === "inst") { setActiveTab("INSTITUTIONAL"); loadInstitutionalData(); }
    else if (cmd === "audit" && arg) {
      const stock = await resolveAnyStock(arg);
      if (stock) await runForensicAudit(stock);
    } else pushLog("OPS: scan | pulse | audit <TICKER> | pms | alerts | inst | clear");
  };

  const passedSet = new Set(passedStocks.map((s) => s.symbol));
  const baseList = scanFilter === "PASSED" ? passedStocks : allStocks;
  const displayedStocks = sectorFilter === "ALL" ? baseList : baseList.filter((s) => (SECTOR_MAP[s.symbol] || "OTHER") === sectorFilter);
  const sectorStats = Object.entries(
    allStocks.reduce((acc, s) => {
      const sec = SECTOR_MAP[s.symbol] || "OTHER";
      if (!acc[sec]) acc[sec] = { count: 0, passed: 0, avgRoce: 0 };
      acc[sec].count += 1;
      if (passedSet.has(s.symbol)) acc[sec].passed += 1;
      acc[sec].avgRoce += s.roce;
      return acc;
    }, {} as Record<string, { count: number; passed: number; avgRoce: number }>)
  );

  const activeTriggeredAlerts = pms.holdings.filter((h) => {
    if (h.risk_flag === "SL_BREACHED" && notifPrefs.slHit) return true;
    if (h.risk_flag === "TARGET_HIT" && notifPrefs.targetHit) return true;
    if (h.risk_flag === "OVERWEIGHT" && notifPrefs.overweightAlert) return true;
    return false;
  });
  const highImpactNewsAlerts = notifPrefs.grokNewsAlert ? newsFeed.filter((n) => n.affects_portfolio || (n.impact_score || 0) >= 8) : [];
  const totalAlertBadge = activeTriggeredAlerts.length + (notifPrefs.grokNewsAlert ? persistedAlerts.length : 0) + highImpactNewsAlerts.length;

  const corpusVal = Math.max(1, pms.summary.total_corpus);
  const deployedPct = Math.min(100, Math.round((pms.summary.invested_value / corpusVal) * 100));
  const ringCircumference = 2 * Math.PI * 42;
  const ringOffset = ringCircumference - (deployedPct / 100) * ringCircumference;

  const radarStock = selectedStock || passedStocks[0] || allStocks[0];
  const radarScores = radarStock ? [
    Math.min(100, Math.round((radarStock.roce / 35) * 100)),
    Math.min(100, Math.round(((radarStock.pat_last_year > 0 ? radarStock.cfo_last_year / radarStock.pat_last_year : 0) / 1.2) * 100)),
    radarStock.promoter_pledge_pct === 0 && radarStock.promoter_holding_pct >= 40 ? 95 : 45,
    Math.min(100, Math.round(((radarStock.yoy_sales_growth + radarStock.yoy_profit_growth) / 50) * 100)),
    radarStock.pe > 0 && radarStock.pe <= 38 && radarStock.peg <= 1.5 ? 90 : 50,
  ] : [80, 80, 80, 80, 80];
  const radarPoints = radarScores.map((score, i) => {
    const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    const r = (Math.max(15, score) / 100) * 68;
    return `${95 + r * Math.cos(angle)},${95 + r * Math.sin(angle)}`;
  }).join(" ");

  const TABS: { key: TabKey; label: string; short: string }[] = [
    { key: "SCREENER", label: "Screener", short: "SCAN" },
    { key: "PMS", label: `Portfolio (${pms.summary.open_positions})`, short: `PMS(${pms.summary.open_positions})` },
    { key: "AUDIT", label: "Audit", short: "AUDIT" },
    { key: "VAULT", label: "Vault", short: "VAULT" },
    { key: "WATCHLIST", label: `Watchlist (${watchlist.length})`, short: "WATCH" },
    { key: "NEWS", label: `News (${stage1Candidates.length})`, short: `NEWS` },
    { key: "ALERTS", label: `Alerts (${totalAlertBadge})`, short: `ALRT(${totalAlertBadge})` },
    { key: "INSTITUTIONAL", label: "Institutional", short: "INST" },
    { key: "RESEARCH", label: `Research (${researchData.telemetry.active_trades})`, short: `F9` },
    { key: "BENCHMARK", label: "Benchmark", short: "ALPHA" },
  ];

  const hasSaBypass =
    typeof window !== "undefined" &&
    (new URLSearchParams(window.location.search).get("sa_bypass") === "1" ||
      Boolean(localStorage.getItem("CHA_SA_PERSONAL_BYPASS")));
  const savedMobileEmail =
    isMobileBiometricDevice && typeof window !== "undefined"
      ? (localStorage.getItem("CHA_AI_SAVED_EMAIL") || "").trim().toLowerCase()
      : "";

  if (authChecking && !hasSaBypass && !savedMobileEmail && !biometricPending) {
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #1E1B4B, #5B21B6)", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 13 }}>
        Verifying device &amp; Cha-AI Technologies session...
      </div>
    );
  }

  // PAYNEXT-STYLE LOGIN SCREEN
  if (!authUser && !hasSaBypass) {
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #6D28D9 100%)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
        <form onSubmit={handleProfileLogin} style={{ width: "100%", maxWidth: 400, background: "#FFFFFF", color: "#0F172A", borderRadius: 20, padding: 30, boxShadow: "0 24px 60px rgba(15,23,42,0.35)", display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 6 }}>
            <img src="/icon-512.png" alt="Cha-AI Technologies" style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover" }} />
            <div style={{ fontSize: 20, fontWeight: 800, color: "#1E1B4B" }}>Cha-AI <span style={{ color: "#6D28D9" }}>Technologies</span></div>
            <div style={{ fontSize: 11.5, color: "#64748B" }}>
              {savedMobileEmail ? "Fingerprint or Registered Password" : "Institutional research, as simple as a cup of tea."}
            </div>
          </div>

          {savedMobileEmail && (
            <button
              type="button"
              disabled={biometricPending}
              onClick={() => verifySavedMobileBiometric(savedMobileEmail, getOrCreateDeviceId())}
              style={{ background: "#F5F3FF", color: "#4C1D95", border: "1px solid #C4B5FD", borderRadius: 10, padding: "11px 14px", fontWeight: 700, fontSize: 12.5, cursor: "pointer" }}
            >
              {biometricPending ? "Scanning Fingerprint..." : `Unlock with Fingerprint (${savedMobileEmail})`}
            </button>
          )}

          {loginError && (
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#B91C1C", padding: "8px 10px", borderRadius: 8, fontSize: 12 }}>
              {loginError}
            </div>
          )}

          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#475569", display: "block", marginBottom: 4 }}>Registered Email</label>
            <input required type="email" placeholder="name@example.com" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} style={{ width: "100%", background: "#F8FAFC", border: "1px solid #CBD5E1", borderRadius: 10, padding: "10px 12px", fontSize: 13.5 }} />
          </div>

          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#475569", display: "block", marginBottom: 4 }}>Password</label>
            <input required type="password" placeholder="••••••••" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} style={{ width: "100%", background: "#F8FAFC", border: "1px solid #CBD5E1", borderRadius: 10, padding: "10px 12px", fontSize: 13.5 }} />
          </div>

          <button type="submit" disabled={loginSubmitting} style={{ background: "linear-gradient(135deg, #4C1D95, #7C3AED)", color: "#FFFFFF", border: "none", borderRadius: 10, padding: "12px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
            {loginSubmitting ? "Verifying Profile..." : "Sign In & Trust This Device"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className={`cha-app ${isDark ? "theme-dark" : ""}`}>
      <style dangerouslySetInnerHTML={{ __html: TERMINAL_CSS }} />

      {/* PAYNEXT-STYLE TOP HEADER */}
      <header className="cha-header">
        <div className="cha-container cha-header-inner">
          <div className="cha-brand">
            <img src="/icon-512.png" alt="Cha-AI Technologies" style={{ width: 38, height: 38, borderRadius: 10, objectFit: "cover", border: "1px solid rgba(255,255,255,0.35)" }} />
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="cha-title">Cha-AI Technologies</span>
                <span className="cha-dot" />
              </div>
              <div className="cha-subtitle">Institutional research, as simple as a cup of tea.</div>
            </div>
          </div>

          <nav className="cha-nav-desktop">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => {
                  setActiveTab(t.key);
                  if (t.key === "ALERTS") fetchPersistedAlerts();
                }}
                className={`cha-tab ${activeTab === t.key ? "active" : ""}`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="cha-telemetry">
            <button onClick={toggleTerminalTheme} style={{ padding: "5px 11px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.35)", background: "rgba(255,255,255,0.12)", color: "#FFFFFF", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
              {isDark ? "☀ Light SaaS" : "🌙 Dark Pro"}
            </button>
            <button onClick={handleManualLock} style={{ padding: "5px 11px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(225,29,72,0.85)", color: "#FFFFFF", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
              Lock
            </button>
            <button onClick={() => syncAllScreensNow(true)} style={{ padding: "5px 10px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.12)", color: "#FFFFFF", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
              ↻ Sync
            </button>
            <span className="cha-clock">{clock || "LIVE"}</span>
          </div>
        </div>
      </header>

      <main className="cha-main">
        {alertMsg && (
          <div style={{ display: "flex", justifyContent: "space-between", background: "#FEF2F2", border: "1px solid #FECACA", color: "#B91C1C", padding: "10px 14px", borderRadius: 12, fontSize: 12.5, fontWeight: 600 }}>
            <span>{alertMsg}</span>
            <button onClick={() => setAlertMsg(null)} style={{ background: "none", border: "none", color: "#B91C1C", fontWeight: 800, cursor: "pointer" }}>✕</button>
          </div>
        )}

        {/* KPI RIBBON */}
        <section className="cha-kpi-grid">
          <div className="cha-panel">
            <div className="cha-kpi-label">Total Corpus / AUM</div>
            <div className="cha-kpi-val">₹{pms.summary.total_corpus.toLocaleString("en-IN")}</div>
            <div className="cha-kpi-sub">Max Wt: {pms.config.max_stock_weight_pct}% • Risk: {pms.config.risk_per_trade_pct}%</div>
          </div>
          <div className="cha-panel">
            <div className="cha-kpi-label">Deployed / Dry Powder</div>
            <div className="cha-kpi-val" style={{ color: "#5B21B6" }}>₹{pms.summary.invested_value.toLocaleString("en-IN")}</div>
            <div className="cha-kpi-sub">Cash: ₹{pms.summary.cash_available.toLocaleString("en-IN")}</div>
          </div>
          <div className="cha-panel">
            <div className="cha-kpi-label">Live MTM / 1D P&amp;L</div>
            <div className="cha-kpi-val" style={{ color: pms.summary.unrealized_pnl >= 0 ? "#059669" : "#E11D48" }}>
              {pms.summary.unrealized_pnl >= 0 ? "+" : ""}₹{pms.summary.unrealized_pnl.toLocaleString("en-IN")} ({pms.summary.unrealized_pnl_pct}%)
            </div>
            <div className="cha-kpi-sub">
              Today: {(pms.summary.day_pnl ?? 0) >= 0 ? "+" : ""}₹{(pms.summary.day_pnl ?? 0).toLocaleString("en-IN")} • {pms.summary.open_positions} Pos
            </div>
          </div>
          <div className="cha-panel">
            <div className="cha-kpi-label">Screener / Alerts</div>
            <div className="cha-kpi-val" style={{ color: "#059669" }}>
              {passedStocks.length}/{allStocks.length} Pass • {persistedAlerts.length} Alerts
            </div>
            <div className="cha-kpi-sub">Watchlist: {watchlist.length} • Unread: {totalAlertBadge}</div>
          </div>
        </section>

        {/* ==================== SCREENER ==================== */}
        {activeTab === "SCREENER" && (
          <>
            <div className="cha-panel cha-cmd-bar">
              <div className="cha-input-wrap">
                <input className="cha-input" value={customTickers} onChange={(e) => setCustomTickers(e.target.value)} placeholder="Paste comma-separated NSE tickers (e.g. TCS, INFY, CDSL)..." />
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button onClick={() => runScreener()} disabled={loadingScan} className="cha-btn cha-btn-green">
                  {loadingScan ? "Scanning..." : "▶ Execute Scan"}
                </button>
                <button onClick={() => { const j = watchlist.join(", "); setCustomTickers(j); runScreener(j); }} className="cha-btn cha-btn-amber">
                  Load Watchlist ({watchlist.length})
                </button>
                <button onClick={() => setScanFilter(scanFilter === "ALL" ? "PASSED" : "ALL")} className={`cha-btn cha-btn-ghost ${scanFilter === "PASSED" ? "active" : ""}`}>
                  {scanFilter === "PASSED" ? "Passed Only" : "Full Universe"}
                </button>
              </div>
            </div>

            <div className="cha-visual-grid">
              <div className="cha-panel">
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                  <span className="cha-kpi-label">ROCE% vs Valuation (P/E) Quadrant</span>
                  <span style={{ fontSize: 11, color: "#64748B" }}>Click node to audit</span>
                </div>
                <svg viewBox="0 0 420 190" className="cha-quadrant-svg">
                  <rect x="35" y="12" width="195" height="95" fill="rgba(109,40,217,0.08)" />
                  <line x1="35" y1="107" x2="405" y2="107" stroke="#CBD5E1" strokeDasharray="3 3" />
                  <line x1="230" y1="12" x2="230" y2="170" stroke="#CBD5E1" strokeDasharray="3 3" />
                  {allStocks.map((s) => {
                    const cx = Math.min(395, Math.max(42, 35 + (Math.min(75, Math.max(5, s.pe)) / 75) * 360));
                    const cy = Math.min(162, Math.max(20, 168 - (Math.min(45, Math.max(0, s.roce)) / 45) * 148));
                    const isPass = passedSet.has(s.symbol);
                    return (
                      <g key={s.symbol} onClick={() => runForensicAudit(s)} style={{ cursor: "pointer" }}>
                        <circle cx={cx} cy={cy} r={isPass ? 5.5 : 4} fill={isPass ? "#059669" : "#6D28D9"} />
                        <text x={cx + 7} y={cy + 3} fontSize="8">{s.symbol}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="cha-panel">
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                  <span className="cha-kpi-label">Sector Heatmap</span>
                  {sectorFilter !== "ALL" && <button onClick={() => setSectorFilter("ALL")} className="cha-btn cha-btn-ghost" style={{ padding: "2px 8px", fontSize: 10 }}>Reset</button>}
                </div>
                <div className="cha-sector-grid">
                  {sectorStats.map(([sec, st]) => (
                    <button key={sec} onClick={() => setSectorFilter(sectorFilter === sec ? "ALL" : sec)} className={`cha-sector-btn ${sectorFilter === sec ? "selected" : st.passed > 0 ? "has-pass" : ""}`}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 11 }}>
                        <span>{sec}</span>
                        <span style={{ color: "#059669" }}>{st.passed}/{st.count}</span>
                      </div>
                      <div style={{ fontSize: 10, color: "#64748B", marginTop: 3 }}>Avg ROCE: {st.count > 0 ? (st.avgRoce / st.count).toFixed(1) : "0"}%</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* DESKTOP SCREENER TABLE */}
            <div className="cha-panel cha-desktop-table-wrap" style={{ padding: 0 }}>
              <table className="cha-table">
                <thead>
                  <tr><th>Ticker</th><th>Status</th><th>MCap (Cr)</th><th>CMP (₹)</th><th>200-DMA</th><th>ROCE%</th><th>D/E</th><th>Pledge</th><th>CFO/PAT</th><th>P/E</th><th>PEG</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {displayedStocks.map((s) => {
                    const isPass = passedSet.has(s.symbol);
                    const cfoPat = s.pat_last_year > 0 ? s.cfo_last_year / s.pat_last_year : 0;
                    return (
                      <tr key={s.symbol}>
                        <td style={{ fontWeight: 700, color: "#5B21B6" }}>{s.symbol}</td>
                        <td><span className={isPass ? "cha-badge-pass" : "cha-badge-scan"}>{isPass ? "PASS" : "SCAN"}</span></td>
                        <td>{Math.round(s.market_cap_cr).toLocaleString("en-IN")}</td>
                        <td style={{ fontWeight: 700 }}>₹{s.current_price.toFixed(2)}</td>
                        <td>₹{s.dma_200.toFixed(0)}</td>
                        <td style={{ fontWeight: 700 }}>{s.roce}%</td>
                        <td>{s.debt_to_equity}</td>
                        <td>{s.promoter_pledge_pct}%</td>
                        <td style={{ fontWeight: 700 }}>{cfoPat.toFixed(2)}x</td>
                        <td>{s.pe}</td>
                        <td>{s.peg}</td>
                        <td>
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 5 }}>
                            <button onClick={() => openAllocateTicket(s)} className="cha-btn cha-btn-alloc">+Alloc</button>
                            <button onClick={() => runForensicAudit(s)} className="cha-btn cha-btn-audit">Audit</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ==================== PMS PORTFOLIO ==================== */}
        {activeTab === "PMS" && (
          <>
            <div className="cha-pms-top">
              <div className="cha-panel" style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <svg width="104" height="104" viewBox="0 0 104 104" style={{ flexShrink: 0 }}>
                  <circle cx="52" cy="52" r="42" fill="none" stroke="#E2E8F0" strokeWidth="10" />
                  <circle cx="52" cy="52" r="42" fill="none" stroke="#6D28D9" strokeWidth="10" strokeDasharray={ringCircumference} strokeDashoffset={ringOffset} strokeLinecap="round" transform="rotate(-90 52 52)" />
                  <text x="52" y="50" textAnchor="middle" fontSize="14" fontWeight="bold">{deployedPct}%</text>
                  <text x="52" y="64" textAnchor="middle" fontSize="8">DEPLOYED</text>
                </svg>
                <div style={{ fontSize: 12.5, display: "flex", flexDirection: "column", gap: 4 }}>
                  <div className="cha-kpi-label">Capital Allocation</div>
                  <div>Invested: <strong>₹{pms.summary.invested_value.toLocaleString("en-IN")}</strong></div>
                  <div>Dry Cash: <strong style={{ color: "#059669" }}>₹{pms.summary.cash_available.toLocaleString("en-IN")}</strong></div>
                  <div>
                    Today&apos;s P&amp;L:{" "}
                    <strong style={{ color: (pms.summary.day_pnl ?? 0) >= 0 ? "#059669" : "#E11D48" }}>
                      {(pms.summary.day_pnl ?? 0) >= 0 ? "+" : ""}₹{(pms.summary.day_pnl ?? 0).toLocaleString("en-IN")} ({pms.summary.day_pnl_pct ?? 0}%)
                    </strong>
                  </div>
                  <button onClick={fetchPmsSummary} disabled={loadingPms} className="cha-btn cha-btn-amber" style={{ marginTop: 6, alignSelf: "flex-start" }}>
                    {loadingPms ? "Syncing..." : "↻ Refresh Live MTM"}
                  </button>
                </div>
              </div>

              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="cha-kpi-label">Risk &amp; Corpus Guardrails</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
                  <input type="number" value={cfgCorpus} onChange={(e) => setCfgCorpus(e.target.value)} className="cha-field" placeholder="Total Corpus (₹)" />
                  <input type="number" step="0.5" value={cfgMaxWt} onChange={(e) => setCfgMaxWt(e.target.value)} className="cha-field" placeholder="Max Stock Wt (%)" />
                  <input type="number" step="0.1" value={cfgRisk} onChange={(e) => setCfgRisk(e.target.value)} className="cha-field" placeholder="Risk / Trade (%)" />
                  <button onClick={saveCapitalRules} className="cha-btn cha-btn-green">Commit Rules</button>
                </div>
              </div>
            </div>

            <form onSubmit={submitPmsPosition} className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="cha-kpi-label">+ Execute / Pyramid Equity Lot</div>
              <div className="cha-form-grid">
                <input required placeholder="SYMBOL (e.g. TCS)" value={ordSymbol} onChange={(e) => setOrdSymbol(e.target.value)} className="cha-field" />
                <input required type="number" placeholder="QTY" value={ordQty} onChange={(e) => setOrdQty(e.target.value)} className="cha-field" />
                <input required type="number" step="0.01" placeholder="BUY PRICE (₹)" value={ordBuy} onChange={(e) => setOrdBuy(e.target.value)} className="cha-field" />
                <input type="date" value={ordDate} onChange={(e) => setOrdDate(e.target.value)} className="cha-field" />
                <input type="number" step="0.01" placeholder="STOP LOSS (₹)" value={ordSl} onChange={(e) => setOrdSl(e.target.value)} className="cha-field" />
                <input type="number" step="0.01" placeholder="TARGET (₹)" value={ordTarget} onChange={(e) => setOrdTarget(e.target.value)} className="cha-field" />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input placeholder="Thesis / Lot note (optional)..." value={ordThesis} onChange={(e) => setOrdThesis(e.target.value)} className="cha-field" style={{ flex: 1 }} />
                <button type="submit" className="cha-btn cha-btn-green">Commit Lot</button>
              </div>
            </form>

            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span className="cha-kpi-label">Active Holdings ({pms.holdings.length})</span>
                <button onClick={downloadPmsPdfStatement} className="cha-btn cha-btn-green">Export P&amp;L PDF</button>
              </div>
              {pms.holdings.length === 0 ? (
                <div style={{ fontSize: 13, color: "#64748B", textAlign: "center", padding: "18px 0" }}>No open positions yet.</div>
              ) : (
                <div className="cha-holdings-grid">
                  {pms.holdings.map((h: any) => (
                    <div key={h.id} style={{ border: `1px solid ${isDark ? "#1E293B" : "#E2E8F0"}`, borderRadius: 12, padding: 14, background: isDark ? "#07090C" : "#F8FAFC", display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div>
                          <strong style={{ color: isDark ? "#C4B5FD" : "#5B21B6", fontSize: 15 }}>{h.symbol}</strong>
                          <span style={{ color: "#64748B", fontSize: 11.5, marginLeft: 8 }}>Qty {h.quantity} @ ₹{h.avg_buy_price}</span>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ color: h.pnl >= 0 ? "#059669" : "#E11D48", fontWeight: 700, fontSize: 13.5 }}>
                            Open: {h.pnl >= 0 ? "+" : ""}₹{Number(h.pnl || 0).toLocaleString("en-IN")} ({h.pnl_pct}%)
                          </div>
                          <div style={{ color: (h.day_pnl ?? 0) >= 0 ? "#059669" : "#E11D48", fontWeight: 700, fontSize: 11.5, marginTop: 2 }}>
                            Today: {(h.day_pnl ?? 0) >= 0 ? "+" : ""}₹{Number(h.day_pnl ?? 0).toLocaleString("en-IN")} ({h.day_pnl_pct ?? 0}%)
                          </div>
                          {(Number(h.realized_pnl || 0) !== 0 || Number(h.sold_qty || 0) > 0) && (
                            <div style={{ fontSize: 10.5, fontWeight: 600, color: Number(h.realized_pnl || 0) >= 0 ? "#059669" : "#E11D48", marginTop: 2 }}>
                              Booked ({h.sold_qty || 0} sold): {Number(h.realized_pnl || 0) >= 0 ? "+" : ""}₹{Number(h.realized_pnl || 0).toLocaleString("en-IN")}
                            </div>
                          )}
                        </div>
                      </div>

                      {sellingId === h.id ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, background: isDark ? "#0C1016" : "#FFFFFF", padding: 10, borderRadius: 8, border: "1px solid #C4B5FD" }}>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                            <input type="number" min={1} max={h.quantity} value={sellQty} onChange={(e) => setSellQty(e.target.value)} className="cha-field" placeholder="Qty" />
                            <input type="number" step="0.01" value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} className="cha-field" placeholder="Sell ₹" />
                            <input type="date" value={sellDate} onChange={(e) => setSellDate(e.target.value)} className="cha-field" />
                          </div>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button onClick={() => executePartialSell(h)} disabled={submittingSell} className="cha-btn cha-btn-green" style={{ flex: 1 }}>Confirm Sell</button>
                            <button onClick={() => setSellingId(null)} className="cha-btn cha-btn-ghost">Cancel</button>
                          </div>
                        </div>
                      ) : editingId === h.id ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, background: isDark ? "#0C1016" : "#FFFFFF", padding: 10, borderRadius: 8, border: "1px solid #C4B5FD" }}>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6 }}>
                            <input type="number" value={editQty} onChange={(e) => setEditQty(e.target.value)} className="cha-field" />
                            <input type="number" step="0.01" value={editBuy} onChange={(e) => setEditBuy(e.target.value)} className="cha-field" />
                            <input type="number" step="0.01" value={editSl} onChange={(e) => setEditSl(e.target.value)} className="cha-field" />
                            <input type="number" step="0.01" value={editTarget} onChange={(e) => setEditTarget(e.target.value)} className="cha-field" />
                          </div>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button onClick={() => saveEditHolding(h.id, h.symbol)} className="cha-btn cha-btn-green" style={{ flex: 1 }}>Save</button>
                            <button onClick={() => setEditingId(null)} className="cha-btn cha-btn-ghost">Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 11.5, color: "#475569" }}>CMP: ₹{h.cmp} • Wt: {h.weight_pct}% • SL: ₹{h.stop_loss || 0} • TGT: ₹{h.target_price || 0}</span>
                            <div style={{ display: "flex", gap: 5 }}>
                              <button onClick={() => startEditHolding(h)} className="cha-btn cha-btn-audit">Edit</button>
                              <button onClick={() => startPartialSell(h)} className="cha-btn cha-btn-amber">Trim</button>
                              <button onClick={() => closePosition(h)} className="cha-btn cha-btn-exit">Exit</button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedLedgerId(expandedLedgerId === h.id ? null : h.id)}
                            style={{ background: "none", border: "none", color: isDark ? "#A78BFA" : "#6D28D9", fontSize: 10.5, fontWeight: 700, cursor: "pointer", alignSelf: "flex-start" }}
                          >
                            {expandedLedgerId === h.id ? `▼ Hide ${h.symbol} Lot Ledger` : `▶ Lot Ledger (${Array.isArray(h.transactions) ? h.transactions.length : 0} Txns)`}
                          </button>
                          {expandedLedgerId === h.id && (
                            <div style={{ overflowX: "auto", fontSize: 10.5, padding: 6, borderRadius: 8, background: isDark ? "#0C1016" : "#FFFFFF", border: "1px solid #E2E8F0" }}>
                              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                                <thead>
                                  <tr style={{ color: "#64748B", borderBottom: "1px solid #E2E8F0" }}>
                                    <th style={{ textAlign: "left", padding: 4 }}>Date</th>
                                    <th style={{ textAlign: "left", padding: 4 }}>Type</th>
                                    <th style={{ textAlign: "right", padding: 4 }}>Qty</th>
                                    <th style={{ textAlign: "right", padding: 4 }}>Price</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(h.transactions || []).map((tx: any, i: number) => (
                                    <tr key={tx.id || i}>
                                      <td style={{ padding: 4 }}>{tx.trade_date || String(tx.executed_at || "").slice(0, 10)}</td>
                                      <td style={{ padding: 4 }}>{tx.trade_type || tx.action}</td>
                                      <td style={{ padding: 4, textAlign: "right" }}>{tx.qty_sold}</td>
                                      <td style={{ padding: 4, textAlign: "right" }}>₹{tx.sell_price || tx.avg_buy_price}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ==================== AUDIT ==================== */}
        {activeTab === "AUDIT" && (
          <div className="cha-audit-grid">
            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="cha-kpi-label">Forensic Radar • {radarStock?.symbol || "Select"}</span>
                {radarStock && <button onClick={() => runForensicAudit(radarStock)} className="cha-btn cha-btn-green" style={{ padding: "4px 10px", fontSize: 10.5 }}>Re-Audit</button>}
              </div>
              <svg viewBox="0 0 190 190" style={{ width: "100%", maxWidth: 220, margin: "0 auto", display: "block" }}>
                {[22, 45, 68].map((r) => <circle key={r} cx="95" cy="95" r={r} fill="none" stroke="#DDD6FE" strokeDasharray="2 2" />)}
                <polygon points={radarPoints} fill="rgba(109, 40, 217, 0.2)" stroke="#6D28D9" strokeWidth="2" />
              </svg>
            </div>
            <div className="cha-panel">
              <div className="cha-kpi-label" style={{ marginBottom: 10 }}>Institutional Forensic Dossier</div>
              {auditLoading ? (
                <div style={{ padding: "30px 0", textAlign: "center", color: "#5B21B6" }}>Running forensic audit for {selectedStock?.symbol}...</div>
              ) : auditResult ? (
                <pre style={{ fontSize: 11.5, whiteSpace: "pre-wrap", padding: 12, borderRadius: 10, border: "1px solid #E2E8F0", maxHeight: 340, overflowY: "auto" }}>
                  {JSON.stringify(auditResult, null, 2)}
                </pre>
              ) : (
                <div style={{ padding: "30px 0", textAlign: "center", color: "#64748B" }}>Click &quot;Audit&quot; on any stock in Screener.</div>
              )}
            </div>
          </div>
        )}

        {/* ==================== VAULT ==================== */}
        {activeTab === "VAULT" && (
          <div className="cha-holdings-grid">
            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="cha-kpi-label">Biometric &amp; Terminal Lock</div>
              <div style={{ fontSize: 13 }}>Status: <strong style={{ color: bioUnlocked ? "#059669" : "#E11D48" }}>{bioUnlocked ? "Active Session" : "Locked"}</strong></div>
              <button onClick={() => setBioUnlocked(!bioUnlocked)} className="cha-btn cha-btn-audit" style={{ alignSelf: "flex-start" }}>
                {bioUnlocked ? "Simulate Lock" : "Unlock"}
              </button>
            </div>
            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="cha-kpi-label">BYOK API Vault ({vaultStatus})</div>
              <input type="password" placeholder="Paste xAI Grok Key (optional)" value={xaiKeyInput} onChange={(e) => setXaiKeyInput(e.target.value)} className="cha-field" />
              <button onClick={() => { if (typeof window !== "undefined") { if (xaiKeyInput.trim()) { localStorage.setItem("CHA_AI_XAI_KEY", xaiKeyInput.trim()); setVaultStatus("BYOK_XAI_GROK_ARMED"); } else { localStorage.removeItem("CHA_AI_XAI_KEY"); setVaultStatus("LOCAL_FORENSIC_ENGINE"); } } }} className="cha-btn cha-btn-green" style={{ alignSelf: "flex-start" }}>
                Save to Vault
              </button>
            </div>
          </div>
        )}

        {/* ==================== WATCHLIST (RESTORED CARD GRID) ==================== */}
        {activeTab === "WATCHLIST" && (
          <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <span className="cha-kpi-label">Core Compounders Watchlist ({watchlist.length})</span>
              <button
                onClick={() => {
                  const joined = watchlist.join(", ");
                  setCustomTickers(joined);
                  setActiveTab("SCREENER");
                  runScreener(joined);
                }}
                className="cha-btn cha-btn-green"
              >
                ▶ Scan All in Screener
              </button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); const sym = newWatchTicker.replace(".NS", "").trim().toUpperCase(); if (sym && !watchlist.includes(sym)) persistWatchlist([sym, ...watchlist]); setNewWatchTicker(""); }} style={{ display: "flex", gap: 8 }}>
              <input placeholder="Add NSE ticker (e.g. TCS, TITAN)..." value={newWatchTicker} onChange={(e) => setNewWatchTicker(e.target.value)} className="cha-field" />
              <button type="submit" className="cha-btn cha-btn-green">+ Add</button>
            </form>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12 }}>
              {watchlist.map((sym) => {
                const live = allStocks.find((s) => s.symbol === sym);
                return (
                  <div
                    key={sym}
                    style={{
                      background: isDark ? "#07090C" : "#F8FAFC",
                      border: `1px solid ${isDark ? "#1E293B" : "#DDD6FE"}`,
                      borderRadius: 12,
                      padding: 14,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ color: isDark ? "#C4B5FD" : "#5B21B6", fontSize: 15 }}>{sym}</strong>
                      <span style={{ fontSize: 10, fontWeight: 700, color: "#64748B", background: isDark ? "#1E293B" : "#EDE9FE", padding: "2px 8px", borderRadius: 999 }}>
                        {SECTOR_MAP[sym] || "NSE"}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: isDark ? "#CBD5E1" : "#334155", fontWeight: 600 }}>
                      {live ? (
                        <>CMP: <strong>₹{live.current_price.toLocaleString("en-IN")}</strong> • ROCE: <strong style={{ color: live.roce >= 20 ? "#059669" : undefined }}>{live.roce}%</strong></>
                      ) : (
                        <span style={{ fontSize: 11.5, color: "#64748B" }}>Click Audit to fetch live CMP</span>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 6, marginTop: 2 }}>
                      <button onClick={async () => { const st = await resolveAnyStock(sym); if (st) runForensicAudit(st); }} className="cha-btn cha-btn-audit" style={{ flex: 1 }}>Audit</button>
                      <button onClick={async () => { const st = await resolveAnyStock(sym); if (st) openAllocateTicket(st); }} className="cha-btn cha-btn-alloc" style={{ flex: 1 }}>+Alloc</button>
                      <button onClick={() => persistWatchlist(watchlist.filter((w) => w !== sym))} className="cha-btn cha-btn-exit">✕</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== NEWS ==================== */}
        {activeTab === "NEWS" && (
          <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div>
                <div className="cha-kpi-label">Exchange Wire &amp; CIO Pulse ({syncBadge})</div>
                <div style={{ fontSize: 11.5, color: "#64748B" }}>Last Synced: {lastPulseTs || "Ready"}</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => runAutoNewsPulse(true)} disabled={autoPulseLoading} className="cha-btn cha-btn-green">{autoPulseLoading ? "Running..." : "⚡ Run Live Pulse"}</button>
                <button onClick={() => setAutoPulseEnabled(!autoPulseEnabled)} className="cha-btn cha-btn-amber">Auto-Poll: {autoPulseEnabled ? "ON" : "OFF"}</button>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {newsFeed.map((item) => (
                <div key={item.id} style={{ padding: 12, borderRadius: 10, border: "1px solid #E2E8F0", background: isDark ? "#07090C" : "#F8FAFC" }}>
                  <div style={{ fontWeight: 700, color: isDark ? "#C4B5FD" : "#5B21B6", fontSize: 12 }}>{item.symbol} • {item.source}</div>
                  <div style={{ fontWeight: 600, fontSize: 13, marginTop: 2 }}>{item.headline}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== ALERTS ==================== */}
        {activeTab === "ALERTS" && (
          <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span className="cha-kpi-label">CIO Approved Alerts ({persistedAlerts.length})</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={enableNativePhonePush} className="cha-btn cha-btn-amber">{pushStatus === "ACTIVE" ? "🔔 Push Armed" : "🔔 Enable Push"}</button>
                <button onClick={() => fetchPersistedAlerts()} className="cha-btn cha-btn-green">↻ Refresh</button>
              </div>
            </div>
            {persistedAlerts.map((setup, idx) => (
              <div key={setup.id || idx} onClick={() => openAlertDossier(setup)} style={{ padding: 14, borderRadius: 12, border: `1px solid ${isDark ? "#1E293B" : "#DDD6FE"}`, background: isDark ? "#07090C" : "#F8FAFC", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <strong style={{ color: isDark ? "#C4B5FD" : "#5B21B6", fontSize: 15 }}>{setup.symbol}</strong>
                  <span className="cha-badge-pass" style={{ marginLeft: 8 }}>{setup.verdict}</span>
                  <div style={{ fontSize: 12, color: "#475569", marginTop: 3 }}>CMP: ₹{setup.cmp} • Target: {setup.target_1y} (+{setup.expected_upside_pct}%) • Tap for Details</div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={(e) => { e.stopPropagation(); openAlertDossier(setup); }} className="cha-btn cha-btn-audit">Dossier</button>
                  <button onClick={(e) => { e.stopPropagation(); openCioAllocateTicket(setup); }} className="cha-btn cha-btn-alloc">+Alloc</button>
                  <button onClick={(e) => { e.stopPropagation(); handleAddAlertToWatchlist(setup); }} className="cha-btn cha-btn-amber">+Watch</button>
                  <button onClick={(e) => { e.stopPropagation(); handleMarkAlertRead(setup.id); }} className="cha-btn cha-btn-green">✓ Read</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ==================== INSTITUTIONAL (WITH DATE & SECTOR MATRIX) ==================== */}
        {activeTab === "INSTITUTIONAL" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="cha-panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div>
                <div className="cha-kpi-label">Institutional Desk • India VIX, FII/DII &amp; Sector Rotation</div>
                <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
                  Flow Date: <strong>{instData?.fii_dii?.flow_date || instData?.fii_dii?.date || "Loading..."}</strong> • Last Synced: <strong>{instData?.updated_at_ist || "Live"}</strong>
                </div>
              </div>
              <button onClick={loadInstitutionalData} className="cha-btn cha-btn-green" disabled={instLoading}>
                {instLoading ? "Syncing..." : "↻ Refresh Data"}
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
              <div className="cha-panel">
                <div className="cha-kpi-label">India VIX</div>
                <div className="cha-kpi-val" style={{ color: "#5B21B6" }}>{instData?.india_vix?.value ?? "--"}</div>
                <div className="cha-kpi-sub">Regime: {instData?.india_vix?.regime ?? "NORMAL"}</div>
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

            <div className="cha-panel">
              <div className="cha-kpi-label" style={{ marginBottom: 10 }}>NSE Sector Rotation Matrix (% Returns)</div>
              <div className="cha-table-scroll">
                <table className="cha-table cha-table-sticky">
                  <thead>
                    <tr><th>Sector</th>{["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => <th key={tf}>{tf}</th>)}</tr>
                  </thead>
                  <tbody>
                    {(instData?.sector_matrix || []).map((row: any) => (
                      <tr key={row.sector}>
                        <td style={{ fontWeight: 700, color: isDark ? "#C4B5FD" : "#5B21B6" }}>{row.sector}</td>
                        {["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => {
                          const val = Number(row[tf] ?? 0);
                          return (
                            <td key={tf} style={{ color: val >= 0 ? "#059669" : "#E11D48", fontWeight: 700 }}>
                              {val >= 0 ? `+${val}%` : `${val}%`}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== RESEARCH SANDBOX & RULEBOOK GATE ==================== */}
        {activeTab === "RESEARCH" && (
          <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div>
                <span className="cha-kpi-label">AI Forward-Testing Sandbox ({researchData.trades.length})</span>
                <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                  Win Rate: {researchData.telemetry.ai_win_rate_pct}% • Learned Rules: {researchData.telemetry.learned_rules_count}
                </div>
              </div>
              <button onClick={fetchResearchTrades} className="cha-btn cha-btn-green">↻ Refresh</button>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input value={ruleFeedbackInput} onChange={(e) => setRuleFeedbackInput(e.target.value)} placeholder="Propose a trading rule update..." className="cha-field" style={{ flex: 1, minWidth: 220 }} />
              <button onClick={handleProposeRuleFromFeedback} disabled={ruleProposing} className="cha-btn cha-btn-green">+ Propose</button>
            </div>

            {ruleProposals.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="cha-kpi-label" style={{ color: "#B45309" }}>Pending Rule Proposals ({ruleProposals.length})</div>
                {ruleProposals.map((prop) => (
                  <div key={prop.id} style={{ background: "#FFFBEB", border: "1px solid #F59E0B", borderRadius: 12, padding: 12, fontSize: 12.5, display: "flex", flexDirection: "column", gap: 6 }}>
                    <strong style={{ color: "#92400E" }}>{prop.proposed_title} ({prop.proposed_category})</strong>
                    <div>{prop.proposed_statement}</div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={() => handleResolveRuleProposal(prop.id, "APPROVED")} className="cha-btn cha-btn-green">Approve</button>
                      <button onClick={() => handleResolveRuleProposal(prop.id, "REJECTED")} className="cha-btn cha-btn-exit">Deny</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {liveCoreRules.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 10 }}>
                {liveCoreRules.map((r) => (
                  <div key={r.rule_code} style={{ background: isDark ? "#070B14" : "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 12, padding: 12, fontSize: 12 }}>
                    <div style={{ fontWeight: 700, color: "#5B21B6", fontSize: 11 }}>{r.rule_code} • v{r.version || 1}</div>
                    <div style={{ fontWeight: 700, marginTop: 2 }}>{r.rule_title}</div>
                    <div style={{ color: "#64748B", marginTop: 2 }}>{r.rule_statement}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="cha-holdings-grid">
              {researchData.trades.map((tr: any) => (
                <div key={tr.id} style={{ background: isDark ? "#07090C" : "#F8FAFC", border: `1px solid ${isDark ? "#1E293B" : "#DDD6FE"}`, borderRadius: 12, padding: 14, fontSize: 12.5, display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ color: isDark ? "#C4B5FD" : "#5B21B6", fontSize: 14 }}>{tr.symbol} ({tr.selected_horizon})</strong>
                    <strong style={{ color: Number(tr.live_pnl_pct) >= 0 ? "#059669" : "#E11D48" }}>
                      {Number(tr.live_pnl_pct) >= 0 ? "+" : ""}{tr.live_pnl_pct}%
                    </strong>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#475569" }}>
                    Entry: ₹{tr.entry_price} • Live: ₹{tr.live_cmp} • SL: ₹{tr.stop_loss} • Target: ₹{tr.target_price}
                  </div>
                  <button
                    onClick={() => {
                      setDebriefTradeId(tr.id);
                      setDebriefExitPrice(String(tr.live_cmp || tr.entry_price));
                      setDebriefStatus(tr.status === "ACTIVE" ? "CLOSED" : tr.status);
                      setDebriefNote(tr.debrief_note || "");
                    }}
                    className="cha-btn cha-btn-amber"
                    style={{ alignSelf: "flex-start", padding: "4px 10px", fontSize: 10.5 }}
                  >
                    Log Debrief / Train AI
                  </button>
                  {debriefTradeId === tr.id && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                      <textarea rows={2} value={debriefNote} onChange={(e) => setDebriefNote(e.target.value)} className="cha-field" placeholder="Post-trade note..." />
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => submitDebriefLesson(tr.id, tr.symbol)} disabled={submittingDebrief} className="cha-btn cha-btn-green">Submit</button>
                        <button onClick={() => setDebriefTradeId(null)} className="cha-btn cha-btn-ghost">Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== BENCHMARK (WITH INVESTED STOCKS) ==================== */}
        {activeTab === "BENCHMARK" && (
          <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <span className="cha-kpi-label">Portfolio vs Nifty 50 &amp; Sensex</span>
              <button onClick={fetchRelativePerf} disabled={relLoading} className="cha-btn cha-btn-green">{relLoading ? "Calculating..." : "↻ Compare"}</button>
            </div>
            <div className="cha-table-scroll">
              <table className="cha-table cha-table-sticky">
                <thead>
                  <tr><th>Ticker</th>{["1W", "1M", "3M", "6M", "1Y", "3Y", "5Y"].map((tf) => <th key={tf}>{tf}</th>)}</tr>
                </thead>
                <tbody>
                  {["NIFTY_50", "SENSEX"].map((bKey) => (
                    <tr key={bKey} style={{ background: isDark ? "#171430" : "#F5F3FF" }}>
                      <td
                        style={{
                          fontWeight: 800,
                          color: isDark ? "#A78BFA" : "#4C1D95",
                          background: isDark ? "#171430" : "#F5F3FF",
                        }}
                      >
                        {bKey.replace("_", " ")}
                      </td>
                      {["1W", "1M", "3M", "6M", "1Y", "3Y", "5Y"].map((tf) => {
                        const v = relPerf?.benchmarks?.[bKey]?.[tf];
                        return <td key={tf} style={{ fontWeight: 700 }}>{v === null || v === undefined ? "—" : `${v >= 0 ? "+" : ""}${v}%`}</td>;
                      })}
                    </tr>
                  ))}
                  {(relPerf?.stocks || []).map((row: any) => (
                    <tr key={row.symbol}>
                      <td style={{ fontWeight: 700, color: isDark ? "#C4B5FD" : "#5B21B6" }}>{row.symbol}</td>
                      {["1W", "1M", "3M", "6M", "1Y", "3Y", "5Y"].map((tf) => {
                        const sv = row.returns?.[tf];
                        const nv = relPerf?.benchmarks?.NIFTY_50?.[tf];
                        if (sv === null || sv === undefined) return <td key={tf}>—</td>;
                        const beatsNifty = nv !== null && nv !== undefined ? sv >= nv : sv >= 0;
                        return (
                          <td key={tf} style={{ color: beatsNifty ? "#059669" : "#E11D48", fontWeight: 700 }}>
                            {sv >= 0 ? "+" : ""}{sv}%
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== CLI CONSOLE ==================== */}
        <section className="cha-console">
          <div className="cha-kpi-label">System Console</div>
          <div className="cha-stdout">
            {sysLogs.map((line, i) => <div key={i}>{line}</div>)}
          </div>
          <form onSubmit={handleCliSubmit} style={{ display: "flex", gap: 8 }}>
            <input value={cliInput} onChange={(e) => setCliInput(e.target.value)} placeholder="audit TCS | scan | pulse | pms | alerts | inst | clear" className="cha-field" />
            <button type="submit" className="cha-btn cha-btn-green">Run</button>
          </form>
        </section>

        {/* ==================== ALERT DOSSIER MODAL ==================== */}
        {inspectAlert && (
          <div
            onClick={() => setInspectAlert(null)}
            style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(15, 23, 42, 0.72)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14 }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%", maxWidth: 620, maxHeight: "88vh", overflowY: "auto",
                background: isDark ? "#0B111E" : "#FFFFFF",
                color: isDark ? "#F1F5F9" : "#0F172A",
                border: "1px solid #7C3AED", borderRadius: 16, padding: 22,
                boxShadow: "0 24px 60px rgba(30,27,75,0.35)", display: "flex", flexDirection: "column", gap: 14,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #E2E8F0", paddingBottom: 12 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 20, fontWeight: 800, color: "#5B21B6" }}>{inspectAlert.symbol}</span>
                    <span className="cha-badge-pass">{inspectAlert.verdict}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "#059669" }}>+{inspectAlert.expected_upside_pct}% (1Y Target)</span>
                  </div>
                  <div style={{ fontSize: 13.5, color: "#64748B", marginTop: 2 }}>{inspectAlert.company_name}</div>
                </div>
                <button onClick={() => setInspectAlert(null)} className="cha-btn cha-btn-exit">✕ Close</button>
              </div>

              <div style={{ background: isDark ? "#070B14" : "#F5F3FF", borderRadius: 12, padding: 14, fontSize: 13.5, lineHeight: 1.6 }}>
                <div className="cha-kpi-label" style={{ marginBottom: 4 }}>1. Company Business Profile</div>
                {inspectLoading ? "Fetching live profile..." : inspectProfile?.about || `${inspectAlert.company_name} (${inspectAlert.symbol}) is an NSE/BSE listed enterprise.`}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, background: isDark ? "#070B14" : "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 12, padding: 12, fontSize: 12 }}>
                <div><span style={{ fontSize: 10.5, color: "#64748B", display: "block" }}>Live CMP</span><strong>₹{inspectProfile?.current_price || inspectAlert.cmp}</strong></div>
                <div><span style={{ fontSize: 10.5, color: "#64748B", display: "block" }}>Buy Zone</span><strong style={{ color: "#5B21B6" }}>{inspectAlert.buy_zone}</strong></div>
                <div><span style={{ fontSize: 10.5, color: "#64748B", display: "block" }}>Hard SL</span><strong style={{ color: "#E11D48" }}>{inspectAlert.hard_stop_loss}</strong></div>
                <div><span style={{ fontSize: 10.5, color: "#64748B", display: "block" }}>1Y Target</span><strong style={{ color: "#059669" }}>{inspectAlert.target_1y}</strong></div>
              </div>

              <div style={{ background: isDark ? "#070B14" : "#ECFDF5", border: "1px solid #6EE7B7", borderRadius: 12, padding: 14, fontSize: 13.5, lineHeight: 1.6 }}>
                <div className="cha-kpi-label" style={{ color: "#047857", marginBottom: 4 }}>2. AI Selection Rationale</div>
                {inspectCleanSummary || inspectAlert.catalyst_thesis}
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button onClick={() => { const t = inspectAlert; setInspectAlert(null); openCioAllocateTicket(t); }} className="cha-btn cha-btn-green" style={{ flex: 1 }}>+ Allocate to PMS</button>
                <button onClick={() => { const t = inspectAlert; setInspectAlert(null); handleAddAlertToWatchlist(t); }} className="cha-btn cha-btn-amber" style={{ flex: 1 }}>+ Add to Watchlist</button>
              </div>
            </div>
          </div>
        )}
      </main>

      <GlobalFooter theme={terminalTheme} />

      <nav className="cha-dock">
        {TABS.map((t, idx) => (
          <button key={t.key} onClick={() => setActiveTab(t.key)} className={`cha-dock-btn ${activeTab === t.key ? "active" : ""}`}>
            <span>F{idx + 1}</span>
            <span>{t.short}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
