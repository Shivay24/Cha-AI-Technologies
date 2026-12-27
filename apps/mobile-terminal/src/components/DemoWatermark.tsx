"use client";

import React from "react";

interface DemoWatermarkProps {
  email?: string;
}

export default function DemoWatermark({ email = "demo@cha-ai.in" }: DemoWatermarkProps) {
  const ts = new Date().toLocaleDateString("en-IN");
  const stamp = `TEST • BOOK A DEMO • CHA-AI TECHNOLOGIES • DO NOT SHARE • ${email} • ${ts}`;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        pointerEvents: "none",
        overflow: "hidden",
        userSelect: "none",
        display: "grid",
        gridTemplateColumns: "repeat(2, 1fr)",
        gap: "72px 24px",
        padding: "24px",
        transform: "rotate(-24deg) scale(1.25)",
        opacity: 0.17,
      }}
    >
      {Array.from({ length: 18 }).map((_, i) => (
        <div
          key={i}
          style={{
            fontSize: "12px",
            fontWeight: 800,
            letterSpacing: "0.1em",
            color: "#334155",
            textAlign: "center",
            whiteSpace: "nowrap",
          }}
        >
          {stamp}
        </div>
      ))}
    </div>
  );
}
