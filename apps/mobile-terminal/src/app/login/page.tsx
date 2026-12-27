"use client";

import React, { useState } from "react";
import GlobalFooter from "@/components/GlobalFooter";

const ENGINE_URL =
  process.env.NEXT_PUBLIC_QUANT_ENGINE_URL || "https://cha-ai-technologies.onrender.com";

// Sandbox 2FA Fixed Code (Replace with live Email/SMS OTP API when official mail is ready)
const SANDBOX_MODE = true;
const SANDBOX_2FA_CODE = "240606";

const DESK_ROLES = new Set([
  "DESK",
  "PARTNER",
  "MFD",
  "RIA",
  "RA",
  "PMS",
  "RM",
  "DISTRIBUTOR",
]);

const getOrCreateDeviceId = (): string => {
  if (typeof window === "undefined") return "cha-ai-web-login";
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

export default function UnifiedLoginPage() {
  const [step, setStep] = useState<"CREDENTIALS" | "2FA">("CREDENTIALS");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [verifiedProfile, setVerifiedProfile] = useState<any>(null);
  const [sessionToken, setSessionToken] = useState<string>("");

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${ENGINE_URL}/auth/v2/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          device_id: getOrCreateDeviceId(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        setError(data.detail || data.message || "Invalid Email or Password.");
        setLoading(false);
        return;
      }

      setVerifiedProfile(data.profile);
      setSessionToken(data.session_token || "");
      setStep("2FA");
    } catch {
      setError("Unable to reach authentication server.");
    } finally {
      setLoading(false);
    }
  };

  const handle2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (SANDBOX_MODE && otp.trim() !== SANDBOX_2FA_CODE) {
      setError("Invalid 2FA code. (Sandbox OTP is active until email/SMS service is live.)");
      return;
    }

    if (!verifiedProfile) {
      setStep("CREDENTIALS");
      return;
    }

    const role = String(verifiedProfile.role || "CLIENT").toUpperCase();

    if (typeof window !== "undefined") {
      if (sessionToken) {
        localStorage.setItem("CHA_AI_SESSION_TOKEN", sessionToken);
      }
      localStorage.setItem("CHA_AI_SAVED_EMAIL", verifiedProfile.email);
      localStorage.setItem("CHA_AI_SAVED_PROFILE", JSON.stringify(verifiedProfile));
      if (role === "SUPER_ADMIN" || role === "OWNER") {
        sessionStorage.setItem("CHA_SUPER_ADMIN_TOKEN", "sandbox_sa_session");
      }
    }

    // Role-based direct routing (hard replace avoids stale state / loops)
    if (role === "SUPER_ADMIN" || role === "OWNER") {
      window.location.replace("/super-admin");
    } else if (DESK_ROLES.has(role)) {
      window.location.replace("/desk");
    } else if (role === "ADMIN") {
      window.location.replace("/admin");
    } else {
      window.location.replace("/");
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "linear-gradient(135deg, #1E1B4B 0%, #3B0764 48%, #6D28D9 100%)",
      }}
    >
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 410,
            background: "#FFFFFF",
            color: "#0F172A",
            borderRadius: 20,
            padding: 32,
            boxShadow: "0 24px 60px rgba(15, 23, 42, 0.35)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              gap: 8,
              marginBottom: 20,
            }}
          >
            <img
              src="/icon-512.png"
              alt="Cha-AI Technologies"
              style={{ width: 54, height: 54, borderRadius: 12, objectFit: "cover" }}
            />
            <div style={{ fontSize: 21, fontWeight: 800, color: "#1E1B4B" }}>
              Cha-AI <span style={{ color: "#6D28D9" }}>Technologies</span>
            </div>
            <div style={{ fontSize: 12, color: "#64748B" }}>
              {step === "CREDENTIALS"
                ? "Sign in with your registered email & password"
                : "2-Factor Verification Required"}
            </div>
          </div>

          {error && (
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                color: "#B91C1C",
                padding: "9px 12px",
                borderRadius: 10,
                fontSize: 12,
                marginBottom: 14,
              }}
            >
              {error}
            </div>
          )}

          {step === "CREDENTIALS" ? (
            <form onSubmit={handleCredentialsSubmit} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: "#475569", display: "block", marginBottom: 4 }}>
                  Registered Email
                </label>
                <input
                  required
                  type="email"
                  placeholder="name@firm.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "1px solid #CBD5E1", background: "#F8FAFC", fontSize: 13.5 }}
                />
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: "#475569", display: "block", marginBottom: 4 }}>
                  Password
                </label>
                <input
                  required
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 10, border: "1px solid #CBD5E1", background: "#F8FAFC", fontSize: 13.5 }}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  marginTop: 6,
                  padding: "12px",
                  borderRadius: 10,
                  border: "none",
                  background: "linear-gradient(135deg, #4C1D95, #7C3AED)",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                {loading ? "Verifying..." : "Continue to 2FA →"}
              </button>
            </form>
          ) : (
            <form onSubmit={handle2faSubmit} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              {SANDBOX_MODE && (
                <div
                  style={{
                    background: "#F5F3FF",
                    border: "1px solid #C4B5FD",
                    color: "#4C1D95",
                    padding: "9px 12px",
                    borderRadius: 10,
                    fontSize: 11.5,
                    textAlign: "center",
                  }}
                >
                  Sandbox 2FA Mode Active — Email/SMS OTP loop pending. Use code <strong>{SANDBOX_2FA_CODE}</strong>
                </div>
              )}

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: "#475569", display: "block", marginBottom: 4 }}>
                  6-Digit Verification Code
                </label>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: 10,
                    border: "1px solid #CBD5E1",
                    background: "#F8FAFC",
                    fontSize: 22,
                    fontWeight: 800,
                    letterSpacing: "0.4em",
                    textAlign: "center",
                    color: "#4C1D95",
                  }}
                />
              </div>

              <button
                type="submit"
                style={{
                  padding: "12px",
                  borderRadius: 10,
                  border: "none",
                  background: "linear-gradient(135deg, #4C1D95, #7C3AED)",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                Verify &amp; Enter Portal
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep("CREDENTIALS");
                  setOtp("");
                  setError("");
                }}
                style={{
                  background: "none",
                  border: "none",
                  color: "#64748B",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                ← Change Account
              </button>
            </form>
          )}

          <div style={{ textAlign: "center", marginTop: 18 }}>
            <a href="/home" style={{ fontSize: 12, color: "#5B21B6", fontWeight: 600, textDecoration: "none" }}>
              ← Back to Cha-AI Home
            </a>
          </div>
        </div>
      </div>

      <GlobalFooter theme="light" />
    </div>
  );
}
