"use client";

export function NewsTicker() {
  // Placeholder – later this will be fed by the /api/cron news feed
  const items = [
    { symbol: "SYSTEM", text: "Forensic Terminal online · Waiting for market data" },
  ];

  return (
    <div className="bg-[#0D1117] border-b border-zinc-800 overflow-hidden">
      <div className="flex items-center gap-6 py-1.5 px-4 text-xs font-mono whitespace-nowrap animate-pulse">
        <span className="text-[#00E676] shrink-0">LIVE</span>
        {items.map((item, idx) => (
          <span key={idx} className="text-zinc-400">
            <span className="text-zinc-200">{item.symbol}</span>
            <span className="mx-2 text-zinc-600">·</span>
            {item.text}
          </span>
        ))}
      </div>
    </div>
  );
}
