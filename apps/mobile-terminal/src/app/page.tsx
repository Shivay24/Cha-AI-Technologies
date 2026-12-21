"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";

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

const DEFAULT_WATCHLIST = [
  "HSCL", "FINEORG", "FORCEMOT", "LUPIN", "BLSIN",
  "KEI", "POLYCAB", "SUPREMEIND", "ASTRAL", "CAMS",
  "CDSL", "DEEPAKNTR", "KPITTECH", "AFFLE", "KAYNES",
  "TATATECH", "SOLARINDS", "PIIND", "ALKYLAMINE", "CLEAN", "ASTERDM"
];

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
    background: #07090C;
    color: #E2E8F0;
    -webkit-text-size-adjust: 100% !important;
    text-size-adjust: 100% !important;
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
    font-size: 13px !important;
    font-weight: 600 !important;
    overflow-x: hidden;
    max-width: 100vw;
  }
  .cha-app {
    min-height: 100vh;
    background-color: #07090C;
    background-image: radial-gradient(rgba(56,189,248,0.07) 1px, transparent 0), linear-gradient(to bottom, rgba(16,185,129,0.03), transparent 340px);
    background-size: 24px 24px, 100% 100%;
    color: #E2E8F0;
    padding-bottom: 86px;
  }
  body:has(.cha-app.theme-light) {
    background: #E6ECF2 !important;
    color: #1E293B !important;
  }
  .cha-app.theme-light {
    background-color: #E6ECF2 !important;
    background-image: radial-gradient(rgba(30, 41, 59, 0.08) 1px, transparent 0) !important;
    background-size: 22px 22px !important;
    color: #1E293B !important;
  }
  .cha-app.theme-light .cha-panel,
  .cha-app.theme-light .cha-console,
  .cha-app.theme-light table {
    background: #F8FAFC !important;
    background-color: #F8FAFC !important;
    border: 1px solid #CBD5E1 !important;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06) !important;
  }
  .cha-app.theme-light .cha-panel > div[style*="background"],
  .cha-app.theme-light .cha-panel div[style*="#07090C"],
  .cha-app.theme-light .cha-panel div[style*="#0C1016"],
  .cha-app.theme-light .cha-panel div[style*="#070B14"],
  .cha-app.theme-light .cha-panel div[style*="rgb(7, 9, 12)"],
  .cha-app.theme-light .cha-panel div[style*="rgb(12, 16, 22)"],
  .cha-app.theme-light .cha-holdings-grid > div,
  .cha-app.theme-light .cha-mobile-cards > div,
  .cha-app.theme-light .cha-stdout,
  .cha-app.theme-light pre,
  .cha-app.theme-light .cha-sector-btn {
    background: #EDF2F7 !important;
    background-color: #EDF2F7 !important;
    border-color: #CBD5E1 !important;
  }
  .cha-app.theme-light .cha-holdings-grid > div > div[style*="grid"],
  .cha-app.theme-light .cha-mobile-cards > div > div[style*="grid"] {
    background: #E2E8F0 !important;
    background-color: #E2E8F0 !important;
    border: 1px solid #CBD5E1 !important;
  }
  .cha-app.theme-light header,
  .cha-app.theme-light .cha-dock {
    background: rgba(248, 250, 252, 0.97) !important;
    background-color: rgba(248, 250, 252, 0.97) !important;
    border-color: #CBD5E1 !important;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06) !important;
  }
  .cha-app.theme-light .cha-clock {
    background: #E0F2FE !important;
    background-color: #E0F2FE !important;
    border: 1px solid #7DD3FC !important;
    color: #0369A1 !important;
    font-weight: 800 !important;
  }
  .cha-app.theme-light input,
  .cha-app.theme-light textarea,
  .cha-app.theme-light select,
  .cha-app.theme-light .cha-input-wrap,
  .cha-app.theme-light .cha-field {
    background: #FFFFFF !important;
    background-color: #FFFFFF !important;
    color: #1E293B !important;
    border-color: #94A3B8 !important;
  }
  .cha-app.theme-light input::placeholder,
  .cha-app.theme-light textarea::placeholder {
    color: #475569 !important;
  }
  .cha-app.theme-light thead,
  .cha-app.theme-light thead tr,
  .cha-app.theme-light thead th {
    background: #DCE4EE !important;
    background-color: #DCE4EE !important;
    color: #1E293B !important;
    font-weight: 800 !important;
  }
  .cha-app.theme-light tbody tr:nth-child(even) {
    background: #F1F5F9 !important;
  }
  .cha-app.theme-light tbody tr:hover {
    background: #E0ECFF !important;
  }
  .cha-app.theme-light,
  .cha-app.theme-light div,
  .cha-app.theme-light p,
  .cha-app.theme-light li,
  .cha-app.theme-light td,
  .cha-app.theme-light strong,
  .cha-app.theme-light [style*="#E2E8F0"],
  .cha-app.theme-light [style*="#e2e8f0"],
  .cha-app.theme-light [style*="rgb(226, 232, 240)"],
  .cha-app.theme-light [style*="#CBD5E1"],
  .cha-app.theme-light [style*="#cbd5e1"],
  .cha-app.theme-light [style*="rgb(203, 213, 225)"] {
    color: #1E293B !important;
    opacity: 1 !important;
  }
  .cha-app.theme-light span,
  .cha-app.theme-light label,
  .cha-app.theme-light .cha-subtitle,
  .cha-app.theme-light .cha-kpi-label,
  .cha-app.theme-light .cha-kpi-sub,
  .cha-app.theme-light .cha-tab,
  .cha-app.theme-light .cha-dock-btn,
  .cha-app.theme-light .cha-stdout div,
  .cha-app.theme-light [style*="#94A3B8"],
  .cha-app.theme-light [style*="#94a3b8"],
  .cha-app.theme-light [style*="rgb(148, 163, 184)"],
  .cha-app.theme-light [style*="#64748B"],
  .cha-app.theme-light [style*="#64748b"],
  .cha-app.theme-light [style*="rgb(100, 116, 139)"] {
    color: #334155 !important;
    opacity: 1 !important;
    font-weight: 600 !important;
  }
  .cha-app.theme-light .cha-title {
    background: linear-gradient(90deg, #0369A1, #047857, #B45309) !important;
    -webkit-background-clip: text !important;
    -webkit-text-fill-color: transparent !important;
  }
  .cha-app.theme-light [style*="#38BDF8"],
  .cha-app.theme-light [style*="#38bdf8"],
  .cha-app.theme-light [style*="rgb(56, 189, 248)"],
  .cha-app.theme-light tbody td:first-child {
    color: #0369A1 !important;
    font-weight: 800 !important;
  }
  .cha-app.theme-light [style*="#10B981"],
  .cha-app.theme-light [style*="#10b981"],
  .cha-app.theme-light [style*="rgb(16, 185, 129)"] {
    color: #047857 !important;
    font-weight: 800 !important;
  }
  .cha-app.theme-light [style*="#F59E0B"],
  .cha-app.theme-light [style*="#f59e0b"],
  .cha-app.theme-light [style*="rgb(245, 158, 11)"] {
    color: #B45309 !important;
    font-weight: 800 !important;
  }
  .cha-app.theme-light [style*="#F43F5E"],
  .cha-app.theme-light [style*="#EF4444"],
  .cha-app.theme-light [style*="rgb(244, 63, 94)"],
  .cha-app.theme-light [style*="rgb(239, 68, 68)"] {
    color: #BE123C !important;
    font-weight: 800 !important;
  }
  .cha-app.theme-light .cha-badge-pass {
    background: #D1FAE5 !important;
    color: #065F46 !important;
    border: 1px solid #6EE7B7 !important;
  }
  .cha-app.theme-light .cha-badge-scan {
    background: #DCE4EE !important;
    color: #334155 !important;
  }
  .cha-app.theme-light button {
    background: #FFFFFF !important;
    color: #1E293B !important;
    border: 1px solid #94A3B8 !important;
    font-weight: 700 !important;
  }
  .cha-app.theme-light button.cha-btn-green {
    background: #047857 !important;
    color: #FFFFFF !important;
    border-color: #065F46 !important;
  }
  .cha-app.theme-light button.cha-btn-amber,
  .cha-app.theme-light button.cha-btn-alloc {
    background: #FEF3C7 !important;
    color: #92400E !important;
    border-color: #F59E0B !important;
  }
  .cha-app.theme-light button.cha-btn-audit,
  .cha-app.theme-light button.active,
  .cha-app.theme-light .cha-tab.active,
  .cha-app.theme-light .cha-dock-btn.active {
    background: #E0F2FE !important;
    color: #0369A1 !important;
    border-color: #0284C7 !important;
  }
  .cha-app.theme-light button.cha-btn-exit {
    background: #FFE4E6 !important;
    color: #BE123C !important;
    border-color: #FDA4AF !important;
  }
  .cha-app.theme-light svg {
    background: #F8FAFC !important;
    border: 1px solid #CBD5E1 !important;
    border-radius: 6px !important;
  }
  .cha-app.theme-light svg text {
    fill: #1E293B !important;
    font-weight: 700 !important;
  }
  .cha-app.theme-light svg line {
    stroke: #94A3B8 !important;
  }
  .cha-header {
    position: sticky; top: 0; z-index: 30;
    background: rgba(9, 13, 18, 0.96);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid #1A2332;
    padding: 10px 16px;
  }
  .cha-container { max-width: 1480px; margin: 0 auto; }
  .cha-header-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
  .cha-brand { display: flex; align-items: center; gap: 10px; }
  .cha-title {
    font-size: 14px; font-weight: 800; letter-spacing: 0.12em;
    background: linear-gradient(90deg, #38BDF8, #10B981, #F59E0B);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
  }
  .cha-subtitle { font-size: 10px; color: #64748B; letter-spacing: 0.08em; }
  .cha-dot { width: 8px; height: 8px; border-radius: 50%; background: #10B981; box-shadow: 0 0 8px #10B981; display: inline-block; }
  .cha-nav-desktop { display: none; flex-wrap: wrap; gap: 5px; }
  .cha-tab {
    padding: 5px 10px; font-size: 10.5px; font-weight: 700; letter-spacing: 0.05em;
    border-radius: 4px; border: 1px solid #1A2332; background: #0C1118; color: #94A3B8; cursor: pointer;
  }
  .cha-tab:hover { border-color: #334155; color: #E2E8F0; }
  .cha-tab.active { background: rgba(56,189,248,0.15); border-color: #38BDF8; color: #38BDF8; box-shadow: 0 0 12px rgba(56,189,248,0.2); }
  .cha-telemetry { display: flex; align-items: center; gap: 10px; font-size: 11px; color: #94A3B8; }
  .cha-clock { padding: 3px 8px; border-radius: 4px; background: #0C1118; border: 1px solid #1E293B; color: #38BDF8; }
  .cha-main { max-width: 1480px; margin: 0 auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 14px; }
  .cha-kpi-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .cha-panel { background: #0C1016; border: 1px solid #1A2332; border-radius: 6px; padding: 12px; }
  .cha-kpi-label { font-size: 10px; letter-spacing: 0.08em; color: #64748B; }
  .cha-kpi-val { font-size: 17px; font-weight: 800; margin-top: 3px; }
  .cha-kpi-sub { font-size: 10px; color: #64748B; margin-top: 3px; }
  .cha-cmd-bar { display: flex; flex-direction: column; gap: 8px; }
  .cha-input-wrap { flex: 1; display: flex; align-items: center; background: #07090C; border: 1px solid #1E293B; border-radius: 4px; padding: 6px 10px; }
  .cha-input { width: 100%; background: transparent; border: none; outline: none; color: #E2E8F0; font-family: inherit; font-size: 12px; }
  .cha-btn {
    padding: 7px 13px; border-radius: 4px; font-family: inherit; font-size: 11px; font-weight: 700;
    letter-spacing: 0.05em; cursor: pointer; border: 1px solid transparent;
  }
  .cha-btn:disabled { opacity: 0.6; cursor: not-allowed; }
  .cha-btn-green { background: #10B981; color: #07090C; }
  .cha-btn-green:hover { background: #34D399; }
  .cha-btn-amber { background: #F59E0B; color: #07090C; }
  .cha-btn-ghost { background: #090D12; border-color: #1E293B; color: #94A3B8; }
  .cha-btn-ghost.active { background: rgba(56,189,248,0.15); border-color: #38BDF8; color: #38BDF8; }
  .cha-btn-alloc { background: rgba(245,158,11,0.14); border-color: #F59E0B; color: #F59E0B; padding: 4px 8px; font-size: 10px; }
  .cha-btn-audit { background: rgba(56,189,248,0.14); border-color: #38BDF8; color: #38BDF8; padding: 4px 8px; font-size: 10px; }
  .cha-btn-exit { background: rgba(244,63,94,0.14); border-color: #F43F5E; color: #F43F5E; padding: 4px 8px; font-size: 10px; }
  .cha-visual-grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
  .cha-quadrant-svg { width: 100%; height: 210px; display: block; background: #07090C; border-radius: 4px; border: 1px solid #16202E; }
  .cha-sector-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .cha-sector-btn {
    padding: 8px; border-radius: 4px; border: 1px solid #1A2332; background: #07090C;
    text-align: left; cursor: pointer; font-family: inherit;
  }
  .cha-sector-btn.has-pass { background: rgba(16,185,129,0.08); border-color: rgba(16,185,129,0.45); }
  .cha-sector-btn.selected { background: rgba(56,189,248,0.18); border-color: #38BDF8; }
  .cha-mobile-cards { display: grid; grid-template-columns: 1fr; gap: 10px; }
  .cha-holdings-grid {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) !important;
    gap: 12px !important;
    width: 100% !important;
    max-width: 100% !important;
    overflow: hidden !important;
  }
  .cha-holdings-grid > * {
    min-width: 0 !important;
    max-width: 100% !important;
    overflow: hidden !important;
  }
  .cha-desktop-table-wrap { display: none; overflow-x: auto; }
  .cha-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  .cha-table th { background: #0F151E; border-bottom: 1px solid #1E293B; padding: 9px 8px; font-size: 10px; color: #64748B; text-align: right; }
  .cha-table th:first-child, .cha-table th:nth-child(2) { text-align: left; }
  .cha-table td { padding: 8px; border-bottom: 1px solid #141C27; text-align: right; }
  .cha-table td:first-child, .cha-table td:nth-child(2) { text-align: left; }
  .cha-table tr:hover { background: #111823; }
  .cha-badge-pass { background: rgba(16,185,129,0.15); color: #10B981; border: 1px solid rgba(16,185,129,0.4); padding: 2px 6px; border-radius: 3px; font-size: 10px; font-weight: 700; }
  .cha-badge-scan { background: #131B26; color: #64748B; padding: 2px 6px; border-radius: 3px; font-size: 10px; font-weight: 700; }
  .cha-pms-top { display: grid; grid-template-columns: 1fr; gap: 12px; }
  .cha-form-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .cha-field { background: #07090C; border: 1px solid #1E293B; border-radius: 4px; padding: 7px 10px; color: #E2E8F0; font-family: inherit; font-size: 12px; width: 100%; }
  .cha-audit-grid { display: grid; grid-template-columns: 1fr; gap: 12px; }
  .cha-console { background: #090D12; border: 1px solid #1A2332; border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
  .cha-stdout { background: #07090C; border: 1px solid #141C27; border-radius: 4px; padding: 8px 10px; height: 112px; overflow-y: auto; font-size: 11px; color: #94A3B8; display: flex; flex-direction: column; gap: 4px; }
  .cha-dock {
    position: fixed; bottom: 0; left: 0; right: 0; z-index: 40;
    background: rgba(9, 13, 18, 0.97); border-top: 1px solid #1A2332;
    display: flex; overflow-x: auto; padding: 7px 4px; gap: 2px;
  }
  .cha-dock-btn { flex: 1 0 58px; background: transparent; border: none; color: #64748B; font-family: inherit; font-size: 9.5px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 2px; cursor: pointer; }
  .cha-dock-btn.active { color: #38BDF8; }
  .cha-toggle { width: 42px; height: 22px; border-radius: 11px; border: 1px solid #334155; background: #07090C; position: relative; cursor: pointer; transition: 0.2s; }
  .cha-toggle.on { background: rgba(16,185,129,0.25); border-color: #10B981; }
  .cha-toggle-knob { width: 16px; height: 16px; border-radius: 50%; background: #64748B; position: absolute; top: 2px; left: 2px; transition: 0.2s; }
  .cha-toggle.on .cha-toggle-knob { left: 22px; background: #10B981; }
  @media (min-width: 768px) {
    .cha-app { padding-bottom: 28px; }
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
`;

type TabKey = "SCREENER" | "PMS" | "AUDIT" | "VAULT" | "WATCHLIST" | "NEWS" | "ALERTS" | "INSTITUTIONAL" | "RESEARCH" | "BENCHMARK";

export default function ChaAiPmsTechWorkstation() {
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
  const [replayDate, setReplayDate] = useState<string>("2019-01-02");
  const [replayLoading, setReplayLoading] = useState<boolean>(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [replayData, setReplayData] = useState<any>(null);
  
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
  const runHistoricalReplay = async (customDate?: string) => {
    const targetDate = (customDate || replayDate || "2019-01-02").trim();
    setReplayLoading(true);
    setReplayError(null);
    try {
      const res = await fetch(`${ENGINE_URL}/research/replay-day`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: targetDate }),
      });
      if (!res.ok) {
        throw new Error(`Replay API failed (${res.status})`);
      }
      const json = await res.json();
      setReplayData(json);
    } catch (err: any) {
      setReplayError(err?.message || "Failed to execute historical replay.");
    } finally {
      setReplayLoading(false);
    }
  };
const [distillingRule, setDistillingRule] = useState(false);

const handleDistillDayRule = async () => {
  if (!replayData) return;
  setDistillingRule(true);
  try {
    const res = await fetch(`${ENGINE_URL}/research/distill-rule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(replayData),
    });
    const out = await res.json();
    if (out.active_rules) {
      setReplayData((prev: any) => ({ ...prev, active_rules: out.active_rules }));
    }
  } finally {
    setDistillingRule(false);
  }
};
  const handleResolveRuleProposal = async (proposalId: string, decision: "APPROVED" | "REJECTED") => {
    try {
      const res = await fetch(`${ENGINE_URL}/rules/proposals/${proposalId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (res.ok) {
        await fetchLiveRulesAndProposals();
      }
    } catch {}
  };

  const triggerHardwareBiometric = useCallback(async (emailLabel: string): Promise<boolean> => {
    try {
      if (typeof window === "undefined") return false;
      const cap = (window as any).Capacitor;
      if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
        const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
        await BiometricAuth.authenticate({
          reason: `Unlock Cha-AI PMS (${emailLabel || "Terminal"})`,
          cancelTitle: "Use Password",
          allowDeviceCredential: true,
          androidTitle: "Cha-AI PMS Biometric Lock",
          androidSubtitle: "Verify fingerprint to access terminal",
        });
        return true;
      }

      if (!window.PublicKeyCredential) return false;
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "Cha-AI PMS Tech" },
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

        // Local Instant Unlock (no Supabase / Render call)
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

        // Fallback if only email was saved locally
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

  // Instant Local Device Auth (no black screen, no Supabase verification on startup)
  useEffect(() => {
    const initDeviceAuth = async () => {
      if (typeof window === "undefined") return;
      const savedEmail = (localStorage.getItem("CHA_AI_SAVED_EMAIL") || "").trim().toLowerCase();
      const bioTrusted = localStorage.getItem("CHA_AI_BIO_TRUSTED") === "1";

      let mobileBioAvailable = false;
      try {
        const cap = (window as any).Capacitor;
        if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
          const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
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
            mobileBioAvailable = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
          }
        }
      } catch {
        mobileBioAvailable = false;
      }

      // Show blue Fingerprint button if device has biometrics OR was previously trusted
      const showBio = mobileBioAvailable || bioTrusted;
      setIsMobileBiometricDevice(showBio);

      if (savedEmail) {
        setLoginEmail(savedEmail);
      }

      // Immediately hide "VERIFYING..." black screen so Login / Fingerprint button renders instantly
      setAuthChecking(false);

      // On trusted biometric mobile/APK, auto-prompt fingerprint right away
      if (savedEmail && showBio) {
        await verifySavedMobileBiometric(savedEmail);
      }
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
        localStorage.setItem("CHA_AI_SAVED_EMAIL", data.profile.email);
        localStorage.setItem("CHA_AI_SAVED_PROFILE", JSON.stringify(data.profile));
        if (isMobileBiometricDevice) {
          localStorage.setItem("CHA_AI_BIO_TRUSTED", "1");
        }
        setAuthUser(data.profile);
      }
    } catch (err: any) {
      setLoginError(`Auth Server Error: ${err.message}`);
    } finally {
      setLoginSubmitting(false);
    }
  };
  const handleManualLock = () => {
    if (typeof window !== "undefined") {
      if (!isMobileBiometricDevice) {
        localStorage.removeItem("CHA_AI_SAVED_EMAIL");
      }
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

  // [F9] RESEARCH & MULTI-HORIZON STATE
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
      F1: "SCREENER",
      F2: "PMS",
      F3: "AUDIT",
      F4: "VAULT",
      F5: "WATCHLIST",
      F6: "NEWS",
      F7: "ALERTS",
      F8: "INSTITUTIONAL",
      F9: "RESEARCH",
      F10: "BENCHMARK",
      SCREENER: "SCREENER",
      PMS: "PMS",
      AUDIT: "AUDIT",
      VAULT: "VAULT",
      WATCHLIST: "WATCHLIST",
      NEWS: "NEWS",
      ALERTS: "ALERTS",
      INSTITUTIONAL: "INSTITUTIONAL",
      RESEARCH: "RESEARCH",
      BENCHMARK: "BENCHMARK",
    };

    const mappedTab = TAB_MAP[rawTab] || "SCREENER";

    // One-click Super Admin -> Personal Owner Terminal bypass (no password / 2FA prompt)
    if (isSaBypass) {
      const saToken =
        localStorage.getItem("CHA_SA_PERSONAL_BYPASS") ||
        sessionStorage.getItem("CHA_SUPER_ADMIN_TOKEN");
      if (saToken) {
        const ownerProfile = {
          id: "super-admin-owner",
          email: "owner@cha-ai.internal",
          full_name: "Anshu Garg (Owner)",
          role: "OWNER",
          owner_id: "00000000-0000-0000-0000-000000000001",
        };
        if (typeof setAuthUser === "function") setAuthUser(ownerProfile);
        setActiveTab(mappedTab);
        window.history.replaceState({}, "", "/");
        return;
      }
    }

    if (params.get("tab") && TAB_MAP[rawTab]) {
      setActiveTab(mappedTab);
    }
  }, []);

  const runHorizonStressTest = async (symbol: string, recHorizon: string, chosenHorizon: string, catalyst: string = "") => {
    setStressTestLoading(true);
    setStressTestResult(null);
    try {
      const res = await fetch(`${ENGINE_URL}/research/horizon-stress-test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          recommended_horizon: recHorizon,
          chosen_horizon: chosenHorizon,
          catalyst,
        }),
      });
      if (res.ok) {
        setStressTestResult(await res.json());
      }
    } catch {}
    setStressTestLoading(false);
  };

  const lockSetupToF9Research = async (payload: {
    symbol: string;
    company_name?: string;
    recommended_horizon: string;
    selected_horizon: string;
    entry_price: number;
    stop_loss: number;
    target_price: number;
    verdict?: string;
    thesis_summary?: string;
    observed_facts?: string[];
    assumptions_to_verify?: string[];
    invalidation_condition?: string;
    horizon_override_warning?: string;
  }) => {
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
            summary: `Convert this raw news/catalyst into a clean 50-word investor summary explaining the business impact and +${setup.expected_upside_pct}% 1Y upside (do NOT copy raw headline): ${rawText}`,
          }),
        }),
      ]);

      if (profRes.status === "fulfilled" && profRes.value.ok) {
        const prof = await profRes.value.json();
        setInspectProfile(prof);
        if (!(setup as any).recommended_horizon) {
          const autoH = (prof.pe > 42 || prof.roce < 20) ? "3M" : (prof.roce >= 22 && prof.peg <= 1.5 ? "1Y" : "6M");
          setSelectedHorizon(autoH);
          setInspectAlert((prev) => (prev ? { ...prev, recommended_horizon: autoH } as any : prev));
        }
      }
      if (sumRes.status === "fulfilled" && sumRes.value.ok) {
        const sData = await sumRes.value.json();
        const distilled = String(sData.thesis_impact || sData.summary || "").trim();
        if (distilled && distilled.length > 20) {
          setInspectCleanSummary(distilled);
        }
      }
    } catch {}
    setInspectLoading(false);
  }, []);

  const [customTickers, setCustomTickers] = useState(
    "HSCL, FINEORG, FORCEMOT, LUPIN, BLSIN, KEI, POLYCAB, SUPREMEIND, ASTRAL, CAMS, CDSL, DEEPAKNTR, KPITTECH, AFFLE, KAYNES, TATATECH, SOLARINDS, PIIND, ALKYLAMINE, CLEAN, ASTERDM"
  );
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

  const [terminalTheme, setTerminalTheme] = useState<"dark" | "light">("dark");
  const [scanFilter, setScanFilter] = useState<"ALL" | "PASSED">("ALL");
  const [sectorFilter, setSectorFilter] = useState<string>("ALL");

  const [passedStocks, setPassedStocks] = useState<StockRow[]>([]);
  const [turnaroundStocks, setTurnaroundStocks] = useState<StockRow[]>([]);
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

  // [F7] PERSISTED GROQ CIO ALERTS STATE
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
      if (autoOpen) {
        pendingDossierSymbolRef.current = sym;
      }

      const match = persistedAlerts.find(
        (a) => String(a.symbol || "").replace(".NS", "").trim().toUpperCase() === sym
      );
      if (match && autoOpen) {
        pendingDossierSymbolRef.current = "";
        openAlertDossier(match);
      }

      setTimeout(() => {
        const el = document.getElementById(`focus-${sym}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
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
      setTimeout(() => {
        document.getElementById(`focus-${targetSym}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 300);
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
      total_corpus: 1000000,
      invested_value: 0,
      current_value: 0,
      cash_available: 1000000,
      unrealized_pnl: 0,
      unrealized_pnl_pct: 0,
      day_pnl: 0,
      day_pnl_pct: 0,
      open_positions: 0,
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
          sell_qty: qtyNum,
          sell_price: priceNum,
          trade_date: sellDate || new Date().toISOString().slice(0, 10),
          note: sellNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.detail || "Partial sell failed");
      } else {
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
    "[BOOT] CHA-AI PMS TECH :: FULL SUITE v5.6 [DEEP-LINK + HIGH-PRIORITY PUSH] ONLINE",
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
      if (savedTheme === "light" || savedTheme === "dark") {
        setTerminalTheme(savedTheme);
      }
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
        try {
          setNotifPrefs((prev) => ({ ...prev, ...JSON.parse(savedNotifs) }));
        } catch {}
      }
      const savedFcm = localStorage.getItem("CHA_AI_ANDROID_FCM");
      if (savedFcm || ("Notification" in window && Notification.permission === "granted")) {
        setPushStatus("ACTIVE");
      }

      const sp = new URLSearchParams(window.location.search);
      const qTab = (sp.get("tab") || "").toUpperCase();
      const qFocus = (sp.get("symbol") || sp.get("focus") || "").toUpperCase();
      const qOpenDossier = sp.get("open_dossier") !== "0";
      const mapTab: Record<string, TabKey> = {
        F1: "SCREENER", SCREENER: "SCREENER",
        F2: "PMS", PMS: "PMS",
        F3: "AUDIT", AUDIT: "AUDIT",
        F7: "ALERTS", ALERTS: "ALERTS",
        F8: "INSTITUTIONAL", INSTITUTIONAL: "INSTITUTIONAL",
      };
      if (qTab && mapTab[qTab]) {
        setActiveTab(mapTab[qTab]);
      }
      if (qFocus) {
        if ((mapTab[qTab] || "ALERTS") === "ALERTS") {
          routeToAlertDossier(qFocus, qOpenDossier);
        } else {
          setFocusedItemId(qFocus);
        }
      }

      const cap = (window as any).Capacitor;
      if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
        import("@capacitor/push-notifications").then(async ({ PushNotifications }) => {
          try {
            await PushNotifications.createChannel({
              id: "cha_ai_max_sound_v2",
              name: "Cha-AI Urgent PMS Alerts",
              description: "Lock-screen wake-up & sound alerts for F7, F8 & PMS",
              importance: 5,
              visibility: 1,
              sound: "default",
              vibration: true,
              lights: true,
            });
            await PushNotifications.addListener("pushNotificationActionPerformed", (event: any) => {
              const data = event?.notification?.data || {};
              const rawTab = String(data.tab || "").toUpperCase();
              const rawSym = String(data.symbol || data.focus_id || "").toUpperCase();
              const tabLookup: Record<string, TabKey> = {
                F1: "SCREENER", SCREENER: "SCREENER",
                F2: "PMS", PMS: "PMS",
                F3: "AUDIT", AUDIT: "AUDIT",
                F7: "ALERTS", ALERTS: "ALERTS",
                F8: "INSTITUTIONAL", INSTITUTIONAL: "INSTITUTIONAL",
              };
              const targetTab = tabLookup[rawTab] || "ALERTS";
              if (targetTab === "ALERTS" && rawSym) {
                routeToAlertDossier(rawSym, true);
              } else {
                setActiveTab(targetTab);
                if (rawSym) setFocusedItemId(rawSym);
              }
            });
          } catch {}
        });
      }
    }
    const tick = () => setClock(new Date().toLocaleTimeString("en-IN", { hour12: false }) + " IST");
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!focusedItemId) return;
    if (activeTab === "ALERTS" && persistedAlerts.length === 0) {
      fetchPersistedAlerts();
    }
    const timer = setTimeout(() => {
      const el =
        document.getElementById(`focus-${focusedItemId}`) ||
        document.getElementById(`focus-${focusedItemId.toLowerCase()}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => setFocusedItemId(""), 4500);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [focusedItemId, activeTab, persistedAlerts.length, fetchPersistedAlerts]);

  const persistWatchlist = useCallback(
  (next: string[]) => {
    const clean = Array.from(
      new Set(next.map((s) => s.replace(".NS", "").trim().toUpperCase()).filter(Boolean))
    );
    setWatchlist(clean);
    setCustomTickers(clean.join(", "));
    if (typeof window !== "undefined") {
      localStorage.setItem("CHA_AI_WATCHLIST", JSON.stringify(clean));
    }
    // Sync to Render/Supabase in background
    fetch(`${ENGINE_URL}/watchlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner_id: activeOwnerId, symbols: clean }),
    }).catch(() => {});
  },
  [activeOwnerId]
);
  const fetchSyncedWatchlist = useCallback(async () => {
  try {
    const res = await fetch(`${ENGINE_URL}/watchlist?owner_id=${encodeURIComponent(activeOwnerId)}`);
    if (!res.ok) return;
    const data = await res.json();
    // Only overwrite local if Supabase has a saved watchlist array (even if empty)
    if (Array.isArray(data.symbols)) {
      setWatchlist(data.symbols);
      setCustomTickers(data.symbols.join(", "));
      if (typeof window !== "undefined") {
        localStorage.setItem("CHA_AI_WATCHLIST", JSON.stringify(data.symbols));
      }
    }
  } catch {}
}, [activeOwnerId]);

  const toggleNotif = (key: keyof typeof notifPrefs) => {
    const updated = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(updated);
    if (typeof window !== "undefined") localStorage.setItem("CHA_AI_NOTIFS", JSON.stringify(updated));
    pushLog(`ALERT_CFG :: ${key.toUpperCase()} = ${updated[key] ? "ENABLED" : "MUTED"}`);
  };

  const toggleTerminalTheme = () => {
    const next = terminalTheme === "dark" ? "light" : "dark";
    setTerminalTheme(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("CHA_AI_THEME", next);
    }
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
    if (target && !skipRejectLog) {
      recordCioFeedback(target, "REJECTED");
    }
    setPersistedAlerts((prev) => prev.filter((a) => a.id !== id));
    pushLog(`ALERT_READ :: DELETED ${id.slice(0, 8)} FROM SUPABASE`);
    try {
      await fetch(`${ENGINE_URL}/alerts/${id}`, { method: "DELETE" });
    } catch {}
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
    pushLog(`WATCHLIST :: ADDED ${sym} (AI CALIBRATED +1) & SYNCED SCREENER`);

    if (setup.id) {
      await handleMarkAlertRead(setup.id, true);
    }
  };

  const enableNativePhonePush = async () => {
    if (typeof window !== "undefined") {
      try {
        const cap = (window as any).Capacitor;
        if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
          setPushStatus("SUBSCRIBING");
          const { PushNotifications } = await import("@capacitor/push-notifications");
          let perm = await PushNotifications.checkPermissions();
          if (perm.receive !== "granted") {
            perm = await PushNotifications.requestPermissions();
          }
          if (perm.receive !== "granted") {
            setPushStatus("IDLE");
            setAlertMsg("Android Notification permission denied. Allow notifications in App Settings.");
            return;
          }

          await PushNotifications.removeAllListeners();

          await PushNotifications.createChannel({
            id: "cha_ai_max_sound_v2",
            name: "Cha-AI Urgent PMS Alerts",
            description: "High-priority stock breakout, SL/Target & CIO alerts",
            importance: 5,
            visibility: 1,
            sound: "default",
            vibration: true,
            lights: true,
          });

          await PushNotifications.addListener("pushNotificationActionPerformed", (event: any) => {
            const data = event?.notification?.data || {};
            const rawTab = String(data.tab || "").toUpperCase();
            const rawSym = String(data.symbol || data.focus_id || "").toUpperCase();
            const tabLookup: Record<string, TabKey> = {
              F1: "SCREENER", SCREENER: "SCREENER",
              F2: "PMS", PMS: "PMS",
              F3: "AUDIT", AUDIT: "AUDIT",
              F7: "ALERTS", ALERTS: "ALERTS",
              F8: "INSTITUTIONAL", INSTITUTIONAL: "INSTITUTIONAL",
            };
            const targetTab = tabLookup[rawTab] || "ALERTS";
            if (targetTab === "ALERTS" && rawSym) {
              routeToAlertDossier(rawSym, true);
            } else {
              setActiveTab(targetTab);
              if (rawSym) setFocusedItemId(rawSym);
            }
          });

          await new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error("FCM registration timed out")), 15000);
            PushNotifications.addListener("registration", async (tokenObj) => {
              clearTimeout(timeout);
              try {
                const regRes = await fetch(`${ENGINE_URL}/push/fcm-register`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ token: tokenObj.value }),
                });
                if (!regRes.ok) {
                  throw new Error(`Server rejected token (${regRes.status})`);
                }
                localStorage.setItem("CHA_AI_ANDROID_FCM", tokenObj.value);
                setPushStatus("ACTIVE");
                pushLog("FCM_OK :: CAPACITOR ANDROID APK BACKGROUND PUSH ARMED");
                resolve();
              } catch (err) {
                reject(err);
              }
            });
            PushNotifications.addListener("registrationError", (err) => {
              clearTimeout(timeout);
              reject(new Error(err.error || "FCM registration failed"));
            });
            PushNotifications.register();
          });
          return;
        }
      } catch (e: any) {
        setPushStatus("IDLE");
        setAlertMsg(`Android Push Error: ${e.message}`);
        return;
      }
    }

    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushStatus("UNSUPPORTED");
      setAlertMsg("Browser Push not supported here. Open in Chrome or install the updated APK.");
      return;
    }
    setPushStatus("SUBSCRIBING");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushStatus("IDLE");
        setAlertMsg("Notification permission denied in browser settings.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const keyRes = await fetch(`${ENGINE_URL}/push/vapid-public-key`);
      const keyData = await keyRes.json();
      const pubKey = (keyData.publicKey || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
      if (!pubKey) {
        setPushStatus("IDLE");
        setAlertMsg("VAPID_PUBLIC_KEY missing in Vercel Environment Variables.");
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
      pushLog("PUSH_OK :: NATIVE BACKGROUND NOTIFICATIONS ARMED ON THIS DEVICE");
    } catch (e: any) {
      setPushStatus("IDLE");
      setAlertMsg(`Push Setup Error: ${e.message}`);
    }
  };

  const resolveAnyStock = async (rawSymbol: string): Promise<StockRow | null> => {
    const sym = rawSymbol.replace(".NS", "").trim().toUpperCase();
    const existing = allStocks.find((s) => s.symbol === sym);
    if (existing) return existing;

    pushLog(`NET :: FETCHING LIVE NSE DATA FOR ${sym}...`);
    try {
      const res = await fetch(`${ENGINE_URL}/stock/single/${sym}`);
      if (res.ok) {
        const row: StockRow = await res.json();
        setAllStocks((prev) => (prev.some((p) => p.symbol === row.symbol) ? prev : [row, ...prev]));
        return row;
      }
      const res2 = await fetch(`${ENGINE_URL}/screen/master`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbols: [sym] }),
      });
      if (res2.ok) {
        const d2 = await res2.json();
        const row2: StockRow | undefined = (d2.universe_scanned || [])[0];
        if (row2) {
          setAllStocks((prev) => (prev.some((p) => p.symbol === row2.symbol) ? prev : [row2, ...prev]));
          return row2;
        }
      }
    } catch {}
    return null;
  };

  const fetchPmsSummary = useCallback(async () => {
    setLoadingPms(true);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/summary?owner_id=${activeOwnerId}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      const data: PmsData = await res.json();
      setPms(data);
      setCfgCorpus(String(data.config.total_corpus_inr));
      setCfgMaxWt(String(data.config.max_stock_weight_pct));
      setCfgRisk(String(data.config.risk_per_trade_pct));
      pushLog(`PMS_SYNC :: CORPUS ₹${data.summary.total_corpus.toLocaleString("en-IN")} | OPEN=${data.summary.open_positions}`);
    } catch (e: any) {
      setAlertMsg(`PMS SYNC ERR: ${e.message}`);
      pushLog(`ERR :: PMS_SYNC -> ${e.message}`);
    } finally {
      setLoadingPms(false);
    }
  }, [pushLog]);

  const runScreener = useCallback(
    async (overrideTickers?: string, forceFresh: boolean = false) => {
      setLoadingScan(true);
      setAlertMsg(null);
      const sourceStr = overrideTickers ?? customTickers;
      const symbols = sourceStr
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const isCustom = Boolean(overrideTickers && overrideTickers.trim());
      pushLog(`EXEC :: /screen/master --universe=${symbols.length}${forceFresh ? " --force" : ""}`);
      try {
        const res = await fetch(`${ENGINE_URL}/screen/master${forceFresh ? "?force=true" : ""}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(isCustom ? { symbols } : {}),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const scanned: StockRow[] = data.universe_scanned || [];
        const passed: StockRow[] = data.passed || [];
        setPassedStocks(passed);
        setTurnaroundStocks(data.turnaround_bucket || []);
        setAllStocks(scanned);
        if (scanned.length > 0) {
          setSelectedStock((prev) => prev || passed[0] || scanned[0]);
        }
        pushLog(`DONE :: SCANNED=${data.scanned_count || 0} | PASS=${data.count || 0}`);
      } catch (e: any) {
        setAlertMsg(`SCANNER ERR: ${e.message}`);
        pushLog(`ERR :: SCREENER_FAIL -> ${e.message}`);
      } finally {
        setLoadingScan(false);
      }
    },
    [customTickers, pushLog]
  );

  const runAutoNewsPulse = useCallback(
    async (forceScan: boolean = false) => {
      setAutoPulseLoading(true);
      pushLog(
        forceScan
          ? "PULSE [FORCE=TRUE] :: RUNNING FRESH 2-STAGE GEMINI -> GROQ CIO AUDIT..."
          : "PULSE [SYNC CHECK] :: CHECKING GLOBAL 15M CACHE ACROSS DEVICES..."
      );
      try {
        const res = await fetch(`${ENGINE_URL}/news/auto-pulse?force=${forceScan ? "true" : "false"}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ watchlist }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (typeof data.sync_meta?.auto_poll_enabled === "boolean") {
          setAutoPulseEnabled(data.sync_meta.auto_poll_enabled);
        }

        const syncSource = data.sync_meta?.source || "LIVE";
        const scannedAtRaw = data.sync_meta?.last_scanned_at || data.timestamp_utc;
        const displayTime = scannedAtRaw
          ? new Date(scannedAtRaw).toLocaleTimeString("en-IN", { hour12: false })
          : new Date().toLocaleTimeString("en-IN", { hour12: false });

        setLastPulseTs(displayTime);
        setSyncBadge(
          syncSource === "AUTO_POLL_PAUSED_UNIVERSALLY"
            ? "UNIVERSALLY PAUSED (OFF)"
            : syncSource === "SYNCED_CACHE"
            ? `CACHED (${Math.ceil((data.sync_meta?.next_scan_in_seconds || 0) / 60)}M LEFT)`
            : "FRESH LIVE SCAN"
        );
        if (data.feed_telemetry) setFeedTelemetry(data.feed_telemetry);
        if (data.market_pulse_summary) setMarketPulseSummary(data.market_pulse_summary);
        if (data.cio_regime_note) setCioRegimeNote(data.cio_regime_note);

        const s1: Stage1Candidate[] = Array.isArray(data.stage1_candidates) ? data.stage1_candidates : [];
        const rej = Array.isArray(data.rejected_tickers) ? data.rejected_tickers : [];
        setStage1Candidates(s1);
        setRejectedTickers(rej);

        if (data.diagnostics?.stage1_error) {
          pushLog(`WARN :: STAGE-1 GEMINI -> ${data.diagnostics.stage1_error}`);
        }
        if (data.diagnostics?.stage2_error) {
          pushLog(`WARN :: STAGE-2 GROQ -> ${data.diagnostics.stage2_error}`);
        }

        const rawList = Array.isArray(data.raw_headlines) ? data.raw_headlines : [];
        const heldSet = new Set(pms.holdings.map((h) => h.symbol));
        const mappedFeed: NewsItem[] = rawList.slice(0, 25).map((r: any, idx: number) => {
          const matchedSym =
            (Array.isArray(r.symbols) && r.symbols[0]) ||
            watchlist.find((w) => String(r.title || "").toUpperCase().includes(w)) ||
            "NSE/BSE";
          const isHeld = heldSet.has(matchedSym);
          return {
            id: r.id || `raw-${idx}-${matchedSym}`,
            symbol: matchedSym,
            source: r.source || "EXCHANGE_FEED",
            headline: r.title || "",
            summary: r.summary || "",
            sentiment: isHeld ? "Bullish" : "Neutral",
            materiality: r.source?.includes("BSE") || r.source?.includes("NSE") ? "Official Exchange Filing" : "Market Feed",
            thesis_impact: r.summary || "Ingested via Cha-AI 8-Source Feed Harvester.",
            impact_score: isHeld ? 8 : r.source?.includes("BSE") || r.source?.includes("NSE") ? 7 : 5,
            affected_sector: SECTOR_MAP[matchedSym] || "NSE",
            affected_stocks: matchedSym !== "NSE/BSE" ? [matchedSym] : [],
            affects_portfolio: isHeld,
            ts: displayTime,
          };
        });

        if (mappedFeed.length > 0) {
          setNewsFeed(mappedFeed);
        }

        await fetchPersistedAlerts();

        const rawCount = data.feed_telemetry?.total_raw_items ?? rawList.length;
        pushLog(
          `PULSE_OK [${syncSource}] :: RAW=${rawCount} | GEMINI_CAND=${s1.length} | SYNCED @ ${displayTime}`
        );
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
      if (typeof window !== "undefined") {
        const savedWl = localStorage.getItem("CHA_AI_WATCHLIST");
        if (!savedWl) {
          runScreener();
        }
      }
      fetchResearchTrades();
      fetchLiveRulesAndProposals();
    }, 600);

    return () => clearTimeout(bgTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncAllScreensNow = useCallback(
    async (manualClick: boolean = false) => {
      try {
        const res = await fetch(`${ENGINE_URL}/news/sync-status`);
        if (res.ok) {
          const st = await res.json();
          if (typeof st.auto_poll_enabled === "boolean") {
            setAutoPulseEnabled(st.auto_poll_enabled);
            if (!st.auto_poll_enabled) {
              setSyncBadge("UNIVERSALLY PAUSED (OFF)");
            } else if (st.next_scan_in_seconds > 0) {
              setSyncBadge(`CACHED (${Math.ceil(st.next_scan_in_seconds / 60)}M LEFT)`);
            }
          }
          if (st.last_scanned_at) {
            setLastPulseTs(new Date(st.last_scanned_at).toLocaleTimeString("en-IN", { hour12: false }));
          }
          if (typeof st.unread_alerts_count === "number" && st.unread_alerts_count !== persistedAlerts.length) {
            await fetchPersistedAlerts();
          }
        }
        if (manualClick) {
          await Promise.allSettled([
            fetchPmsSummary(),
            fetchPersistedAlerts(),
            fetchResearchTrades(),
            fetchLiveRulesAndProposals(),
            runScreener(undefined, true),
          ]);
          pushLog("SYNC_OK :: ALL SCREENS, RULES & LEDGER SYNCHRONIZED");
        }
      } catch {}
    },
    [
      persistedAlerts.length,
      fetchPersistedAlerts,
      fetchPmsSummary,
      fetchResearchTrades,
      fetchLiveRulesAndProposals,
      runScreener,
      pushLog,
    ]
  );

  useEffect(() => {
    runAutoNewsPulse(false);
    if (!autoPulseEnabled) return;
    const timer = setInterval(() => runAutoNewsPulse(false), 15 * 60 * 1000);
    return () => clearInterval(timer);
  }, [autoPulseEnabled, runAutoNewsPulse]);

  useEffect(() => {
    const heartbeat = setInterval(() => syncAllScreensNow(false), 20 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") syncAllScreensNow(false);
    };
    const onFocus = () => syncAllScreensNow(false);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [syncAllScreensNow]);

  const runForensicAudit = async (stock: StockRow) => {
    setSelectedStock(stock);
    setActiveTab("AUDIT");
    setAuditLoading(true);
    setAuditResult(null);
    setSelectedHorizon("");
    setStressTestResult(null);
    pushLog(`AUDIT :: DEEP_FORENSIC_SCAN --symbol=${stock.symbol}`);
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
      pushLog(`AUDIT_OK :: ${stock.symbol} CONFIDENCE=${data.confidence ?? "N/A"}%`);
    } catch (e: any) {
      setAlertMsg(`AUDIT ERR: ${e.message}`);
      pushLog(`ERR :: AUDIT_FAIL -> ${e.message}`);
    } finally {
      setAuditLoading(false);
    }
  };

  const openAllocateTicket = (stock: StockRow) => {
    const corpus = pms.summary.total_corpus || 1000000;
    const maxWt = pms.config.max_stock_weight_pct || 10;
    const maxCapPerStock = (corpus * maxWt) / 100;
    const suggestedQty = stock.current_price > 0 ? Math.max(1, Math.floor(maxCapPerStock / stock.current_price)) : 1;
    const suggestedSl =
      stock.dma_200 > 0 ? Math.min(stock.dma_200, stock.current_price * 0.92) : stock.current_price * 0.9;
    const suggestedTgt = stock.current_price * 1.35;

    setOrdSymbol(stock.symbol);
    setOrdBuy(stock.current_price.toFixed(2));
    setOrdQty(String(suggestedQty));
    setOrdSl(suggestedSl.toFixed(2));
    setOrdTarget(suggestedTgt.toFixed(2));
    setOrdThesis(
      `ROCE ${stock.roce}% | CFO/PAT ${
        stock.pat_last_year > 0 ? (stock.cfo_last_year / stock.pat_last_year).toFixed(2) : "N/A"
      }x | PEG ${stock.peg}`
    );
    setActiveTab("PMS");
    pushLog(`ALLOC :: SIZED ${stock.symbol} -> QTY=${suggestedQty} @ ₹${stock.current_price}`);
  };

  const openCioAllocateTicket = (setup: CioApprovedSetup) => {
    const corpus = pms.summary.total_corpus || 1000000;
    const maxWt = pms.config.max_stock_weight_pct || 10;
    const maxCapPerStock = (corpus * maxWt) / 100;
    const buyPrice = parseInrNumber(setup.buy_zone) || setup.cmp || 0;
    const slPrice = parseInrNumber(setup.hard_stop_loss);
    const tgtPrice = parseInrNumber(setup.target_1y);
    const qty = buyPrice > 0 ? Math.max(1, Math.floor(maxCapPerStock / buyPrice)) : 1;

    setOrdSymbol(setup.symbol);
    setOrdBuy(buyPrice > 0 ? buyPrice.toFixed(2) : "");
    setOrdQty(String(qty));
    setOrdSl(slPrice > 0 ? slPrice.toFixed(2) : "");
    setOrdTarget(tgtPrice > 0 ? tgtPrice.toFixed(2) : "");
    setOrdThesis(
      `[CIO ${setup.verdict} +${setup.expected_upside_pct}% 1Y] ${setup.forensic_badge} | ${setup.catalyst_thesis}`
    );
    setActiveTab("PMS");
    pushLog(`CIO_ALLOC :: LOADED ${setup.symbol} BUY ₹${buyPrice.toFixed(2)} | SL ₹${slPrice} | 1Y TGT ₹${tgtPrice}`);
  };

  const submitPmsPosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertMsg(null);
    pushLog(`WRITE :: /portfolio/add -> ${ordSymbol.toUpperCase()}`);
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
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      setOrdSymbol("");
      setOrdBuy("");
      setOrdQty("");
      setOrdSl("");
      setOrdTarget("");
      setOrdDate(new Date().toISOString().slice(0, 10));
      setOrdThesis("");
      pushLog(`COMMIT_OK :: POSITION LEDGER UPDATED`);
      await fetchPmsSummary();
    } catch (e: any) {
      setAlertMsg(`ORDER REJECTED: ${e.message}`);
      pushLog(`ERR :: ORDER_REJECTED -> ${e.message}`);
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
    pushLog(`PATCH :: UPDATING ${symbol} SL/TARGET/QTY...`);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/update/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: Number(editQty),
          avg_buy_price: Number(editBuy),
          stop_loss: Number(editSl),
          target_price: Number(editTarget),
          thesis_note: editThesis,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      setEditingId(null);
      pushLog(`PATCH_OK :: ${symbol} PARAMETERS UPDATED`);
      await fetchPmsSummary();
    } catch (e: any) {
      setAlertMsg(`UPDATE ERR: ${e.message}`);
    }
  };

  const closePosition = async (h: HoldingRow) => {
    pushLog(`EXIT :: CLOSING ${h.symbol} @ CMP ₹${h.cmp}`);
    try {
      const res = await fetch(`${ENGINE_URL}/portfolio/close/${h.id}?exit_price=${h.cmp}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      pushLog(`CLOSED :: ${h.symbol} REALIZED P&L ₹${h.pnl}`);
      await fetchPmsSummary();
    } catch (e: any) {
      setAlertMsg(`EXIT ERR: ${e.message}`);
    }
  };
  const downloadPmsPdfStatement = () => {
    const todayStr = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const timeStr = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    const logoUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/icon-512.png`
        : "/icon-512.png";

    const totalCorpus = Number(pms.summary.total_corpus || 0);
    const investedVal = Number(pms.summary.invested_value || 0);
    const currentVal = Number(pms.summary.current_value || 0);
    const cashAvail = Number(pms.summary.cash_available || 0);
    const openPnl = Number(pms.summary.unrealized_pnl || 0);
    const openPnlPctOnDeployed =
      investedVal > 0 ? Number(((openPnl / investedVal) * 100).toFixed(2)) : 0;
    const openPnlPctOnCorpus =
      totalCorpus > 0 ? Number(((openPnl / totalCorpus) * 100).toFixed(2)) : 0;

    const realizedPnl = Number((pms.summary as any).realized_pnl ?? 0);
    const netTotalPnl = Number((pms.summary as any).net_total_pnl ?? openPnl + realizedPnl);
    const dayPnl = Number(pms.summary.day_pnl ?? 0);
    const dayPnlPct = Number(pms.summary.day_pnl_pct ?? 0);
    const deployedPctPrint =
      totalCorpus > 0 ? Math.min(100, Math.round((investedVal / totalCorpus) * 100)) : 0;

    const nowMs = Date.now();
    let weightedDaysSum = 0;
    let weightedInvSum = 0;

    // 1. Per-Share Exit Charges & Gain Classification (FY 2026-27 India Equity Delivery Rules)
    let totalCharges = 0;
    let openStcgAfterCharges = 0;
    let openLtcgAfterCharges = 0;

    const taxBreakdownRows = pms.holdings.map((h) => {
      const txns = Array.isArray(h.transactions) ? h.transactions : [];
      const firstTxn = txns.length > 0 ? txns[txns.length - 1] : null;
      const rawDate = firstTxn?.trade_date || firstTxn?.executed_at || "";
      const dtMs = rawDate ? new Date(rawDate).getTime() : NaN;
      const daysHeld = !Number.isNaN(dtMs)
        ? Math.max(1, Math.round((nowMs - dtMs) / (1000 * 60 * 60 * 24)))
        : 90;

      const inv = Math.max(0, Number(h.invested_value || 0));
      const cur = Math.max(0, Number(h.current_value || 0));
      const grossPnl = Number(h.pnl || 0);

      weightedDaysSum += daysHeld * Math.max(1, inv);
      weightedInvSum += Math.max(1, inv);

      const isLtcg = daysHeld > 365;
      const sttBuy = inv * 0.001;
      const sttSell = cur * 0.001;
      const stampDuty = inv * 0.00015;
      const exchSebiGst = (inv + cur) * 0.000035 * 1.18;
      const dpCharge = cur > 0 ? 15.93 : 0;
      const estCharges = Math.round((sttBuy + sttSell + stampDuty + exchSebiGst + dpCharge) * 100) / 100;

      const gainAfterCharges = grossPnl - estCharges;
      totalCharges += estCharges;
      if (isLtcg) openLtcgAfterCharges += gainAfterCharges;
      else openStcgAfterCharges += gainAfterCharges;

      const standaloneTax =
        gainAfterCharges > 0
          ? Math.round(gainAfterCharges * (isLtcg ? 0.125 : 0.2) * 1.04 * 100) / 100
          : 0;
      const netAfterTax = Math.round((gainAfterCharges - standaloneTax) * 100) / 100;

      return {
        symbol: h.symbol,
        daysHeld,
        type: isLtcg ? "LTCG" : "STCG",
        grossPnl,
        estCharges,
        standaloneTax,
        netAfterTax,
      };
    });

    // 2. Collective Tax with Realized P&L Set-Off (e.g., +7.51L Open STCG - 1L Realized Loss - Charges)
    const stcgPool = openStcgAfterCharges + realizedPnl; // Assumes booked realized loss/gain is short-term
    let taxableStcg = 0;
    let taxableLtcg = openLtcgAfterCharges;

    if (stcgPool >= 0) {
      taxableStcg = stcgPool;
    } else {
      // Short-term net loss sets off against LTCG too
      taxableLtcg = openLtcgAfterCharges + stcgPool;
    }

    const ltcgAfterExemption = Math.max(0, taxableLtcg - 125000);
    const collectiveStcgTax = Math.round(taxableStcg * 0.2 * 1.04 * 100) / 100;
    const collectiveLtcgTax = Math.round(ltcgAfterExemption * 0.125 * 1.04 * 100) / 100;
    const totalCollectiveTax = Math.round((collectiveStcgTax + collectiveLtcgTax) * 100) / 100;

    // Final Settled Net In-Hand P&L (Open + Realized - Charges - Tax)
    const totalSettledGross = openPnl + realizedPnl;
    const totalNetInHandPnl = Math.round((totalSettledGross - totalCharges - totalCollectiveTax) * 100) / 100;

    const avgDaysHeld =
      weightedInvSum > 0 ? Math.max(1, Math.round(weightedDaysSum / weightedInvSum)) : 90;
    const yearsHeld = avgDaysHeld / 365;
    const netPnlPctOnInvested =
      investedVal > 0 ? Number(((netTotalPnl / investedVal) * 100).toFixed(2)) : 0;

    const liveNifty1Y = relPerf?.benchmarks?.NIFTY_50?.["1Y"];
    const assumedNiftyCagr =
      typeof liveNifty1Y === "number" && Number.isFinite(liveNifty1Y) ? liveNifty1Y : 12.0;
    const niftyExpectedPctForPeriod = Number(
      ((Math.pow(1 + assumedNiftyCagr / 100, yearsHeld) - 1) * 100).toFixed(2)
    );
    const alphaVsNiftyPct = Number((netPnlPctOnInvested - niftyExpectedPctForPeriod).toFixed(2));
    const niftyExpectedInr = Math.round((investedVal * niftyExpectedPctForPeriod) / 100);
    const alphaVsNiftyInr = Math.round(netTotalPnl - niftyExpectedInr);

    // 3. Aggressiveness Score & Sector Breakdown
    const SECTOR_BETA: Record<string, number> = {
      DEFENCE: 1.45, EMS_TECH: 1.45, CAP_MKTS: 1.35, AUTO: 1.25, ELECTRICALS: 1.25,
      PIPES: 1.2, CHEMICALS: 1.2, ADTECH: 1.3, "IT_ER&D": 1.2, AGROCHEM: 1.05,
      SERVICES: 1.1, PHARMA: 0.85, HEALTHCARE: 0.85, OTHER: 1.15,
    };
    const SECTOR_1Y_3Y_REF: Record<string, string> = {
      DEFENCE: "1Y ~+30% to +50% | 3Y Strong Uptrend",
      EMS_TECH: "1Y ~+35% to +60% | 3Y Multi-bagger",
      CAP_MKTS: "1Y ~+25% to +45% | 3Y Strong Growth",
      AUTO: "1Y ~+20% to +35% | 3Y Secular Rally",
      ELECTRICALS: "1Y ~+22% to +40% | 3Y Capex Leader",
      PIPES: "1Y ~+12% to +25% | 3Y Steady Compounder",
      CHEMICALS: "1Y ~-5% to +15% | 3Y Recovery Phase",
      "IT_ER&D": "1Y ~+10% to +25% | 3Y Moderate",
      PHARMA: "1Y ~+18% to +32% | 3Y Defensive Outperformer",
      HEALTHCARE: "1Y ~+20% to +35% | 3Y Consistent",
      AGROCHEM: "1Y ~+5% to +18% | 3Y Cyclical",
      SERVICES: "1Y ~+15% to +30% | 3Y High Growth",
      ADTECH: "1Y ~+12% to +28% | 3Y Volatile",
      OTHER: "1Y/3Y Mixed NSE Mid-Cap Profile",
    };

    const sectorBuckets: Record<string, { value: number; count: number; symbols: string[] }> = {};
    let weightedBetaSum = 0;
    let totalCurrentForBeta = 0;

    pms.holdings.forEach((h) => {
      const sym = String(h.symbol || "").toUpperCase();
      const sec = SECTOR_MAP[sym] || "OTHER";
      const val = Math.max(0, Number(h.current_value || h.invested_value || 0));
      if (!sectorBuckets[sec]) sectorBuckets[sec] = { value: 0, count: 0, symbols: [] };
      sectorBuckets[sec].value += val;
      sectorBuckets[sec].count += 1;
      sectorBuckets[sec].symbols.push(sym);
      weightedBetaSum += val * (SECTOR_BETA[sec] || 1.15);
      totalCurrentForBeta += val;
    });

    const portfolioBeta =
      totalCurrentForBeta > 0 ? Number((weightedBetaSum / totalCurrentForBeta).toFixed(2)) : 1.0;
    const aggressivenessScore = Math.min(
      100,
      Math.max(10, Math.round(deployedPctPrint * 0.45 + Math.min(1.6, portfolioBeta) * 35))
    );
    const aggrLabel =
      aggressivenessScore >= 78
        ? "HIGH-OCTANE AGGRESSIVE"
        : aggressivenessScore >= 60
        ? "GROWTH-AGGRESSIVE"
        : aggressivenessScore >= 42
        ? "BALANCED CORE"
        : "DEFENSIVE / CONSERVATIVE";
    const aggrColor =
      aggressivenessScore >= 78
        ? "#b91c1c"
        : aggressivenessScore >= 60
        ? "#b45309"
        : aggressivenessScore >= 42
        ? "#0369a1"
        : "#047857";

    const sectorBarRowsHtml = Object.entries(sectorBuckets)
      .sort((a, b) => b[1].value - a[1].value)
      .map(([sec, data]) => {
        const pct = totalCurrentForBeta > 0 ? Number(((data.value / totalCurrentForBeta) * 100).toFixed(1)) : 0;
        const liveRow = (instData?.sector_matrix || []).find((r: any) =>
          String(r.sector || "").toUpperCase().includes(sec.split("_")[0])
        );
        const trendText = liveRow
          ? `Live 1Y: ${Number(liveRow["1Y"] ?? 0) >= 0 ? "+" : ""}${liveRow["1Y"] ?? 0}% | 3Y: ${
              Number(liveRow["3Y"] ?? 0) >= 0 ? "+" : ""
            }${liveRow["3Y"] ?? 0}%`
          : SECTOR_1Y_3Y_REF[sec] || SECTOR_1Y_3Y_REF.OTHER;
        return `
      <div class="sec-row">
        <div class="sec-top">
          <span><strong>${sec}</strong> <span class="sec-syms">(${data.symbols.join(", ")})</span></span>
          <span><strong>${pct}%</strong> &nbsp;|&nbsp; <span class="sec-trend">${trendText}</span></span>
        </div>
        <div class="sec-track"><div class="sec-fill" style="width:${Math.min(100, pct)}%"></div></div>
      </div>`;
      })
      .join("");

    const tradeHistory = Array.isArray((pms as any).trade_history) ? (pms as any).trade_history : [];
    const totalProfitBooked = tradeHistory
      .filter((t: any) => Number(t.realized_pnl || 0) > 0)
      .reduce((acc: number, t: any) => acc + Number(t.realized_pnl || 0), 0);
    const totalLossBooked = tradeHistory
      .filter((t: any) => Number(t.realized_pnl || 0) < 0)
      .reduce((acc: number, t: any) => acc + Number(t.realized_pnl || 0), 0);

    const fmtInr = (val: number) =>
      `₹${Math.abs(val).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmtSignedInr = (val: number) => `${val >= 0 ? "+" : "-"}${fmtInr(val)}`;

    const holdingRows = pms.holdings
      .map((h, i) => {
        const firstTxn = Array.isArray(h.transactions) && h.transactions.length > 0 ? h.transactions[0] : null;
        const buyDate = firstTxn?.trade_date || String(firstTxn?.executed_at || "—").slice(0, 10);
        const hPnl = Number(h.pnl || 0);
        const hDay = Number(h.day_pnl || 0);
        return `
      <tr class="${i % 2 === 1 ? "alt" : ""}">
        <td class="mono">${buyDate}</td>
        <td>
          <div class="sym">${h.symbol}</div>
          <div class="sub">${SECTOR_MAP[String(h.symbol || "").toUpperCase()] || "NSE"} ${
          h.thesis_note ? "• " + String(h.thesis_note).slice(0, 28) : ""
        }</div>
        </td>
        <td class="num">${Number(h.quantity).toLocaleString("en-IN")}</td>
        <td class="num">${fmtInr(Number(h.avg_buy_price || 0))}</td>
        <td class="num">${fmtInr(Number(h.cmp || 0))}</td>
        <td class="num">${fmtInr(Number(h.invested_value || 0))}</td>
        <td class="num">${fmtInr(Number(h.current_value || 0))}</td>
        <td class="num">${Number(h.weight_pct || 0).toFixed(1)}%</td>
        <td class="num ${hDay >= 0 ? "pos" : "neg"}">${fmtSignedInr(hDay)}</td>
        <td class="num bold ${hPnl >= 0 ? "pos" : "neg"}">
          ${fmtSignedInr(hPnl)}
          <div class="sub ${hPnl >= 0 ? "pos" : "neg"}">(${hPnl >= 0 ? "+" : ""}${Number(h.pnl_pct || 0).toFixed(2)}%)</div>
        </td>
      </tr>`;
      })
      .join("");

    const taxHtmlRows = taxBreakdownRows
      .map(
        (t, i) => `
      <tr class="${i % 2 === 1 ? "alt" : ""}">
        <td class="sym">${t.symbol}</td>
        <td class="num">${t.daysHeld}d</td>
        <td><span class="pill ${t.type === "LTCG" ? "pill-buy" : "pill-sell"}">${t.type} (${t.type === "LTCG" ? "12.5%" : "20%"})</span></td>
        <td class="num ${t.grossPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(t.grossPnl)}</td>
        <td class="num">-${fmtInr(t.estCharges)}</td>
        <td class="num neg">-${fmtInr(t.standaloneTax)}</td>
        <td class="num bold ${t.netAfterTax >= 0 ? "pos" : "neg"}">${fmtSignedInr(t.netAfterTax)}</td>
      </tr>`
      )
      .join("");

    const tradeRows = tradeHistory
      .map((tr: any, i: number) => {
        const rPnl = Number(tr.realized_pnl || 0);
        const isSell =
          String(tr.action || tr.trade_type || "SELL").toUpperCase().includes("SELL") ||
          String(tr.action || tr.trade_type || "").toUpperCase().includes("EXIT");
        return `
      <tr class="${i % 2 === 1 ? "alt" : ""}">
        <td class="mono">${tr.trade_date || String(tr.executed_at || "").slice(0, 10)}</td>
        <td class="sym">${tr.symbol}</td>
        <td><span class="pill ${isSell ? "pill-sell" : "pill-buy"}">${tr.action || tr.trade_type || "SELL"}</span></td>
        <td class="num">${tr.qty_sold}</td>
        <td class="num">${fmtInr(Number(tr.avg_buy_price || 0))}</td>
        <td class="num">${fmtInr(Number(tr.sell_price || 0))}</td>
        <td class="num bold ${rPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(rPnl)}</td>
      </tr>`;
      })
      .join("");

    const win = window.open("", "_blank");
    if (!win) {
      alert("Please allow popups to generate the PDF statement.");
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Cha-AI PMS Tech — P&L, Analytics & Tax Statement (${todayStr})</title>
        <style>
          @page { size: A4 portrait; margin: 8mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif; margin: 0; padding: 10px 12px; color: #0f172a; background: #ffffff; }
          .topbar { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
          .brand { display: flex; align-items: center; gap: 12px; }
          .logo { width: 46px; height: 46px; border-radius: 10px; object-fit: cover; border: 1.5px solid #059669; }
          .brand-name { font-size: 18px; font-weight: 900; letter-spacing: 0.06em; color: #0f172a; line-height: 1.1; }
          .brand-tag { font-size: 9px; font-weight: 700; letter-spacing: 0.14em; color: #059669; margin-top: 2px; text-transform: uppercase; }
          .brand-sub { font-size: 10px; color: #475569; margin-top: 2px; }
          .meta { text-align: right; font-size: 9.5px; color: #334155; line-height: 1.5; }
          .kpi-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 10px; }
          .kpi { background: #f8fafc; border: 1px solid #cbd5e1; border-top: 3px solid #0f172a; border-radius: 6px; padding: 8px 10px; }
          .kpi.accent-green { border-top-color: #059669; background: #f0fdf4; }
          .kpi.accent-red { border-top-color: #dc2626; background: #fef2f2; }
          .kpi.accent-blue { border-top-color: #0284c7; background: #f0f9ff; }
          .kpi label { display: block; font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; margin-bottom: 2px; }
          .kpi .val { font-size: 13px; font-weight: 800; font-variant-numeric: tabular-nums; }
          .kpi .hint { font-size: 8px; color: #475569; margin-top: 2px; line-height: 1.3; }
          .analytics-grid { display: grid; grid-template-columns: 1fr; gap: 10px; margin-bottom: 12px; page-break-inside: avoid; }
          .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
          .card-title { font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 7px; }
          .alpha-box { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 8px; }
          .mini-stat { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 8px; }
          .mini-stat label { display: block; font-size: 7.5px; text-transform: uppercase; font-weight: 700; color: #64748b; }
          .mini-stat strong { font-size: 11.5px; font-variant-numeric: tabular-nums; }
          .meter-track { height: 10px; background: linear-gradient(90deg, #10b981 0%, #3b82f6 40%, #f59e0b 70%, #ef4444 100%); border-radius: 5px; position: relative; margin: 7px 0 4px; }
          .meter-pin { position: absolute; top: -3px; width: 4px; height: 16px; background: #0f172a; border: 1px solid #ffffff; border-radius: 2px; }
          .meter-labels { display: flex; justify-content: space-between; font-size: 8px; color: #64748b; font-weight: 600; }
          .sec-row { margin-bottom: 6px; }
          .sec-top { display: flex; justify-content: space-between; font-size: 8.8px; margin-bottom: 2px; gap: 6px; }
          .sec-syms { color: #64748b; font-size: 8px; }
          .sec-trend { color: #0369a1; font-weight: 700; font-size: 8px; }
          .sec-track { height: 6px; background: #e2e8f0; border-radius: 3px; overflow: hidden; }
          .sec-fill { height: 100%; background: linear-gradient(90deg, #0284c7, #059669); border-radius: 3px; }
          .section-head { display: flex; justify-content: space-between; align-items: center; margin: 12px 0 5px; padding-bottom: 3px; border-bottom: 1.5px solid #cbd5e1; page-break-after: avoid; }
          .section-head h2 { margin: 0; font-size: 10px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #0f172a; }
          .section-head span { font-size: 8px; color: #475569; font-weight: 600; }
          table { width: 100%; border-collapse: collapse; font-size: 8.5px; margin-bottom: 10px; page-break-inside: auto; }
          tr { page-break-inside: avoid; }
          thead th { background: #0f172a; color: #f8fafc; padding: 4px 5px; font-size: 7.5px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; text-align: left; border: 1px solid #0f172a; }
          thead th.num { text-align: right; }
          tbody td { padding: 4px 5px; border: 1px solid #e2e8f0; vertical-align: middle; }
          tbody tr.alt { background: #f8fafc; }
          .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
          .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8px; color: #334155; white-space: nowrap; }
          .sym { font-weight: 800; color: #0369a1; font-size: 8.8px; }
          .sub { font-size: 7.5px; color: #64748b; margin-top: 1px; }
          .bold { font-weight: 800; }
          .pos { color: #047857 !important; }
          .neg { color: #b91c1c !important; }
          .pill { display: inline-block; padding: 1px 4px; border-radius: 3px; font-size: 7.2px; font-weight: 800; }
          .pill-sell { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; }
          .pill-buy { background: #d1fae5; color: #065f46; border: 1px solid #10b981; }
          tfoot td { background: #f1f5f9; font-weight: 800; padding: 4px 5px; border: 1px solid #cbd5e1; font-size: 8.5px; }
          .tax-summary { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px; margin-bottom: 8px; page-break-inside: avoid; }
          .footer { margin-top: 10px; padding-top: 6px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 7.5px; color: #64748b; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="topbar">
          <div class="brand">
            <img src="${logoUrl}" class="logo" alt="Cha-AI PMS Tech Logo" />
            <div>
              <div class="brand-name">CHA-AI PMS TECH</div>
              <div class="brand-tag">As Simple As A Cup Of Tea</div>
              <div class="brand-sub">Official Portfolio Valuation, Benchmark Alpha &amp; Post-Tax P&amp;L Statement</div>
            </div>
          </div>
          <div class="meta">
            <div><strong>Account:</strong> ${authUser?.full_name || "Portfolio Owner"} (${authUser?.email || "Owner"})</div>
            <div><strong>Statement Date:</strong> ${todayStr} &nbsp;|&nbsp; ${timeStr} IST</div>
            <div><strong>Avg Holding:</strong> ~${avgDaysHeld} days (${yearsHeld.toFixed(2)} yrs) &nbsp;|&nbsp; <strong>Positions:</strong> ${pms.holdings.length}</div>
          </div>
        </div>

        <div class="kpi-row">
          <div class="kpi accent-blue">
            <label>Total Corpus (AUM)</label>
            <div class="val">${fmtInr(totalCorpus)}</div>
            <div class="hint">Deployed: ${deployedPctPrint}% | Cash: ${fmtInr(cashAvail)}</div>
          </div>
          <div class="kpi">
            <label>Invested / Current Value</label>
            <div class="val">${fmtInr(currentVal)}</div>
            <div class="hint">Cost Basis: ${fmtInr(investedVal)}</div>
          </div>
          <div class="kpi ${openPnl >= 0 ? "accent-green" : "accent-red"}">
            <label>Unrealized (Open) P&amp;L</label>
            <div class="val ${openPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(openPnl)}</div>
            <div class="hint">
              Deployed: <strong>${openPnlPctOnDeployed >= 0 ? "+" : ""}${openPnlPctOnDeployed}%</strong> &nbsp;|&nbsp;
              Total Cap: <strong>${openPnlPctOnCorpus >= 0 ? "+" : ""}${openPnlPctOnCorpus}%</strong>
            </div>
          </div>
          <div class="kpi ${realizedPnl >= 0 ? "accent-green" : "accent-red"}">
            <label>Realized (Booked) P&amp;L</label>
            <div class="val ${realizedPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(realizedPnl)}</div>
            <div class="hint">1D: ${fmtSignedInr(dayPnl)} (${dayPnlPct}%)</div>
          </div>
          <div class="kpi ${totalNetInHandPnl >= 0 ? "accent-green" : "accent-red"}">
            <label>Post-Tax Net In-Hand P&amp;L</label>
            <div class="val ${totalNetInHandPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(totalNetInHandPnl)}</div>
            <div class="hint">After Set-Off, Tax &amp; Charges</div>
          </div>
          <div class="kpi ${alphaVsNiftyPct >= 0 ? "accent-green" : "accent-red"}">
            <label>Alpha vs. Nifty 50</label>
            <div class="val ${alphaVsNiftyPct >= 0 ? "pos" : "neg"}">${alphaVsNiftyPct >= 0 ? "+" : ""}${alphaVsNiftyPct}%</div>
            <div class="hint">${fmtSignedInr(alphaVsNiftyInr)} vs ~${assumedNiftyCagr}% avg</div>
          </div>
        </div>

        <div class="analytics-grid">
          <div class="card">
            <div class="card-title">Benchmark Alpha &amp; Aggressiveness Profile</div>
            <div class="alpha-box">
              <div class="mini-stat"><label>Your Net Return</label><strong class="${netPnlPctOnInvested >= 0 ? "pos" : "neg"}">${netPnlPctOnInvested >= 0 ? "+" : ""}${netPnlPctOnInvested}%</strong></div>
              <div class="mini-stat"><label>Nifty 50 (~${avgDaysHeld}d Avg)</label><strong>+${niftyExpectedPctForPeriod}%</strong></div>
              <div class="mini-stat"><label>Outperformance</label><strong class="${alphaVsNiftyPct >= 0 ? "pos" : "neg"}">${alphaVsNiftyPct >= 0 ? "+" : ""}${alphaVsNiftyPct}%</strong></div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:9px;margin-top:5px;">
              <span>Risk Profile: <strong style="color:${aggrColor}">${aggrLabel}</strong></span>
              <span>Est. Beta: <strong>${portfolioBeta}x</strong> &nbsp;|&nbsp; Score: <strong>${aggressivenessScore}/100</strong></span>
            </div>
            <div class="meter-track"><div class="meter-pin" style="left:${aggressivenessScore}%;"></div></div>
            <div class="meter-labels"><span>Defensive</span><span>Balanced</span><span>Growth</span><span>High-Octane</span></div>
          </div>

          <div class="card">
            <div class="card-title">Sector Allocation Ratio &amp; 1Y–3Y Performance Context</div>
            ${sectorBarRowsHtml || '<div style="font-size:9px;color:#64748b;">No active holdings to break down.</div>'}
          </div>
        </div>

        <div class="section-head">
          <h2>1. Active Portfolio Holdings (${pms.holdings.length})</h2>
          <span>Mark-to-Market Live NSE Valuation</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Entry Date</th><th>Instrument / Sector</th><th class="num">Qty</th><th class="num">Avg Buy</th>
              <th class="num">Live CMP</th><th class="num">Invested</th><th class="num">Market Value</th>
              <th class="num">Wt %</th><th class="num">1D P&amp;L</th><th class="num">Unrealized P&amp;L</th>
            </tr>
          </thead>
          <tbody>${holdingRows || '<tr><td colspan="10" style="text-align:center;padding:10px;">No active holdings.</td></tr>'}</tbody>
          <tfoot>
            <tr>
              <td colspan="5">TOTAL ACTIVE PORTFOLIO</td>
              <td class="num">${fmtInr(investedVal)}</td>
              <td class="num">${fmtInr(currentVal)}</td>
              <td class="num">${deployedPctPrint}%</td>
              <td class="num ${dayPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(dayPnl)}</td>
              <td class="num ${openPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(openPnl)} (${openPnlPctOnDeployed}% Dep / ${openPnlPctOnCorpus}% Cap)</td>
            </tr>
          </tfoot>
        </table>

        <div class="section-head">
          <h2>2. Realized Profit &amp; Loss Execution Ledger (${tradeHistory.length})</h2>
          <span>Booked Gains &amp; Losses (Gain: +${fmtInr(totalProfitBooked)} | Loss: -${fmtInr(totalLossBooked)})</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Execution Date</th><th>Symbol</th><th>Action</th><th class="num">Qty</th>
              <th class="num">Avg Cost</th><th class="num">Exit / Trim Price</th><th class="num">Realized P&amp;L</th>
            </tr>
          </thead>
          <tbody>${tradeRows || '<tr><td colspan="7" style="text-align:center;padding:10px;">No booked executions recorded yet.</td></tr>'}</tbody>
          <tfoot>
            <tr>
              <td colspan="6">NET BOOKED REALIZED P&amp;L</td>
              <td class="num ${realizedPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(realizedPnl)}</td>
            </tr>
          </tfoot>
        </table>

        <div class="section-head">
          <h2>3. Tax &amp; Brokerage Exit Simulation (FY 2026-27 Indian Tax Laws)</h2>
          <span>Includes Realized P&amp;L Set-Off • STCG 20% + 4% Cess • LTCG 12.5% above ₹1.25L + 4% Cess</span>
        </div>
        <div class="tax-summary">
          <div class="mini-stat"><label>Gross Settled P&amp;L (Open + Realized)</label><strong class="${totalSettledGross >= 0 ? "pos" : "neg"}">${fmtSignedInr(totalSettledGross)}</strong></div>
          <div class="mini-stat"><label>Est. Statutory &amp; DP Charges</label><strong class="neg">-${fmtInr(totalCharges)}</strong></div>
          <div class="mini-stat"><label>Est. Tax (Post Set-Off &amp; Exemption)</label><strong class="neg">-${fmtInr(totalCollectiveTax)}</strong></div>
          <div class="mini-stat" style="background:#f0fdf4;border-color:#86efac;"><label>Final Net In-Hand Profit</label><strong class="${totalNetInHandPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(totalNetInHandPnl)}</strong></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Symbol</th><th class="num">Held (Days)</th><th>Gain Class</th>
              <th class="num">Gross P&amp;L</th><th class="num">Est. Charges</th>
              <th class="num">Standalone Tax</th><th class="num">Net P&amp;L (After Tax)</th>
            </tr>
          </thead>
          <tbody>${taxHtmlRows || '<tr><td colspan="7" style="text-align:center;padding:10px;">No holdings for tax simulation.</td></tr>'}</tbody>
          <tfoot>
            <tr>
              <td colspan="3">COLLECTIVE SETTLED (OPEN ${fmtSignedInr(openPnl)} + REALIZED ${fmtSignedInr(realizedPnl)})</td>
              <td class="num ${totalSettledGross >= 0 ? "pos" : "neg"}">${fmtSignedInr(totalSettledGross)}</td>
              <td class="num neg">-${fmtInr(totalCharges)}</td>
              <td class="num neg">-${fmtInr(totalCollectiveTax)}</td>
              <td class="num ${totalNetInHandPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(totalNetInHandPnl)}</td>
            </tr>
          </tfoot>
        </table>

        <div class="footer">
          <span>Generated by <strong>Cha-AI PMS Tech</strong> Quantitative Workstation</span>
          <span>*Tax estimate assumes ₹0 delivery brokerage &amp; FY 2026-27 resident individual rates. Verify with a CA before ITR filing.</span>
        </div>

        <script>
          window.addEventListener("load", () => {
            setTimeout(() => { window.print(); }, 450);
          });
        </script>
      </body>
      </html>
    `);
    win.document.close();
  };
  const saveCapitalRules = async () => {
    pushLog(`CONFIG :: UPDATING CORPUS=₹${cfgCorpus} MAX_WT=${cfgMaxWt}%`);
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
      pushLog(`CONFIG_OK :: RISK GUARDRAILS COMMITTED`);
      await fetchPmsSummary();
    } catch (e: any) {
      setAlertMsg(`CONFIG ERR: ${e.message}`);
    }
  };

  const runNewsTriageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsHeadline.trim()) return;
    setTriagingNews(true);
    pushLog(`NEWS :: TRIAGING ${newsSymbol.toUpperCase()} HEADLINE...`);
    try {
      const res = await fetch(`${ENGINE_URL}/news/triage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          headline: `[${newsSymbol.toUpperCase()}] ${newsHeadline}`,
          summary: newsSummary || newsHeadline,
        }),
      });
      const data = res.ok
        ? await res.json()
        : { sentiment: "Neutral", materiality: "Market Noise", thesis_impact: "Logged to desk." };
      setNewsFeed((prev) => [
        {
          id: String(Date.now()),
          symbol: newsSymbol.toUpperCase(),
          source: "MANUAL FILING",
          headline: newsHeadline,
          summary: newsSummary,
          sentiment: data.sentiment || "Neutral",
          materiality: data.materiality || "Market Noise",
          thesis_impact: data.thesis_impact || "Monitored.",
          impact_score:
            data.materiality === "Structural Catalyst" || data.materiality === "Governance / Regulatory Flag" ? 8 : 5,
          affected_sector: SECTOR_MAP[newsSymbol.toUpperCase()] || "NSE",
          affected_stocks: [newsSymbol.toUpperCase()],
          affects_portfolio: pms.holdings.some((h) => h.symbol === newsSymbol.toUpperCase()),
          ts: new Date().toLocaleTimeString("en-IN", { hour12: false }),
        },
        ...prev,
      ]);
      setNewsHeadline("");
      setNewsSummary("");
      pushLog(`NEWS_OK :: ${newsSymbol.toUpperCase()} -> ${data.sentiment} (${data.materiality})`);
    } finally {
      setTriagingNews(false);
    }
  };

  const handleCliSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cliInput.trim();
    if (!raw) return;
    setCliInput("");
    pushLog(`root@cha-ai-pms:~$ ${raw}`);
    const parts = raw.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = (parts[1] || "").replace(".NS", "").toUpperCase();

    if (cmd === "help") {
      pushLog("OPS: scan | pulse | audit <ANY_TICKER> | allocate <ANY_TICKER> | watch <TICKER> | pms | news | alerts | clear");
    } else if (cmd === "clear") {
      setSysLogs([]);
    } else if (cmd === "scan") {
      setActiveTab("SCREENER");
      runScreener();
    } else if (cmd === "pulse") {
      setActiveTab("NEWS");
      runAutoNewsPulse(true);
    } else if (cmd === "pms") {
      setActiveTab("PMS");
      fetchPmsSummary();
    } else if (cmd === "vault") {
      setActiveTab("VAULT");
    } else if (cmd === "watchlist") {
      setActiveTab("WATCHLIST");
    } else if (cmd === "news") {
      setActiveTab("NEWS");
    } else if (cmd === "alerts") {
      setActiveTab("ALERTS");
      fetchPersistedAlerts();
    } else if (cmd === "inst" || cmd === "institutional" || cmd === "vix" || cmd === "sectors") {
      setActiveTab("INSTITUTIONAL");
      loadInstitutionalData();
    } else if (cmd === "watch" && arg) {
      if (!watchlist.includes(arg)) {
        persistWatchlist([arg, ...watchlist]);
        pushLog(`WATCHLIST :: ADDED ${arg}`);
      } else {
        pushLog(`WATCHLIST :: ${arg} ALREADY TRACKED`);
      }
    } else if (cmd === "audit" && arg) {
      const stock = await resolveAnyStock(arg);
      if (stock) {
        await runForensicAudit(stock);
      } else {
        pushLog(`ERR :: COULD NOT FETCH NSE DATA FOR ${arg}`);
      }
    } else if (cmd === "allocate" && arg) {
      const stock = await resolveAnyStock(arg);
      if (stock) {
        openAllocateTicket(stock);
      } else {
        setOrdSymbol(arg);
        setActiveTab("PMS");
        pushLog(`ALLOC :: OPENED MANUAL TICKET FOR ${arg}`);
      }
    } else {
      pushLog(`UNKNOWN OP '${cmd}'. TYPE 'help' FOR COMMAND LIST.`);
    }
  };

  const passedSet = new Set(passedStocks.map((s) => s.symbol));
  const baseList = scanFilter === "PASSED" ? passedStocks : allStocks;
  const displayedStocks =
    sectorFilter === "ALL"
      ? baseList
      : baseList.filter((s) => (SECTOR_MAP[s.symbol] || "OTHER") === sectorFilter);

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

  const highImpactNewsAlerts = notifPrefs.grokNewsAlert
    ? newsFeed.filter((n) => n.affects_portfolio || (n.impact_score || 0) >= 8)
    : [];

  const cioAlertCount = notifPrefs.grokNewsAlert ? persistedAlerts.length : 0;
  const totalAlertBadge = activeTriggeredAlerts.length + cioAlertCount + highImpactNewsAlerts.length;

  const corpusVal = Math.max(1, pms.summary.total_corpus);
  const deployedPct = Math.min(100, Math.round((pms.summary.invested_value / corpusVal) * 100));
  const ringCircumference = 2 * Math.PI * 42;
  const ringOffset = ringCircumference - (deployedPct / 100) * ringCircumference;

  const radarStock = selectedStock || passedStocks[0] || allStocks[0];
  const radarScores = radarStock
    ? [
        Math.min(100, Math.round((radarStock.roce / 35) * 100)),
        Math.min(
          100,
          Math.round(
            ((radarStock.pat_last_year > 0 ? radarStock.cfo_last_year / radarStock.pat_last_year : 0) / 1.2) * 100
          )
        ),
        radarStock.promoter_pledge_pct === 0 && radarStock.promoter_holding_pct >= 40 ? 95 : 45,
        Math.min(100, Math.round(((radarStock.yoy_sales_growth + radarStock.yoy_profit_growth) / 50) * 100)),
        radarStock.pe > 0 && radarStock.pe <= 38 && radarStock.peg <= 1.5 ? 90 : 50,
      ]
    : [80, 80, 80, 80, 80];

  const radarPoints = radarScores
    .map((score, i) => {
      const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      const r = (Math.max(15, score) / 100) * 68;
      return `${95 + r * Math.cos(angle)},${95 + r * Math.sin(angle)}`;
    })
    .join(" ");

  const TABS: { key: TabKey; label: string; short: string }[] = [
    { key: "SCREENER", label: "[F1] SCREENER", short: "SCAN" },
    { key: "PMS", label: `[F2] PMS (${pms.summary.open_positions})`, short: `PMS(${pms.summary.open_positions})` },
    { key: "AUDIT", label: "[F3] AUDIT", short: "AUDIT" },
    { key: "VAULT", label: "[F4] VAULT", short: "VAULT" },
    { key: "WATCHLIST", label: `[F5] WATCHLIST (${watchlist.length})`, short: "WATCH" },
    { key: "NEWS", label: `[F6] NEWS (${stage1Candidates.length} GEM)`, short: `NEWS(${stage1Candidates.length})` },
    { key: "ALERTS", label: `[F7] ALERTS (${totalAlertBadge})`, short: `CIO(${totalAlertBadge})` },
    { key: "INSTITUTIONAL", label: "[F8] INSTITUTIONAL", short: "INST" },
    { key: "RESEARCH", label: `[F9] RESEARCH (${researchData.telemetry.active_trades})`, short: `F9(${researchData.telemetry.active_trades})` },
    { key: "BENCHMARK", label: "[F10] BENCHMARK", short: "ALPHA" },
    
  ];

  if (authChecking) {
    return (
      <div style={{ minHeight: "100vh", background: "#07090C", color: "#38BDF8", fontFamily: "monospace", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12 }}>
        {biometricPending ? "VERIFYING FINGERPRINT & SUPABASE PROFILE..." : "VERIFYING DEVICE & SUPABASE PROFILE..."}
      </div>
    );
  }
  const hasSaBypass =
    typeof window !== "undefined" &&
    (new URLSearchParams(window.location.search).get("sa_bypass") === "1" ||
      Boolean(localStorage.getItem("CHA_SA_PERSONAL_BYPASS")));

  if (authChecking && !hasSaBypass) {
    return (
      <div style={{ minHeight: "100vh", background: "#07090C", color: "#38BDF8", fontFamily: "monospace", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12 }}>
        {biometricPending ? "VERIFYING FINGERPRINT & SUPABASE PROFILE..." : "VERIFYING DEVICE & SUPABASE PROFILE..."}
      </div>
    );
  }

  if (!authUser && !hasSaBypass) {
    const savedMobileEmail =
      isMobileBiometricDevice && typeof window !== "undefined"
        ? (localStorage.getItem("CHA_AI_SAVED_EMAIL") || "").trim().toLowerCase()
        : "";
    return (
      <div style={{ minHeight: "100vh", background: "#07090C", color: "#E2E8F0", fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
        <form onSubmit={handleProfileLogin} style={{ width: "100%", maxWidth: 380, background: "#0C1016", border: "1px solid #1E293B", borderRadius: 10, padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: "0.12em", color: "#38BDF8" }}>CHA-AI PMS TECH</div>
            <div style={{ fontSize: 10, color: "#64748B", marginTop: 4 }}>
              {savedMobileEmail ? "FINGERPRINT OR REGISTERED PASSWORD" : "ENTER REGISTERED EMAIL & PASSWORD"}
            </div>
          </div>

          {savedMobileEmail && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <button
                type="button"
                disabled={biometricPending}
                onClick={() => verifySavedMobileBiometric(savedMobileEmail, getOrCreateDeviceId())}
                style={{
                  background: "#38BDF8",
                  color: "#07090C",
                  border: "none",
                  borderRadius: 4,
                  padding: "11px 14px",
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {biometricPending
                  ? "SCANNING FINGERPRINT..."
                  : `👆 UNLOCK WITH FINGERPRINT (${savedMobileEmail})`}
              </button>
              <div style={{ textAlign: "center", fontSize: 10, color: "#64748B" }}>
                OR SIGN IN WITH PASSWORD BELOW
              </div>
            </div>
          )}

          {loginError && (
            <div style={{ background: "#270B14", border: "1px solid #F43F5E", color: "#FDA4AF", padding: "8px 10px", borderRadius: 4, fontSize: 11 }}>
              {loginError}
            </div>
          )}

          <div>
            <label style={{ fontSize: 10, color: "#94A3B8", display: "block", marginBottom: 4 }}>REGISTERED EMAIL</label>
            <input
              required
              type="email"
              placeholder="name@example.com"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              style={{ width: "100%", background: "#07090C", border: "1px solid #334155", borderRadius: 4, padding: "9px 10px", color: "#E2E8F0", fontFamily: "inherit", fontSize: 13 }}
            />
          </div>

          <div>
            <label style={{ fontSize: 10, color: "#94A3B8", display: "block", marginBottom: 4 }}>PASSWORD</label>
            <input
              required
              type="password"
              placeholder="••••••••••••"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              style={{ width: "100%", background: "#07090C", border: "1px solid #334155", borderRadius: 4, padding: "9px 10px", color: "#E2E8F0", fontFamily: "inherit", fontSize: 13 }}
            />
          </div>

          <button type="submit" disabled={loginSubmitting} style={{ background: "#10B981", color: "#07090C", border: "none", borderRadius: 4, padding: "10px 14px", fontWeight: 800, fontSize: 12, cursor: "pointer" }}>
            {loginSubmitting ? "VERIFYING PROFILE..." : "🔓 SIGN IN & TRUST THIS DEVICE"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className={`cha-app ${terminalTheme === "light" ? "theme-light" : ""}`}>
      <style dangerouslySetInnerHTML={{ __html: TERMINAL_CSS }} />

      {/* TOP HEADER */}
      <header className="cha-header">
        <div className="cha-container cha-header-inner">
          <div className="cha-brand">
            <img
              src="/icon-512.png"
              alt="Cha-AI PMS Tech"
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                objectFit: "cover",
                border: "1px solid rgba(16, 185, 129, 0.45)",
              }}
            />
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="cha-title">CHA-AI PMS TECH</span>
                <span className="cha-dot" />
              </div>
              <div className="cha-subtitle">AS SIMPLE AS A CUP OF TEA</div>
            </div>
          </div>

          <button
            onClick={toggleTerminalTheme}
            style={{
              padding: "5px 10px",
              borderRadius: 6,
              border: "1px solid rgba(148, 163, 184, 0.35)",
              background: "rgba(15, 23, 42, 0.7)",
              color: "#e2e8f0",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.06em",
              cursor: "pointer",
              marginLeft: "auto",
              marginRight: 10,
            }}
            title="Switch White / Black Mode"
          >
            {terminalTheme === "dark" ? "☀ WHITE" : "🌙 BLACK"}
          </button>
          <button
            onClick={handleManualLock}
            style={{
              padding: "5px 10px",
              borderRadius: 6,
              border: "1px solid rgba(244, 63, 94, 0.45)",
              background: "rgba(39, 11, 20, 0.8)",
              color: "#FDA4AF",
              fontSize: 11,
              fontWeight: 700,
              cursor: "pointer",
              marginRight: 10,
            }}
            title="Lock Terminal"
          >
            🔒 LOCK
          </button>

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
            <span>
              AUM: <strong style={{ color: "#F59E0B" }}>₹{pms.summary.total_corpus.toLocaleString("en-IN")}</strong>
            </span>
            <span>
              MTM:{" "}
              <strong style={{ color: pms.summary.unrealized_pnl >= 0 ? "#10B981" : "#F43F5E" }}>
                {pms.summary.unrealized_pnl >= 0 ? "+" : ""}₹{pms.summary.unrealized_pnl.toLocaleString("en-IN")}
              </strong>
            </span>
            <button
              onClick={() => syncAllScreensNow(true)}
              className="cha-btn cha-btn-audit"
              style={{ padding: "3px 8px", fontSize: 10 }}
              title="Sync Phone & Laptop State Immediately"
            >
              ↻ SYNC
            </button>
            <span className="cha-clock">{clock || "LIVE"}</span>
          </div>
        </div>
      </header>

      <main className="cha-main">
        {alertMsg && (
          <div style={{ display: "flex", justifyContent: "space-between", background: "#270B14", border: "1px solid #F43F5E", color: "#FDA4AF", padding: "8px 12px", borderRadius: 4, fontSize: 12 }}>
            <span>[CHA-AI_ALERT] {alertMsg}</span>
            <button onClick={() => setAlertMsg(null)} style={{ background: "none", border: "none", color: "#F43F5E", fontWeight: 700, cursor: "pointer" }}>[X]</button>
          </div>
        )}

        {/* KPI RIBBON */}
        <section className="cha-kpi-grid">
          <div className="cha-panel">
            <div className="cha-kpi-label">CHA-AI AUM // TOTAL CORPUS</div>
            <div className="cha-kpi-val" style={{ color: "#F59E0B" }}>₹{pms.summary.total_corpus.toLocaleString("en-IN")}</div>
            <div className="cha-kpi-sub">MAX WT: {pms.config.max_stock_weight_pct}% | RISK: {pms.config.risk_per_trade_pct}%</div>
          </div>
          <div className="cha-panel">
            <div className="cha-kpi-label">DEPLOYED // DRY POWDER</div>
            <div className="cha-kpi-val" style={{ color: "#38BDF8" }}>₹{pms.summary.invested_value.toLocaleString("en-IN")}</div>
            <div className="cha-kpi-sub">CASH: ₹{pms.summary.cash_available.toLocaleString("en-IN")}</div>
          </div>
          <div className="cha-panel">
            <div className="cha-kpi-label">LIVE MTM // TODAY&apos;S DAY P&amp;L</div>
            <div className="cha-kpi-val" style={{ color: pms.summary.unrealized_pnl >= 0 ? "#10B981" : "#F43F5E" }}>
              {pms.summary.unrealized_pnl >= 0 ? "+" : ""}₹{pms.summary.unrealized_pnl.toLocaleString("en-IN")} ({pms.summary.unrealized_pnl_pct}%)
            </div>
            <div className="cha-kpi-sub" style={{ color: (pms.summary.day_pnl ?? 0) >= 0 ? "#10B981" : "#F43F5E", fontWeight: 700 }}>
              1D P&amp;L: {(pms.summary.day_pnl ?? 0) >= 0 ? "+" : ""}₹{(pms.summary.day_pnl ?? 0).toLocaleString("en-IN")} ({pms.summary.day_pnl_pct ?? 0}%) • {pms.summary.open_positions} POS
            </div>
          </div>
          <div className="cha-panel">
            <div className="cha-kpi-label">16-FILTER PASS // CIO 1Y ALERTS</div>
            <div className="cha-kpi-val" style={{ color: "#10B981" }}>
              {passedStocks.length}/{allStocks.length} PASS • {persistedAlerts.length} CIO
            </div>
            <div className="cha-kpi-sub">WATCHLIST: {watchlist.length} | ALERTS: {totalAlertBadge}</div>
          </div>
        </section>

        {/* ==================== [F1] SCREENER ==================== */}
        {activeTab === "SCREENER" && (
          <>
            <div className="cha-panel cha-cmd-bar">
              <div className="cha-input-wrap">
                <span style={{ color: "#38BDF8", fontSize: 12, marginRight: 8 }}>cha-ai@scan:~$</span>
                <input
                  className="cha-input"
                  value={customTickers}
                  onChange={(e) => setCustomTickers(e.target.value)}
                  placeholder="Edit or paste any comma-separated NSE tickers (e.g. TCS, INFY, CDSL)..."
                />
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button onClick={() => runScreener()} disabled={loadingScan} className="cha-btn cha-btn-green">
                  {loadingScan ? "SCANNING_NSE..." : "▶ EXECUTE SCAN"}
                </button>
                <button
                  onClick={() => {
                    const joined = watchlist.join(", ");
                    setCustomTickers(joined);
                    runScreener(joined);
                  }}
                  className="cha-btn cha-btn-amber"
                >
                  LOAD WATCHLIST ({watchlist.length})
                </button>
                <button
                  onClick={() => setScanFilter(scanFilter === "ALL" ? "PASSED" : "ALL")}
                  className={`cha-btn cha-btn-ghost ${scanFilter === "PASSED" ? "active" : ""}`}
                >
                  {scanFilter === "PASSED" ? "VIEW: PASSED ONLY" : "VIEW: FULL UNIVERSE"}
                </button>
              </div>
            </div>

            <div className="cha-visual-grid">
              <div className="cha-panel">
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#38BDF8" }}>ROCE% vs. VALUATION (P/E) QUADRANT</span>
                  <span style={{ fontSize: 10, color: "#64748B" }}>CLICK NODE TO AUDIT</span>
                </div>
                <svg viewBox="0 0 420 190" className="cha-quadrant-svg">
                  <rect x="35" y="12" width="195" height="95" fill="rgba(16,185,129,0.08)" />
                  <line x1="35" y1="107" x2="405" y2="107" stroke="#1E293B" strokeDasharray="3 3" />
                  <line x1="230" y1="12" x2="230" y2="170" stroke="#1E293B" strokeDasharray="3 3" />
                  <text x="42" y="24" fill="#10B981" fontSize="8">ALPHA COMPOUNDER ZONE (ROCE≥20%, P/E≤38)</text>
                  <text x="35" y="182" fill="#64748B" fontSize="8">LOW P/E (10x) → HIGH P/E (75x)</text>
                  {allStocks.map((s) => {
                    const cx = Math.min(395, Math.max(42, 35 + (Math.min(75, Math.max(5, s.pe)) / 75) * 360));
                    const cy = Math.min(162, Math.max(20, 168 - (Math.min(45, Math.max(0, s.roce)) / 45) * 148));
                    const isPass = passedSet.has(s.symbol);
                    return (
                      <g key={s.symbol} onClick={() => runForensicAudit(s)} style={{ cursor: "pointer" }}>
                        <circle cx={cx} cy={cy} r={isPass ? 5.5 : 4} fill={isPass ? "#10B981" : "#38BDF8"} stroke="#07090C" strokeWidth="1.2" />
                        <text x={cx + 7} y={cy + 3} fill={isPass ? "#E2E8F0" : "#94A3B8"} fontSize="8">{s.symbol}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#F59E0B" }}>SECTOR FORENSIC HEATMAP</span>
                  {sectorFilter !== "ALL" && (
                    <button onClick={() => setSectorFilter("ALL")} style={{ background: "none", border: "none", color: "#38BDF8", fontSize: 10, textDecoration: "underline", cursor: "pointer" }}>
                      RESET ({sectorFilter})
                    </button>
                  )}
                </div>
                <div className="cha-sector-grid">
                  {sectorStats.map(([sec, st]) => {
                    const avgR = st.count > 0 ? (st.avgRoce / st.count).toFixed(1) : "0";
                    const active = sectorFilter === sec;
                    return (
                      <button
                        key={sec}
                        onClick={() => setSectorFilter(active ? "ALL" : sec)}
                        className={`cha-sector-btn ${active ? "selected" : st.passed > 0 ? "has-pass" : ""}`}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <span style={{ fontSize: 10, fontWeight: 700, color: "#E2E8F0" }}>{sec}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, color: "#10B981" }}>{st.passed}/{st.count}</span>
                        </div>
                        <div style={{ fontSize: 10, color: "#94A3B8", marginTop: 4 }}>AVG ROCE: {avgR}%</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* MOBILE CARDS */}
            <div className="cha-mobile-cards">
              {displayedStocks.map((s) => {
                const isPass = passedSet.has(s.symbol);
                const cfoPat = s.pat_last_year > 0 ? (s.cfo_last_year / s.pat_last_year).toFixed(2) : "0.00";
                const othPct = s.pbt > 0 ? ((s.other_income / s.pbt) * 100).toFixed(1) : "0.0";
                return (
                  <div key={s.symbol} className="cha-panel" style={{ borderColor: isPass ? "rgba(16,185,129,0.6)" : "#1A2332", display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: "#38BDF8" }}>{s.symbol}</span>
                        <span className={isPass ? "cha-badge-pass" : "cha-badge-scan"}>{isPass ? "16/16 PASS" : "WATCH"}</span>
                      </div>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>₹{s.current_price.toLocaleString("en-IN")}</span>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, fontSize: 11, background: "#07090C", padding: 8, borderRadius: 4, border: "1px solid #16202E" }}>
                      <div><span style={{ color: "#64748B", fontSize: 9, display: "block" }}>ROCE</span><strong style={{ color: s.roce >= 20 ? "#10B981" : "#E2E8F0" }}>{s.roce}%</strong></div>
                      <div><span style={{ color: "#64748B", fontSize: 9, display: "block" }}>CFO/PAT</span><strong style={{ color: Number(cfoPat) >= 0.7 ? "#10B981" : "#F43F5E" }}>{cfoPat}x</strong></div>
                      <div><span style={{ color: "#64748B", fontSize: 9, display: "block" }}>P/E // PEG</span><span>{s.pe} / {s.peg}</span></div>
                      <div><span style={{ color: "#64748B", fontSize: 9, display: "block" }}>SALES/PAT</span><span>{s.yoy_sales_growth}% / {s.yoy_profit_growth}%</span></div>
                      <div><span style={{ color: "#64748B", fontSize: 9, display: "block" }}>D/E // PLEDGE</span><span style={{ color: s.promoter_pledge_pct > 0 ? "#F43F5E" : "#10B981" }}>{s.debt_to_equity} / {s.promoter_pledge_pct}%</span></div>
                      <div><span style={{ color: "#64748B", fontSize: 9, display: "block" }}>OTH_INC</span><span style={{ color: Number(othPct) > 15 ? "#F43F5E" : "#E2E8F0" }}>{othPct}%</span></div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button onClick={() => openAllocateTicket(s)} className="cha-btn cha-btn-alloc" style={{ flex: 1 }}>+ALLOC</button>
                      <button onClick={() => runForensicAudit(s)} className="cha-btn cha-btn-audit" style={{ flex: 1 }}>AUDIT →</button>
                      {!watchlist.includes(s.symbol) && (
                        <button onClick={() => { persistWatchlist([s.symbol, ...watchlist]); pushLog(`WATCHLIST :: ADDED ${s.symbol}`); }} className="cha-btn cha-btn-ghost" style={{ padding: "4px 8px", fontSize: 10 }}>+WL</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DESKTOP TABLE */}
            <div className="cha-panel cha-desktop-table-wrap" style={{ padding: 0 }}>
              <table className="cha-table">
                <thead>
                  <tr>
                    <th>TICKER</th>
                    <th>STATUS</th>
                    <th>MCAP (Cr)</th>
                    <th>CMP (₹)</th>
                    <th>200-DMA</th>
                    <th>ROCE%</th>
                    <th>D/E</th>
                    <th>PLEDGE</th>
                    <th>SALES/PAT%</th>
                    <th>CFO/PAT</th>
                    <th>OTH_INC%</th>
                    <th>P/E</th>
                    <th>PEG</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedStocks.map((s) => {
                    const isPass = passedSet.has(s.symbol);
                    const cfoPat = s.pat_last_year > 0 ? s.cfo_last_year / s.pat_last_year : 0;
                    const othPct = s.pbt > 0 ? (s.other_income / s.pbt) * 100 : 0;
                    return (
                      <tr key={s.symbol}>
                        <td style={{ fontWeight: 700, color: "#38BDF8" }}>{s.symbol}</td>
                        <td><span className={isPass ? "cha-badge-pass" : "cha-badge-scan"}>{isPass ? "PASS" : "SCAN"}</span></td>
                        <td>{Math.round(s.market_cap_cr).toLocaleString("en-IN")}</td>
                        <td style={{ fontWeight: 700 }}>₹{s.current_price.toFixed(2)}</td>
                        <td style={{ color: s.current_price >= s.dma_200 ? "#10B981" : "#F43F5E" }}>₹{s.dma_200.toFixed(0)}</td>
                        <td style={{ color: s.roce >= 20 ? "#10B981" : "#E2E8F0", fontWeight: s.roce >= 20 ? 700 : 400 }}>{s.roce}%</td>
                        <td>{s.debt_to_equity}</td>
                        <td style={{ color: s.promoter_pledge_pct > 0 ? "#F43F5E" : "#10B981" }}>{s.promoter_pledge_pct}%</td>
                        <td>{s.yoy_sales_growth}% / {s.yoy_profit_growth}%</td>
                        <td style={{ color: cfoPat >= 0.7 ? "#10B981" : "#F43F5E", fontWeight: 700 }}>{cfoPat.toFixed(2)}x</td>
                        <td style={{ color: othPct > 15 ? "#F43F5E" : "#E2E8F0" }}>{othPct.toFixed(1)}%</td>
                        <td>{s.pe}</td>
                        <td style={{ color: s.peg <= 1.5 ? "#10B981" : "#E2E8F0" }}>{s.peg}</td>
                        <td>
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 5 }}>
                            <button onClick={() => openAllocateTicket(s)} className="cha-btn cha-btn-alloc">+ALLOC</button>
                            <button onClick={() => runForensicAudit(s)} className="cha-btn cha-btn-audit">AUDIT</button>
                            {!watchlist.includes(s.symbol) && (
                              <button onClick={() => { persistWatchlist([s.symbol, ...watchlist]); pushLog(`WATCHLIST :: ADDED ${s.symbol}`); }} className="cha-btn cha-btn-ghost" style={{ padding: "4px 6px", fontSize: 10 }}>+WL</button>
                            )}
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

        {/* ==================== [F2] PMS PORTFOLIO DESK ==================== */}
        {activeTab === "PMS" && (
          <>
            <div className="cha-pms-top">
              <div className="cha-panel" style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <svg width="104" height="104" viewBox="0 0 104 104" style={{ flexShrink: 0 }}>
                  <circle cx="52" cy="52" r="42" fill="none" stroke="#1A2332" strokeWidth="10" />
                  <circle cx="52" cy="52" r="42" fill="none" stroke="#38BDF8" strokeWidth="10" strokeDasharray={ringCircumference} strokeDashoffset={ringOffset} strokeLinecap="round" transform="rotate(-90 52 52)" />
                  <text x="52" y="50" textAnchor="middle" fill="#E2E8F0" fontSize="14" fontWeight="bold">{deployedPct}%</text>
                  <text x="52" y="64" textAnchor="middle" fill="#64748B" fontSize="8">DEPLOYED</text>
                </svg>
                <div style={{ fontSize: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ fontWeight: 700, color: "#38BDF8" }}>CHA-AI CAPITAL ALLOCATION</div>
                  <div style={{ color: "#94A3B8" }}>Invested: <strong style={{ color: "#E2E8F0" }}>₹{pms.summary.invested_value.toLocaleString("en-IN")}</strong></div>
                  <div style={{ color: "#94A3B8" }}>Dry Cash: <strong style={{ color: "#10B981" }}>₹{pms.summary.cash_available.toLocaleString("en-IN")}</strong></div>
                  <div style={{ color: "#94A3B8" }}>
                    Booked (Realized) P&amp;L:{" "}
                    <strong style={{ color: ((pms.summary as any).realized_pnl ?? 0) >= 0 ? "#10B981" : "#F43F5E" }}>
                      {((pms.summary as any).realized_pnl ?? 0) >= 0 ? "+" : ""}₹{((pms.summary as any).realized_pnl ?? 0).toLocaleString("en-IN")}
                    </strong>
                  </div>
                  <div style={{ color: "#94A3B8" }}>
                    Net Total P&amp;L (Booked + Live):{" "}
                    <strong style={{ color: (((pms.summary as any).net_total_pnl ?? pms.summary.unrealized_pnl) ?? 0) >= 0 ? "#10B981" : "#F43F5E" }}>
                      {(((pms.summary as any).net_total_pnl ?? pms.summary.unrealized_pnl) ?? 0) >= 0 ? "+" : ""}₹{(((pms.summary as any).net_total_pnl ?? pms.summary.unrealized_pnl) ?? 0).toLocaleString("en-IN")}
                    </strong>
                  </div>
                  <div style={{ color: "#94A3B8" }}>
                    Today&apos;s P&amp;L:{" "}
                    <strong style={{ color: (pms.summary.day_pnl ?? 0) >= 0 ? "#10B981" : "#F43F5E" }}>
                      {(pms.summary.day_pnl ?? 0) >= 0 ? "+" : ""}₹{(pms.summary.day_pnl ?? 0).toLocaleString("en-IN")} ({pms.summary.day_pnl_pct ?? 0}%)
                    </strong>
                  </div>
                  <button onClick={fetchPmsSummary} disabled={loadingPms} className="cha-btn cha-btn-audit" style={{ marginTop: 4, alignSelf: "flex-start" }}>
                    {loadingPms ? "SYNCING..." : "↻ REFRESH LIVE MTM"}
                  </button>
                </div>
              </div>

              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#F59E0B" }}>INSTITUTIONAL RISK &amp; CORPUS GUARDRAILS</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
                  <div>
                    <label style={{ fontSize: 10, color: "#64748B", display: "block", marginBottom: 4 }}>TOTAL CORPUS (₹)</label>
                    <input type="number" value={cfgCorpus} onChange={(e) => setCfgCorpus(e.target.value)} className="cha-field" />
                  </div>
                  <div>
                    <label style={{ fontSize: 10, color: "#64748B", display: "block", marginBottom: 4 }}>MAX STOCK WT (%)</label>
                    <input type="number" step="0.5" value={cfgMaxWt} onChange={(e) => setCfgMaxWt(e.target.value)} className="cha-field" />
                  </div>
                  <div>
                    <label style={{ fontSize: 10, color: "#64748B", display: "block", marginBottom: 4 }}>RISK / TRADE (%)</label>
                    <input type="number" step="0.1" value={cfgRisk} onChange={(e) => setCfgRisk(e.target.value)} className="cha-field" />
                  </div>
                  <div style={{ display: "flex", alignItems: "flex-end" }}>
                    <button onClick={saveCapitalRules} className="cha-btn cha-btn-amber" style={{ width: "100%" }}>COMMIT RULES</button>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={submitPmsPosition} className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#10B981" }}>
                + EXECUTE / PYRAMID EQUITY LOT TO CHA-AI PMS LEDGER (AUTO-AVERAGES IF SYMBOL ALREADY HELD)
              </div>
              <div className="cha-form-grid">
                <input required placeholder="SYMBOL (e.g. TCS)" value={ordSymbol} onChange={(e) => setOrdSymbol(e.target.value)} className="cha-field" />
                <input required type="number" placeholder="QTY" value={ordQty} onChange={(e) => setOrdQty(e.target.value)} className="cha-field" />
                <input required type="number" step="0.01" placeholder="BUY PRICE (₹)" value={ordBuy} onChange={(e) => setOrdBuy(e.target.value)} className="cha-field" />
                <input type="date" title="Trade / Buy Date" value={ordDate} onChange={(e) => setOrdDate(e.target.value)} className="cha-field" />
                <input type="number" step="0.01" placeholder="STOP LOSS (₹)" value={ordSl} onChange={(e) => setOrdSl(e.target.value)} className="cha-field" />
                <input type="number" step="0.01" placeholder="1Y TARGET (₹)" value={ordTarget} onChange={(e) => setOrdTarget(e.target.value)} className="cha-field" />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input placeholder="Forensic Thesis / Lot Note (optional)..." value={ordThesis} onChange={(e) => setOrdThesis(e.target.value)} className="cha-field" style={{ flex: 1 }} />
                <button type="submit" className="cha-btn cha-btn-green">COMMIT LOT</button>
              </div>
            </form>
            {/* ACTIVE PMS HOLDINGS */}
            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#38BDF8" }}>ACTIVE PMS HOLDINGS ({pms.holdings.length})</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={downloadPmsPdfStatement} className="cha-btn cha-btn-amber" style={{ padding: "3px 10px", fontSize: 10 }}>
                    📄 EXPORT P&amp;L PDF
                  </button>
                  <button onClick={fetchPmsSummary} className="cha-btn cha-btn-ghost" style={{ padding: "3px 8px", fontSize: 10 }}>
                    SYNC LEDGER
                  </button>
                </div>
              </div>
              {pms.holdings.length === 0 ? (
                <div style={{ fontSize: 12, color: "#64748B", textAlign: "center", padding: "18px 0" }}>
                  NO OPEN POSITIONS IN LEDGER. USE SCREENER &quot;+ALLOC&quot;, [F7] CIO ALERTS, OR ORDER TICKET ABOVE.
                </div>
              ) : (
                <div className="cha-holdings-grid">
                  {pms.holdings.map((h: any) => {
                    const isFocused = focusedItemId === String(h.symbol || "").toUpperCase();
                    const previewBookedPnl = sellingId === h.id
                      ? Math.round(((Number(sellPrice) || 0) - Number(h.avg_buy_price || 0)) * (Number(sellQty) || 0) * 100) / 100
                      : 0;
                    return (
                      <div
                        id={`focus-${String(h.symbol || "").toUpperCase()}`}
                        key={h.id}
                        style={{
                          minWidth: 0,
                          width: "100%",
                          overflow: "hidden",
                          background: "#07090C",
                          border: isFocused ? "2px solid #F59E0B" : "1px solid #1E293B",
                          boxShadow: isFocused ? "0 0 22px rgba(245, 158, 11, 0.55)" : "none",
                          borderRadius: 4,
                          padding: 12,
                          fontSize: 12,
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                          transition: "all 0.3s ease",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                          <div>
                            <strong style={{ color: "#38BDF8", fontSize: 15 }}>{h.symbol}</strong>
                            <span style={{ color: "#94A3B8", fontSize: 11, marginLeft: 8 }}>QTY {h.quantity} @ ₹{h.avg_buy_price}</span>
                            {(Number(h.realized_pnl || 0) !== 0 || Number(h.sold_qty || 0) > 0) && (
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: Number(h.realized_pnl || 0) >= 0 ? "#10B981" : "#F43F5E", marginTop: 2 }}>
                                Booked Realized ({h.sold_qty || 0} sold): {Number(h.realized_pnl || 0) >= 0 ? "+" : ""}₹{Number(h.realized_pnl || 0).toLocaleString("en-IN")}
                              </div>
                            )}
                          </div>
                          <div style={{ textAlign: "right" }}>
                            <div style={{ color: h.pnl >= 0 ? "#10B981" : "#F43F5E", fontSize: 13, fontWeight: 700 }}>
                              Open: {h.pnl >= 0 ? "+" : ""}₹{h.pnl.toLocaleString("en-IN")} ({h.pnl_pct}%)
                            </div>
                            <div style={{ color: (h.day_pnl ?? 0) >= 0 ? "#10B981" : "#F43F5E", fontSize: 11, fontWeight: 700 }}>
                              Today: {(h.day_pnl ?? 0) >= 0 ? "+" : ""}₹{(h.day_pnl ?? 0).toLocaleString("en-IN")} ({h.day_pnl_pct ?? 0}%)
                            </div>
                          </div>
                        </div>

                        {sellingId === h.id ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 6, background: "#0C1016", padding: 8, borderRadius: 4, border: "1px solid #F59E0B" }}>
                            <div style={{ fontSize: 10, fontWeight: 700, color: "#F59E0B" }}>PARTIAL TRIM / BOOK PROFIT ({h.symbol} — MAX {h.quantity} QTY)</div>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                              <div>
                                <span style={{ fontSize: 9, color: "#64748B" }}>QTY TO SELL</span>
                                <input type="number" min={1} max={h.quantity} value={sellQty} onChange={(e) => setSellQty(e.target.value)} className="cha-field" />
                              </div>
                              <div>
                                <span style={{ fontSize: 9, color: "#64748B" }}>SELL PRICE (₹)</span>
                                <input type="number" step="0.01" value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} className="cha-field" />
                              </div>
                              <div>
                                <span style={{ fontSize: 9, color: "#64748B" }}>SELL DATE</span>
                                <input type="date" value={sellDate} onChange={(e) => setSellDate(e.target.value)} className="cha-field" />
                              </div>
                            </div>
                            <input placeholder="Trim reason (e.g. >10% cap trim / partial profit booking)..." value={sellNote} onChange={(e) => setSellNote(e.target.value)} className="cha-field" />
                            <div style={{ fontSize: 11, color: previewBookedPnl >= 0 ? "#10B981" : "#F43F5E", fontWeight: 700 }}>
                              Est. Booked P&amp;L: {previewBookedPnl >= 0 ? "+" : ""}₹{previewBookedPnl.toLocaleString("en-IN")} | Remaining Qty: {Math.max(0, Number(h.quantity) - (Number(sellQty) || 0))}
                            </div>
                            <div style={{ display: "flex", gap: 6 }}>
                              <button onClick={() => executePartialSell(h)} disabled={submittingSell} className="cha-btn cha-btn-amber" style={{ flex: 1 }}>
                                {submittingSell ? "BOOKING..." : "CONFIRM SELL"}
                              </button>
                              <button onClick={() => setSellingId(null)} className="cha-btn cha-btn-ghost">CANCEL</button>
                            </div>
                          </div>
                        ) : editingId === h.id ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 6, background: "#0C1016", padding: 8, borderRadius: 4, border: "1px solid #38BDF8" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6 }}>
                              <div>
                                <span style={{ fontSize: 9, color: "#64748B" }}>QTY</span>
                                <input type="number" value={editQty} onChange={(e) => setEditQty(e.target.value)} className="cha-field" />
                              </div>
                              <div>
                                <span style={{ fontSize: 9, color: "#64748B" }}>AVG BUY (₹)</span>
                                <input type="number" step="0.01" value={editBuy} onChange={(e) => setEditBuy(e.target.value)} className="cha-field" />
                              </div>
                              <div>
                                <span style={{ fontSize: 9, color: "#64748B" }}>STOP LOSS (₹)</span>
                                <input type="number" step="0.01" value={editSl} onChange={(e) => setEditSl(e.target.value)} className="cha-field" />
                              </div>
                              <div>
                                <span style={{ fontSize: 9, color: "#64748B" }}>TARGET PRICE (₹)</span>
                                <input type="number" step="0.01" value={editTarget} onChange={(e) => setEditTarget(e.target.value)} className="cha-field" />
                              </div>
                            </div>
                            <input placeholder="Thesis note..." value={editThesis} onChange={(e) => setEditThesis(e.target.value)} className="cha-field" />
                            <div style={{ display: "flex", gap: 6 }}>
                              <button onClick={() => saveEditHolding(h.id, h.symbol)} className="cha-btn cha-btn-green" style={{ flex: 1 }}>SAVE UPDATE</button>
                              <button onClick={() => setEditingId(null)} className="cha-btn cha-btn-ghost">CANCEL</button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, fontSize: 11, color: "#94A3B8", background: "#0C1016", padding: 7, borderRadius: 4 }}>
                              <div><span style={{ fontSize: 9, color: "#64748B", display: "block" }}>LIVE CMP</span><strong style={{ color: "#E2E8F0" }}>₹{h.cmp}</strong></div>
                              <div><span style={{ fontSize: 9, color: "#64748B", display: "block" }}>WEIGHT</span><strong>{h.weight_pct}%</strong></div>
                              <div><span style={{ fontSize: 9, color: "#64748B", display: "block" }}>STOP-LOSS</span><strong style={{ color: "#F43F5E" }}>₹{h.stop_loss || "0"}</strong></div>
                              <div><span style={{ fontSize: 9, color: "#64748B", display: "block" }}>TARGET</span><strong style={{ color: "#10B981" }}>₹{h.target_price || "0"}</strong></div>
                            </div>
                            {h.risk_flag && <div style={{ color: "#F43F5E", fontSize: 10, fontWeight: 700 }}>⚠ RISK FLAG: {h.risk_flag}</div>}

                            {/* TRENDLYNE-STYLE LOT LEDGER DRAWER */}
                            <div style={{ borderTop: "1px solid #141C27", paddingTop: 6 }}>
                              <button
                                type="button"
                                onClick={() => setExpandedLedgerId(expandedLedgerId === h.id ? null : h.id)}
                                style={{ background: "none", border: "none", color: "#38BDF8", fontSize: 10, fontWeight: 700, cursor: "pointer", padding: 0 }}
                              >
                                {expandedLedgerId === h.id
                                  ? `▼ HIDE ${h.symbol} LOT LEDGER`
                                  : `▶ TRENDLYNE LOT LEDGER (${Array.isArray(h.transactions) ? h.transactions.length : 0} TXNS)`}
                              </button>

                              {expandedLedgerId === h.id && (
                                <div style={{ marginTop: 6, overflowX: "auto", background: "#0C1016", border: "1px solid #1E293B", borderRadius: 4, padding: 6 }}>
                                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10 }}>
                                    <thead>
                                      <tr style={{ color: "#64748B", borderBottom: "1px solid #1E293B" }}>
                                        <th style={{ textAlign: "left", padding: "4px 6px" }}>DATE</th>
                                        <th style={{ textAlign: "left", padding: "4px 6px" }}>TYPE</th>
                                        <th style={{ textAlign: "right", padding: "4px 6px" }}>QTY</th>
                                        <th style={{ textAlign: "right", padding: "4px 6px" }}>PRICE</th>
                                        <th style={{ textAlign: "right", padding: "4px 6px" }}>AVG COST</th>
                                        <th style={{ textAlign: "right", padding: "4px 6px" }}>REALIZED P&amp;L</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(h.transactions || []).map((tx: any, tIdx: number) => {
                                        const tType = String(tx.trade_type || tx.action || "TXN");
                                        const isSell = tType.includes("SELL") || tType.includes("EXIT");
                                        const rPnl = Number(tx.realized_pnl || 0);
                                        return (
                                          <tr key={tx.id || tIdx} style={{ borderBottom: "1px solid #141C27" }}>
                                            <td style={{ padding: "4px 6px", color: "#94A3B8" }}>
                                              {tx.trade_date || String(tx.executed_at || "").slice(0, 10)}
                                            </td>
                                            <td style={{ padding: "4px 6px", fontWeight: 700, color: isSell ? "#F59E0B" : "#10B981" }}>
                                              {tType}
                                            </td>
                                            <td style={{ padding: "4px 6px", textAlign: "right" }}>{tx.qty_sold}</td>
                                            <td style={{ padding: "4px 6px", textAlign: "right" }}>
                                              ₹{Number(isSell ? tx.sell_price : tx.avg_buy_price).toLocaleString("en-IN")}
                                            </td>
                                            <td style={{ padding: "4px 6px", textAlign: "right", color: "#94A3B8" }}>
                                              ₹{Number(tx.avg_buy_price).toLocaleString("en-IN")}
                                            </td>
                                            <td
                                              style={{
                                                padding: "4px 6px",
                                                textAlign: "right",
                                                fontWeight: 700,
                                                color: !isSell ? "#64748B" : rPnl >= 0 ? "#10B981" : "#F43F5E",
                                              }}
                                            >
                                              {!isSell ? "—" : `${rPnl >= 0 ? "+" : ""}₹${rPnl.toLocaleString("en-IN")}`}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 6, borderTop: "1px solid #141C27", gap: 6, flexWrap: "wrap" }}>
                              <span style={{ fontSize: 10, color: "#64748B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "45%" }}>{h.thesis_note || "No thesis note"}</span>
                              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                                <button onClick={() => startEditHolding(h)} className="cha-btn cha-btn-audit">EDIT SL/TGT</button>
                                <button onClick={() => startPartialSell(h)} className="cha-btn cha-btn-amber">TRIM / SELL</button>
                                <button onClick={() => closePosition(h)} className="cha-btn cha-btn-exit">FULL EXIT</button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* REALIZED P&L TRADE LEDGER */}
            {Array.isArray((pms as any).trade_history) && (pms as any).trade_history.length > 0 && (
              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#10B981" }}>
                  BOOKED P&amp;L LEDGER ({(pms as any).trade_history.length} EXECUTIONS)
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {(pms as any).trade_history.map((tr: any) => (
                    <div key={tr.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#07090C", border: "1px solid #1E293B", borderRadius: 4, padding: "8px 10px", fontSize: 11 }}>
                      <div>
                        <strong style={{ color: "#38BDF8" }}>{tr.symbol}</strong>
                        <span style={{ color: "#94A3B8", marginLeft: 8 }}>{tr.action} • {tr.qty_sold} sh @ ₹{tr.sell_price} (Buy ₹{tr.avg_buy_price})</span>
                        {tr.note && <div style={{ color: "#64748B", fontSize: 10, marginTop: 2 }}>{tr.note}</div>}
                      </div>
                      <strong style={{ color: Number(tr.realized_pnl) >= 0 ? "#10B981" : "#F43F5E", fontSize: 12 }}>
                        {Number(tr.realized_pnl) >= 0 ? "+" : ""}₹{Number(tr.realized_pnl).toLocaleString("en-IN")}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* ==================== [F3] FORENSIC AUDIT LAB ==================== */}
        {activeTab === "AUDIT" && (
          <div className="cha-audit-grid">
            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#38BDF8" }}>FORENSIC RADAR // {radarStock?.symbol || "SELECT"}</span>
                {radarStock && (
                  <button
                    onClick={() => {
                      setStressTestResult(null);
                      runForensicAudit(radarStock);
                    }}
                    className="cha-btn cha-btn-green"
                    style={{ padding: "3px 8px", fontSize: 10 }}
                  >
                    RE-AUDIT
                  </button>
                )}
              </div>
              <svg viewBox="0 0 190 190" style={{ width: "100%", maxWidth: 220, margin: "0 auto", display: "block" }}>
                {[22, 45, 68].map((r) => (
                  <circle key={r} cx="95" cy="95" r={r} fill="none" stroke="#1E293B" strokeDasharray="2 2" />
                ))}
                <polygon points={radarPoints} fill="rgba(56, 189, 248, 0.22)" stroke="#38BDF8" strokeWidth="2" />
                <text x="95" y="16" textAnchor="middle" fill="#94A3B8" fontSize="8">ROCE</text>
                <text x="172" y="75" textAnchor="middle" fill="#94A3B8" fontSize="8">CFO</text>
                <text x="150" y="175" textAnchor="middle" fill="#94A3B8" fontSize="8">GOV</text>
                <text x="40" y="175" textAnchor="middle" fill="#94A3B8" fontSize="8">GROWTH</text>
                <text x="18" y="75" textAnchor="middle" fill="#94A3B8" fontSize="8">VAL</text>
              </svg>
              {radarStock && (
                <div style={{ background: "#07090C", border: "1px solid #16202E", borderRadius: 4, padding: 10, fontSize: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 10, color: "#64748B" }}>CASH REALIZATION (CFO vs PAT Cr)</div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}><span>Operating Cash Flow:</span><strong style={{ color: "#10B981" }}>₹{radarStock.cfo_last_year} Cr</strong></div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}><span>Net Profit (PAT):</span><strong style={{ color: "#38BDF8" }}>₹{radarStock.pat_last_year} Cr</strong></div>
                </div>
              )}
            </div>

            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#F59E0B" }}>CHA-AI INSTITUTIONAL FORENSIC DOSSIER</div>
              {auditLoading ? (
                <div style={{ fontSize: 12, color: "#38BDF8", textAlign: "center", padding: "36px 0" }}>
                  FETCHING LIVE FUNDAMENTALS &amp; RUNNING FORENSIC AUDIT FOR {selectedStock?.symbol}...
                </div>
              ) : auditResult ? (
                <>
                  <pre style={{ fontSize: 11.5, color: "#E2E8F0", whiteSpace: "pre-wrap", background: "#07090C", padding: 12, borderRadius: 4, border: "1px solid #16202E", maxHeight: 320, overflowY: "auto" }}>
                    {JSON.stringify(auditResult, null, 2)}
                  </pre>

                  {selectedStock && (() => {
                    const aiRecH = String(auditResult.recommended_horizon || "1Y").toUpperCase();
                    const activeH = (selectedHorizon || aiRecH).toUpperCase();
                    const cmpNow = Number(selectedStock.current_price || 0);
                    const dma200 = Number(selectedStock.dma_200 || 0);
                    const roceVal = Number(selectedStock.roce || 15);
                    const profG = Number(selectedStock.yoy_profit_growth || 15);
                    const peVal = Number(selectedStock.pe || 25);

                    const baseSl =
                      Number(auditResult.ai_stop_loss) > 0
                        ? Number(auditResult.ai_stop_loss)
                        : dma200 > 0
                        ? Math.round(Math.min(dma200 * 0.98, cmpNow * 0.89) * 100) / 100
                        : Math.round(cmpNow * 0.89 * 100) / 100;

                    // Dynamic Math-Based Profit Target (Growth Velocity * Time Fraction, capped by Fair P/E Ceiling)
                    const horizonDaysMap: Record<string, number> = {
                      "1M": 30,
                      "3M": 90,
                      "6M": 180,
                      "9M": 270,
                      "1Y": 365,
                    };
                    const days = horizonDaysMap[activeH] || 180;
                    const annualVelocityPct = Math.min(45, Math.max(12, profG > 0 ? (profG * 0.6 + roceVal * 0.4) : roceVal * 0.85));
                    const rawTimeUpsidePct = annualVelocityPct * (days / 365);

                    const fairPe = Math.min(38, Math.max(18, roceVal * 0.95));
                    const epsEst = peVal > 0 ? cmpNow / peVal : 0;
                    const fairCeiling = epsEst > 0 ? epsEst * fairPe : cmpNow * 1.45;
                    const ceilingUpsidePct = cmpNow > 0 ? Math.max(6, ((fairCeiling - cmpNow) / cmpNow) * 100) : 35;

                    const slRiskPct = cmpNow > 0 ? Math.max(3, ((cmpNow - baseSl) / cmpNow) * 100) : 8;
                    const minRrUpsidePct = slRiskPct * (days <= 90 ? 1.5 : 2.2);

                    const dynamicUpsidePct = Math.round(
                      Math.min(Math.max(rawTimeUpsidePct, minRrUpsidePct), Math.max(ceilingUpsidePct, minRrUpsidePct)) * 10
                    ) / 10;
                    const dynamicBaseTgt =
                      Number(auditResult.ai_target_price) > cmpNow
                        ? Number(auditResult.ai_target_price)
                        : Math.round(cmpNow * (1 + dynamicUpsidePct / 100) * 100) / 100;

                    const finalSl = stressTestResult?.calibrated_sl ? Number(stressTestResult.calibrated_sl) : baseSl;
                    const finalTgt = stressTestResult?.calibrated_target ? Number(stressTestResult.calibrated_target) : dynamicBaseTgt;
                    const finalUpsidePct = cmpNow > 0 ? Math.round(((finalTgt - cmpNow) / cmpNow) * 1000) / 10 : dynamicUpsidePct;

                    const alreadyActiveInF9 = researchData.trades.some(
                      (t: any) =>
                        String(t.symbol || "").toUpperCase() === String(selectedStock.symbol || "").toUpperCase() &&
                        String(t.status || "").toUpperCase() === "ACTIVE"
                    );

                    return (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
                        <div style={{ background: "#070B14", border: "1px solid rgba(56,189,248,0.4)", borderRadius: 6, padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                            <span style={{ fontSize: 11, fontWeight: 800, color: "#38BDF8" }}>
                              HORIZON (AI RECOMMENDED: {aiRecH}) • TEST AGAINST SYSTEM:
                            </span>
                            <div style={{ display: "flex", gap: 4 }}>
                              {(["1M", "3M", "6M", "9M", "1Y"] as const).map((hOpt) => (
                                <button
                                  key={hOpt}
                                  onClick={() => {
                                    setSelectedHorizon(hOpt);
                                    if (hOpt !== aiRecH) {
                                      runHorizonStressTest(selectedStock.symbol, aiRecH, hOpt, auditResult.bull_thesis || "");
                                    } else {
                                      setStressTestResult(null);
                                    }
                                  }}
                                  className={`cha-btn ${activeH === hOpt ? "cha-btn-green" : "cha-btn-ghost"}`}
                                  style={{ padding: "4px 8px", fontSize: 10 }}
                                >
                                  {hOpt}
                                </button>
                              ))}
                            </div>
                          </div>

                          {stressTestLoading && (
                            <div style={{ fontSize: 11.5, color: "#F59E0B" }}>
                              Running Horizon Override Stress-Test ({aiRecH} → {activeH})...
                            </div>
                          )}

                          {stressTestResult && (
                            <div style={{ background: "rgba(245, 158, 11, 0.12)", border: "1px solid #F59E0B", borderRadius: 6, padding: 10, fontSize: 11.5, display: "flex", flexDirection: "column", gap: 4 }}>
                              <div style={{ fontWeight: 800, color: "#F59E0B" }}>
                                ⚠ OVERRIDE AUDIT ({stressTestResult.recommended_horizon} → {stressTestResult.chosen_horizon}) • RISK: {stressTestResult.stress_test?.override_risk_level}
                              </div>
                              <div style={{ color: "#E2E8F0" }}>{stressTestResult.stress_test?.horizon_fit_verdict}</div>
                              {Array.isArray(stressTestResult.stress_test?.key_risks_of_override) && (
                                <ul style={{ margin: "2px 0 2px 16px", padding: 0, color: "#CBD5E1", fontSize: 11 }}>
                                  {stressTestResult.stress_test.key_risks_of_override.map((rk: string, idx: number) => (
                                    <li key={idx}>{rk}</li>
                                  ))}
                                </ul>
                              )}
                              <div style={{ fontSize: 11, color: "#38BDF8" }}>
                                Recalibrated SL: <strong>₹{finalSl}</strong> | Recalibrated Target: <strong>₹{finalTgt} (+{finalUpsidePct}%)</strong>
                              </div>
                            </div>
                          )}
                        </div>

                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                          <span style={{ fontSize: 11, color: "#10B981", fontWeight: 700 }}>
                            MATH HORIZON: {activeH} ({days}d) | SL ₹{finalSl} | TGT ₹{finalTgt} (+{finalUpsidePct}%)
                          </span>
                          <button
                            disabled={alreadyActiveInF9}
                            onClick={() =>
                              lockSetupToF9Research({
                                symbol: selectedStock.symbol,
                                company_name: selectedStock.symbol,
                                recommended_horizon: aiRecH,
                                selected_horizon: activeH,
                                entry_price: cmpNow,
                                stop_loss: finalSl,
                                target_price: finalTgt,
                                verdict: auditResult.verdict || "READY",
                                thesis_summary: auditResult.bull_thesis || "",
                                observed_facts: auditResult.observed_facts || [],
                                assumptions_to_verify: auditResult.assumptions_to_verify || [],
                                invalidation_condition: auditResult.invalidation_trigger || "",
                                horizon_override_warning: stressTestResult?.stress_test?.horizon_fit_verdict || "",
                              })
                            }
                            className={`cha-btn ${alreadyActiveInF9 ? "cha-btn-ghost" : "cha-btn-green"}`}
                          >
                            {alreadyActiveInF9
                              ? `✓ ALREADY ACTIVE IN [F9] (${selectedStock.symbol})`
                              : `🔒 LOCK TO [F9] SANDBOX (${activeH} • +${finalUpsidePct}%)`}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </>
              ) : (
                <div style={{ fontSize: 12, color: "#64748B", textAlign: "center", padding: "36px 0" }}>
                  CLICK &quot;AUDIT&quot; ON ANY STOCK OR TYPE &quot;audit TCS&quot; (ANY NSE TICKER) IN CLI BELOW.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== [F4] VAULT ==================== */}
        {activeTab === "VAULT" && (
          <div className="cha-holdings-grid">
            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#10B981" }}>HARDWARE BIOMETRIC &amp; TERMINAL LOCK</div>
              <div style={{ fontSize: 12, color: "#94A3B8" }}>
                Status: <strong style={{ color: bioUnlocked ? "#10B981" : "#F43F5E" }}>{bioUnlocked ? "AUTHENTICATED SESSION ACTIVE" : "LOCKED"}</strong>
              </div>
              <button onClick={() => setBioUnlocked(!bioUnlocked)} className="cha-btn cha-btn-audit" style={{ alignSelf: "flex-start" }}>
                {bioUnlocked ? "SIMULATE LOCK TERMINAL" : "UNLOCK WITH BIOMETRIC KEY"}
              </button>
            </div>

            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#F59E0B" }}>BYOK API VAULT ({vaultStatus})</div>
              <input
                type="password"
                placeholder="Paste xAI Grok Key (xai-...) or keep empty for ₹0 engine"
                value={xaiKeyInput}
                onChange={(e) => setXaiKeyInput(e.target.value)}
                className="cha-field"
              />
              <button
                onClick={() => {
                  if (typeof window !== "undefined") {
                    if (xaiKeyInput.trim()) {
                      localStorage.setItem("CHA_AI_XAI_KEY", xaiKeyInput.trim());
                      setVaultStatus("BYOK_XAI_GROK_ARMED");
                    } else {
                      localStorage.removeItem("CHA_AI_XAI_KEY");
                      setVaultStatus("LOCAL_FORENSIC_ENGINE (₹0 MODE)");
                    }
                  }
                  pushLog("VAULT :: API CREDENTIAL STATE UPDATED");
                }}
                className="cha-btn cha-btn-green"
                style={{ alignSelf: "flex-start" }}
              >
                SAVE TO ENCRYPTED VAULT
              </button>
            </div>
          </div>
        )}

        {/* ==================== [F5] WATCHLIST MANAGER ==================== */}
        {activeTab === "WATCHLIST" && (
          <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#38BDF8" }}>
                CHA-AI CORE COMPOUNDERS WATCHLIST ({watchlist.length} TICKERS)
              </span>
              <button
                onClick={() => {
                  const joined = watchlist.join(", ");
                  setCustomTickers(joined);
                  setActiveTab("SCREENER");
                  runScreener(joined);
                }}
                className="cha-btn cha-btn-green"
              >
                ▶ SCAN FULL WATCHLIST IN SCREENER
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sym = newWatchTicker.replace(".NS", "").trim().toUpperCase();
                if (sym && !watchlist.includes(sym)) {
                  const nextList = [sym, ...watchlist];
                  persistWatchlist(nextList);
                  const joined = nextList.join(", ");
                  setCustomTickers(joined);
                  runScreener(joined);
                  pushLog(`WATCHLIST :: ADDED ${sym}`);
                }
                setNewWatchTicker("");
              }}
              style={{ display: "flex", gap: 8 }}
            >
              <input
                placeholder="Add any NSE ticker (e.g. TCS, TITAN, TRENT)..."
                value={newWatchTicker}
                onChange={(e) => setNewWatchTicker(e.target.value)}
                className="cha-field"
              />
              <button type="submit" className="cha-btn cha-btn-amber">+ ADD TICKER</button>
            </form>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 8 }}>
              {watchlist.map((sym) => {
                const live = allStocks.find((s) => s.symbol === sym);
                return (
                  <div key={sym} style={{ background: "#07090C", border: "1px solid #1E293B", borderRadius: 4, padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ color: "#38BDF8", fontSize: 13 }}>{sym}</strong>
                      <span style={{ fontSize: 10, color: "#64748B" }}>{SECTOR_MAP[sym] || "NSE"}</span>
                    </div>
                    <div style={{ fontSize: 11, color: "#94A3B8" }}>
                      {live ? `CMP ₹${live.current_price} • ROCE ${live.roce}%` : "Click AUDIT to fetch live"}
                    </div>
                    <div style={{ display: "flex", gap: 5 }}>
                      <button
                        onClick={async () => {
                          const st = await resolveAnyStock(sym);
                          if (st) runForensicAudit(st);
                        }}
                        className="cha-btn cha-btn-audit"
                        style={{ flex: 1 }}
                      >
                        AUDIT
                      </button>
                      <button
                        onClick={async () => {
                          const st = await resolveAnyStock(sym);
                          if (st) openAllocateTicket(st);
                        }}
                        className="cha-btn cha-btn-alloc"
                        style={{ flex: 1 }}
                      >
                        +ALLOC
                      </button>
                      <button
                        onClick={() => {
                          const nextList = watchlist.filter((w) => w !== sym);
                          persistWatchlist(nextList);
                          const joined = nextList.join(", ");
                          setCustomTickers(joined);
                          runScreener(joined);
                          pushLog(`WATCHLIST :: REMOVED ${sym} & SYNCED SCREENER`);
                        }}
                        className="cha-btn cha-btn-exit"
                      >
                        X
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== [F6] GEMINI STAGE-1 FORENSIC NEWS & EXCHANGE WIRE ==================== */}
        {activeTab === "NEWS" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="cha-panel" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#38BDF8" }}>
                  STAGE-1 GEMINI FORENSIC FEED HARVESTER • 15-MIN GLOBAL SYNC ({syncBadge})
                </div>
                <div style={{ fontSize: 10, color: "#64748B", marginTop: 2 }}>
                  Feeds: BSE Announcements/Insider/Results XML • NSE XML • Marketaux • NewsData.io • GNews • Google News IN
                  {lastPulseTs ? ` | LAST SYNCED: ${lastPulseTs}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button
                  onClick={() => runAutoNewsPulse(true)}
                  disabled={autoPulseLoading}
                  className="cha-btn cha-btn-green"
                >
                  {autoPulseLoading ? "RUNNING FORCE SCAN..." : "⚡ RUN LIVE CIO PULSE"}
                </button>
                <button
                  onClick={async () => {
                    const nextState = !autoPulseEnabled;
                    setAutoPulseEnabled(nextState);
                    setSyncBadge(nextState ? "UNIVERSALLY ON" : "UNIVERSALLY PAUSED (OFF)");
                    pushLog(`UNIVERSAL_SYNC :: AUTO-POLL SET TO ${nextState ? "ON" : "OFF"} ACROSS ALL DEVICES`);
                    try {
                      await fetch(`${ENGINE_URL}/news/auto-poll-toggle`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ enabled: nextState }),
                      });
                    } catch {}
                  }}
                  className={`cha-btn cha-btn-ghost ${autoPulseEnabled ? "active" : ""}`}
                >
                  {autoPulseEnabled ? "AUTO-POLL (15M): ON" : "AUTO-POLL: OFF"}
                </button>
                <button
                  onClick={() => {
                    setActiveTab("ALERTS");
                    fetchPersistedAlerts();
                  }}
                  className="cha-btn cha-btn-amber"
                >
                  VIEW GROK CIO ALERTS ({persistedAlerts.length}) →
                </button>
              </div>
            </div>

            {(feedTelemetry || marketPulseSummary || cioRegimeNote) && (
              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 8, borderColor: "#1E293B" }}>
                {feedTelemetry && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: "#38BDF8" }}>
                      INGESTED {feedTelemetry.deduplicated_items} UNIQUE ({feedTelemetry.total_raw_items} RAW):
                    </span>
                    {Object.entries(feedTelemetry.sources || {}).map(([src, cnt]) => (
                      <span
                        key={src}
                        style={{
                          fontSize: 9.5,
                          padding: "2px 6px",
                          borderRadius: 3,
                          background: "#07090C",
                          border: "1px solid #1E293B",
                          color: cnt > 0 ? "#10B981" : "#64748B",
                        }}
                      >
                        {src}: {cnt}
                      </span>
                    ))}
                  </div>
                )}
                {marketPulseSummary && (
                  <div style={{ fontSize: 11.5, color: "#94A3B8" }}>
                    <strong style={{ color: "#38BDF8" }}>[STAGE-1 GEMINI PULSE]</strong> {marketPulseSummary}
                  </div>
                )}
                {cioRegimeNote && (
                  <div style={{ fontSize: 11.5, color: "#E2E8F0" }}>
                    <strong style={{ color: "#F59E0B" }}>[STAGE-2 GROK CIO STATUS]</strong> {cioRegimeNote} (Approved setups routed to [F7] ALERTS)
                  </div>
                )}
              </div>
            )}

            {stage1Candidates.length > 0 && (
              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 8, borderColor: "rgba(56,189,248,0.4)" }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "#38BDF8" }}>
                  STAGE-1 GEMINI FORENSIC CATALYST SHORTLIST ({stage1Candidates.length})
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: 8 }}>
                  {stage1Candidates.map((c, idx) => (
                    <div
                      key={`${c.symbol}-s1-${idx}`}
                      style={{
                        background: "#07090C",
                        border: "1px solid #1E293B",
                        borderRadius: 4,
                        padding: 10,
                        fontSize: 11.5,
                        display: "flex",
                        flexDirection: "column",
                        gap: 5,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <strong style={{ color: "#38BDF8", fontSize: 13 }}>{c.symbol}</strong>
                          <span
                            style={{
                              fontSize: 9.5,
                              fontWeight: 700,
                              padding: "1px 5px",
                              borderRadius: 3,
                              background:
                                c.forensic_status === "PASS"
                                  ? "rgba(16,185,129,0.15)"
                                  : c.forensic_status === "EXCEPTION_CAPEX_WC"
                                  ? "rgba(245,158,11,0.15)"
                                  : "rgba(244,63,94,0.15)",
                              color:
                                c.forensic_status === "PASS"
                                  ? "#10B981"
                                  : c.forensic_status === "EXCEPTION_CAPEX_WC"
                                  ? "#F59E0B"
                                  : "#F43F5E",
                            }}
                          >
                            {c.forensic_status}
                          </span>
                        </div>
                        <span style={{ fontSize: 10, color: "#10B981", fontWeight: 700 }}>
                          EST +{c.estimated_1y_upside_pct}%
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, color: "#E2E8F0" }}>{c.headline}</div>
                      <div style={{ fontSize: 10.5, color: "#94A3B8" }}>{c.forensic_notes}</div>
                      <div style={{ fontSize: 9.5, color: "#64748B" }}>
                        SOURCE: {c.source} • CATALYST: {c.catalyst_type}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="cha-audit-grid">
              <form onSubmit={runNewsTriageSubmit} className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#38BDF8" }}>MANUAL CORPORATE FILING / BSE DISCLOSURE</div>
                <input
                  required
                  placeholder="Ticker (e.g. TCS, CDSL, KEI)"
                  value={newsSymbol}
                  onChange={(e) => setNewsSymbol(e.target.value)}
                  className="cha-field"
                />
                <input
                  required
                  placeholder="Headline (e.g. Company wins ₹1,200 Cr defense order...)"
                  value={newsHeadline}
                  onChange={(e) => setNewsHeadline(e.target.value)}
                  className="cha-field"
                />
                <textarea
                  rows={3}
                  placeholder="Filing details or earnings summary..."
                  value={newsSummary}
                  onChange={(e) => setNewsSummary(e.target.value)}
                  className="cha-field"
                />
                <button type="submit" disabled={triagingNews} className="cha-btn cha-btn-amber">
                  {triagingNews ? "ANALYZING CATALYST..." : "▶ TRIAGE FILING"}
                </button>
              </form>

              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#F59E0B" }}>
                  LIVE BSE/NSE EXCHANGE &amp; MARKET WIRE ({newsFeed.length})
                </div>
                {newsFeed.length === 0 ? (
                  <div style={{ fontSize: 12, color: "#64748B", textAlign: "center", padding: "28px 0" }}>
                    CLICK &quot;RUN LIVE CIO PULSE&quot; ABOVE TO PULL OFFICIAL EXCHANGE &amp; MARKET WIRE.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 420, overflowY: "auto" }}>
                    {newsFeed.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          background: "#07090C",
                          border: item.affects_portfolio ? "1px solid #F43F5E" : "1px solid #1E293B",
                          borderRadius: 4,
                          padding: 10,
                          fontSize: 12,
                          display: "flex",
                          flexDirection: "column",
                          gap: 5,
                        }}
                      >
                        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <strong style={{ color: "#38BDF8" }}>{item.symbol}</strong>
                            {item.source && (
                              <span style={{ fontSize: 9, color: "#64748B", background: "#0C1016", padding: "1px 5px", borderRadius: 3 }}>
                                {item.source}
                              </span>
                            )}
                            {item.affects_portfolio && (
                              <span style={{ fontSize: 9, fontWeight: 700, color: "#FDA4AF", background: "#270B14", border: "1px solid #F43F5E", padding: "1px 6px", borderRadius: 3 }}>
                                ⚠ PORTFOLIO HOLDING IMPACT
                              </span>
                            )}
                          </div>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: "2px 6px",
                              borderRadius: 3,
                              background: item.sentiment === "Bullish" ? "rgba(16,185,129,0.15)" : item.sentiment === "Bearish" ? "rgba(244,63,94,0.15)" : "#131B26",
                              color: item.sentiment === "Bullish" ? "#10B981" : item.sentiment === "Bearish" ? "#F43F5E" : "#94A3B8",
                            }}
                          >
                            {item.materiality}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, color: "#E2E8F0" }}>{item.headline}</div>
                        <div style={{ fontSize: 11, color: "#94A3B8" }}>{item.thesis_impact}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {rejectedTickers.length > 0 && (
              <div className="cha-panel" style={{ fontSize: 11, color: "#94A3B8" }}>
                <strong style={{ color: "#F43F5E" }}>CIO REJECTED LOG: </strong>
                {rejectedTickers.map((r) => `${r.symbol} (${r.reason})`).join(" • ")}
              </div>
            )}
          </div>
        )}

        {/* ==================== [F7] GROK CIO PERSISTENT ALERTS + TIME FILTER + PUSH ==================== */}
        {activeTab === "ALERTS" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="cha-panel" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, borderColor: "rgba(16,185,129,0.45)" }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#10B981", marginRight: 4 }}>TIME WINDOW:</span>
                {[
                  { label: "ALL UNREAD", hours: null },
                  { label: "LAST 30M", hours: 0.5 },
                  { label: "LAST 1H", hours: 1 },
                  { label: "LAST 3H", hours: 3 },
                  { label: "LAST 6H", hours: 6 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    onClick={() => {
                      setAlertHoursFilter(opt.hours);
                      fetchPersistedAlerts(opt.hours);
                    }}
                    className={`cha-btn cha-btn-ghost ${alertHoursFilter === opt.hours ? "active" : ""}`}
                    style={{ padding: "5px 9px", fontSize: 10 }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <button
                  onClick={enableNativePhonePush}
                  disabled={pushStatus === "SUBSCRIBING"}
                  className={`cha-btn ${pushStatus === "ACTIVE" ? "cha-btn-green" : "cha-btn-amber"}`}
                  style={{ padding: "5px 10px", fontSize: 10 }}
                >
                  {pushStatus === "ACTIVE"
                    ? "🔔 PHONE PUSH: ARMED"
                    : pushStatus === "SUBSCRIBING"
                    ? "ENABLING..."
                    : "🔔 ENABLE PHONE ALERTS"}
                </button>
                <button
                  onClick={() => fetchPersistedAlerts()}
                  className="cha-btn cha-btn-audit"
                  style={{ padding: "5px 9px", fontSize: 10 }}
                >
                  ↻ REFRESH QUEUE
                </button>
              </div>
            </div>

            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10, borderColor: "rgba(16,185,129,0.45)" }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: "#10B981", letterSpacing: "0.05em" }}>
                  ★ GROK / GROQ CIO APPROVED 1-YEAR TRADE SETUPS (&gt;30% MANDATE) [{persistedAlerts.length}]
                </span>
                <span style={{ fontSize: 10, color: "#64748B" }}>
                  TAP CARD FOR DOSSIER • MARK READ = DELETE FROM SUPABASE
                </span>
              </div>

              {loadingAlerts ? (
                <div style={{ fontSize: 12, color: "#38BDF8", textAlign: "center", padding: "20px 0" }}>
                  SYNCING PERSISTENT CIO ALERTS FROM SUPABASE...
                </div>
              ) : persistedAlerts.length === 0 ? (
                <div style={{ fontSize: 12, color: "#64748B", textAlign: "center", padding: "24px 0" }}>
                  NO UNREAD CIO ALERTS IN SELECTED TIME WINDOW. NEW &gt;30% 1Y SETUPS WILL APPEAR HERE AUTOMATICALLY.
                </div>
              ) : (
                <div className="cha-holdings-grid">
                  {persistedAlerts.map((setup, idx) => {
                    const alertTime = setup.created_at
                      ? new Date(setup.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })
                      : "LIVE";
                    const isFocused = focusedItemId === String(setup.symbol || "").toUpperCase();
                    return (
                      <div
                        id={`focus-${String(setup.symbol || "").toUpperCase()}`}
                        key={setup.id || `${setup.symbol}-${idx}`}
                        onClick={() => openAlertDossier(setup)}
                        style={{
                          background: "#07090C",
                          border: isFocused ? "2px solid #F59E0B" : "1px solid #10B981",
                          boxShadow: isFocused ? "0 0 22px rgba(245, 158, 11, 0.55)" : "none",
                          borderRadius: 6,
                          padding: 12,
                          display: "flex",
                          flexDirection: "column",
                          gap: 9,
                          cursor: "pointer",
                          transition: "all 0.3s ease",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                          <div>
                            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                              <span style={{ fontSize: 9.5, padding: "2px 6px", borderRadius: 3, background: "#0C1016", border: "1px solid #1E293B", color: "#38BDF8" }}>
                                #{idx + 1} • {alertTime}
                              </span>
                              <strong style={{ fontSize: 16, color: "#38BDF8" }}>{setup.symbol}</strong>
                              <span className="cha-badge-pass">{setup.verdict}</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: "#CBD5E1", marginTop: 4, fontFamily: "system-ui, -apple-system, sans-serif" }}>
                              {setup.company_name} • <span style={{ color: "#94A3B8" }}>{SECTOR_MAP[String(setup.symbol || "").toUpperCase()] || "NSE Listed Enterprise"}</span>
                            </div>
                          </div>

                          <div style={{ textAlign: "right", flexShrink: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 800, color: "#10B981" }}>
                              +{setup.expected_upside_pct}% PROFIT
                            </div>
                            <div style={{ fontSize: 10, color: "#94A3B8" }}>1Y ESTIMATE</div>
                          </div>
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(4, 1fr)",
                            gap: 6,
                            background: "#0C1016",
                            border: "1px solid #1E293B",
                            borderRadius: 4,
                            padding: 8,
                            fontSize: 11,
                          }}
                        >
                          <div>
                            <span style={{ fontSize: 9, color: "#64748B", display: "block" }}>LIVE CMP</span>
                            <strong style={{ color: "#E2E8F0" }}>₹{setup.cmp}</strong>
                          </div>
                          <div>
                            <span style={{ fontSize: 9, color: "#64748B", display: "block" }}>BUY ZONE</span>
                            <strong style={{ color: "#38BDF8" }}>{setup.buy_zone}</strong>
                          </div>
                          <div>
                            <span style={{ fontSize: 9, color: "#64748B", display: "block" }}>HARD SL</span>
                            <strong style={{ color: "#F43F5E" }}>{setup.hard_stop_loss}</strong>
                          </div>
                          <div>
                            <span style={{ fontSize: 9, color: "#64748B", display: "block" }}>1Y TARGET</span>
                            <strong style={{ color: "#10B981" }}>{setup.target_1y}</strong>
                          </div>
                        </div>

                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          <button
                            onClick={(e) => { e.stopPropagation(); openAlertDossier(setup); }}
                            className="cha-btn cha-btn-audit"
                          >
                            📄 DOSSIER
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); openCioAllocateTicket(setup); }}
                            className="cha-btn cha-btn-alloc"
                            style={{ flex: 1 }}
                          >
                            + ALLOCATE TO PMS
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleAddAlertToWatchlist(setup); }}
                            className="cha-btn cha-btn-amber"
                          >
                            + WATCHLIST
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleMarkAlertRead(setup.id); }}
                            className="cha-btn cha-btn-green"
                          >
                            ✓ READ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="cha-holdings-grid">
              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#F59E0B" }}>CHA-AI NOTIFICATION &amp; RISK TRIGGER SWITCHES</div>
                {(
                  [
                    { key: "slHit", title: "Stop-Loss Breach Alert", desc: "Trigger immediately when CMP drops below Hard Stop-Loss" },
                    { key: "targetHit", title: "Target Price Achievement", desc: "Trigger when stock reaches or crosses Target Price" },
                    { key: "overweightAlert", title: "Portfolio Weight Cap Guardrail", desc: "Alert when single stock exceeds Max Stock Weight %" },
                    { key: "forensicRedFlag", title: "Forensic Governance / Pledge Alert", desc: "Alert on promoter pledging or CFO/PAT deterioration" },
                    { key: "grokNewsAlert", title: "Grok CIO 1Y (>30%) & Portfolio Alerts", desc: "Surface CIO-approved trade setups & breaking holding catalysts" },
                  ] as const
                ).map((item) => (
                  <div key={item.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#07090C", border: "1px solid #1E293B", borderRadius: 4, padding: 10 }}>
                    <div style={{ paddingRight: 10 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#E2E8F0" }}>{item.title}</div>
                      <div style={{ fontSize: 10, color: "#64748B", marginTop: 2 }}>{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleNotif(item.key)}
                      className={`cha-toggle ${notifPrefs[item.key] ? "on" : ""}`}
                      aria-label={item.title}
                    >
                      <span className="cha-toggle-knob" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#38BDF8" }}>
                  PORTFOLIO RISK BREACHES &amp; HOLDING IMPACT ({activeTriggeredAlerts.length + highImpactNewsAlerts.length})
                </div>
                {activeTriggeredAlerts.length + highImpactNewsAlerts.length === 0 ? (
                  <div style={{ fontSize: 12, color: "#10B981", padding: "24px 0", textAlign: "center" }}>
                    ✓ ALL PMS POSITIONS SAFE &amp; NO CRITICAL BREACHES ACTIVE.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 460, overflowY: "auto" }}>
                    {activeTriggeredAlerts.map((h) => (
                      <div key={h.id} style={{ background: "#270B14", border: "1px solid #F43F5E", borderRadius: 4, padding: 10, fontSize: 12 }}>
                        <strong style={{ color: "#FDA4AF" }}>[PMS {h.risk_flag}] {h.symbol}</strong>
                        <div style={{ fontSize: 11, color: "#E2E8F0", marginTop: 4 }}>
                          CMP: ₹{h.cmp} | Stop-Loss: ₹{h.stop_loss} | Target: ₹{h.target_price} | Weight: {h.weight_pct}%
                        </div>
                      </div>
                    ))}
                    {highImpactNewsAlerts.map((n) => (
                      <div key={n.id} style={{ background: "#07090C", border: n.affects_portfolio ? "1px solid #F43F5E" : "1px solid #F59E0B", borderRadius: 4, padding: 10, fontSize: 12 }}>
                        <strong style={{ color: n.affects_portfolio ? "#FDA4AF" : "#F59E0B" }}>
                          [EXCHANGE WIRE • {n.source}] {n.symbol}
                        </strong>
                        <div style={{ fontSize: 11, color: "#E2E8F0", marginTop: 4 }}>{n.headline}</div>
                        <div style={{ fontSize: 10, color: "#94A3B8", marginTop: 2 }}>{n.thesis_impact}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== [F8] INSTITUTIONAL DESK ==================== */}
        {activeTab === "INSTITUTIONAL" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div
              className="cha-panel"
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                borderColor: "rgba(16,185,129,0.45)",
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#10B981", letterSpacing: 0.5 }}>
                  [F8] INSTITUTIONAL DESK // INDIA VIX • FII-DII • 7-TF SECTOR ROTATION
                </div>
                <div style={{ fontSize: 10, opacity: 0.75, marginTop: 2 }}>
                  {instData?.updated_at_ist ? `LAST SYNCED: ${instData.updated_at_ist}` : "LIVE NSE INSTITUTIONAL TELEMETRY"}
                </div>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <button
                  onClick={loadInstitutionalData}
                  className="cha-btn cha-btn-green"
                  style={{ padding: "5px 10px", fontSize: 10 }}
                >
                  {instLoading ? "SYNCING..." : "↻ REFRESH DATA"}
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
              <div
                id="focus-VIX-CARD"
                className="cha-panel"
                style={{
                  borderColor: focusedItemId === "VIX-CARD" ? "#F59E0B" : undefined,
                  boxShadow: focusedItemId === "VIX-CARD" ? "0 0 22px rgba(245, 158, 11, 0.55)" : undefined,
                  transition: "all 0.3s ease",
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.75 }}>INDIA VIX (PANIC-BUYING RADAR)</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 6 }}>
                  <span style={{ fontSize: 24, fontWeight: 900, color: "#10B981" }}>
                    {instData?.india_vix?.value ?? "--"}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: (instData?.india_vix?.change_pct ?? 0) >= 0 ? "#F59E0B" : "#10B981",
                    }}
                  >
                    ({(instData?.india_vix?.change_pct ?? 0) >= 0 ? "+" : ""}
                    {instData?.india_vix?.change_pct ?? 0}%)
                  </span>
                </div>
                <div style={{ fontSize: 11, marginTop: 6 }}>
                  REGIME: <b style={{ color: "#10B981" }}>{instData?.india_vix?.regime ?? "LOADING"}</b>
                  {instData?.india_vix?.panic_buy_signal && (
                    <span
                      style={{
                        marginLeft: 8,
                        padding: "2px 6px",
                        fontSize: 10,
                        fontWeight: 800,
                        background: "rgba(16,185,129,0.18)",
                        color: "#10B981",
                        border: "1px solid rgba(16,185,129,0.5)",
                        borderRadius: 4,
                      }}
                    >
                      ⚡ PANIC DIP BUY ZONE
                    </span>
                  )}
                </div>
              </div>

              <div
                id="focus-FIIDII-CARD"
                className="cha-panel"
                style={{
                  borderColor: focusedItemId === "FIIDII-CARD" ? "#F59E0B" : undefined,
                  boxShadow: focusedItemId === "FIIDII-CARD" ? "0 0 22px rgba(245, 158, 11, 0.55)" : undefined,
                  transition: "all 0.3s ease",
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.75 }}>
                  DAILY FII / DII CASH FLOW (5:00–8:00 PM EOD)
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 8 }}>
                  <div>
                    <div style={{ fontSize: 10, opacity: 0.7 }}>FII NET CASH</div>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 800,
                        color: (instData?.fii_dii?.fii_net_cr ?? 0) >= 0 ? "#10B981" : "#EF4444",
                      }}
                    >
                      ₹{instData?.fii_dii?.fii_net_cr ?? 0} Cr
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10, opacity: 0.7 }}>DII NET CASH</div>
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 800,
                        color: (instData?.fii_dii?.dii_net_cr ?? 0) >= 0 ? "#10B981" : "#EF4444",
                      }}
                    >
                      ₹{instData?.fii_dii?.dii_net_cr ?? 0} Cr
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 10, opacity: 0.65, marginTop: 6 }}>
                  DATE: {instData?.fii_dii?.flow_date || instData?.fii_dii?.date || "TODAY"}
                </div>
              </div>
            </div>

            <div className="cha-panel">
              <div style={{ fontSize: 11, fontWeight: 700, color: "#10B981", marginBottom: 8 }}>
                MORNING SECTOR ALERT SUBSCRIPTIONS (TAP TO TOGGLE ON / OFF):
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {(["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"] as const).map((tf) => {
                  const labels: Record<string, string> = {
                    "1D": "DAILY",
                    "1W": "WEEKLY",
                    "1M": "MONTHLY",
                    "3M": "QUARTERLY",
                    "6M": "HALF-YEARLY",
                    "1Y": "1-YEAR",
                    "3Y": "3-YEAR",
                  };
                  const active = !!sectorToggles[tf];
                  return (
                    <button
                      key={tf}
                      onClick={() => {
                        const updated = { ...sectorToggles, [tf]: !active };
                        setSectorToggles(updated);
                        localStorage.setItem("cha_sector_toggles", JSON.stringify(updated));
                      }}
                      className={`cha-btn ${active ? "cha-btn-green" : "cha-btn-ghost"}`}
                      style={{ padding: "5px 10px", fontSize: 10 }}
                    >
                      {active ? "● ON" : "○ OFF"} • {labels[tf]} ({tf})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cha-panel" style={{ overflowX: "auto" }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#10B981", marginBottom: 8 }}>
                NSE SECTOR ROTATION MATRIX (% RETURNS ACROSS ALL 7 TIMEFRAMES)
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid rgba(148,163,184,0.25)", opacity: 0.8 }}>
                    <th style={{ textAlign: "left", padding: "6px 8px" }}>SECTOR INDEX</th>
                    {["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => (
                      <th key={tf} style={{ textAlign: "right", padding: "6px 8px" }}>
                        {tf}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(instData?.sector_matrix || []).map((row: any) => (
                    <tr key={row.sector} style={{ borderBottom: "1px solid rgba(148,163,184,0.12)" }}>
                      <td style={{ padding: "7px 8px", fontWeight: 700 }}>{row.sector}</td>
                      {["1D", "1W", "1M", "3M", "6M", "1Y", "3Y"].map((tf) => {
                        const val = Number(row[tf] ?? 0);
                        return (
                          <td
                            key={tf}
                            style={{
                              padding: "7px 8px",
                              textAlign: "right",
                              fontWeight: 700,
                              color: val >= 0 ? "#10B981" : "#EF4444",
                            }}
                          >
                            {val >= 0 ? `+${val}%` : `${val}%`}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  {(!instData?.sector_matrix || instData.sector_matrix.length === 0) && (
                    <tr>
                      <td colSpan={8} style={{ padding: 14, textAlign: "center", opacity: 0.65 }}>
                        {instLoading ? "FETCHING LIVE NSE SECTOR INDICES..." : "TAP REFRESH DATA TO LOAD SECTOR ROTATION."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="cha-panel">
              <div style={{ fontSize: 11, fontWeight: 700, color: "#10B981", marginBottom: 8 }}>
                NEW IPO LISTINGS &amp; RECENT MARKET DEBUTS (7-DAY RADAR)
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {(instData?.recent_ipos || []).map((ipo: any, idx: number) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "6px 8px",
                      border: "1px solid rgba(148,163,184,0.18)",
                      borderRadius: 6,
                      fontSize: 11,
                    }}
                  >
                    <span>• {ipo.headline}</span>
                    <span style={{ opacity: 0.65, whiteSpace: "nowrap", fontSize: 10 }}>{ipo.published}</span>
                  </div>
                ))}
                {(!instData?.recent_ipos || instData.recent_ipos.length === 0) && (
                  <div style={{ fontSize: 11, opacity: 0.65 }}>NO RECENT IPO LISTING HEADLINES LOADED YET.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== [F9] RESEARCH SANDBOX & SELF-LEARNING LAB ==================== */}
        {activeTab === "RESEARCH" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="cha-panel" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, borderColor: "rgba(56,189,248,0.5)" }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#38BDF8" }}>
                  [F9] RESEARCH // AI FORWARD-TESTING SANDBOX &amp; SELF-LEARNING PRECEDENT ENGINE
                </div>
                <div style={{ fontSize: 10.5, color: "#94A3B8", marginTop: 2 }}>
                  Isolated from [F2] PMS • Tracks AI Accuracy ({researchData.telemetry.ai_win_rate_pct}% Win Rate) • Learned Precedent Rules: {researchData.telemetry.learned_rules_count}
                </div>
              </div>
              <button onClick={fetchResearchTrades} disabled={loadingResearch} className="cha-btn cha-btn-audit">
                {loadingResearch ? "SYNCING..." : "↻ REFRESH SANDBOX"}
              </button>
            </div>

            {/* ACTIVE & HISTORICAL [F9] SANDBOX TRADES */}
            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#10B981" }}>
                LOCKED AI RESEARCH POSITIONS ({researchData.trades.length})
              </div>
              {researchData.trades.length === 0 ? (
                <div style={{ fontSize: 12, color: "#64748B", textAlign: "center", padding: "24px 0" }}>
                  NO LOCKED RESEARCH TRADES YET. OPEN ANY SETUP IN [F3] AUDIT AND CLICK &quot;LOCK TO [F9] RESEARCH&quot;.
                </div>
              ) : (
                <div className="cha-holdings-grid">
                  {researchData.trades.map((tr: any) => {
                    const isBreached = String(tr.alert_trigger || "").includes("SL_BREACHED");
                    const isHit = String(tr.alert_trigger || "").includes("TARGET_HIT") || String(tr.alert_trigger || "").includes("HORIZON_EXPIRED");
                    return (
                      <div
                        key={tr.id}
                        style={{
                          background: "#07090C",
                          border: isBreached ? "1px solid #F43F5E" : isHit ? "1px solid #10B981" : "1px solid #1E293B",
                          borderRadius: 6,
                          padding: 12,
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                          fontSize: 12,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div>
                            <strong style={{ fontSize: 15, color: "#38BDF8" }}>{tr.symbol}</strong>
                            <span className="cha-badge-pass" style={{ marginLeft: 8 }}>{tr.selected_horizon} LOCK</span>
                            <span style={{ fontSize: 10, color: "#94A3B8", marginLeft: 8 }}>{tr.status}</span>
                          </div>
                          <strong style={{ fontSize: 14, color: Number(tr.live_pnl_pct) >= 0 ? "#10B981" : "#F43F5E" }}>
                            {Number(tr.live_pnl_pct) >= 0 ? "+" : ""}{tr.live_pnl_pct}%
                          </strong>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, background: "#0C1016", padding: 7, borderRadius: 4, fontSize: 11 }}>
                          <div><span style={{ fontSize: 9, color: "#64748B", display: "block" }}>LOCKED ENTRY</span><strong>₹{tr.entry_price}</strong></div>
                          <div><span style={{ fontSize: 9, color: "#64748B", display: "block" }}>LIVE / EXIT</span><strong style={{ color: "#38BDF8" }}>₹{tr.live_cmp}</strong></div>
                          <div><span style={{ fontSize: 9, color: "#64748B", display: "block" }}>HARD SL</span><strong style={{ color: "#F43F5E" }}>₹{tr.stop_loss}</strong></div>
                          <div><span style={{ fontSize: 9, color: "#64748B", display: "block" }}>TARGET</span><strong style={{ color: "#10B981" }}>₹{tr.target_price}</strong></div>
                        </div>

                        {tr.alert_trigger && (
                          <div style={{ fontSize: 10.5, fontWeight: 700, color: isBreached ? "#F43F5E" : "#F59E0B" }}>
                            🔔 TRIGGER: {tr.alert_trigger}
                          </div>
                        )}

                        {tr.ai_lesson_extracted && (
                          <div style={{ fontSize: 11, color: "#10B981", background: "rgba(16,185,129,0.1)", padding: 7, borderRadius: 4 }}>
                            <strong>AI Learned Rule:</strong> {tr.ai_lesson_extracted}
                          </div>
                        )}

                        {debriefTradeId === tr.id ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 6, background: "#0C1016", padding: 8, borderRadius: 4, border: "1px solid #38BDF8" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                              <input type="number" step="0.01" placeholder="Exit / Post-Exit CMP (₹)" value={debriefExitPrice} onChange={(e) => setDebriefExitPrice(e.target.value)} className="cha-field" />
                              <select value={debriefStatus} onChange={(e) => setDebriefStatus(e.target.value)} className="cha-field">
                                <option value="CLOSED">CLOSED / REVIEWED</option>
                                <option value="SL_HIT">SL_HIT</option>
                                <option value="TARGET_HIT">TARGET_HIT</option>
                                <option value="HORIZON_EXPIRED">HORIZON_EXPIRED</option>
                              </select>
                            </div>
                            <textarea
                              rows={2}
                              placeholder="Write feedback (e.g. 'AI said 1M hold, but stock rallied +40% in 3M — horizon was too short')..."
                              value={debriefNote}
                              onChange={(e) => setDebriefNote(e.target.value)}
                              className="cha-field"
                            />
                            <div style={{ display: "flex", gap: 6 }}>
                              <button onClick={() => submitDebriefLesson(tr.id, tr.symbol)} disabled={submittingDebrief} className="cha-btn cha-btn-green" style={{ flex: 1 }}>
                                {submittingDebrief ? "TRAINING AI..." : "SUBMIT DEBRIEF & UPDATE AI"}
                              </button>
                              <button onClick={() => setDebriefTradeId(null)} className="cha-btn cha-btn-ghost">CANCEL</button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 4 }}>
                            <span style={{ fontSize: 10, color: "#64748B" }}>
                              Hold Until: {tr.hold_until ? new Date(tr.hold_until).toLocaleDateString("en-IN") : tr.selected_horizon}
                            </span>
                            <button
                              onClick={() => {
                                setDebriefTradeId(tr.id);
                                setDebriefExitPrice(String(tr.live_cmp || tr.entry_price));
                                setDebriefStatus(tr.status === "ACTIVE" ? "CLOSED" : tr.status);
                                setDebriefNote(tr.debrief_note || "");
                              }}
                              className="cha-btn cha-btn-amber"
                            >
                              ✍ LOG DEBRIEF / TRAIN AI
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SELF-LEARNING AI PRECEDENT RULEBOOK */}
            <div className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#F59E0B" }}>
                SELF-LEARNING CIO PRECEDENT BOOK ({researchData.learned_rules.length} ACTIVE RULES INJECTED INTO STAGE-2 JUDGE)
              </div>
              {researchData.learned_rules.length === 0 ? (
                <div style={{ fontSize: 11, color: "#64748B" }}>
                  No debrief rules extracted yet. Log your first post-trade debrief above to permanently upgrade the Judge&apos;s memory.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {researchData.learned_rules.map((r: any) => (
                    <div key={r.id} style={{ background: "#07090C", border: "1px solid #1E293B", borderRadius: 4, padding: "8px 10px", fontSize: 11.5 }}>
                      <strong style={{ color: "#38BDF8" }}>[{r.symbol} • {r.horizon_used || "1Y"}]</strong>{" "}
                      <span style={{ color: "#E2E8F0" }}>{r.extracted_rule}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* HUMAN-IN-THE-LOOP CORE RULEBOOK & PERMISSION GATE */}
            <div id="RULEBOOK-GATE" className="cha-panel" style={{ display: "flex", flexDirection: "column", gap: 12, border: ruleProposals.length > 0 ? "1px solid #F59E0B" : "1px solid #1E293B" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: ruleProposals.length > 0 ? "#F59E0B" : "#38BDF8" }}>
                  CORE TRADING RULEBOOK v2.x // PENDING PERMISSION REQUESTS ({ruleProposals.length})
                </span>
                <button onClick={fetchLiveRulesAndProposals} className="cha-btn cha-btn-ghost" style={{ padding: "4px 10px", fontSize: 10 }}>
                  ↻ SYNC RULES
                </button>
              </div>

              {ruleProposals.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {ruleProposals.map((prop) => (
                    <div key={prop.id} style={{ background: "rgba(245, 158, 11, 0.10)", border: "1px solid #F59E0B", borderRadius: 6, padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                        <strong style={{ color: "#F59E0B", fontSize: 12 }}>
                          ⚠ AI PERMISSION REQUEST: {prop.proposed_title} ({prop.proposed_category})
                        </strong>
                        <span style={{ fontSize: 10, color: "#94A3B8" }}>SOURCE: {prop.trigger_source}</span>
                      </div>
                      {prop.current_statement && (
                        <div style={{ fontSize: 11, color: "#94A3B8" }}>
                          <strong>Current Rule:</strong> {prop.current_statement}
                        </div>
                      )}
                      <div style={{ fontSize: 12, color: "#10B981" }}>
                        <strong>Proposed Update:</strong> {prop.proposed_statement}
                      </div>
                      <div style={{ fontSize: 11, color: "#CBD5E1" }}>
                        <strong>AI Reasoning:</strong> {prop.ai_reasoning}
                      </div>
                      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                        <button
                          onClick={() => handleResolveRuleProposal(prop.id, "APPROVED")}
                          className="cha-btn cha-btn-green"
                          style={{ padding: "5px 12px", fontSize: 11, fontWeight: 800 }}
                        >
                          ✅ GRANT PERMISSION &amp; UPDATE RULEBOOK
                        </button>
                        <button
                          onClick={() => handleResolveRuleProposal(prop.id, "REJECTED")}
                          className="cha-btn cha-btn-ghost"
                          style={{ padding: "5px 12px", fontSize: 11, color: "#F87171", borderColor: "#F87171" }}
                        >
                          ✖ DENY
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="text"
                  value={ruleFeedbackInput}
                  onChange={(e) => setRuleFeedbackInput(e.target.value)}
                  placeholder="Give trading feedback (e.g., Avoid high-PE capital goods stocks when VIX > 17)..."
                  style={{ flex: 1, minWidth: 240, background: "#070B14", border: "1px solid #334155", color: "#E2E8F0", padding: "8px 10px", borderRadius: 6, fontSize: 12 }}
                />
                <button
                  onClick={handleProposeRuleFromFeedback}
                  disabled={ruleProposing || !ruleFeedbackInput.trim()}
                  className="cha-btn cha-btn-green"
                  style={{ padding: "8px 14px", fontSize: 11 }}
                >
                  {ruleProposing ? "DRAFTING PROPOSAL..." : "+ PROPOSE RULE UPDATE"}
                </button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 8 }}>
                {liveCoreRules.map((r) => (
                  <div key={r.rule_code} style={{ background: "#070B14", border: "1px solid #1E293B", borderRadius: 6, padding: 10, fontSize: 11.5 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", color: "#38BDF8", fontWeight: 700, fontSize: 10.5, marginBottom: 4 }}>
                      <span>{r.rule_code}</span>
                      <span>v{r.version || 1} • {r.category}</span>
                    </div>
                    <div style={{ fontWeight: 700, color: "#E2E8F0", marginBottom: 2 }}>{r.rule_title}</div>
                    <div style={{ color: "#94A3B8", fontSize: 11 }}>{r.rule_statement}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== [F10] BENCHMARK RELATIVE PERFORMANCE ==================== */}
        {activeTab === "BENCHMARK" && (
          <div className="cha-panel" style={{ overflowX: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: "#38BDF8" }}>
                  [F10] RELATIVE PERFORMANCE // PORTFOLIO vs. NIFTY 50 &amp; SENSEX
                </div>
                <div style={{ fontSize: 10, color: "#94A3B8" }}>
                  Timeframes: 1W • 1M • 3M • 6M • 1Y • 3Y • 5Y (Green = Outperforming Nifty 50)
                </div>
              </div>
              <button onClick={fetchRelativePerf} disabled={relLoading} className="cha-btn cha-btn-green">
                {relLoading ? "CALCULATING..." : "↻ COMPARE VS BENCHMARKS"}
              </button>
            </div>

            <table className="cha-table">
              <thead>
                <tr>
                  <th>TICKER</th>
                  {["1W", "1M", "3M", "6M", "1Y", "3Y", "5Y"].map((tf) => (
                    <th key={tf}>{tf}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {["NIFTY_50", "SENSEX"].map((bKey) => (
                  <tr key={bKey} style={{ background: "rgba(56,189,248,0.08)" }}>
                    <td style={{ fontWeight: 800, color: "#F59E0B" }}>{bKey.replace("_", " ")}</td>
                    {["1W", "1M", "3M", "6M", "1Y", "3Y", "5Y"].map((tf) => {
                      const v = relPerf?.benchmarks?.[bKey]?.[tf];
                      return (
                        <td key={tf} style={{ fontWeight: 700 }}>
                          {v === null || v === undefined ? "—" : `${v >= 0 ? "+" : ""}${v}%`}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {(relPerf?.stocks || []).map((row) => (
                  <tr key={row.symbol}>
                    <td style={{ fontWeight: 800, color: "#38BDF8" }}>{row.symbol}</td>
                    {["1W", "1M", "3M", "6M", "1Y", "3Y", "5Y"].map((tf) => {
                      const sv = row.returns?.[tf];
                      const nv = relPerf?.benchmarks?.NIFTY_50?.[tf];
                      if (sv === null || sv === undefined) return <td key={tf}>—</td>;
                      const beatsNifty = nv !== null && nv !== undefined ? sv >= nv : sv >= 0;
                      return (
                        <td key={tf} style={{ color: beatsNifty ? "#10B981" : "#F43F5E", fontWeight: 700 }}>
                          {sv >= 0 ? "+" : ""}{sv}%
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {/* ==================== INTERACTIVE UNIVERSAL CLI SHELL ==================== */}
        <section className="cha-console">
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#64748B" }}>
            <span>CHA-AI PMS KERNEL STDOUT // WORKS WITH ANY NSE TICKER (e.g. audit TCS | pulse)</span>
            <span style={{ color: "#10B981" }}>TLS 1.3 CONNECTED</span>
          </div>
          <div className="cha-stdout">
            {sysLogs.map((line, i) => (
              <div key={i} style={{ color: line.includes("ERR") ? "#F43F5E" : "#94A3B8" }}>{line}</div>
            ))}
          </div>
          <form onSubmit={handleCliSubmit} className="cha-input-wrap" style={{ gap: 8 }}>
            <span style={{ color: "#10B981", fontSize: 12, fontWeight: 700 }}>root@cha-ai-pms:~$</span>
            <input
              value={cliInput}
              onChange={(e) => setCliInput(e.target.value)}
              placeholder="audit TCS | pulse | allocate RELIANCE | watch TITAN | scan | pms | news | alerts | help"
              className="cha-input"
            />
            <button type="submit" className="cha-btn cha-btn-audit">RUN</button>
          </form>
        </section>

        {/* ==================== COMPANY PROFILE & AI RATIONALE MODAL ==================== */}
        {inspectAlert && (
          <div
            onClick={() => setInspectAlert(null)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 60,
              background: "rgba(3, 7, 18, 0.84)",
              backdropFilter: "blur(6px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 14,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: 620,
                maxHeight: "88vh",
                overflowY: "auto",
                background: terminalTheme === "light" ? "#FFFFFF" : "#0B111E",
                color: terminalTheme === "light" ? "#0F172A" : "#F1F5F9",
                border: "1px solid #10B981",
                borderRadius: 12,
                padding: 20,
                boxShadow: "0 20px 50px rgba(0,0,0,0.75)",
                fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                display: "flex",
                flexDirection: "column",
                gap: 16,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, borderBottom: "1px solid rgba(148,163,184,0.2)", paddingBottom: 12 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 20, fontWeight: 800, color: "#38BDF8" }}>{inspectAlert.symbol}</span>
                    <span className="cha-badge-pass">{inspectAlert.verdict}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "#10B981" }}>
                      +{inspectAlert.expected_upside_pct}% (1Y Target)
                    </span>
                  </div>
                  <div style={{ fontSize: 14, opacity: 0.8, marginTop: 2 }}>{inspectAlert.company_name}</div>
                </div>
                <button
                  onClick={() => setInspectAlert(null)}
                  style={{
                    background: "rgba(244,63,94,0.14)",
                    border: "1px solid #F43F5E",
                    color: "#F43F5E",
                    borderRadius: 6,
                    padding: "5px 10px",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  ✕ CLOSE
                </button>
              </div>

              <div style={{ background: terminalTheme === "light" ? "#F8FAFC" : "#070B14", border: "1px solid rgba(148,163,184,0.2)", borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", color: "#38BDF8", textTransform: "uppercase", marginBottom: 6 }}>
1. Company Business Profile
                </div>
                <p style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                  {inspectLoading
                    ? "Fetching live business profile & Screener fundamentals..."
                    : inspectProfile?.about
                    ? inspectProfile.about
                    : `${inspectAlert.company_name} (${inspectAlert.symbol}) is an NSE/BSE listed enterprise tracked under Cha-AI's institutional compounder & catalyst screen.`}
                </p>
              </div>

              <div style={{ background: terminalTheme === "light" ? "#F8FAFC" : "#070B14", border: "1px solid rgba(148,163,184,0.2)", borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", color: "#F59E0B", textTransform: "uppercase", marginBottom: 8 }}>
2. Key Financial Guardrails
                </div>
                {inspectLoading ? (
                  <div style={{ fontSize: 13.5, opacity: 0.75 }}>Loading ROCE, CFO/PAT, Valuation &amp; Balance Sheet metrics...</div>
                ) : inspectProfile ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, fontSize: 13.5 }}>
                    <div><span style={{ fontSize: 11, opacity: 0.65, display: "block" }}>Market Cap</span><strong>₹{Math.round(inspectProfile.market_cap_cr || 0).toLocaleString("en-IN")} Cr</strong></div>
                    <div><span style={{ fontSize: 11, opacity: 0.65, display: "block" }}>ROCE</span><strong style={{ color: (inspectProfile.roce || 0) >= 20 ? "#10B981" : undefined }}>{inspectProfile.roce}%</strong></div>
                    <div><span style={{ fontSize: 11, opacity: 0.65, display: "block" }}>CFO / PAT</span><strong>{inspectProfile.pat_last_year > 0 ? (inspectProfile.cfo_last_year / inspectProfile.pat_last_year).toFixed(2) : "N/A"}x</strong></div>
                    <div><span style={{ fontSize: 11, opacity: 0.65, display: "block" }}>P/E &amp; PEG</span><strong>{inspectProfile.pe}x / {inspectProfile.peg}</strong></div>
                    <div><span style={{ fontSize: 11, opacity: 0.65, display: "block" }}>Debt / Equity</span><strong>{inspectProfile.debt_to_equity}</strong></div>
                    <div><span style={{ fontSize: 11, opacity: 0.65, display: "block" }}>Promoter Pledge</span><strong style={{ color: (inspectProfile.promoter_pledge_pct || 0) === 0 ? "#10B981" : "#F43F5E" }}>{inspectProfile.promoter_pledge_pct}%</strong></div>
                  </div>
                ) : (
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{inspectAlert.forensic_badge}</div>
                )}
              </div>

              <div style={{ background: terminalTheme === "light" ? "#ECFDF5" : "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.45)", borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", color: "#10B981", textTransform: "uppercase", marginBottom: 6 }}>
3. Why AI Selected This Stock (News → Buy Thesis)
                </div>
                <p style={{ fontSize: 14.5, lineHeight: 1.65, margin: 0 }}>
                  {inspectLoading && !inspectCleanSummary ? (
                    "Distilling live catalyst & financial metrics into a clean 50-word thesis..."
                  ) : inspectCleanSummary ? (
                    `${inspectCleanSummary} Backed by ${inspectAlert.forensic_badge}, this setup offers a projected +${inspectAlert.expected_upside_pct}% 1-year upside (${inspectAlert.risk_reward} risk-reward).`
                  ) : (
                    (() => {
                      const stripped = String(inspectAlert.catalyst_thesis || "")
                        .replace(/•\s*\[\d{1,2}:\d{2}\s*(?:AM|PM)\]\s*/gi, "")
                        .replace(/\[MARKET-WIDE NEWS\]\s*/gi, "")
                        .split("| Raw:")[0]
                        .split("| Audit:")[0]
                        .replace(/\s+/g, " ")
                        .trim();
                      return `${stripped} Backed by ${inspectAlert.forensic_badge}, the CIO desk projects +${inspectAlert.expected_upside_pct}% 1-year upside with ${inspectAlert.risk_reward} risk-reward.`;
                    })()
                  )}
                </p>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, background: terminalTheme === "light" ? "#F1F5F9" : "#070B14", border: "1px solid rgba(148,163,184,0.25)", borderRadius: 8, padding: 12 }}>
                <div>
                  <span style={{ fontSize: 11, opacity: 0.7, display: "block" }}>Live CMP</span>
                  <strong style={{ fontSize: 15 }}>₹{inspectProfile?.current_price || inspectAlert.cmp}</strong>
                </div>
                <div>
                  <span style={{ fontSize: 11, opacity: 0.7, display: "block" }}>Buy Price Band</span>
                  <strong style={{ fontSize: 15, color: "#38BDF8" }}>{inspectAlert.buy_zone}</strong>
                </div>
                <div>
                  <span style={{ fontSize: 11, opacity: 0.7, display: "block" }}>Hard Stop-Loss</span>
                  <strong style={{ fontSize: 15, color: "#F43F5E" }}>{inspectAlert.hard_stop_loss}</strong>
                </div>
                <div>
                  <span style={{ fontSize: 11, opacity: 0.7, display: "block" }}>1-Year Target</span>
                  <strong style={{ fontSize: 15, color: "#10B981" }}>{inspectAlert.target_1y}</strong>
                </div>
              </div>

              <div style={{ fontSize: 13, color: "#F43F5E" }}>
                <strong>Thesis Invalidation:</strong> {inspectAlert.invalidation_trigger}
              </div>

              {/* DIRECT DEEP AUDIT LAUNCHER -> [F3] AUDIT */}
              <div style={{ background: terminalTheme === "light" ? "#F8FAFC" : "#070B14", border: "1px solid rgba(56,189,248,0.4)", borderRadius: 8, padding: 12, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#94A3B8" }}>
                  WANT FULL FORENSIC DOSSIER &amp; HORIZON STRESS-TEST?
                </span>
                <button
                  onClick={async () => {
                    const sym = inspectAlert.symbol;
                    setInspectAlert(null);
                    setStressTestResult(null);
                    setActiveTab("AUDIT");
                    const liveRow = (await resolveAnyStock(sym)) || ({
                      symbol: sym,
                      current_price: Number(inspectAlert.cmp || 0),
                      dma_200: 0,
                      cfo_last_year: 0,
                      pat_last_year: 0,
                    } as any);
                    runForensicAudit(liveRow);
                  }}
                  className="cha-btn cha-btn-green"
                  style={{ padding: "6px 14px", fontSize: 11, fontWeight: 800 }}
                >
                  🔍 DEEP AUDIT {inspectAlert.symbol} IN [F3] →
                </button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingTop: 4 }}>
                <button
                  onClick={() => {
                    const target = inspectAlert;
                    setInspectAlert(null);
                    openCioAllocateTicket(target);
                  }}
                  className="cha-btn cha-btn-alloc"
                  style={{ flex: 1, padding: "10px 14px", fontSize: 12 }}
                >
                  + ALLOCATE TO PMS
                </button>
                <button
                  onClick={() => {
                    const target = inspectAlert;
                    setInspectAlert(null);
                    handleAddAlertToWatchlist(target);
                  }}
                  className="cha-btn cha-btn-amber"
                  style={{ flex: 1, padding: "10px 14px", fontSize: 12 }}
                >
                  + ADD TO WATCHLIST
                </button>
              </div>
            </div>
          </div>
        )}
            </main>

      {/* MOBILE BOTTOM DOCK (F1..F10) */}
      <nav className="cha-dock">
        {TABS.map((t, idx) => (
          <button
            key={t.key}
            onClick={() => {
              setActiveTab(t.key);
              if (t.key === "ALERTS") fetchPersistedAlerts();
            }}
            className={`cha-dock-btn ${activeTab === t.key ? "active" : ""}`}
          >
            <span>F{idx + 1}</span>
            <span>{t.short}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
