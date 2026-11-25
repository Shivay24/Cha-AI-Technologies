"use client";

import { useEffect, useState, useCallback } from "react";
import { Capacitor } from "@capacitor/core";
import { BiometricAuth, BiometryError, BiometryErrorType } from "@aparajita/capacitor-biometric-auth";
import { Preferences } from "@capacitor/preferences";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface BiometricGateProps {
  children: React.ReactNode;
}

export default function BiometricGate({ children }: BiometricGateProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPasswordFallback, setShowPasswordFallback] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isNative = Capacitor.isNativePlatform();

  const unlockWithBiometric = useCallback(async () => {
    try {
      const result = await BiometricAuth.checkBiometry();

      if (!result.isAvailable) {
        setError("Biometrics not available on this device");
        setShowPasswordFallback(true);
        setLoading(false);
        return;
      }

      await BiometricAuth.authenticate({
        reason: "Unlock Forensic Terminal",
        cancelTitle: "Cancel",
        allowDeviceCredential: true,
        iosFallbackTitle: "Use Passcode",
        androidTitle: "Biometric Login",
        androidSubtitle: "Confirm fingerprint or face",
      });

      const { value } = await Preferences.get({ key: "supabase_session" });
      if (value) {
        const session = JSON.parse(value);
        await supabase.auth.setSession(session);
      }

      setUnlocked(true);
      setLoading(false);
    } catch (err: any) {
      if (err instanceof BiometryError) {
        if (err.code === BiometryErrorType.userCancel) {
          setError("Authentication cancelled");
        } else {
          setError(err.message || "Biometric authentication failed");
        }
      } else {
        setError(err?.message || "Biometric authentication failed");
      }
      setLoading(false);
    }
  }, []);

  const unlockWithWebAuthn = useCallback(async () => {
    try {
      if (!window.PublicKeyCredential) {
        setShowPasswordFallback(true);
        setLoading(false);
        return;
      }

      await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          timeout: 60000,
          userVerification: "required",
          rpId: window.location.hostname,
        },
      });

      setUnlocked(true);
      setLoading(false);
    } catch {
      setShowPasswordFallback(true);
      setLoading(false);
    }
  }, []);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) throw authError;

      if (data.session) {
        if (isNative) {
          await Preferences.set({
            key: "supabase_session",
            value: JSON.stringify(data.session),
          });
        }
        setUnlocked(true);
      }
    } catch (err: any) {
      setError(err.message || "Invalid credentials");
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        setUnlocked(true);
        setLoading(false);
        return;
      }

      if (isNative) {
        await unlockWithBiometric();
      } else {
        await unlockWithWebAuthn();
      }
    };

    init();
  }, [isNative, unlockWithBiometric, unlockWithWebAuthn]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0E17] flex flex-col items-center justify-center gap-4">
        <div className="text-[#00E676] text-xl tracking-widest font-mono">
          FORENSIC TERMINAL
        </div>
        <div className="text-zinc-500 text-sm font-mono">
          {isNative ? "Authenticating with hardware biometrics…" : "Checking credentials…"}
        </div>
      </div>
    );
  }

  if (error && !showPasswordFallback) {
    return (
      <div className="min-h-screen bg-[#0A0E17] flex flex-col items-center justify-center gap-4 px-6">
        <div className="text-[#FF5252] text-sm font-mono text-center">{error}</div>
        <button
          onClick={() => {
            setError(null);
            setLoading(true);
            isNative ? unlockWithBiometric() : unlockWithWebAuthn();
          }}
          className="mt-4 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-mono border border-zinc-600"
        >
          RETRY
        </button>
      </div>
    );
  }

  if (showPasswordFallback && !unlocked) {
    return (
      <div className="min-h-screen bg-[#0A0E17] flex items-center justify-center px-4">
        <div className="w-full max-w-sm border border-zinc-800 bg-[#0D1117] p-6">
          <div className="text-[#00E676] text-center text-sm tracking-widest font-mono mb-6">
            FORENSIC TERMINAL
          </div>
          <div className="text-zinc-500 text-xs text-center mb-6 font-mono">
            Single-owner access · Desktop fallback
          </div>

          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label className="block text-xs text-zinc-500 mb-1 font-mono">EMAIL</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-[#0A0E17] border border-zinc-700 text-zinc-100 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#00E676]"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1 font-mono">PASSWORD</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full bg-[#0A0E17] border border-zinc-700 text-zinc-100 px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#00E676]"
              />
            </div>

            {error && <div className="text-[#FF5252] text-xs font-mono">{error}</div>}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 bg-[#00E676] hover:bg-[#00C853] text-black text-sm font-mono font-medium disabled:opacity-50"
            >
              {isSubmitting ? "AUTHENTICATING…" : "UNLOCK TERMINAL"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!unlocked) return null;

  return <>{children}</>;
}
