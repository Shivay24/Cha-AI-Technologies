"use client";

import React, { useState, useEffect, useCallback } from "react";

const ENGINE_URL =
  process.env.NEXT_PUBLIC_QUANT_ENGINE_URL || "https://cha-ai-technologies.onrender.com";

type AdminTab = "COMMAND" | "CLIENTS" | "RESEARCH" | "COMPLIANCE" | "SYSTEM";

export default function SuperAdminPortal() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [totpCode, setTotpCode] = useState("");
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState<AdminTab>("COMMAND");
  const [loading, setLoading] = useState(false);

  const [overview, setOverview] = useState<any>(null);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>("");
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

  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const fmtInr = (v: number) =>
    `₹${Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/overview`, {
        credentials: "include",
      });
      if (res.status === 401) {
        setAuthed(false);
        setChecking(false);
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
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.logs || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (!authed) return;
    if (tab === "RESEARCH") fetchModelTargets();
    if (tab === "COMPLIANCE") fetchAuditLogs();
  }, [authed, tab, fetchModelTargets, fetchAuditLogs]);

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
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setAuthError(d.detail || "Invalid 6-digit TOTP code.");
        return;
      }
      setAuthed(true);
      setTotpCode("");
      fetchOverview();
    } catch {
      setAuthError("Unable to reach Render backend.");
    }
  };

  const openClientDetail = async (ownerId: string) => {
    setSelectedOwnerId(ownerId);
    setTab("CLIENTS");
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/client/${ownerId}`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setClientDetail(data);
        setMetaForm(data.internal_metadata || {});
      }
    } catch {}
  };

  const saveClientMeta = async () => {
    if (!selectedOwnerId) return;
    setSavingMeta(true);
    try {
      const res = await fetch(
        `${ENGINE_URL}/super-admin/api/client/${selectedOwnerId}/metadata`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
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
      headers: { "Content-Type": "application/json" },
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

  const toggleClientActive = async (profileId: string, nextActive: boolean) => {
    const res = await fetch(
      `${ENGINE_URL}/super-admin/api/client/${profileId}/suspend`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
      { method: "POST", credentials: "include" }
    );
    if (res.ok) {
      showToast("All trusted devices unbound (force logout).");
      fetchOverview();
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#05080f] text-slate-300 font-mono flex items-center justify-center">
        Verifying Super Admin 2FA session...
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="min-h-screen bg-[#05080f] text-slate-100 font-mono flex items-center justify-center p-4">
        <form
          onSubmit={handleTotpSubmit}
          className="w-full max-w-sm bg-[#0b1120] border border-slate-800 rounded-xl p-6 shadow-2xl"
        >
          <div className="text-emerald-400 font-bold tracking-widest text-sm">
            CHA-AI SUPER ADMIN
          </div>
          <div className="text-slate-400 text-xs mt-1 mb-5">
            RESEARCH DESK // AUTHY &amp; GOOGLE AUTHENTICATOR 2FA
          </div>
          {authError && (
            <div className="text-red-400 text-xs mb-3 bg-red-950/40 border border-red-900 rounded p-2">
              {authError}
            </div>
          )}
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            required
            className="w-full bg-[#05080f] border border-slate-700 rounded-lg py-3 px-4 text-center text-2xl tracking-[0.5em] text-emerald-400 mb-4 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold py-2.5 rounded-lg tracking-wider text-sm"
          >
            UNLOCK RESEARCH DESK
          </button>
        </form>
      </div>
    );
  }

  const agg = overview?.aggregate || {};
  const clients = overview?.clients || [];
  const breaches = overview?.breach_queue || [];
  const apiTelemetry = overview?.api_telemetry || {};

  return (
    <div className="min-h-screen bg-[#05080f] text-slate-100 font-mono p-4 md:p-6">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-600 text-slate-950 font-bold text-xs px-4 py-2 rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4 mb-5">
        <div>
          <div className="text-emerald-400 font-extrabold text-lg tracking-wider">
            CHA-AI SUPER ADMIN // RESEARCH DESK
          </div>
          <div className="text-slate-400 text-xs">
            Institutional Multi-Client Command, Risk Governance &amp; Model Portfolio
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={fetchOverview}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-xs font-bold"
          >
            {loading ? "SYNCING..." : "↻ REFRESH"}
          </button>
          <a
            href="/"
            className="px-3 py-1.5 bg-sky-900/60 hover:bg-sky-800 border border-sky-700 rounded text-xs font-bold"
          >
            ← TERMINAL
          </a>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {(
          [
            ["COMMAND", "[S1] COMMAND"],
            ["CLIENTS", "[S2] CLIENTS"],
            ["RESEARCH", "[S3] RESEARCH DESK"],
            ["COMPLIANCE", "[S4] COMPLIANCE & TAX"],
            ["SYSTEM", "[S5] ACCESS & SYSTEM"],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition ${
              tab === id
                ? "bg-emerald-500 text-slate-950 border-emerald-400"
                : "bg-[#0b1120] text-slate-300 border-slate-800 hover:border-slate-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* S1: COMMAND */}
      {tab === "COMMAND" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">TOTAL PLATFORM AUM</div>
              <div className="text-lg font-extrabold text-sky-400 mt-1">{fmtInr(agg.total_aum)}</div>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">DEPLOYED CAPITAL</div>
              <div className="text-lg font-extrabold text-slate-100 mt-1">{fmtInr(agg.total_invested)}</div>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">UNINVESTED CASH</div>
              <div className="text-lg font-extrabold text-amber-400 mt-1">{fmtInr(agg.total_cash)}</div>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">OPEN PLATFORM P&amp;L</div>
              <div className={`text-lg font-extrabold mt-1 ${(agg.total_open_pnl || 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {(agg.total_open_pnl || 0) >= 0 ? "+" : ""}{fmtInr(agg.total_open_pnl)}
              </div>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">RULE BREACHES</div>
              <div className={`text-lg font-extrabold mt-1 ${(agg.breach_count || 0) > 0 ? "text-red-400" : "text-emerald-400"}`}>
                {agg.breach_count || 0} ALERTS
              </div>
            </div>
          </div>

          <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-4">
            <div className="text-xs font-bold text-slate-300 mb-3">LIVE RULE-BREACH &amp; RISK QUEUE</div>
            {breaches.length === 0 ? (
              <div className="text-xs text-emerald-400">All client portfolios within risk &amp; weight limits.</div>
            ) : (
              <div className="space-y-2">
                {breaches.map((b: any, i: number) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 bg-red-950/30 border border-red-900/60 rounded p-2.5 text-xs"
                  >
                    <div>
                      <span className="font-bold text-red-400">{b.client}</span> — {b.detail}
                    </div>
                    <button
                      onClick={() => openClientDetail(b.owner_id)}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-bold"
                    >
                      INSPECT →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-4">
            <div className="text-xs font-bold text-slate-300 mb-3">CLIENT HEALTH HEATMAP ({clients.length})</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {clients.map((c: any) => (
                <button
                  key={c.owner_id}
                  onClick={() => openClientDetail(c.owner_id)}
                  className={`text-left p-3 rounded-lg border transition ${
                    c.health === "RED"
                      ? "bg-red-950/20 border-red-800/70 hover:border-red-500"
                      : c.health === "YELLOW"
                      ? "bg-amber-950/20 border-amber-800/70 hover:border-amber-500"
                      : "bg-emerald-950/20 border-emerald-800/70 hover:border-emerald-500"
                  }`}
                >
                  <div className="flex justify-between items-center text-xs font-bold">
                    <span>{c.full_name}</span>
                    <span className={c.pnl_pct >= 0 ? "text-emerald-400" : "text-red-400"}>
                      {c.pnl_pct >= 0 ? "+" : ""}{c.pnl_pct}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    AUM: {fmtInr(c.corpus)} | Dep: {fmtInr(c.invested)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    KYC: {c.kyc_status} • Breaches: {c.breaches.length}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* S2: CLIENTS */}
      {tab === "CLIENTS" && (
        <div className="space-y-5">
          <div className="bg-[#0b1120] border border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="p-3">Client</th>
                  <th className="p-3 text-right">Corpus</th>
                  <th className="p-3 text-right">Deployed</th>
                  <th className="p-3 text-right">P&amp;L %</th>
                  <th className="p-3">Risk</th>
                  <th className="p-3">KYC</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c: any) => (
                  <tr key={c.owner_id} className="border-t border-slate-800 hover:bg-slate-900/50">
                    <td className="p-3">
                      <div className="font-bold text-sky-400">{c.full_name}</div>
                      <div className="text-[10px] text-slate-400">{c.email}</div>
                    </td>
                    <td className="p-3 text-right">{fmtInr(c.corpus)}</td>
                    <td className="p-3 text-right">{fmtInr(c.invested)}</td>
                    <td className={`p-3 text-right font-bold ${c.pnl_pct >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {c.pnl_pct >= 0 ? "+" : ""}{c.pnl_pct}%
                    </td>
                    <td className="p-3">{c.risk_appetite}</td>
                    <td className="p-3">{c.kyc_status}</td>
                    <td className="p-3">
                      <button
                        onClick={() => openClientDetail(c.owner_id)}
                        className="px-2.5 py-1 bg-emerald-600/20 text-emerald-400 border border-emerald-700 rounded text-[11px] font-bold"
                      >
                        EDIT / VIEW
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {clientDetail && (
            <div className="bg-[#0b1120] border border-emerald-800/70 rounded-lg p-4 space-y-4">
              <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                <div className="font-bold text-emerald-400 text-sm">
                  INTERNAL EDITABLE PARAMETERS — {clientDetail.profile?.full_name || selectedOwnerId}
                </div>
                <button
                  onClick={saveClientMeta}
                  disabled={savingMeta}
                  className="px-4 py-1.5 bg-emerald-500 text-slate-950 font-extrabold rounded text-xs"
                >
                  {savingMeta ? "SAVING..." : "SAVE PARAMETERS"}
                </button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400 text-[10px]">Mgmt Fee (% p.a.)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={metaForm.management_fee_pct ?? 2}
                    onChange={(e) => setMetaForm({ ...metaForm, management_fee_pct: e.target.value })}
                    className="w-full bg-[#05080f] border border-slate-700 rounded p-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 text-[10px]">Perf Fee (%)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={metaForm.performance_fee_pct ?? 0}
                    onChange={(e) => setMetaForm({ ...metaForm, performance_fee_pct: e.target.value })}
                    className="w-full bg-[#05080f] border border-slate-700 rounded p-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 text-[10px]">Max Sector Wt (%)</span>
                  <input
                    type="number"
                    value={metaForm.max_sector_weight_pct ?? 25}
                    onChange={(e) => setMetaForm({ ...metaForm, max_sector_weight_pct: e.target.value })}
                    className="w-full bg-[#05080f] border border-slate-700 rounded p-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 text-[10px]">KYC Status</span>
                  <select
                    value={metaForm.kyc_status ?? "PENDING"}
                    onChange={(e) => setMetaForm({ ...metaForm, kyc_status: e.target.value })}
                    className="w-full bg-[#05080f] border border-slate-700 rounded p-2"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="VERIFIED">VERIFIED</option>
                    <option value="REJECTED">REJECTED</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 text-[10px]">Risk Appetite</span>
                  <select
                    value={metaForm.risk_appetite ?? "MODERATE"}
                    onChange={(e) => setMetaForm({ ...metaForm, risk_appetite: e.target.value })}
                    className="w-full bg-[#05080f] border border-slate-700 rounded p-2"
                  >
                    <option value="CONSERVATIVE">CONSERVATIVE</option>
                    <option value="MODERATE">MODERATE</option>
                    <option value="AGGRESSIVE">AGGRESSIVE</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 text-[10px]">Carried STCL (₹)</span>
                  <input
                    type="number"
                    value={metaForm.carried_forward_stcl ?? 0}
                    onChange={(e) => setMetaForm({ ...metaForm, carried_forward_stcl: e.target.value })}
                    className="w-full bg-[#05080f] border border-slate-700 rounded p-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 text-[10px]">Carried LTCL (₹)</span>
                  <input
                    type="number"
                    value={metaForm.carried_forward_ltcl ?? 0}
                    onChange={(e) => setMetaForm({ ...metaForm, carried_forward_ltcl: e.target.value })}
                    className="w-full bg-[#05080f] border border-slate-700 rounded p-2"
                  />
                </label>
                <label className="flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    checked={Boolean(metaForm.trading_frozen)}
                    onChange={(e) => setMetaForm({ ...metaForm, trading_frozen: e.target.checked })}
                  />
                  <span className="text-red-400 font-bold text-[11px]">FREEZE TRADING</span>
                </label>
              </div>
              <label className="block space-y-1 text-xs">
                <span className="text-slate-400 text-[10px]">RM Internal Notes (Hidden from Client)</span>
                <textarea
                  rows={2}
                  value={metaForm.rm_internal_notes ?? ""}
                  onChange={(e) => setMetaForm({ ...metaForm, rm_internal_notes: e.target.value })}
                  className="w-full bg-[#05080f] border border-slate-700 rounded p-2"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* S3: RESEARCH DESK */}
      {tab === "RESEARCH" && (
        <div className="space-y-5">
          <form onSubmit={saveModelTarget} className="bg-[#0b1120] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="text-xs font-bold text-emerald-400">ADD / UPDATE MODEL PORTFOLIO &amp; COVERAGE</div>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5 text-xs">
              <input placeholder="SYMBOL (e.g. CDSL)" value={newTarget.symbol} onChange={(e) => setNewTarget({ ...newTarget, symbol: e.target.value })} className="bg-[#05080f] border border-slate-700 rounded p-2" required />
              <input placeholder="Sector" value={newTarget.sector} onChange={(e) => setNewTarget({ ...newTarget, sector: e.target.value })} className="bg-[#05080f] border border-slate-700 rounded p-2" />
              <input type="number" placeholder="Target Wt %" value={newTarget.target_weight_pct} onChange={(e) => setNewTarget({ ...newTarget, target_weight_pct: e.target.value })} className="bg-[#05080f] border border-slate-700 rounded p-2" />
              <select value={newTarget.rating} onChange={(e) => setNewTarget({ ...newTarget, rating: e.target.value })} className="bg-[#05080f] border border-slate-700 rounded p-2">
                <option value="STRONG_BUY">STRONG_BUY</option>
                <option value="BUY">BUY</option>
                <option value="HOLD">HOLD</option>
                <option value="EXIT">EXIT</option>
              </select>
              <input type="number" placeholder="SL ₹" value={newTarget.hard_stop_loss} onChange={(e) => setNewTarget({ ...newTarget, hard_stop_loss: e.target.value })} className="bg-[#05080f] border border-slate-700 rounded p-2" />
              <input type="number" placeholder="1Y Target ₹" value={newTarget.target_1y} onChange={(e) => setNewTarget({ ...newTarget, target_1y: e.target.value })} className="bg-[#05080f] border border-slate-700 rounded p-2" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              <input placeholder="Client-facing thesis..." value={newTarget.client_thesis} onChange={(e) => setNewTarget({ ...newTarget, client_thesis: e.target.value })} className="bg-[#05080f] border border-slate-700 rounded p-2" />
              <input placeholder="Internal desk notes (hidden)..." value={newTarget.internal_notes} onChange={(e) => setNewTarget({ ...newTarget, internal_notes: e.target.value })} className="bg-[#05080f] border border-slate-700 rounded p-2" />
            </div>
            <button type="submit" className="px-4 py-1.5 bg-emerald-500 text-slate-950 font-extrabold rounded text-xs">
              SAVE TARGET
            </button>
          </form>

          <div className="bg-[#0b1120] border border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="p-3">Symbol</th>
                  <th className="p-3">Sector</th>
                  <th className="p-3">Rating</th>
                  <th className="p-3 text-right">Target Wt %</th>
                  <th className="p-3 text-right">SL</th>
                  <th className="p-3 text-right">1Y Target</th>
                </tr>
              </thead>
              <tbody>
                {modelTargets.map((m: any) => (
                  <tr key={m.symbol} className="border-t border-slate-800">
                    <td className="p-3 font-bold text-sky-400">{m.symbol}</td>
                    <td className="p-3">{m.sector}</td>
                    <td className="p-3 font-bold text-emerald-400">{m.rating}</td>
                    <td className="p-3 text-right">{m.target_weight_pct}%</td>
                    <td className="p-3 text-right">₹{m.hard_stop_loss}</td>
                    <td className="p-3 text-right">₹{m.target_1y}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* S4: COMPLIANCE & TAX */}
      {tab === "COMPLIANCE" && (
        <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-4 overflow-x-auto">
          <div className="text-xs font-bold text-slate-300 mb-3">PLATFORM AUDIT TRAIL ({auditLogs.length})</div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-900 text-slate-400 uppercase text-[10px]">
              <tr>
                <th className="p-2.5">Timestamp</th>
                <th className="p-2.5">Actor</th>
                <th className="p-2.5">Action</th>
                <th className="p-2.5">Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((l: any) => (
                <tr key={l.id} className="border-t border-slate-800">
                  <td className="p-2.5 text-slate-400">{String(l.created_at || "").slice(0, 19).replace("T", " ")}</td>
                  <td className="p-2.5 font-bold">{l.actor_email}</td>
                  <td className="p-2.5 text-amber-400">{l.action_type}</td>
                  <td className="p-2.5 text-slate-300">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* S5: ACCESS & SYSTEM */}
      {tab === "SYSTEM" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">GEMINI / STAGE-1 CALLS</div>
              <div className="text-lg font-extrabold text-emerald-400 mt-1">{apiTelemetry.gemini_calls || 0}</div>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">GROK / STAGE-2 CALLS</div>
              <div className="text-lg font-extrabold text-sky-400 mt-1">{apiTelemetry.grok_calls || 0}</div>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">FCM PUSHES SENT</div>
              <div className="text-lg font-extrabold text-amber-400 mt-1">{apiTelemetry.fcm_pushes || 0}</div>
            </div>
            <div className="bg-[#0b1120] border border-slate-800 rounded-lg p-3.5">
              <div className="text-[10px] text-slate-400">LAST SCAN</div>
              <div className="text-xs font-bold text-slate-200 mt-2">{apiTelemetry.last_scan_at || "N/A"}</div>
            </div>
          </div>

          <div className="bg-[#0b1120] border border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="p-3">Client</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Bound Devices</th>
                  <th className="p-3">Controls</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c: any) => (
                  <tr key={c.owner_id} className="border-t border-slate-800">
                    <td className="p-3">
                      <div className="font-bold">{c.full_name}</div>
                      <div className="text-[10px] text-slate-400">{c.email}</div>
                    </td>
                    <td className="p-3">
                      <span className={c.is_active ? "text-emerald-400 font-bold" : "text-red-400 font-bold"}>
                        {c.is_active ? "ACTIVE" : "SUSPENDED"}
                      </span>
                    </td>
                    <td className="p-3">{c.trusted_devices_count} device(s)</td>
                    <td className="p-3 flex gap-2">
                      <button
                        onClick={() => toggleClientActive(c.profile_id, !c.is_active)}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-bold"
                      >
                        {c.is_active ? "SUSPEND" : "ACTIVATE"}
                      </button>
                      <button
                        onClick={() => unbindDevices(c.profile_id)}
                        className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-800 rounded text-[11px] font-bold text-red-300"
                      >
                        UNBIND DEVICES
                      </button>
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
