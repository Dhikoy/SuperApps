"use client";

import { useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { PasswordInput } from "@/components/PasswordInput";
import { PasswordStrength } from "@/components/PasswordStrength";
import { hrFetchJson } from "@/lib/hr-fetch";

const post = (url: string, body: object) =>
  hrFetchJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";

export default function LupaPasswordPage() {
  const [step, setStep] = useState<"userId" | "code" | "done">("userId");
  const [userId, setUserId] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function requestCode() {
    setError("");
    setLoading(true);
    const res = await post("/api/auth/forgot-password", { userId });
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setCode("");
    setStep("code");
  }

  async function submitReset() {
    setError("");
    if (password !== confirm) return setError("Konfirmasi password tidak cocok");
    setLoading(true);
    const res = await post("/api/auth/reset-password", { userId, code, newPassword: password });
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setStep("done");
  }

  return (
    <div className="relative flex min-h-screen min-h-[100dvh] items-center justify-center overflow-hidden login-mesh px-5 py-8">
      <div className="absolute inset-0 login-grid pointer-events-none" />
      <div className="relative z-10 w-full max-w-[420px] animate-fade-in">
        <div className="mb-6 flex justify-center">
          <BrandLogo variant="sidebar" className="w-56" />
        </div>
        <div className="login-card rounded-3xl p-7 sm:p-9">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Lupa password</h1>

          {step === "done" ? (
            <div role="status" className="mt-4 space-y-5">
              <p className="text-sm text-slate-600">Password berhasil diubah. Silakan masuk dengan password baru.</p>
              <Link href="/login" className="btn-primary block w-full text-center">
                Masuk
              </Link>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void (step === "userId" ? requestCode() : submitReset());
              }}
              className="mt-2 space-y-5"
            >
              {step === "userId" ? (
                <div key="userId" className="space-y-5">
                  <p className="text-sm text-slate-500">
                    Kode reset dikirim ke Telegram yang terhubung dengan akun Anda.
                  </p>
                  <div>
                    <label htmlFor="userId" className={labelClass}>User ID</label>
                    <input
                      id="userId"
                      value={userId}
                      onChange={(e) => setUserId(e.target.value)}
                      className="input-field !py-3"
                      autoComplete="username"
                      maxLength={50}
                      required
                      autoFocus
                    />
                  </div>
                </div>
              ) : (
                <div key="code" className="space-y-5">
                  <p role="status" className="text-sm text-slate-500">
                    Jika User ID <strong>{userId.trim()}</strong> terdaftar dan terhubung ke Telegram, kode 6 digit
                    sudah dikirim (berlaku 5 menit). HRD juga sudah menerima permintaan Anda.
                  </p>
                  <div>
                    <label htmlFor="code" className={labelClass}>Kode dari Telegram</label>
                    <input
                      id="code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="input-field !py-3 text-center font-mono text-xl tracking-[0.4em]"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="\d{6}"
                      required
                      autoFocus
                    />
                  </div>
                  <div>
                    <label htmlFor="newPassword" className={labelClass}>Password baru</label>
                    <PasswordInput
                      id="newPassword"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      minLength={6}
                      required
                    />
                    <PasswordStrength password={password} />
                  </div>
                  <div>
                    <label htmlFor="confirm" className={labelClass}>Ulangi password baru</label>
                    <PasswordInput
                      id="confirm"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                  </div>
                </div>
              )}

              {error && (
                <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button type="submit" disabled={loading} className="btn-primary w-full !py-3.5 text-base">
                {loading ? "Memproses..." : step === "userId" ? "Kirim kode" : "Ubah password"}
              </button>

              {step === "code" && (
                <button
                  type="button"
                  onClick={requestCode}
                  disabled={loading}
                  className="w-full text-sm font-medium text-[#503200] hover:underline"
                >
                  Kirim ulang kode
                </button>
              )}
              <p className="text-center text-xs text-slate-400">
                Telegram belum terhubung? Kirim permintaan di sini, lalu hubungi HRD untuk password baru.
              </p>
              <Link href="/login" className="block text-center text-sm text-slate-500 hover:underline">
                ← Kembali ke login
              </Link>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
