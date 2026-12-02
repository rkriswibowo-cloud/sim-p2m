"use client";

import type { SiteBranding } from "@/lib/site-branding";
import { cn } from "@/lib/utils";
import { BookOpen, Eye, EyeOff, Lock, LogIn, Mail, Microscope, TrendingUp, Users } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

const featurePillars = [
  { label: "Penelitian", icon: Microscope, tone: "orange" as const },
  { label: "Pengabdian kepada Masyarakat", icon: Users, tone: "green" as const },
  { label: "Inovasi & Hilirisasi", icon: BookOpen, tone: "orange" as const },
  { label: "Dampak Nyata", icon: TrendingUp, tone: "green" as const },
];

function SimP2mLogo({ logoUrl, systemName }: { logoUrl?: string | null; systemName: string }) {
  if (logoUrl) {
    return (
      <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-emerald-200 bg-white p-1 shadow-sm">
        <Image src={logoUrl} alt={systemName} width={44} height={44} unoptimized className="size-10 object-contain" />
      </div>
    );
  }
  return (
    <svg viewBox="0 0 64 56" className="h-12 w-14 shrink-0" aria-hidden="true">
      {/* Sprout / leaf */}
      <path d="M32 24V11" stroke="#166534" strokeWidth="3" strokeLinecap="round" />
      <path d="M32 18c-7 0-12-4-12-10 6 0 11 3 12 10Z" fill="#22c55e" />
      <path d="M32 15c7 0 12-4 12-10-6 0-11 3-12 10Z" fill="#15803d" />
      {/* Open book - orange pages */}
      <path d="M10 21c7-2 15 0 22 5v20c-7-4-15-5-22-3V21Z" fill="#f97316" />
      <path d="M54 21c-7-2-15 0-22 5v20c7-4 15-5 22-3V21Z" fill="#fb923c" />
      {/* Book base - green */}
      <path d="M6 25v21c8-2 17-1 26 4 9-5 18-6 26-4V25l-4 1v17c-7-1-15 0-22 4-7-4-15-5-22-4V26l-4-1Z" fill="#15803d" />
    </svg>
  );
}

function ScenicHeroBackdrop({ loginBgUrl }: { loginBgUrl?: string | null }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Bright sky to soft meadow gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#bde6ff] via-[#dff3e4] to-[#c7e6b5]" />

      {/* Custom uploaded background for Website / Desktop */}
      {loginBgUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={loginBgUrl}
          alt=""
          className="hidden lg:block absolute inset-0 h-full w-full object-cover"
        />
      )}

      {/* Sun glow */}
      {!loginBgUrl && <div className="absolute -top-16 left-1/3 size-96 rounded-full bg-amber-100/70 blur-3xl" />}

      {/* Scenic SVG: Campus + Hills + Rice Terraces + Lab & Community Motif (always on mobile, fallback on desktop) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className={cn("absolute inset-0 h-full w-full opacity-95", loginBgUrl && "lg:hidden")}
      >
        <defs>
          <linearGradient id="hillBack" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#86c58b" />
            <stop offset="100%" stopColor="#4f9d5a" />
          </linearGradient>
          <linearGradient id="hillMid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6eb86f" />
            <stop offset="100%" stopColor="#2f7d44" />
          </linearGradient>
          <linearGradient id="meadow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a7d88b" />
            <stop offset="100%" stopColor="#5aa454" />
          </linearGradient>
        </defs>

        {/* Soft clouds */}
        <g fill="#ffffff" opacity="0.72">
          <ellipse cx="260" cy="130" rx="110" ry="30" />
          <ellipse cx="320" cy="118" rx="70" ry="26" />
          <ellipse cx="760" cy="105" rx="130" ry="32" />
          <ellipse cx="830" cy="95" rx="80" ry="25" />
        </g>

        {/* Distant hills */}
        <path d="M0 490 Q240 370 540 450 T1120 430 T1440 470 L1440 900 L0 900 Z" fill="url(#hillBack)" opacity="0.55" />

        {/* University campus silhouette on left */}
        <g transform="translate(55, 345)" opacity="0.82">
          <rect x="0" y="65" width="230" height="80" rx="4" fill="#f3efe6" stroke="#c8bfa8" strokeWidth="2" />
          <rect x="65" y="45" width="100" height="100" rx="3" fill="#faf7f0" stroke="#c8bfa8" strokeWidth="2" />
          <polygon points="58,45 115,20 172,45" fill="#d97736" />
          <polygon points="-6,65 65,48 65,65" fill="#c96b2c" />
          <polygon points="165,48 236,65 165,65" fill="#c96b2c" />
          {/* Campus windows */}
          <g fill="#7fb5d8">
            <rect x="16" y="80" width="14" height="18" rx="2" />
            <rect x="38" y="80" width="14" height="18" rx="2" />
            <rect x="80" y="62" width="16" height="20" rx="2" />
            <rect x="106" y="62" width="16" height="20" rx="2" />
            <rect x="132" y="62" width="16" height="20" rx="2" />
            <rect x="178" y="80" width="14" height="18" rx="2" />
            <rect x="200" y="80" width="14" height="18" rx="2" />
          </g>
        </g>

        {/* Mid hills & rice terraces */}
        <path d="M0 530 Q320 460 660 530 T1440 500 L1440 900 L0 900 Z" fill="url(#hillMid)" opacity="0.72" />
        <path d="M0 600 Q380 540 820 610 T1440 580 L1440 900 L0 900 Z" fill="url(#meadow)" />
        <path d="M40 620 Q340 570 680 625" fill="none" stroke="#d8f0be" strokeWidth="3" opacity="0.55" />
        <path d="M120 675 Q460 625 820 680" fill="none" stroke="#d8f0be" strokeWidth="3" opacity="0.45" />

        {/* Subtle research desk + laptop + microscope silhouette on lower left */}
        <g transform="translate(80, 620)" opacity="0.9">
          <rect x="0" y="95" width="380" height="24" rx="8" fill="#d6b48a" />
          <rect x="180" y="25" width="125" height="72" rx="6" fill="#1e293b" stroke="#e2e8f0" strokeWidth="3" />
          <rect x="190" y="34" width="105" height="54" rx="2" fill="#f8fafc" />
          {/* Chart bars inside laptop */}
          <rect x="204" y="64" width="12" height="18" rx="2" fill="#16a34a" />
          <rect x="222" y="52" width="12" height="30" rx="2" fill="#f97316" />
          <rect x="240" y="58" width="12" height="24" rx="2" fill="#0ea5e9" />
          <rect x="258" y="44" width="12" height="38" rx="2" fill="#15803d" />
          {/* Test tubes */}
          <rect x="36" y="48" width="10" height="44" rx="5" fill="#e0f2fe" stroke="#64748b" strokeWidth="1.5" />
          <rect x="38" y="68" width="6" height="22" rx="3" fill="#22c55e" />
          <rect x="54" y="48" width="10" height="44" rx="5" fill="#e0f2fe" stroke="#64748b" strokeWidth="1.5" />
          <rect x="56" y="62" width="6" height="28" rx="3" fill="#f97316" />
          <rect x="72" y="48" width="10" height="44" rx="5" fill="#e0f2fe" stroke="#64748b" strokeWidth="1.5" />
          <rect x="74" y="72" width="6" height="18" rx="3" fill="#38bdf8" />
        </g>

        {/* Foliage / leaf framing top-left */}
        <g transform="translate(-15, -15)">
          <path d="M0 0 L240 0 Q130 95 0 175 Z" fill="#f59e0b" opacity="0.88" />
          <path d="M0 0 L195 0 Q105 70 0 130 Z" fill="#15803d" opacity="0.82" />
          <ellipse cx="45" cy="40" rx="22" ry="11" transform="rotate(-25 45 40)" fill="#4ade80" opacity="0.85" />
          <ellipse cx="90" cy="28" rx="20" ry="10" transform="rotate(15 90 28)" fill="#22c55e" opacity="0.85" />
          <ellipse cx="28" cy="88" rx="19" ry="9" transform="rotate(-48 28 88)" fill="#86efac" opacity="0.8" />
        </g>
      </svg>

      {/* Bottom sweeping orange & green wave */}
      <svg
        viewBox="0 0 1440 190"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 hidden h-28 w-full md:block lg:h-36"
      >
        <path d="M0 95 Q340 5 760 110 T1440 85 L1440 190 L0 190 Z" fill="#f59e0b" />
        <path d="M0 125 Q390 45 810 130 T1440 105 L1440 190 L0 190 Z" fill="#15803d" />
      </svg>
    </div>
  );
}

export function LoginForm({ renew, branding }: { renew: boolean; branding: SiteBranding }) {
  const [pending, setPending] = useState(renew);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const attempted = useRef(false);

  useEffect(() => {
    if (!renew || attempted.current) return;
    attempted.current = true;
    async function refresh() {
      try {
        const response = await fetch("/api/v1/auth/refresh", { method: "POST" });
        if (response.ok) {
          window.location.replace("/simp2m");
          return;
        }
      } catch {
        // The login form remains available after a failed refresh.
      }
      setError("Sesi tidak bisa diperbarui. Silakan masuk kembali.");
      setPending(false);
    }
    void refresh();
  }, [renew]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
      });
      if (response.ok) {
        window.location.replace("/simp2m");
        return;
      }
      switch (response.status) {
        case 401:
          setError("Email atau kata sandi salah.");
          break;
        case 403:
          setError("Akses ditolak: alamat origin belum terdaftar di SIMP2M_WEB_ORIGIN.");
          break;
        case 429:
          setError("Terlalu banyak percobaan masuk. Coba lagi dalam satu menit.");
          break;
        default:
          setError("Layanan masuk tidak dapat digunakan saat ini.");
      }
    } catch {
      setError("Koneksi ke layanan masuk terputus.");
    }
    setPending(false);
  }

  return (
    <div
      lang="id"
      className="relative -m-4 flex min-h-[100dvh] w-[calc(100%+2rem)] flex-col justify-between overflow-x-hidden bg-[#eaf5ec] text-slate-900"
    >
      <ScenicHeroBackdrop loginBgUrl={branding.loginBgUrl} />

      {/* Main Content Container */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:py-10">
        {/* Desktop Left Area: Floating 4 Feature Pillars (hidden on mobile, moved to bottom wave on mobile) */}
        <div className="hidden flex-1 flex-col justify-start self-start pt-8 lg:flex">
          <div className="relative mx-auto w-full max-w-xl">
            {/* Subtle curved connector line */}
            <svg viewBox="0 0 540 90" className="pointer-events-none absolute top-6 left-10 w-[82%] opacity-65" aria-hidden="true">
              <path d="M10 60 Q270 -10 530 55" fill="none" stroke="#15803d" strokeWidth="2" strokeDasharray="5 5" />
            </svg>
            <div className="relative grid grid-cols-4 gap-3 text-center">
              {featurePillars.map(({ label, icon: Icon, tone }, idx) => (
                <div
                  key={label}
                  className={cn("flex flex-col items-center gap-2", idx === 1 || idx === 2 ? "-mt-3" : "mt-3")}
                >
                  <div
                    className={cn(
                      "grid size-16 place-items-center rounded-full border-2 border-white/80 text-white shadow-lg",
                      tone === "orange"
                        ? "bg-gradient-to-br from-[#fb923c] to-[#ea580c]"
                        : "bg-gradient-to-br from-[#22c55e] to-[#15803d]"
                    )}
                  >
                    <Icon className="size-7" aria-hidden="true" />
                  </div>
                  <span className="max-w-[8.5rem] rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold leading-tight text-[#0f4c28] shadow-xs backdrop-blur-xs">
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Header (Logo + Welcome above card, hidden on desktop) */}
        <div className="mb-4 flex flex-col items-center text-center lg:hidden">
          <div className="flex items-center gap-3 rounded-2xl bg-white/85 px-4 py-2.5 shadow-sm backdrop-blur-md">
            <SimP2mLogo logoUrl={branding.logoUrl} systemName={branding.systemName} />
            <div className="text-left">
              <p className="text-2xl font-extrabold tracking-tight text-[#14532d]">{branding.systemName}</p>
              <p className="max-w-[13rem] text-[11px] font-medium leading-tight text-slate-700">
                Sistem Informasi Penelitian dan Pengabdian kepada Masyarakat
              </p>
            </div>
          </div>
          <div className="mt-3 h-1 w-24 rounded-full bg-gradient-to-r from-[#22c55e] to-[#f97316]" />
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#14532d]">Selamat Datang</h1>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-700">
            Akses terintegrasi untuk pengelolaan proposal, pelaksanaan, monitoring, dan pelaporan penelitian serta
            pengabdian kepada masyarakat.
          </p>
        </div>

        {/* Login Card (Right on Desktop, Centered on Mobile) */}
        <div className="mx-auto w-full max-w-[430px] shrink-0 lg:mx-0">
          <div className="rounded-3xl border border-white/80 bg-white/95 p-6 shadow-2xl backdrop-blur-md sm:p-8">
            {/* Desktop Card Brand Header */}
            <div className="hidden items-center gap-3.5 border-b border-slate-200/80 pb-4 lg:flex">
              <SimP2mLogo logoUrl={branding.logoUrl} systemName={branding.systemName} />
              <div className="border-l border-slate-300 pl-3.5">
                <p className="text-2xl font-extrabold leading-none tracking-tight text-[#14532d]">
                  {branding.systemName}
                </p>
                <p className="mt-1 text-[11px] font-medium leading-snug text-slate-600">
                  Sistem Informasi Penelitian dan Pengabdian kepada Masyarakat
                </p>
              </div>
            </div>

            {/* Desktop Welcome Text */}
            <div className="mt-4 hidden lg:block">
              <h1 className="text-2xl font-extrabold tracking-tight text-[#14532d]">Selamat Datang</h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Akses platform pengelolaan proposal, pelaksanaan, monitoring, dan pelaporan penelitian serta pengabdian
                kepada masyarakat.
              </p>
            </div>

            <form method="post" className="space-y-4 lg:mt-5" onSubmit={login}>
              {/* Email Input */}
              <div className="relative">
                <label htmlFor="login-email" className="sr-only">
                  Email
                </label>
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  placeholder="Email"
                  autoComplete="username"
                  maxLength={254}
                  required
                  disabled={pending}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50/70 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#15803d] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803d]/20 disabled:opacity-60"
                />
              </div>

              {/* Password Input */}
              <div className="relative">
                <label htmlFor="login-password" className="sr-only">
                  Password
                </label>
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  autoComplete="current-password"
                  maxLength={256}
                  required
                  disabled={pending}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50/70 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#15803d] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803d]/20 disabled:opacity-60"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  onClick={() => setShowPassword(prev => !prev)}
                  disabled={pending}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>

              {/* Remember me & Forgot Password */}
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <label className="flex cursor-pointer select-none items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={e => setRememberMe(e.target.checked)}
                    disabled={pending}
                    className="size-4 rounded border-slate-300 accent-[#15803d]"
                  />
                  <span>Ingat saya</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowHelp(prev => !prev)}
                  className="font-semibold text-[#ea6800] hover:underline"
                >
                  Lupa password?
                </button>
              </div>

              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              {/* Gradient Orange Login Button */}
              <button
                type="submit"
                disabled={pending}
                className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#ff9a1f] to-[#ea580c] px-5 text-sm font-bold text-white shadow-md shadow-orange-500/25 transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
              >
                <LogIn className="size-4" aria-hidden="true" />
                <span>{pending ? "Memproses…" : "Log In"}</span>
              </button>
            </form>

            {/* Help / Contact Admin */}
            <div className="mt-5 text-center text-xs text-slate-600">
              <span>Belum memiliki akun? </span>
              <button
                type="button"
                onClick={() => setShowHelp(prev => !prev)}
                className="font-bold text-[#15803d] hover:underline"
              >
                Hubungi administrator
              </button>
              {showHelp && (
                <p className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-2.5 text-left text-xs leading-relaxed text-emerald-900">
                  Hubungi Admin LPPM Universitas Anwar Medika untuk aktivasi akun dosen atau pengaturan ulang kata sandi.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Wave Footer with 4 Feature Pillars */}
      <div className="relative z-10 mt-6 lg:hidden">
        <svg viewBox="0 0 600 55" preserveAspectRatio="none" className="-mb-1 block h-10 w-full" aria-hidden="true">
          <path d="M0 32 Q180 0 380 28 T600 18 L600 55 L0 55 Z" fill="#f59e0b" />
          <path d="M0 40 Q200 10 410 36 T600 26 L600 55 L0 55 Z" fill="#15803d" />
        </svg>
        <div className="bg-gradient-to-r from-[#14532d] via-[#15803d] to-[#166534] px-3 pt-2 pb-5 text-white">
          <div className="mx-auto grid max-w-md grid-cols-4 divide-x divide-white/20 text-center">
            {featurePillars.map(({ label, icon: Icon }) => (
              <div key={label} className="flex flex-col items-center gap-1.5 px-1.5">
                <Icon className="size-5 text-amber-300" aria-hidden="true" />
                <span className="text-[10px] font-medium leading-tight text-white/95">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
