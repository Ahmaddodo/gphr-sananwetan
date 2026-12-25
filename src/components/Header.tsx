import React, { useState, useEffect } from "react";
import {
  Eye,
  Settings2,
  Shield,
  Printer,
  Save,
  RotateCcw,
  FileSpreadsheet,
  CheckCircle2,
  Search,
  Edit3,
  LogIn,
  LogOut,
  UserCheck,
  KeyRound,
  Github,
  ShieldCheck,
  Wifi,
  WifiOff,
  RefreshCw,
  Download,
  Smartphone
} from "lucide-react";
import { ConnectedSheetConfig, getSavedSheetConfig, saveSheetConfig } from "../lib/googleSheets";
import { GoogleSheetsManager } from "./GoogleSheetsManager";
import { PUSKESMAS_LOGO_URL } from "./SignatureData";
import { UserAccessProfile } from "../types";
import { NotificationBell } from "./NotificationBell";
import { AppNotification } from "../lib/notificationService";

interface HeaderProps {
  webAppUrl: string;
  defaultUrl: string;
  showConfig: boolean;
  setShowConfig: React.Dispatch<React.SetStateAction<boolean>>;
  setShowJsonModal: (val: boolean) => void;
  setShowPdfModal?: (val: boolean) => void;
  setWebAppUrl: (val: string) => void;
  lastSavedTime: string | null;
  handleResetForm: () => void;
  onOpenSearchModal?: () => void;
  editingCaseId?: string | null;
  onCancelEdit?: () => void;
  currentUser?: UserAccessProfile | null;
  onOpenLogin?: () => void;
  onLogout?: () => void;
  onOpenSettingsTab?: (targetSubTab?: "accounts" | "sheets" | "github") => void;
  notifications?: AppNotification[];
  onSelectNotificationAction?: (
    patientId: string,
    actionType?: "update_var" | "open_detail" | "update_log"
  ) => void;
  onRefreshNotifications?: () => void;
  isOnline?: boolean;
  pendingOfflineCount?: number;
  onOpenOfflineSync?: () => void;
}

export const Header: React.FC<HeaderProps & {
  isAdminMode: boolean;
  setIsAdminMode: (val: boolean | ((prev: boolean) => boolean)) => void;
}> = ({
  webAppUrl,
  defaultUrl,
  showConfig,
  setShowConfig,
  setShowJsonModal,
  setShowPdfModal,
  setWebAppUrl,
  lastSavedTime,
  handleResetForm,
  onOpenSearchModal,
  editingCaseId,
  onCancelEdit,
  isAdminMode,
  setIsAdminMode,
  currentUser,
  onOpenLogin,
  onLogout,
  onOpenSettingsTab,
  notifications = [],
  onSelectNotificationAction = () => {},
  onRefreshNotifications = () => {},
  isOnline = true,
  pendingOfflineCount = 0,
  onOpenOfflineSync
}) => {
  const [sheetConfig, setSheetConfig] = useState<ConnectedSheetConfig | null>(() => getSavedSheetConfig());
  const [activeDrawerTab, setActiveDrawerTab] = useState<"accounts" | "sheets" | "github">("accounts");
  const isConnected = (webAppUrl && webAppUrl.trim() !== "") || !!sheetConfig;
  const [swActive, setSwActive] = useState<boolean>(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false;
    return Boolean(navigator.serviceWorker.controller);
  });
  const [isStandaloneMode, setIsStandaloneMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const navStandalone = (window.navigator as { standalone?: boolean }).standalone === true;
    const mediaStandalone =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches;
    return navStandalone || mediaStandalone;
  });

  useEffect(() => {
    if (!isAdminMode || typeof window === "undefined") return;

    const checkDisplayMode = () => {
      const navStandalone = (window.navigator as { standalone?: boolean }).standalone === true;
      const mediaStandalone =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(display-mode: standalone)").matches;
      setIsStandaloneMode(navStandalone || mediaStandalone);
    };

    const checkSwStatus = () => {
      if (!("serviceWorker" in navigator)) {
        setSwActive(false);
        return;
      }
      if (navigator.serviceWorker.controller) {
        setSwActive(true);
      }
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          setSwActive(Boolean(navigator.serviceWorker.controller || reg?.active));
        })
        .catch(() => {
          setSwActive(Boolean(navigator.serviceWorker.controller));
        });
    };

    checkDisplayMode();
    checkSwStatus();

    const mql =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(display-mode: standalone)")
        : null;
    if (mql) {
      if (typeof mql.addEventListener === "function") {
        mql.addEventListener("change", checkDisplayMode);
      } else if (typeof mql.addListener === "function") {
        mql.addListener(checkDisplayMode);
      }
    }

    const onControllerChange = () => checkSwStatus();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    }

    return () => {
      if (mql) {
        if (typeof mql.removeEventListener === "function") {
          mql.removeEventListener("change", checkDisplayMode);
        } else if (typeof mql.removeListener === "function") {
          mql.removeListener(checkDisplayMode);
        }
      }
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      }
    };
  }, [isAdminMode]);

  const handleUrlChange = (newUrl: string) => {
    setWebAppUrl(newUrl);
    try {
      localStorage.setItem("ghpr_google_sheets_url_v1", newUrl);
    } catch (err) {
      console.warn("Gagal simpan URL web app:", err);
    }
  };

  const toggleAdminMode = () => {
    setIsAdminMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("ghpr_app_view_mode", next ? "admin" : "public");
      } catch (e) {}
      if (!next) setShowConfig(false);
      return next;
    });
  };

  const handleOpenAccountSettings = () => {
    if (onOpenSettingsTab) {
      onOpenSettingsTab("accounts");
    } else {
      setActiveDrawerTab("accounts");
      setShowConfig(true);
    }
  };

  const handleOpenSheetsSettings = () => {
    if (onOpenSettingsTab) {
      onOpenSettingsTab("sheets");
    } else {
      setActiveDrawerTab("sheets");
      setShowConfig(true);
    }
  };

  const handleOpenGitHubSettings = () => {
    if (onOpenSettingsTab) {
      onOpenSettingsTab("github");
    } else {
      setActiveDrawerTab("github");
      setShowConfig(true);
    }
  };

  return (
    <header className="relative md:sticky md:top-0 z-30 w-full max-w-full bg-white border-b border-slate-200 shadow-sm print:hidden">
      {/* Active Edit Mode Banner */}
      {editingCaseId && (
        <div className="bg-amber-600 text-white px-4 md:px-6 py-1.5 md:py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 border-b border-amber-700 shadow-xs">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="h-2 w-2 rounded-full bg-white animate-ping shrink-0" />
            <span className="font-bold uppercase tracking-wider text-[10px] md:text-[11px] bg-amber-800 px-2 py-0.5 rounded text-amber-100">
              Mode Edit Aktif
            </span>
            <span className="font-mono text-white bg-amber-700 px-2 py-0.5 rounded font-bold break-all">
              {editingCaseId}
            </span>
            <span className="text-amber-100 hidden md:inline">
              (Perubahan akan memperbarui baris data di Spreadsheet saat disimpan)
            </span>
          </div>
          <button
            type="button"
            onClick={onCancelEdit}
            className="text-[11px] font-bold text-amber-900 bg-white hover:bg-amber-100 px-3 py-1 rounded-lg transition shadow-xs cursor-pointer shrink-0"
          >
            Batal Edit
          </button>
        </div>
      )}

      {/* Admin Mode Ribbon if active */}
      {isAdminMode && !editingCaseId && (
        <div className="bg-slate-900 text-slate-200 w-full max-w-full box-border px-4 py-3 md:px-6 md:py-1.5 text-xs font-semibold border-b border-slate-800">
          {/* Desktop (> 768px): tetap 1 baris seperti semula */}
          <div className="hidden md:flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <span className="text-amber-300 font-bold uppercase tracking-wider text-[11px]">
                Mode Admin / Pengembang Aktif
              </span>

              <div className="flex items-center gap-1.5 ml-1 flex-wrap">
                <button
                  type="button"
                  onClick={handleOpenAccountSettings}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-600/80 hover:bg-blue-600 text-white text-[11px] font-bold border border-blue-400/40 transition cursor-pointer shadow-2xs"
                  title="Buka pengaturan login dan ganti password petugas"
                >
                  <KeyRound size={11} className="text-amber-300" />
                  <span>⚙️ Setting Login & Akun</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenSheetsSettings}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600/80 hover:bg-emerald-600 text-white text-[11px] font-bold border border-emerald-400/40 transition cursor-pointer shadow-2xs"
                  title="Buka pengaturan Google Sheets"
                >
                  <FileSpreadsheet size={11} className="text-emerald-200" />
                  <span>📊 Google Sheets</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenGitHubSettings}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold border border-slate-500/40 transition cursor-pointer shadow-2xs"
                  title="Buka status dan link sinkronisasi repositori GitHub"
                >
                  <Github size={11} className="text-white" />
                  <span>🐙 GitHub Sync</span>
                </button>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    swActive
                      ? "bg-emerald-950/70 text-emerald-300 border-emerald-500/40"
                      : "bg-amber-950/70 text-amber-300 border-amber-500/40"
                  }`}
                  title="Status Service Worker PWA (khusus Admin)"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      swActive ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  {swActive ? "PWA: SW aktif" : "PWA: SW belum aktif"}
                </span>

                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-600/60"
                  title="Mode tampilan aplikasi saat ini (khusus Admin)"
                >
                  <Smartphone size={10} className="shrink-0" />
                  {isStandaloneMode ? "PWA: mode aplikasi" : "PWA: mode browser"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleAdminMode}
              className="text-[11px] font-bold text-amber-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-2.5 py-0.5 rounded border border-slate-700 transition cursor-pointer"
            >
              Tutup Mode Admin
            </button>
          </div>

          {/* Mobile (<= 768px): 2 baris utama tanpa terpotong / tanpa scroll menyamping */}
          <div className="md:hidden flex flex-col gap-2.5 w-full min-w-0">
            {/* Baris 1: Titik kuning + judul rata kiri, 1 baris muat penuh */}
            <div className="flex items-center gap-2 w-full min-w-0">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <span className="text-amber-300 font-bold uppercase text-[12px] leading-tight tracking-[0.02em] whitespace-normal">
                MODE ADMIN / PENGEMBANG AKTIF
              </span>
            </div>

            {/* Baris 2: Tombol Setting Login & Akun lebar penuh, tinggi 44px */}
            <button
              type="button"
              onClick={handleOpenAccountSettings}
              className="w-full min-w-0 min-h-[44px] h-[44px] px-3 rounded-xl bg-blue-600/90 hover:bg-blue-600 active:scale-[0.99] text-white text-[13px] font-bold border border-blue-400/50 transition cursor-pointer shadow-xs inline-flex items-center justify-center gap-2 whitespace-normal text-center"
              title="Buka pengaturan login dan ganti password petugas"
            >
              <KeyRound size={16} className="text-amber-300 shrink-0" />
              <span className="whitespace-normal leading-tight">Setting Login & Akun</span>
            </button>

            {/* Aksi sekunder admin tersusun rapi 3 kolom tanpa keluar layar */}
            <div className="grid grid-cols-3 gap-2 w-full min-w-0">
              <button
                type="button"
                onClick={handleOpenSheetsSettings}
                className="w-full min-w-0 min-h-[40px] px-2 py-1.5 rounded-lg bg-emerald-600/85 hover:bg-emerald-600 text-white text-[11px] font-bold border border-emerald-400/40 transition cursor-pointer inline-flex flex-col items-center justify-center gap-0.5 text-center whitespace-normal leading-tight"
                title="Buka pengaturan Google Sheets"
              >
                <FileSpreadsheet size={13} className="text-emerald-200 shrink-0" />
                <span>Google Sheets</span>
              </button>

              <button
                type="button"
                onClick={handleOpenGitHubSettings}
                className="w-full min-w-0 min-h-[40px] px-2 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold border border-slate-500/40 transition cursor-pointer inline-flex flex-col items-center justify-center gap-0.5 text-center whitespace-normal leading-tight"
                title="Buka status dan link sinkronisasi repositori GitHub"
              >
                <Github size={13} className="text-white shrink-0" />
                <span>GitHub Sync</span>
              </button>

              <button
                type="button"
                onClick={toggleAdminMode}
                className="w-full min-w-0 min-h-[40px] px-2 py-1.5 rounded-lg text-[11px] font-bold text-amber-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 transition cursor-pointer inline-flex items-center justify-center text-center whitespace-normal leading-tight"
              >
                <span>Tutup Mode Admin</span>
              </button>
            </div>

            {/* Indikator kecil status PWA khusus Admin di HP */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  swActive
                    ? "bg-emerald-950/70 text-emerald-300 border-emerald-500/40"
                    : "bg-amber-950/70 text-amber-300 border-amber-500/40"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    swActive ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {swActive ? "PWA: SW aktif" : "PWA: SW belum aktif"}
              </span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-600/60">
                <Smartphone size={10} className="shrink-0" />
                {isStandaloneMode ? "PWA: mode aplikasi" : "PWA: mode browser"}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto w-full max-w-[1200px] px-4 md:px-6 py-2.5 md:py-3">
        {/* Baris 1 (Mobile & Desktop): Logo + Judul di kiri, Ikon Aksi di kanan */}
        <div className="flex items-center justify-between gap-2 md:gap-3 w-full min-w-0">
          <div className="flex items-center gap-2 md:gap-3 min-w-0 flex-1">
            <div className="h-10 w-10 max-h-[40px] max-w-[40px] md:h-11 md:w-11 md:max-h-none md:max-w-none rounded-full overflow-hidden border-2 border-slate-200 bg-white flex items-center justify-center shadow-xs shrink-0 p-0.5 transition-transform hover:scale-105">
              <img
                src={PUSKESMAS_LOGO_URL}
                alt="Logo UPT Puskesmas Sananwetan Kota Blitar"
                className="h-full w-full object-contain rounded-full"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="leading-tight min-w-0 flex flex-col justify-center">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[11px] leading-tight line-clamp-2 md:line-clamp-none md:text-base lg:text-lg font-black text-slate-900 tracking-tight uppercase md:truncate">
                  <span className="text-blue-700 font-black block md:inline md:mr-1">PE GHPR</span>
                  <span className="hidden md:inline">UPT PUSKESMAS </span>
                  <span className="block md:inline">SANANWETAN</span>
                </h1>
                {lastSavedTime && (
                  <span
                    className="hidden md:inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-blue-700"
                    title="Formulir otomatis tersimpan di memori lokal browser (localStorage)"
                  >
                    <Save size={11} className="text-blue-600" />
                    Auto-Save ({lastSavedTime})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-2 shrink-0 overflow-visible">
            {/* Status Koneksi Online / Antrean Offline */}
            {onOpenOfflineSync && (
              <button
                id="btn-header-network-status"
                type="button"
                onClick={onOpenOfflineSync}
                className={`ghpr-header-icon-btn md:w-auto md:h-auto md:min-w-0 md:min-h-0 md:px-2.5 md:py-1.5 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition shadow-2xs cursor-pointer shrink-0 relative ${
                !isOnline
                  ? "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                  : pendingOfflineCount > 0
                  ? "bg-blue-50 text-blue-800 border-blue-300 hover:bg-blue-100"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
              }`}
              title={
                !isOnline
                  ? "Mode Offline Terdeteksi: Data disimpan di antrean lokal. Klik untuk buka panel sinkronisasi."
                  : pendingOfflineCount > 0
                  ? `${pendingOfflineCount} antrean offline siap disinkronkan ke Google Sheets.`
                  : "Perangkat Online (Terkoneksi) & Siap Sinkronisasi"
              }
            >
              {!isOnline ? (
                <>
                  <WifiOff size={14} className="text-amber-600 animate-pulse" />
                  <span className="hidden md:inline">Offline</span>
                  {pendingOfflineCount > 0 ? (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-600 text-white text-[10px] font-black">
                      {pendingOfflineCount}
                    </span>
                  ) : null}
                </>
              ) : pendingOfflineCount > 0 ? (
                <>
                  <RefreshCw size={14} className="text-blue-600 animate-spin" />
                  <span className="hidden md:inline">Sinkron</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-black">
                    {pendingOfflineCount}
                  </span>
                </>
              ) : (
                <>
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span className="hidden md:inline text-emerald-700">Online</span>
                </>
              )}
            </button>
          )}

          {/* Tombol Pasang / Install Aplikasi Mandiri (PWA) */}
          <button
            id="btn-header-install-pwa"
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && window.triggerPWAInstallPrompt) {
                window.triggerPWAInstallPrompt();
              }
            }}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold transition shadow-2xs cursor-pointer"
            title="Pasang aplikasi ke Layar Utama (Layar Penuh Standalone tanpa bar browser)"
          >
            <Download size={14} className="text-sky-600" />
            <span className="hidden sm:inline">Install App</span>
          </button>

          {/* Pusat Notifikasi & Pengingat (Jatuh Tempo & Pasien Baru) */}
          <NotificationBell
            notifications={notifications}
            onSelectNotificationAction={onSelectNotificationAction}
            onRefreshNotifications={onRefreshNotifications}
          />

          {/* Status User Logged In & Tombol Log Out (Tampil saat petugas sedang login) */}
          {currentUser ? (
            <div className="flex items-center gap-2 md:gap-1.5 md:bg-slate-50 md:border md:border-slate-200 md:hover:border-slate-300 md:rounded-xl md:p-1 lg:pr-2 transition md:shadow-2xs shrink-0">
              <button
                type="button"
                onClick={currentUser.username.toLowerCase() === "admin" || currentUser.role === "admin" ? onOpenLogin : undefined}
                className={`ghpr-header-icon-btn md:w-auto md:h-auto md:min-w-0 md:min-h-0 flex items-center justify-center gap-1.5 text-left transition rounded-xl border border-slate-200 bg-slate-50 md:border-0 md:bg-transparent md:px-1 shrink-0 ${
                  currentUser.username.toLowerCase() === "admin" || currentUser.role === "admin"
                    ? "cursor-pointer hover:opacity-90"
                    : "cursor-default"
                }`}
                title={
                  currentUser.username.toLowerCase() === "admin" || currentUser.role === "admin"
                    ? "Klik untuk ganti profil petugas"
                    : `Petugas Aktif: ${currentUser.nama}`
                }
              >
                <div className="h-7 w-7 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {currentUser.nama.charAt(0)}
                </div>
                <div className="hidden lg:block leading-tight">
                  <div className="text-[11px] font-bold text-slate-900 truncate max-w-[130px]">
                    {currentUser.nama.split(",")[0]}
                  </div>
                  <div className="text-[9px] text-blue-700 font-semibold truncate max-w-[130px]">
                    {currentUser.isKoordinator ? "Koordinator" : `Kel. ${currentUser.kelurahan}`}
                  </div>
                </div>
              </button>

              {onLogout && (
                <button
                  id="btn-header-logout"
                  type="button"
                  onClick={onLogout}
                  className="ghpr-header-icon-btn md:w-auto md:h-auto md:min-w-0 md:min-h-0 md:p-1.5 rounded-xl md:rounded-lg border border-slate-200 bg-slate-50 md:border-0 md:bg-transparent text-slate-600 md:text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition cursor-pointer shrink-0"
                  title={`Log out / Keluar dari akun ${currentUser.nama}`}
                  aria-label="Keluar dari akun"
                >
                  <LogOut size={16} />
                </button>
              )}
            </div>
          ) : (
            onOpenLogin && (
              <button
                id="btn-header-login"
                type="button"
                onClick={onOpenLogin}
                className="min-h-[40px] md:min-h-0 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white px-3 md:px-3.5 py-1.5 text-xs font-bold transition shadow-xs cursor-pointer ring-2 ring-blue-500/20 whitespace-nowrap shrink-0"
                title="Masuk ke Akun Petugas Puskesmas / Admin"
              >
                <LogIn size={15} />
                <span className="hidden md:inline">Masuk Petugas</span>
                <span className="md:hidden">Masuk</span>
              </button>
            )
          )}

          {/* Tombol Tampilan Admin Desktop (tetap sebaris di layar > 768px) */}
          {!isAdminMode && currentUser?.username?.toLowerCase() === "admin" && (
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              <button
                id="btn-switch-to-admin-mode"
                type="button"
                onClick={toggleAdminMode}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 active:scale-[0.98] text-white px-3 py-1.5 text-xs font-bold transition shadow-xs cursor-pointer ring-2 ring-indigo-500/20 whitespace-nowrap"
                title="Beralih ke Tampilan Admin (Khusus Akun Admin)"
              >
                <ShieldCheck size={14} className="text-amber-300" />
                <span>Tampilan Admin</span>
              </button>
            </div>
          )}

          {/* Controls Khusus Admin Mode / Koordinator */}
          {isAdminMode && (
            <>
              {/* TOMBOL UTAMA: SETTING LOGIN & AKUN */}
              <button
                id="btn-admin-login-settings"
                type="button"
                onClick={handleOpenAccountSettings}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 active:scale-[0.98] px-3 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer"
                title="Buka panel untuk melihat & mengedit username, password, dan akun petugas"
              >
                <KeyRound size={14} className="text-indigo-700" />
                <span className="hidden sm:inline">Setting Login</span>
              </button>

              <button
                id="btn-toggle-google-sheets-config"
                type="button"
                onClick={handleOpenSheetsSettings}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 active:scale-[0.98] px-2.5 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer"
                title="Pengaturan Google Sheets & Web App Endpoint"
              >
                <FileSpreadsheet size={14} className="text-emerald-700" />
                <span className="hidden sm:inline">Sheets</span>
              </button>

              <button
                id="btn-toggle-github-sync"
                type="button"
                onClick={handleOpenGitHubSettings}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-white active:scale-[0.98] px-2.5 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer"
                title="Sinkronisasi & Link Repositori GitHub"
              >
                <Github size={14} className="text-white" />
                <span className="hidden sm:inline">GitHub</span>
              </button>

              <button
                id="btn-admin-search-cases"
                type="button"
                onClick={onOpenSearchModal}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 active:scale-[0.98] px-2.5 py-1.5 text-xs font-bold text-blue-800 transition shadow-2xs cursor-pointer"
                title="Cari dan edit laporan kasus PE GHPR yang sudah tersimpan"
              >
                <Search size={13} className="text-blue-600" />
                <span className="hidden sm:inline">Cari Kasus</span>
              </button>

              <button
                id="btn-preview-json"
                type="button"
                onClick={() => setShowJsonModal(true)}
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.98] px-2.5 py-1.5 text-xs font-bold text-slate-800 transition shadow-2xs cursor-pointer"
                title="Lihat struktur data JSON"
              >
                <Eye size={13} className="text-slate-600" />
                <span className="hidden sm:inline">JSON</span>
              </button>
            </>
          )}
        </div>
        </div>

        {/* Baris 2 Khusus HP: Tombol Tampilan Admin lebar penuh, tinggi 44px */}
        {!isAdminMode && currentUser?.username?.toLowerCase() === "admin" && (
          <div className="md:hidden mt-2.5 w-full">
            <button
              id="btn-switch-to-admin-mode-mobile"
              type="button"
              onClick={toggleAdminMode}
              className="w-full h-[44px] min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 active:scale-[0.99] text-white px-4 text-[14px] font-bold transition shadow-xs cursor-pointer ring-2 ring-indigo-500/20"
              title="Beralih ke Tampilan Admin (Khusus Akun Admin)"
            >
              <ShieldCheck size={17} className="text-amber-300 shrink-0" />
              <span>Tampilan Admin</span>
            </button>
          </div>
        )}
      </div>

      {isAdminMode && showConfig && (
        <div className="border-t border-slate-200 bg-slate-50/90 px-6 py-5 animate-in fade-in">
          <div className="mx-auto max-w-[1200px] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Panel Pengaturan Terbuka:
                </span>
                <span className="text-xs font-mono font-bold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded">
                  {activeDrawerTab === "accounts"
                    ? "Setting Akun & Login"
                    : activeDrawerTab === "sheets"
                    ? "Integrasi Google Sheets"
                    : "Sinkronisasi Repositori GitHub"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowConfig(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 bg-white border border-slate-300 px-2.5 py-1 rounded-lg"
              >
                Tutup Panel
              </button>
            </div>

            <GoogleSheetsManager
              sheetConfig={sheetConfig}
              setSheetConfig={setSheetConfig}
              webAppUrl={webAppUrl}
              setWebAppUrl={handleUrlChange}
              initialTab={activeDrawerTab}
            />

            <div className="flex items-center justify-between pt-2 border-t border-slate-200/80">
              <span className="text-xs text-slate-500 font-medium">
                Setiap laporan yang dikirim akan secara otomatis tersimpan di baris baru Google Sheets.
              </span>
              {!editingCaseId && (
                <button
                  onClick={handleResetForm}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 transition shadow-sm cursor-pointer"
                  title="Hapus semua isian formulir dan bersihkan memori lokal (localStorage)"
                >
                  <RotateCcw size={14} /> Reset Form & Draf Lokal
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
