import React, { useState, useEffect, useRef } from "react";
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  Info,
  AlertCircle,
  WifiOff,
  X,
  LogIn,
  Loader2,
  RotateCcw,
  Clock,
  MessageCircle
} from "lucide-react";
import { UserAccessProfile } from "../types";
import {
  authenticatePetugas,
  saveAuthSession,
  syncOfficerProfilesFromGoogleSheets,
  syncPatientsFromGoogleSheets,
  formatLastLogoutReason
} from "../lib/patientMonitoring";
import { ADMIN_WA } from "../lib/config";
import { PUSKESMAS_LOGO_URL } from "./SignatureData";

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: UserAccessProfile) => void;
  currentActiveUser: UserAccessProfile | null;
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60 * 1000;
const STORAGE_KEY_FAIL_COUNT = "ghpr_login_fail_count_v1";
const STORAGE_KEY_LOCK_UNTIL = "ghpr_login_lock_until_v1";

function readLockUntil(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOCK_UNTIL);
    const ts = raw ? Number(raw) : 0;
    return ts > Date.now() ? ts : 0;
  } catch {
    return 0;
  }
}

function readFailCount(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FAIL_COUNT);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  currentActiveUser
}) => {
  const [usernameInput, setUsernameInput] = useState<string>("");
  const [passwordInput, setPasswordInput] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [errorType, setErrorType] = useState<"none" | "credentials" | "network" | "locked">("none");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [errorSeq, setErrorSeq] = useState<number>(0);
  const [lockUntil, setLockUntil] = useState<number>(() => readLockUntil());
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    const until = readLockUntil();
    return until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0;
  });
  const [lastLogoutText, setLastLogoutText] = useState<string>(() => formatLastLogoutReason());

  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const errorBoxRef = useRef<HTMLDivElement | null>(null);
  const lastErrorTargetRef = useRef<"username" | "password">("password");
  const isSubmittingRef = useRef<boolean>(false);
  const blurTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const errorScrollTimerRef = useRef<number | null>(null);
  const viewportScrollTimerRef = useRef<number | null>(null);

  const clearKeyboardTimers = () => {
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    if (errorScrollTimerRef.current !== null) {
      window.clearTimeout(errorScrollTimerRef.current);
      errorScrollTimerRef.current = null;
    }
    if (viewportScrollTimerRef.current !== null) {
      window.clearTimeout(viewportScrollTimerRef.current);
      viewportScrollTimerRef.current = null;
    }
  };

  const scrollInputIntoView = (el: HTMLElement | null, delayMs: number = 250) => {
    if (!el) return;
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, delayMs);
  };

  const handleInputFocus = (el: HTMLInputElement | null) => {
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    setIsInputFocused(true);
    scrollInputIntoView(el);
  };

  const handleInputBlur = () => {
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current);
    }
    blurTimerRef.current = window.setTimeout(() => {
      const active = document.activeElement;
      if (active !== usernameInputRef.current && active !== passwordInputRef.current) {
        setIsInputFocused(false);
      }
    }, 150);
  };

  const resetLoginFields = () => {
    clearKeyboardTimers();
    setUsernameInput("");
    setPasswordInput("");
    setShowPassword(false);
    setRememberMe(false);
    setErrorMessage("");
    setErrorType("none");
    setErrorSeq(0);
    setIsSubmitting(false);
    setIsInputFocused(false);
    lastErrorTargetRef.current = "password";
    isSubmittingRef.current = false;
  };

  useEffect(() => {
    return () => {
      clearKeyboardTimers();
    };
  }, []);

  // Bersihkan kotak login setiap kali modal dibuka/ditutup atau saat user logout
  useEffect(() => {
    resetLoginFields();
    const until = readLockUntil();
    setLockUntil(until);
    setRemainingSeconds(until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0);
    setLastLogoutText(formatLastLogoutReason());
  }, [isOpen, currentActiveUser]);

  // Hitung mundur penguncian 1 menit setelah 5 kali gagal berturut-turut
  useEffect(() => {
    if (!lockUntil || lockUntil <= Date.now()) {
      setRemainingSeconds(0);
      return;
    }

    const tick = () => {
      const diff = lockUntil - Date.now();
      if (diff <= 0) {
        setRemainingSeconds(0);
        setLockUntil(0);
        setErrorType((prev) => (prev === "locked" ? "none" : prev));
        setErrorMessage((prev) => (prev.includes("dikunci") || prev.includes("percobaan") ? "" : prev));
        try {
          localStorage.removeItem(STORAGE_KEY_LOCK_UNTIL);
          localStorage.removeItem(STORAGE_KEY_FAIL_COUNT);
        } catch {}
      } else {
        setRemainingSeconds(Math.ceil(diff / 1000));
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lockUntil]);

  // Pemicu scroll ulang setelah error muncul (tetap berjalan walau kolom password sudah fokus)
  useEffect(() => {
    if (!isOpen || errorSeq === 0 || errorType === "none") return;

    if (errorScrollTimerRef.current !== null) {
      window.clearTimeout(errorScrollTimerRef.current);
    }

    const rafId = window.requestAnimationFrame(() => {
      if (errorType === "credentials") {
        const target =
          lastErrorTargetRef.current === "username"
            ? usernameInputRef.current
            : passwordInputRef.current;
        if (target) {
          target.focus();
          errorScrollTimerRef.current = window.setTimeout(() => {
            target.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 180);
        }
      } else {
        errorScrollTimerRef.current = window.setTimeout(() => {
          errorBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 180);
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (errorScrollTimerRef.current !== null) {
        window.clearTimeout(errorScrollTimerRef.current);
        errorScrollTimerRef.current = null;
      }
    };
  }, [errorSeq, errorType, isOpen]);

  // Dengarkan perubahan tinggi visualViewport saat keyboard HP muncul/berubah
  useEffect(() => {
    if (!isOpen) return;
    const viewport = window.visualViewport;
    if (!viewport) return;

    const handleViewportResize = () => {
      const active = document.activeElement;
      if (active === usernameInputRef.current || active === passwordInputRef.current) {
        if (viewportScrollTimerRef.current !== null) {
          window.clearTimeout(viewportScrollTimerRef.current);
        }
        viewportScrollTimerRef.current = window.setTimeout(() => {
          (active as HTMLElement).scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
      }
    };

    viewport.addEventListener("resize", handleViewportResize);
    return () => {
      viewport.removeEventListener("resize", handleViewportResize);
      if (viewportScrollTimerRef.current !== null) {
        window.clearTimeout(viewportScrollTimerRef.current);
        viewportScrollTimerRef.current = null;
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isLocked = remainingSeconds > 0;
  const isCompactMobile = isInputFocused || Boolean(errorMessage);
  const hasPasswordError =
    errorType === "credentials" &&
    Boolean(errorMessage) &&
    lastErrorTargetRef.current === "password";

  const handleCloseModal = () => {
    resetLoginFields();
    onClose();
  };

  const applyLockout = (seconds: number = 60) => {
    const until = Date.now() + seconds * 1000;
    setLockUntil(until);
    setRemainingSeconds(seconds);
    setErrorType("locked");
    setErrorMessage(`Terlalu banyak percobaan gagal. Tombol login dikunci sementara selama ${seconds} detik.`);
    setErrorSeq((n) => n + 1);
    try {
      localStorage.setItem(STORAGE_KEY_LOCK_UNTIL, String(until));
      localStorage.setItem(STORAGE_KEY_FAIL_COUNT, String(MAX_FAILED_ATTEMPTS));
    } catch {}
  };

  const handleExecuteLogin = async () => {
    if (isSubmittingRef.current || isLocked) return;

    const cleanUser = usernameInput.trim().toLowerCase();
    const rawPass = passwordInput;

    setErrorMessage("");
    setErrorType("none");

    if (!cleanUser) {
      lastErrorTargetRef.current = "username";
      setErrorType("credentials");
      setErrorMessage("Silakan masukkan Username petugas.");
      setErrorSeq((n) => n + 1);
      return;
    }
    if (!rawPass) {
      lastErrorTargetRef.current = "password";
      setErrorType("credentials");
      setErrorMessage("Silakan masukkan kata sandi.");
      setErrorSeq((n) => n + 1);
      return;
    }

    // Sinkronkan input username yang sudah di-trim & lowercase
    setUsernameInput(cleanUser);
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      // 1. Cek login terhadap daftar petugas lokal terlebih dahulu
      let result = authenticatePetugas(cleanUser, rawPass);

      // 2. Jika belum cocok di lokal, coba sinkron daftar petugas dari tab Data_Petugas (bukan endpoint login Apps Script)
      if (!result.success) {
        try {
          await syncOfficerProfilesFromGoogleSheets();
          result = authenticatePetugas(cleanUser, rawPass);
        } catch {
          // Abaikan error sinkron daftar petugas agar pesan kredensial tetap akurat
        }
      }

      if (result.success && result.user) {
        try {
          localStorage.removeItem(STORAGE_KEY_FAIL_COUNT);
          localStorage.removeItem(STORAGE_KEY_LOCK_UNTIL);
        } catch {}

        const loggedUser = result.user;

        // Pesan "Tidak dapat terhubung ke server" hanya muncul jika fetch data pasien gagal
        try {
          const patientSyncRes = await syncPatientsFromGoogleSheets();
          if (patientSyncRes.networkError) {
            setErrorType("network");
            setErrorMessage("Tidak dapat terhubung ke server. Periksa internet lalu coba lagi.");
            setErrorSeq((n) => n + 1);
            return;
          }
        } catch {
          setErrorType("network");
          setErrorMessage("Tidak dapat terhubung ke server. Periksa internet lalu coba lagi.");
          setErrorSeq((n) => n + 1);
          return;
        }

        saveAuthSession(loggedUser, "", rememberMe);
        resetLoginFields();
        onLoginSuccess(loggedUser);
        onClose();
        return;
      }

      // Username / kata sandi salah
      const nextFail = readFailCount() + 1;
      try {
        localStorage.setItem(STORAGE_KEY_FAIL_COUNT, String(nextFail));
      } catch {}

      setPasswordInput("");

      if (nextFail >= MAX_FAILED_ATTEMPTS) {
        applyLockout(LOCKOUT_DURATION_MS / 1000);
      } else {
        lastErrorTargetRef.current = "password";
        setErrorType("credentials");
        setErrorMessage("Username atau kata sandi salah. Periksa huruf besar/kecil kata sandi.");
        setErrorSeq((n) => n + 1);
      }
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleForgotPasswordClick = () => {
    const cleanUser = usernameInput.trim().toLowerCase();
    const userSegment = cleanUser ? ` ${cleanUser}` : "";
    const message = `Halo Admin PE GHPR, saya petugas${userSegment}, lupa kata sandi login Surveilans Rabies. Mohon dibantu reset.`;
    const waUrl = `https://wa.me/${ADMIN_WA}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div
      id="login-modal-overlay"
      className="fixed inset-0 z-50 flex items-start lg:items-center justify-center bg-slate-900/60 px-3 pt-3 pb-3 lg:p-4 overflow-y-auto [-webkit-overflow-scrolling:touch] backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div
        id="login-modal-card"
        className="w-full max-w-md max-h-[calc(100dvh-24px)] rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-0 lg:my-auto"
      >
        {/* Modal Header (mengecil otomatis saat mengetik atau error di mobile, tetap penuh di desktop) */}
        <div
          className={`relative bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 text-white shrink-0 transition-all duration-150 ${
            isCompactMobile ? "px-4 py-2 lg:px-5 lg:py-4" : "px-4 sm:px-5 py-3.5 sm:py-4"
          }`}
        >
          <button
            id="btn-close-login-modal"
            type="button"
            onClick={handleCloseModal}
            className={`absolute p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer ${
              isCompactMobile ? "top-1.5 right-2.5 lg:top-3.5 lg:right-3.5" : "top-3 right-3 sm:top-3.5 sm:right-3.5"
            }`}
            title="Tutup"
            aria-label="Tutup jendela login"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-2.5 sm:gap-3 pr-8">
            <div
              className={`bg-white shadow-md shrink-0 flex items-center justify-center transition-all duration-150 ${
                isCompactMobile
                  ? "h-8 w-8 rounded-lg p-0.5 lg:h-11 lg:w-11 lg:rounded-xl lg:p-1"
                  : "h-10 w-10 sm:h-11 sm:w-11 rounded-xl p-1"
              }`}
            >
              <img
                src={PUSKESMAS_LOGO_URL}
                alt="Logo Puskesmas Sananwetan"
                className="h-full w-full object-contain rounded-lg"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="min-w-0">
              <div
                className={`items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/30 text-blue-200 text-[10px] font-bold uppercase tracking-wider mb-0.5 ${
                  isCompactMobile ? "hidden lg:inline-flex" : "inline-flex"
                }`}
              >
                <ShieldCheck size={11} /> Portal Autentikasi Resmi
              </div>
              <h2
                id="login-modal-title"
                className={`font-bold text-white tracking-tight leading-tight ${
                  isCompactMobile ? "text-sm lg:text-lg" : "text-base sm:text-lg"
                }`}
              >
                Sistem Login Petugas Surveilans
              </h2>
              <p
                className={`text-[11px] text-blue-100/90 mt-0.5 ${
                  isCompactMobile ? "hidden lg:block" : "block"
                }`}
              >
                UPT Puskesmas Sananwetan Kota Blitar
              </p>
            </div>
          </div>
        </div>

        {/* Form Body dengan scroll internal & tombol login sticky di bawah */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleExecuteLogin();
          }}
          className="flex-1 min-h-0 flex flex-col overflow-y-auto [-webkit-overflow-scrolling:touch]"
        >
          <div className="px-4 sm:px-5 pt-3 sm:pt-4 pb-3 sm:pb-4 space-y-2.5 sm:space-y-3">
            {/* Kotak info ringkas 1 baris (disembunyikan saat mengetik atau error di mobile) */}
            <div
              className={`rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2 text-[11px] text-blue-900 items-center gap-2 ${
                isCompactMobile ? "hidden lg:flex" : "flex"
              }`}
            >
              <Info size={14} className="text-blue-600 shrink-0" />
              <span className="leading-snug">
                Data otomatis terbatas sesuai kelurahan tugas Anda.
              </span>
            </div>

            <div className="scroll-mt-4 scroll-mb-24">
              <label
                htmlFor="input-login-username"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Username Petugas <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <User size={16} />
                </div>
                <input
                  ref={usernameInputRef}
                  id="input-login-username"
                  name="username"
                  type="text"
                  required
                  enterKeyHint="next"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={usernameInput}
                  onFocus={(e) => handleInputFocus(e.currentTarget)}
                  onChange={(e) => {
                    setUsernameInput(e.target.value);
                    if (errorType === "credentials" || errorType === "network") {
                      setErrorMessage("");
                      setErrorType("none");
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      passwordInputRef.current?.focus();
                      scrollInputIntoView(passwordInputRef.current);
                    }
                  }}
                  onBlur={() => {
                    setUsernameInput((prev) => prev.trim().toLowerCase());
                    handleInputBlur();
                  }}
                  placeholder="Masukkan username..."
                  disabled={isSubmitting || isLocked}
                  className="w-full min-h-[44px] sm:min-h-[48px] rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2 sm:py-2.5 text-[16px] text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>
            </div>

            <div className="scroll-mt-4 scroll-mb-20">
              <label
                htmlFor="input-login-password"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Kata Sandi <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div
                  className={`absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none ${
                    hasPasswordError ? "text-rose-500" : "text-slate-400"
                  }`}
                >
                  <Lock size={16} />
                </div>
                <input
                  ref={passwordInputRef}
                  id="input-login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  enterKeyHint="go"
                  autoComplete="current-password"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={passwordInput}
                  aria-invalid={hasPasswordError}
                  aria-describedby={errorMessage ? "login-error-banner" : undefined}
                  onFocus={(e) => handleInputFocus(e.currentTarget)}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (errorType === "credentials" || errorType === "network") {
                      setErrorMessage("");
                      setErrorType("none");
                    }
                  }}
                  onBlur={handleInputBlur}
                  placeholder="Masukkan kata sandi..."
                  disabled={isSubmitting || isLocked}
                  className={`w-full min-h-[44px] sm:min-h-[48px] rounded-xl border bg-white pl-10 pr-12 py-2 sm:py-2.5 text-[16px] text-slate-900 focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 transition-colors ${
                    hasPasswordError
                      ? "border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-600 focus:ring-rose-500/20"
                      : "border-slate-300 focus:border-blue-600 focus:ring-blue-500/20"
                  }`}
                />
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  title={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {/* Slot pesan error ringkas tepat di bawah kolom Kata Sandi (mencegah modal melonjak) */}
              <div className="mt-1.5 min-h-[36px] flex items-start">
                {errorMessage && (
                  <div
                    ref={errorBoxRef}
                    id="login-error-banner"
                    role="alert"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] leading-tight flex items-start gap-1.5 ${
                      errorType === "network"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : errorType === "locked"
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {errorType === "network" ? (
                      <WifiOff size={13} className="text-amber-700 shrink-0 mt-0.5" />
                    ) : errorType === "locked" ? (
                      <Clock size={13} className="text-amber-700 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle size={13} className="text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0 leading-tight">
                      <span>{errorMessage}</span>
                      {errorType === "network" && !isSubmitting && !isLocked && (
                        <button
                          type="button"
                          onClick={handleExecuteLogin}
                          className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold cursor-pointer align-middle"
                        >
                          <RotateCcw size={10} />
                          <span>Coba Lagi</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Baris bawah password: Ingat saya & Lupa kata sandi */}
              <div className="mt-1 flex items-center justify-between gap-2 flex-wrap">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer select-none">
                  <input
                    id="checkbox-remember-me"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    disabled={isSubmitting || isLocked}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span>Ingat saya di perangkat ini</span>
                </label>

                <button
                  id="btn-forgot-password-wa"
                  type="button"
                  onClick={handleForgotPasswordClick}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 underline underline-offset-2 cursor-pointer"
                >
                  <MessageCircle size={12} className="shrink-0" />
                  <span>Lupa kata sandi?</span>
                </button>
              </div>
            </div>
          </div>

          {/* Sticky action area di bawah: hanya tombol login agar selalu ringkas di atas keyboard */}
          <div className="sticky bottom-0 z-10 mt-auto bg-white border-t border-slate-100 px-4 sm:px-5 pt-2 pb-2.5 shrink-0">
            <button
              id="btn-submit-login"
              type="submit"
              disabled={isSubmitting || isLocked}
              className="w-full min-h-[44px] sm:min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white py-2.5 px-4 text-sm font-bold shadow-md transition cursor-pointer disabled:bg-blue-400 disabled:cursor-not-allowed disabled:shadow-none"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={17} className="animate-spin shrink-0" />
                  <span>Memeriksa...</span>
                </>
              ) : isLocked ? (
                <>
                  <Clock size={17} className="shrink-0" />
                  <span>Terkunci ({remainingSeconds} detik)</span>
                </>
              ) : (
                <>
                  <LogIn size={17} className="shrink-0" />
                  <span>Masuk ke Sistem Pemantauan</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Modal Footer (disembunyikan saat mengetik atau error di mobile, tetap tampil di desktop) */}
        <div
          className={`bg-slate-50 border-t border-slate-200 px-5 py-2.5 text-center text-[11px] text-slate-500 shrink-0 ${
            isCompactMobile ? "hidden lg:block" : "block"
          }`}
        >
          {lastLogoutText && (
            <div
              id="login-last-logout-reason"
              className="mb-1 text-[10px] text-slate-500 font-medium"
            >
              {lastLogoutText}
            </div>
          )}
          Surveilans Rabies • UPT Puskesmas Sananwetan
        </div>
      </div>
    </div>
  );
};
