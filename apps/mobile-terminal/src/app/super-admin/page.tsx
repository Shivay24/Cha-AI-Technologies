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
  const [embeddedDeskTab, setEmbeddedDeskTab] = useState<string | null>(null);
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

  const openClientDetail = async (ownerId: string) => {
    setSelectedOwnerId(ownerId);
    setEmbeddedDeskTab(null);
    setTab("CLIENTS");
    try {
      const res = await fetch(`${ENGINE_URL}/super-admin/api/client/${ownerId}`, {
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

  const styles = `
    .sa-root { min-height: 100vh; background: #05080f; color: #e2e8f0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; padding: 18px 22px; box-sizing: border-box; }
    .sa-center { min-height: 100vh; background: #05080f; color: #e2e8f0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .sa-auth-box { width: 100%; max-width: 360px; background: #0b1120; border: 1px solid #1e293b; border-radius: 12px; padding: 26px; box-shadow: 0 18px 45px rgba(0,0,0,0.6); }
    .sa-brand { color: #10b981; font-weight: 800; font-size: 16px; letter-spacing: 0.08em; }
    .sa-sub { color: #94a3b8; font-size: 11px; margin-top: 4px; }
    .sa-input { width: 100%; box-sizing: border-box; background: #05080f; border: 1px solid #334155; color: #f8fafc; border-radius: 6px; padding: 9px 10px; font-family: inherit; font-size: 12px; }
    .sa-otp { font-size: 24px; letter-spacing: 0.45em; text-align: center; color: #10b981; padding: 12px; margin: 16px 0; }
    .sa-btn { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; border-radius: 6px; padding: 7px 12px; font-family: inherit; font-size: 11px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-block; }
    .sa-btn-green { background: #10b981; color: #05080f; border-color: #10b981; font-weight: 800; }
    .sa-btn-red { background: #450a0a; color: #fca5a5; border-color: #991b1b; }
    .sa-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; border-bottom: 1px solid #1e293b; padding-bottom: 14px; margin-bottom: 16px; }
    .sa-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .sa-grid-5 { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 16px; }
    .sa-grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
    .sa-grid-4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
    .sa-card { background: #0b1120; border: 1px solid #1e293b; border-radius: 8px; padding: 14px; margin-bottom: 14px; overflow-x: auto; }
    .sa-label { font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; }
    .sa-val { font-size: 18px; font-weight: 800; margin-top: 5px; }
    .sa-pos { color: #34d399; }
    .sa-neg { color: #f87171; }
    .sa-blue { color: #38bdf8; }
    .sa-amber { color: #fbbf24; }
    .sa-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .sa-table th { text-align: left; padding: 9px 10px; background: #0f172a; color: #94a3b8; font-size: 10px; text-transform: uppercase; border-bottom: 1px solid #1e293b; }
    .sa-table td { padding: 9px 10px; border-bottom: 1px solid #1e293b; }
    .sa-num { text-align: right !important; }
    .sa-toast { position: fixed; top: 16px; right: 16px; background: #10b981; color: #05080f; font-weight: 800; font-size: 12px; padding: 10px 14px; border-radius: 8px; z-index: 999; }
    .sa-err { background: #450a0a; border: 1px solid #991b1b; color: #fca5a5; padding: 8px 10px; border-radius: 6px; font-size: 11px; margin-top: 10px; }
    .sa-breach { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; background: #2a0a0a; border: 1px solid #7f1d1d; padding: 9px 12px; border-radius: 6px; font-size: 12px; margin-bottom: 8px; }
    .sa-heat { text-align: left; background: #0b1120; border: 1px solid #1e293b; border-radius: 8px; padding: 12px; cursor: pointer; color: #e2e8f0; font-family: inherit; }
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
          <div className="sa-brand">CHA-AI SUPER ADMIN</div>
          <div className="sa-sub">RESEARCH DESK // AUTHY &amp; GOOGLE AUTHENTICATOR 2FA</div>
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
          <button type="submit" className="sa-btn sa-btn-green" style={{ width: "100%", padding: "11px" }}>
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
    <div className="sa-root">
      <style>{styles}</style>
      {toast && <div className="sa-toast">{toast}</div>}

      <div className="sa-header">
        <div>
          <div className="sa-brand" style={{ fontSize: "19px" }}>CHA-AI SUPER ADMIN // RESEARCH DESK</div>
          <div className="sa-sub">Institutional Multi-Client Command, Risk Governance &amp; Model Portfolio</div>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button onClick={fetchOverview} className="sa-btn">{loading ? "SYNCING..." : "↻ REFRESH"}</button>
          <a
            href="/?tab=F1&sa_bypass=1"
            onClick={() => {
              if (typeof window !== "undefined") {
                const t = getToken();
                if (t) localStorage.setItem("CHA_SA_PERSONAL_BYPASS", t);
              }
            }}
            className="sa-btn sa-btn-green"
          >
            ⚡ MY PERSONAL TERMINAL →
          </a>
        </div>
      </div>

      <div className="sa-tabs">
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
            onClick={() => {
              setEmbeddedDeskTab(null);
              setTab(id);
            }}
            className={`sa-btn ${!embeddedDeskTab && tab === id ? "sa-btn-green" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Inline Embedded Desk Tabs (No PMS / No Benchmark) */}
      <div className="sa-tabs" style={{ marginTop: "-10px", paddingBottom: "10px", borderBottom: "1px solid #1e293b" }}>
        <span className="sa-label" style={{ alignSelf: "center", marginRight: "6px" }}>DESK TABS:</span>
        {[
          ["F1", "[F1] SCREENER"],
          ["F3", "[F3] AUDIT"],
          ["F4", "[F4] VAULT"],
          ["F5", "[F5] WATCHLIST"],
          ["F6", "[F6] NEWS"],
          ["F7", "[F7] ALERTS"],
          ["F8", "[F8] INSTITUTIONAL"],
          ["F9", "[F9] RESEARCH"],
        ].map(([code, label]) => (
          <button
            key={code}
            onClick={() => {
              if (typeof window !== "undefined") {
                const t = getToken();
                if (t) localStorage.setItem("CHA_SA_PERSONAL_BYPASS", t);
              }
              setEmbeddedDeskTab(code);
            }}
            className={`sa-btn ${embeddedDeskTab === code ? "sa-btn-green" : ""}`}
            style={{
              fontSize: "10px",
              padding: "5px 9px",
              borderColor: embeddedDeskTab === code ? "#10b981" : "#0369a1",
              color: embeddedDeskTab === code ? "#05080f" : "#38bdf8",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {embeddedDeskTab && (
        <div className="sa-card" style={{ padding: 0, overflow: "hidden", borderColor: "#0369a1" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "#0f172a", borderBottom: "1px solid #1e293b" }}>
            <span className="sa-blue" style={{ fontSize: "11px", fontWeight: 700 }}>
              LIVE EMBEDDED VIEW // [{embeddedDeskTab}]
            </span>
            <button onClick={() => setEmbeddedDeskTab(null)} className="sa-btn" style={{ padding: "4px 8px", fontSize: "10px" }}>
              ✕ CLOSE VIEW
            </button>
          </div>
          <iframe
            key={embeddedDeskTab}
            src={`/?tab=${embeddedDeskTab}&sa_bypass=1&embed=1`}
            style={{ width: "100%", height: "80vh", border: "none", background: "#05080f" }}
            title={`Desk Tab ${embeddedDeskTab}`}
          />
        </div>
      )}

      {!embeddedDeskTab && tab === "COMMAND" && (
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
            <div className="sa-label" style={{ marginBottom: "10px", fontWeight: 700 }}>Live Rule-Breach &amp; Risk Queue</div>
            {breaches.length === 0 ? (
              <div className="sa-pos" style={{ fontSize: "12px" }}>All client portfolios within risk &amp; weight limits.</div>
            ) : (
              breaches.map((b: any, i: number) => (
                <div key={i} className="sa-breach">
                  <div><strong className="sa-neg">{b.client}</strong> — {b.detail}</div>
                  <button onClick={() => openClientDetail(b.owner_id)} className="sa-btn">INSPECT →</button>
                </div>
              ))
            )}
          </div>

          <div className="sa-card">
            <div className="sa-label" style={{ marginBottom: "10px", fontWeight: 700 }}>Client Health Heatmap ({clients.length})</div>
            <div className="sa-grid-3">
              {clients.map((c: any) => (
                <button
                  key={c.owner_id}
                  onClick={() => openClientDetail(c.owner_id)}
                  className="sa-heat"
                  style={{
                    borderColor: c.health === "RED" ? "#991b1b" : c.health === "YELLOW" ? "#92400e" : "#065f46",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "12px" }}>
                    <span>{c.full_name}</span>
                    <span className={c.pnl_pct >= 0 ? "sa-pos" : "sa-neg"}>{c.pnl_pct >= 0 ? "+" : ""}{c.pnl_pct}%</span>
                  </div>
                  <div className="sa-sub">AUM: {fmtInr(c.corpus)} | Dep: {fmtInr(c.invested)}</div>
                  <div className="sa-sub" style={{ fontSize: "10px" }}>KYC: {c.kyc_status} • Breaches: {c.breaches.length}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {!embeddedDeskTab && tab === "CLIENTS" && (
        <div>
          <div className="sa-card">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th className="sa-num">Corpus</th>
                  <th className="sa-num">Deployed</th>
                  <th className="sa-num">P&amp;L %</th>
                  <th>Risk</th>
                  <th>KYC</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c: any) => (
                  <tr key={c.owner_id}>
                    <td><strong className="sa-blue">{c.full_name}</strong><div className="sa-sub">{c.email}</div></td>
                    <td className="sa-num">{fmtInr(c.corpus)}</td>
                    <td className="sa-num">{fmtInr(c.invested)}</td>
                    <td className={`sa-num ${c.pnl_pct >= 0 ? "sa-pos" : "sa-neg"}`}><strong>{c.pnl_pct >= 0 ? "+" : ""}{c.pnl_pct}%</strong></td>
                    <td>{c.risk_appetite}</td>
                    <td>{c.kyc_status}</td>
                    <td><button onClick={() => openClientDetail(c.owner_id)} className="sa-btn sa-btn-green">EDIT / VIEW</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {clientDetail && (
            <div className="sa-card" style={{ borderColor: "#065f46" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <div className="sa-brand" style={{ fontSize: "13px" }}>INTERNAL EDITABLE PARAMETERS — {clientDetail.profile?.full_name || selectedOwnerId}</div>
                <button onClick={saveClientMeta} disabled={savingMeta} className="sa-btn sa-btn-green">{savingMeta ? "SAVING..." : "SAVE PARAMETERS"}</button>
              </div>
              <div className="sa-grid-4">
                <label><div className="sa-label">Mgmt Fee (% p.a.)</div><input type="number" step="0.1" className="sa-input" value={metaForm.management_fee_pct ?? 2} onChange={(e) => setMetaForm({ ...metaForm, management_fee_pct: e.target.value })} /></label>
                <label><div className="sa-label">Perf Fee (%)</div><input type="number" step="0.5" className="sa-input" value={metaForm.performance_fee_pct ?? 0} onChange={(e) => setMetaForm({ ...metaForm, performance_fee_pct: e.target.value })} /></label>
                <label><div className="sa-label">Max Sector Wt (%)</div><input type="number" className="sa-input" value={metaForm.max_sector_weight_pct ?? 25} onChange={(e) => setMetaForm({ ...metaForm, max_sector_weight_pct: e.target.value })} /></label>
                <label><div className="sa-label">KYC Status</div><select className="sa-input" value={metaForm.kyc_status ?? "PENDING"} onChange={(e) => setMetaForm({ ...metaForm, kyc_status: e.target.value })}><option value="PENDING">PENDING</option><option value="VERIFIED">VERIFIED</option><option value="REJECTED">REJECTED</option></select></label>
                <label><div className="sa-label">Risk Appetite</div><select className="sa-input" value={metaForm.risk_appetite ?? "MODERATE"} onChange={(e) => setMetaForm({ ...metaForm, risk_appetite: e.target.value })}><option value="CONSERVATIVE">CONSERVATIVE</option><option value="MODERATE">MODERATE</option><option value="AGGRESSIVE">AGGRESSIVE</option></select></label>
                <label><div className="sa-label">Carried STCL (₹)</div><input type="number" className="sa-input" value={metaForm.carried_forward_stcl ?? 0} onChange={(e) => setMetaForm({ ...metaForm, carried_forward_stcl: e.target.value })} /></label>
                <label><div className="sa-label">Carried LTCL (₹)</div><input type="number" className="sa-input" value={metaForm.carried_forward_ltcl ?? 0} onChange={(e) => setMetaForm({ ...metaForm, carried_forward_ltcl: e.target.value })} /></label>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", paddingTop: "16px" }}><input type="checkbox" checked={Boolean(metaForm.trading_frozen)} onChange={(e) => setMetaForm({ ...metaForm, trading_frozen: e.target.checked })} /><span className="sa-neg" style={{ fontSize: "11px", fontWeight: 700 }}>FREEZE TRADING</span></label>
              </div>
              <label style={{ display: "block", marginTop: "12px" }}><div className="sa-label">RM Internal Notes (Hidden from Client)</div><textarea rows={2} className="sa-input" value={metaForm.rm_internal_notes ?? ""} onChange={(e) => setMetaForm({ ...metaForm, rm_internal_notes: e.target.value })} /></label>
            </div>
          )}
        </div>
      )}

      {!embeddedDeskTab && tab === "RESEARCH" && (
        <div>
          <form onSubmit={saveModelTarget} className="sa-card">
            <div className="sa-brand" style={{ fontSize: "12px", marginBottom: "10px" }}>ADD / UPDATE MODEL PORTFOLIO &amp; COVERAGE</div>
            <div className="sa-grid-4" style={{ marginBottom: "10px" }}>
              <input className="sa-input" placeholder="SYMBOL (e.g. CDSL)" value={newTarget.symbol} onChange={(e) => setNewTarget({ ...newTarget, symbol: e.target.value })} required />
              <input className="sa-input" placeholder="Sector" value={newTarget.sector} onChange={(e) => setNewTarget({ ...newTarget, sector: e.target.value })} />
              <input className="sa-input" type="number" placeholder="Target Wt %" value={newTarget.target_weight_pct} onChange={(e) => setNewTarget({ ...newTarget, target_weight_pct: e.target.value })} />
              <select className="sa-input" value={newTarget.rating} onChange={(e) => setNewTarget({ ...newTarget, rating: e.target.value })}><option value="STRONG_BUY">STRONG_BUY</option><option value="BUY">BUY</option><option value="HOLD">HOLD</option><option value="EXIT">EXIT</option></select>
              <input className="sa-input" type="number" placeholder="SL ₹" value={newTarget.hard_stop_loss} onChange={(e) => setNewTarget({ ...newTarget, hard_stop_loss: e.target.value })} />
              <input className="sa-input" type="number" placeholder="1Y Target ₹" value={newTarget.target_1y} onChange={(e) => setNewTarget({ ...newTarget, target_1y: e.target.value })} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "10px" }}>
              <input className="sa-input" placeholder="Client-facing thesis..." value={newTarget.client_thesis} onChange={(e) => setNewTarget({ ...newTarget, client_thesis: e.target.value })} />
              <input className="sa-input" placeholder="Internal desk notes (hidden)..." value={newTarget.internal_notes} onChange={(e) => setNewTarget({ ...newTarget, internal_notes: e.target.value })} />
            </div>
            <button type="submit" className="sa-btn sa-btn-green">SAVE TARGET</button>
          </form>

          <div className="sa-card">
            <table className="sa-table">
              <thead><tr><th>Symbol</th><th>Sector</th><th>Rating</th><th className="sa-num">Target Wt %</th><th className="sa-num">SL</th><th className="sa-num">1Y Target</th></tr></thead>
              <tbody>
                {modelTargets.map((m: any) => (
                  <tr key={m.symbol}>
                    <td><strong className="sa-blue">{m.symbol}</strong></td>
                    <td>{m.sector}</td>
                    <td className="sa-pos"><strong>{m.rating}</strong></td>
                    <td className="sa-num">{m.target_weight_pct}%</td>
                    <td className="sa-num">₹{m.hard_stop_loss}</td>
                    <td className="sa-num">₹{m.target_1y}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!embeddedDeskTab && tab === "COMPLIANCE" && (
        <div className="sa-card">
          <div className="sa-label" style={{ marginBottom: "10px", fontWeight: 700 }}>Platform Audit Trail ({auditLogs.length})</div>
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

      {!embeddedDeskTab && tab === "SYSTEM" && (
        <div>
          <div className="sa-grid-4" style={{ marginBottom: "14px" }}>
            <div className="sa-card"><div className="sa-label">Gemini / Stage-1 Calls</div><div className="sa-val sa-pos">{apiTelemetry.gemini_calls || 0}</div></div>
            <div className="sa-card"><div className="sa-label">Grok / Stage-2 Calls</div><div className="sa-val sa-blue">{apiTelemetry.grok_calls || 0}</div></div>
            <div className="sa-card"><div className="sa-label">FCM Pushes Sent</div><div className="sa-val sa-amber">{apiTelemetry.fcm_pushes || 0}</div></div>
            <div className="sa-card"><div className="sa-label">Last Scan</div><div style={{ fontSize: "12px", fontWeight: 700, marginTop: "8px" }}>{apiTelemetry.last_scan_at || "N/A"}</div></div>
          </div>

          <div className="sa-card">
            <table className="sa-table">
              <thead><tr><th>Client</th><th>Status</th><th>Bound Devices</th><th>Controls</th></tr></thead>
              <tbody>
                {clients.map((c: any) => (
                  <tr key={c.owner_id}>
                    <td><strong>{c.full_name}</strong><div className="sa-sub">{c.email}</div></td>
                    <td><strong className={c.is_active ? "sa-pos" : "sa-neg"}>{c.is_active ? "ACTIVE" : "SUSPENDED"}</strong></td>
                    <td>{c.trusted_devices_count} device(s)</td>
                    <td style={{ display: "flex", gap: "8px" }}>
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
