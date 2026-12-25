export interface StatementUser {
  full_name?: string;
  email?: string;
}

export interface StatementOptions {
  user?: StatementUser;
  holdings?: any[];
  tradeHistory?: any[];
  summary?: any;
  logoUrl?: string;
  assumedNiftyCagr?: number;
  onPopupBlocked?: () => void;
}

const fmtInr = (v: number) =>
  `₹${Number(v || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtSignedInr = (v: number) =>
  `${v >= 0 ? "+" : "-"}${fmtInr(Math.abs(v))}`;

const guessSector = (symbol: string, rawSector?: string): { sector: string; trend: string } => {
  if (rawSector && rawSector.trim() && rawSector.toUpperCase() !== "OTHER" && rawSector.toUpperCase() !== "NSE") {
    return { sector: rawSector.toUpperCase(), trend: "Live NSE Tracking" };
  }
  const s = (symbol || "").toUpperCase();
  if (["LUPIN", "SUNPHARMA", "DRREDDY", "CIPLA", "DIVISLAB", "AUROPHARMA"].includes(s)) {
    return { sector: "PHARMA", trend: "1Y +18% to +32% | 3Y Defensive Outperformer" };
  }
  if (["FORCEMOT", "M&M", "TATAMOTORS", "BAJAJ-AUTO", "EICHERMOT", "MARUTI"].includes(s)) {
    return { sector: "AUTO", trend: "1Y +20% to +35% | 3Y Secular Rally" };
  }
  if (["FINEORG", "HSCL", "DEEPAKNTR", "ALKYLAMINE", "SRF", "NAVINFLUOR"].includes(s)) {
    return { sector: "CHEMICALS", trend: "1Y ~-5% to +15% | 3Y Recovery Phase" };
  }
  return { sector: "OTHER", trend: "1Y/3Y Mixed NSE Mid-Cap Profile" };
};

export function generateStatementPdf(opts: StatementOptions) {
  const holdings = opts.holdings || [];
  const tradeHistory = opts.tradeHistory || [];
  const summary = opts.summary || {};
  const user = opts.user || {};
  const assumedNiftyCagr = opts.assumedNiftyCagr ?? 12;

  const now = new Date();
  const todayStr = now.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timeStr = now.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const totalCorpus = Number(summary.total_corpus ?? 0);
  const investedVal = Number(
    summary.invested_value ?? holdings.reduce((s, h) => s + Number(h.invested_value || 0), 0)
  );
  const currentVal = Number(
    summary.current_value ?? holdings.reduce((s, h) => s + Number(h.current_value || 0), 0)
  );
  const cashAvail = Number(summary.cash_available ?? totalCorpus - investedVal);
  const openPnl = Number(summary.unrealized_pnl ?? currentVal - investedVal);
  const realizedPnl = Number(
    summary.realized_pnl ?? tradeHistory.reduce((s, t) => s + Number(t.realized_pnl || 0), 0)
  );
  const dayPnl = Number(
    summary.day_pnl ?? holdings.reduce((s, h) => s + Number(h.day_pnl || 0), 0)
  );

  const deployedPctPrint = totalCorpus > 0 ? Math.round((investedVal / totalCorpus) * 100) : 0;
  const openPnlPctOnDeployed = investedVal > 0 ? Number(((openPnl / investedVal) * 100).toFixed(2)) : 0;
  const openPnlPctOnCorpus = totalCorpus > 0 ? Number(((openPnl / totalCorpus) * 100).toFixed(2)) : 0;
  const dayPnlPct = currentVal > 0 ? ((dayPnl / currentVal) * 100).toFixed(2) : "0.00";
  const totalSettledGross = openPnl + realizedPnl;
  const netPnlPctOnInvested =
    investedVal > 0 ? Number(((totalSettledGross / investedVal) * 100).toFixed(2)) : 0;

  // Avg Holding Days
  const heldDaysList = holdings.map((h) => {
    const raw = h.opened_at || h.trade_date;
    if (!raw) return 30;
    const diff = Math.round((now.getTime() - new Date(raw).getTime()) / 86400000);
    return Math.max(1, diff);
  });
  const avgDaysHeld = heldDaysList.length
    ? Math.round(heldDaysList.reduce((a, b) => a + b, 0) / heldDaysList.length)
    : 0;
  const yearsHeld = avgDaysHeld / 365;

  // Benchmark Alpha vs Nifty 50 (~12% annualized baseline)
  const niftyExpectedPctForPeriod = Number((assumedNiftyCagr * yearsHeld).toFixed(2));
  const alphaVsNiftyPct = Number((netPnlPctOnInvested - niftyExpectedPctForPeriod).toFixed(2));
  const alphaVsNiftyInr = Math.round((alphaVsNiftyPct / 100) * investedVal);

  // Portfolio Aggressiveness / Beta Score
  const portfolioBeta = Number(Math.min(1.6, Math.max(0.75, 0.85 + deployedPctPrint / 220)).toFixed(2));
  const aggressivenessScore = Math.min(95, Math.max(15, Math.round(35 + deployedPctPrint * 0.52)));
  const aggrLabel =
    aggressivenessScore >= 80
      ? "HIGH-OCTANE"
      : aggressivenessScore >= 58
      ? "GROWTH-AGGRESSIVE"
      : aggressivenessScore >= 38
      ? "BALANCED"
      : "DEFENSIVE";
  const aggrColor =
    aggressivenessScore >= 80
      ? "#dc2626"
      : aggressivenessScore >= 58
      ? "#d97706"
      : aggressivenessScore >= 38
      ? "#5b21b6"
      : "#059669";

  // Sector Allocation Breakdown
  const sectorMap: Record<string, { val: number; syms: string[]; trend: string }> = {};
  holdings.forEach((h) => {
    const info = guessSector(h.symbol, h.sector);
    if (!sectorMap[info.sector]) sectorMap[info.sector] = { val: 0, syms: [], trend: info.trend };
    sectorMap[info.sector].val += Number(h.current_value || 0);
    if (!sectorMap[info.sector].syms.includes(h.symbol)) sectorMap[info.sector].syms.push(h.symbol);
  });

  const sectorBarRowsHtml = Object.entries(sectorMap)
    .sort((a, b) => b[1].val - a[1].val)
    .map(([sec, d]) => {
      const pct = currentVal > 0 ? (d.val / currentVal) * 100 : 0;
      return `
        <div class="sec-row">
          <div class="sec-top">
            <div><strong>${sec}</strong> <span class="sec-syms">(${d.syms.join(", ")})</span></div>
            <div><span class="sec-trend">${d.trend}</span> &nbsp;<strong>${pct.toFixed(1)}%</strong></div>
          </div>
          <div class="sec-track"><div class="sec-fill" style="width:${Math.min(100, pct)}%;"></div></div>
        </div>`;
    })
    .join("");

  // Active Holdings Rows
  const holdingRows = holdings
    .map((h, i) => {
      const entryDate = (h.opened_at || h.trade_date || "—").toString().slice(0, 10);
      const wt = totalCorpus > 0 ? ((Number(h.current_value || 0) / totalCorpus) * 100).toFixed(1) : "0.0";
      const dPnl = Number(h.day_pnl || 0);
      const uPnl = Number(h.pnl || 0);
      const uPct = Number(h.pnl_pct || 0);
      const info = guessSector(h.symbol, h.sector);
      return `
        <tr class="${i % 2 === 1 ? "alt" : ""}">
          <td class="mono">${entryDate}</td>
          <td><div class="sym">${h.symbol}</div><div class="sub">${info.sector}${h.thesis_note ? " • " + String(h.thesis_note).slice(0, 26) : ""}</div></td>
          <td class="num">${h.quantity}</td>
          <td class="num">${fmtInr(h.avg_buy_price)}</td>
          <td class="num">${fmtInr(h.cmp || h.avg_buy_price)}</td>
          <td class="num">${fmtInr(h.invested_value)}</td>
          <td class="num">${fmtInr(h.current_value)}</td>
          <td class="num">${wt}%</td>
          <td class="num bold ${dPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(dPnl)}</td>
          <td class="num bold ${uPnl >= 0 ? "pos" : "neg"}">${fmtSignedInr(uPnl)}<div class="sub ${uPnl >= 0 ? "pos" : "neg"}">(${uPct >= 0 ? "+" : ""}${uPct.toFixed(2)}%)</div></td>
        </tr>`;
    })
    .join("");

  // Realized Execution Ledger Rows
  let totalProfitBooked = 0;
  let totalLossBooked = 0;
  const tradeRows = tradeHistory
    .map((t, i) => {
      const rp = Number(t.realized_pnl || 0);
      if (rp > 0) totalProfitBooked += rp;
      else if (rp < 0) totalLossBooked += Math.abs(rp);
      const action = String(t.action || t.trade_type || "TRADE").toUpperCase();
      const isSell = action.includes("SELL") || action.includes("EXIT");
      return `
        <tr class="${i % 2 === 1 ? "alt" : ""}">
          <td class="mono">${(t.trade_date || t.executed_at || "—").toString().slice(0, 10)}</td>
          <td class="sym">${t.symbol}</td>
          <td><span class="pill ${isSell ? "pill-sell" : "pill-buy"}">${action}</span></td>
          <td class="num">${t.qty_sold ?? t.quantity ?? 0}</td>
          <td class="num">${fmtInr(t.avg_buy_price)}</td>
          <td class="num">${fmtInr(t.sell_price ?? t.avg_buy_price)}</td>
          <td class="num bold ${rp >= 0 ? "pos" : "neg"}">${fmtSignedInr(rp)}</td>
        </tr>`;
    })
    .join("");

  // FY 2026-27 Tax Simulation Rows
  let totalCharges = 0;
  let stcgSum = 0;
  let ltcgSum = 0;
  const taxHtmlRows = holdings
    .map((h, i) => {
      const raw = h.opened_at || h.trade_date;
      const heldDays = raw ? Math.max(1, Math.round((now.getTime() - new Date(raw).getTime()) / 86400000)) : 30;
      const isLtcg = heldDays >= 365;
      const gross = Number(h.pnl || 0);
      const estCharges = Number((Number(h.current_value || 0) * 0.002 + 15.93).toFixed(2));
      totalCharges += estCharges;
      if (isLtcg) ltcgSum += gross;
      else stcgSum += gross;
      const standaloneTax = gross > 0 ? gross * (isLtcg ? 0.13 : 0.208) : 0;
      const net = gross - estCharges - standaloneTax;
      return `
        <tr class="${i % 2 === 1 ? "alt" : ""}">
          <td class="sym">${h.symbol}</td>
          <td class="num mono">${heldDays}d</td>
          <td>${isLtcg ? "LTCG (12.5%)" : "STCG (20%)"}</td>
          <td class="num bold ${gross >= 0 ? "pos" : "neg"}">${fmtSignedInr(gross)}</td>
          <td class="num neg">-${fmtInr(estCharges)}</td>
          <td class="num neg">-${fmtInr(standaloneTax)}</td>
          <td class="num bold ${net >= 0 ? "pos" : "neg"}">${fmtSignedInr(net)}</td>
        </tr>`;
    })
    .join("");

  const taxableStcg = Math.max(0, stcgSum + Math.min(0, realizedPnl));
  const taxableLtcg = Math.max(0, ltcgSum - 125000);
  const totalCollectiveTax = (taxableStcg * 0.2 + taxableLtcg * 0.125) * 1.04;
  const totalNetInHandPnl = totalSettledGross - totalCharges - totalCollectiveTax;

  const resolvedLogoUrl =
    opts.logoUrl ||
    (typeof window !== "undefined" ? `${window.location.origin}/logo.png` : "/logo.png");

  const win = window.open("", "_blank", "width=1050,height=800");
  if (!win) {
    if (opts.onPopupBlocked) opts.onPopupBlocked();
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
        body {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          margin: 0;
          padding: 10px 12px;
          color: #0f172a;
          background: #ffffff;
        }
        /* Paynext-Style Gradient Header Banner */
        .topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: linear-gradient(135deg, #1e1b4b 0%, #3b0764 48%, #5b21b6 100%);
          color: #ffffff;
          border-radius: 12px;
          padding: 14px 16px;
          margin-bottom: 12px;
          box-shadow: 0 6px 20px rgba(30, 27, 75, 0.16);
        }
        .brand { display: flex; align-items: center; gap: 12px; }
        .logo {
          width: 46px;
          height: 46px;
          border-radius: 10px;
          object-fit: cover;
          border: 1.5px solid rgba(255, 255, 255, 0.4);
          background: #ffffff;
        }
        .brand-name { font-size: 18px; font-weight: 900; letter-spacing: 0.04em; color: #ffffff; line-height: 1.1; }
        .brand-tag { font-size: 9px; font-weight: 700; letter-spacing: 0.14em; color: #ddd6fe; margin-top: 2px; text-transform: uppercase; }
        .brand-sub { font-size: 10px; color: #ede9fe; margin-top: 2px; }
        .meta { text-align: right; font-size: 9.5px; color: #ede9fe; line-height: 1.55; }
        .meta strong { color: #ffffff; }

        /* Crisp Fintech KPI Cards */
        .kpi-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 10px; }
        .kpi {
          background: #ffffff;
          border: 1px solid #ddd6fe;
          border-top: 3px solid #5b21b6;
          border-radius: 10px;
          padding: 9px 11px;
        }
        .kpi.accent-green { border-top-color: #059669; background: #f0fdf4; border-color: #bbf7d0; }
        .kpi.accent-red { border-top-color: #dc2626; background: #fef2f2; border-color: #fecaca; }
        .kpi.accent-blue { border-top-color: #6d28d9; background: #f5f3ff; border-color: #ddd6fe; }
        .kpi label { display: block; font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #5b21b6; margin-bottom: 2px; }
        .kpi.accent-green label { color: #047857; }
        .kpi.accent-red label { color: #b91c1c; }
        .kpi .val { font-size: 13px; font-weight: 800; font-variant-numeric: tabular-nums; color: #1e1b4b; }
        .kpi .hint { font-size: 8px; color: #475569; margin-top: 2px; line-height: 1.3; }

        /* Soft Lavender Analytics Cards */
        .analytics-grid { display: grid; grid-template-columns: 1fr; gap: 10px; margin-bottom: 12px; page-break-inside: avoid; }
        .card {
          border: 1px solid #ddd6fe;
          border-radius: 10px;
          padding: 11px 13px;
          background: #f5f3ff;
        }
        .card-title {
          font-size: 9.5px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #4c1d95;
          border-bottom: 1px solid #ddd6fe;
          padding-bottom: 4px;
          margin-bottom: 8px;
        }
        .alpha-box { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 8px; }
        .mini-stat {
          background: #ffffff;
          border: 1px solid #ddd6fe;
          border-radius: 8px;
          padding: 6px 8px;
        }
        .mini-stat label { display: block; font-size: 7.5px; text-transform: uppercase; font-weight: 700; color: #6d28d9; }
        .mini-stat strong { font-size: 11.5px; font-variant-numeric: tabular-nums; color: #1e1b4b; }
        .meter-track { height: 10px; background: linear-gradient(90deg, #10b981 0%, #6d28d9 45%, #f59e0b 75%, #ef4444 100%); border-radius: 999px; position: relative; margin: 7px 0 4px; }
        .meter-pin { position: absolute; top: -3px; width: 4px; height: 16px; background: #1e1b4b; border: 1.5px solid #ffffff; border-radius: 2px; }
        .meter-labels { display: flex; justify-content: space-between; font-size: 8px; color: #475569; font-weight: 600; }

        .sec-row { margin-bottom: 6px; }
        .sec-top { display: flex; justify-content: space-between; font-size: 8.8px; margin-bottom: 2px; gap: 6px; color: #1e1b4b; }
        .sec-syms { color: #64748b; font-size: 8px; }
        .sec-trend { color: #5b21b6; font-weight: 700; font-size: 8px; }
        .sec-track { height: 6px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
        .sec-fill { height: 100%; background: linear-gradient(90deg, #4c1d95, #7c3aed); border-radius: 999px; }

        .section-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin: 12px 0 6px;
          padding-bottom: 4px;
          border-bottom: 2px solid #5b21b6;
          page-break-after: avoid;
        }
        .section-head h2 { margin: 0; font-size: 10px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #1e1b4b; }
        .section-head span { font-size: 8px; color: #5b21b6; font-weight: 600; }

        table { width: 100%; border-collapse: collapse; font-size: 8.5px; margin-bottom: 10px; page-break-inside: auto; border-radius: 8px; overflow: hidden; }
        tr { page-break-inside: avoid; }
        thead th {
          background: #1e1b4b;
          color: #f5f3ff;
          padding: 5px 6px;
          font-size: 7.5px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          text-align: left;
          border: 1px solid #1e1b4b;
        }
        thead th.num { text-align: right; }
        tbody td { padding: 4.5px 6px; border: 1px solid #e2e8f0; vertical-align: middle; }
        tbody tr.alt { background: #f5f3ff; }
        .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8px; color: #334155; white-space: nowrap; }
        .sym { font-weight: 800; color: #5b21b6; font-size: 8.8px; }
        .sub { font-size: 7.5px; color: #64748b; margin-top: 1px; }
        .bold { font-weight: 800; }
        .pos { color: #047857 !important; }
        .neg { color: #b91c1c !important; }
        .pill { display: inline-block; padding: 1px 6px; border-radius: 999px; font-size: 7.2px; font-weight: 800; }
        .pill-sell { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; }
        .pill-buy { background: #ede9fe; color: #4c1d95; border: 1px solid #a78bfa; }
        tfoot td { background: #ede9fe; color: #1e1b4b; font-weight: 800; padding: 5px 6px; border: 1px solid #c4b5fd; font-size: 8.5px; }

        .tax-summary { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px; margin-bottom: 8px; page-break-inside: avoid; }
        .footer {
          margin-top: 10px;
          padding-top: 6px;
          border-top: 1.5px solid #ddd6fe;
          display: flex;
          justify-content: space-between;
          font-size: 7.5px;
          color: #475569;
        }
        .footer strong { color: #4c1d95; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <div class="topbar">
        <div class="brand">
          <img src="${resolvedLogoUrl}" class="logo" alt="Cha-AI PMS Tech Logo" onerror="this.style.display='none'" />
          <div>
            <div class="brand-name">CHA-AI PMS TECH</div>
            <div class="brand-tag">As Simple As A Cup Of Tea</div>
            <div class="brand-sub">Official Portfolio Valuation, Benchmark Alpha &amp; Post-Tax P&amp;L Statement</div>
          </div>
        </div>
        <div class="meta">
          <div><strong>Account:</strong> ${user.full_name || "Portfolio Owner"} (${user.email || "Owner"})</div>
          <div><strong>Statement Date:</strong> ${todayStr} &nbsp;|&nbsp; ${timeStr} IST</div>
          <div><strong>Avg Holding:</strong> ~${avgDaysHeld} days (${yearsHeld.toFixed(2)} yrs) &nbsp;|&nbsp; <strong>Positions:</strong> ${holdings.length}</div>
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
        <h2>1. Active Portfolio Holdings (${holdings.length})</h2>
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
}
