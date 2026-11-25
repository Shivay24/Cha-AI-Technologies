"use client";

interface ScreenerRow {
  symbol: string;
  market_cap_cr?: number;
  roce?: number;
  pe?: number;
  peg?: number;
  mos_score?: number;
  trap_reasons?: string;
}

interface ScreenerTableProps {
  data: ScreenerRow[];
}

export function ScreenerTable({ data }: ScreenerTableProps) {
  if (!data || data.length === 0) {
    return (
      <div className="border border-zinc-800 bg-[#0D1117] p-6 text-center text-zinc-500 text-sm font-mono">
        No stocks passed the Master Forensic Screen yet.
        <br />
        <span className="text-xs">Run the screen or connect data sources.</span>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto border border-zinc-800">
      <table className="w-full text-left text-xs font-mono">
        <thead className="bg-[#0D1117] text-zinc-400 border-b border-zinc-800">
          <tr>
            <th className="px-3 py-2">Symbol</th>
            <th className="px-3 py-2 text-right">MCap (Cr)</th>
            <th className="px-3 py-2 text-right">ROCE %</th>
            <th className="px-3 py-2 text-right">P/E</th>
            <th className="px-3 py-2 text-right">PEG</th>
            <th className="px-3 py-2 text-right">MoS</th>
            <th className="px-3 py-2">Flags</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr
              key={row.symbol}
              className="border-b border-zinc-900 hover:bg-zinc-900/50"
            >
              <td className="px-3 py-2 text-[#00E676] font-medium">{row.symbol}</td>
              <td className="px-3 py-2 text-right">
                {row.market_cap_cr?.toLocaleString("en-IN") ?? "—"}
              </td>
              <td className="px-3 py-2 text-right">{row.roce?.toFixed(1) ?? "—"}</td>
              <td className="px-3 py-2 text-right">{row.pe?.toFixed(1) ?? "—"}</td>
              <td className="px-3 py-2 text-right">{row.peg?.toFixed(2) ?? "—"}</td>
              <td className="px-3 py-2 text-right text-[#FFB300]">
                {row.mos_score?.toFixed(0) ?? "—"}
              </td>
              <td className="px-3 py-2 text-[#FF5252] text-[10px] max-w-[180px] truncate">
                {row.trap_reasons || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
