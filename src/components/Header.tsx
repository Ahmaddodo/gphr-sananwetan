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
  Smartphone,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  X
} from "lucide-react";
import { ConnectedSheetConfig, getSavedSheetConfig, saveSheetConfig } from "../lib/googleSheets";
import { GoogleSheetsManager } from "./GoogleSheetsManager";
import { PUSKESMAS_LOGO_URL } from "./SignatureData";
import { UserAccessProfile } from "../types";
import { NotificationBell } from "./NotificationBell";
import { AppNotification } from "../lib/notificationService";
import { isAdminOrKoordinator } from "../lib/correctionWindow";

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
  isFlexibleMode?: boolean;
  onToggleFlexibleMode?: () => void;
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
  onOpenOfflineSync,
  isFlexibleMode = false,
  onToggleFlexibleMode
}) => {
  const [sheetConfig, setSheetConfig] = useState<ConnectedSheetConfig | null>(() => getSavedSheetConfig());
  const [activeDrawerTab, setActiveDrawerTab] = useState<"accounts" | "sheets" | "github">("accounts");
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const mobileMenuRef = React.useRef<HTMLDivElement | null>(null);
  const isConnected = (webAppUrl && webAppUrl.trim() !== "") || !!sheetConfig;

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isMobileMenuOpen]);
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
    <header className="relative md:sticky md:top-0 z-30 w-full max-w-full bg-white border-b border-slate-200 sm:shadow-sm print:hidden">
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

      {/* Admin Mode Ribbon (dilipat ringkas 1 baris secara default) */}
      {isAdminMode && !editingCaseId && (
        <div className="bg-slate-900 text-slate-200 w-full max-w-full box-border px-4 md:px-6 text-xs font-semibold border-b border-slate-800">
          {/* Baris 1 ringkas (Desktop & Mobile) */}
          <div className="mx-auto w-full max-w-[1200px] flex items-center justify-between gap-2 py-2">
            <button
              id="btn-toggle-admin-panel"
              type="button"
              onClick={() => setIsAdminPanelOpen((prev) => !prev)}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
              aria-expanded={isAdminPanelOpen}
            >
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <span className="text-amber-300 font-bold uppercase tracking-wider text-[11px] sm:text-xs truncate">
                MODE ADMIN
              </span>
              <span className="hidden sm:inline text-[11px] text-slate-400 font-medium">
                • Pengaturan Sistem
              </span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsAdminPanelOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold border border-slate-700 transition cursor-pointer whitespace-nowrap"
                aria-expanded={isAdminPanelOpen}
                title={isAdminPanelOpen ? "Lipat panel admin" : "Buka panel pengaturan admin"}
              >
                <Settings2 size={12} className="text-amber-300 shrink-0" />
                <span>Pengaturan</span>
                {isAdminPanelOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>
          </div>

          {/* Panel lengkap admin (hanya tampil saat dibuka) */}
          {isAdminPanelOpen && (
            <div className="mx-auto w-full max-w-[1200px] pb-3 pt-2 border-t border-slate-800 space-y-2.5 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenAccountSettings}
                  className="w-full md:w-auto min-h-[40px] md:min-h-0 px-3 py-2 md:py-1.5 rounded-xl bg-blue-600/90 hover:bg-blue-600 text-white text-xs font-bold border border-blue-400/50 transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  title="Buka pengaturan login dan ganti password petugas"
                >
                  <KeyRound size={13} className="text-amber-300 shrink-0" />
                  <span>Setting Login & Akun</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenSheetsSettings}
                  className="w-full md:w-auto min-h-[40px] md:min-h-0 px-3 py-2 md:py-1.5 rounded-xl bg-emerald-600/85 hover:bg-emerald-600 text-white text-xs font-bold border border-emerald-400/40 transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  title="Buka pengaturan Google Sheets"
                >
                  <FileSpreadsheet size={13} className="text-emerald-200 shrink-0" />
                  <span>Google Sheets</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenGitHubSettings}
                  className="w-full md:w-auto min-h-[40px] md:min-h-0 px-3 py-2 md:py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold border border-slate-500/40 transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  title="Buka status dan link sinkronisasi repositori GitHub"
                >
                  <Github size={13} className="text-white shrink-0" />
                  <span>GitHub Sync</span>
                </button>

                {isAdminOrKoordinator(currentUser) && onToggleFlexibleMode && (
                  <button
                    id="btn-toggle-flexible-mode-admin"
                    type="button"
                    onClick={onToggleFlexibleMode}
                    aria-pressed={isFlexibleMode}
                    className={`w-full md:w-auto min-h-[40px] md:min-h-0 px-3 py-2 md:py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      isFlexibleMode
                        ? "bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-300"
                        : "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600"
                    }`}
                    title="Mode Bebas Bintang hanya dapat diaktifkan manual oleh Admin/Koordinator"
                  >
                    <ShieldCheck size={13} className="shrink-0" />
                    <span>{isFlexibleMode ? "Bebas Bintang: Aktif" : "Bebas Bintang: Nonaktif"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleAdminMode}
                  className="w-full md:w-auto min-h-[40px] md:min-h-0 px-3 py-2 md:py-1.5 rounded-xl text-xs font-bold text-amber-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 transition cursor-pointer inline-flex items-center justify-center whitespace-nowrap md:ml-auto"
                >
                  Tutup Mode Admin
                </button>
              </div>

              {/* Indikator status PWA hanya tampil di dalam panel admin yang dibuka */}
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
          )}
        </div>
      )}

      <div className="mx-auto w-full max-w-[1200px] px-3 sm:px-4 md:px-6 py-1.5 sm:py-2.5 md:py-3">
        {/* Baris 1 (Mobile & Desktop): Logo + Judul di kiri, Ikon Aksi di kanan */}
        <div className="flex items-center justify-between gap-2 md:gap-3 w-full min-w-0">
          <div className="flex items-center gap-2 md:gap-3 min-w-0 flex-1">
            <div className="h-8 w-8 max-h-[32px] max-w-[32px] sm:h-10 sm:w-10 sm:max-h-[40px] sm:max-w-[40px] md:h-11 md:w-11 md:max-h-none md:max-w-none rounded-full overflow-hidden border-2 border-slate-200 bg-white flex items-center justify-center shadow-xs shrink-0 p-0.5 transition-transform hover:scale-105">
              <img
                src={PUSKESMAS_LOGO_URL}
                alt="Logo UPT Puskesmas Sananwetan Kota Blitar"
                className="h-full w-full object-contain rounded-full"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="leading-tight min-w-0 flex flex-col justify-center">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[15px] sm:text-sm md:text-base lg:text-lg font-black text-slate-900 tracking-tight uppercase truncate whitespace-nowrap">
                  <span className="text-blue-700 font-black sm:mr-1">PE GHPR</span>
                  <span className="hidden md:inline">UPT PUSKESMAS </span>
                  <span className="hidden sm:inline">SANANWETAN</span>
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-visible">
            {/* Status Koneksi Online / Antrean Offline (di HP dipindah ke menu titik tiga kecuali offline/ada antrean) */}
            {onOpenOfflineSync && (
              <button
                id="btn-header-network-status"
                type="button"
                onClick={onOpenOfflineSync}
                className={`${
                  isOnline && pendingOfflineCount === 0 ? "hidden md:inline-flex" : "hidden sm:inline-flex"
                } ghpr-header-icon-btn md:w-auto md:h-auto md:min-w-0 md:min-h-0 md:px-2.5 md:py-1.5 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition shadow-2xs cursor-pointer shrink-0 relative ${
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

          {/* Menu Titik Tiga Khusus HP (<640px): Avatar, Pengaturan, Status, Install, Keluar */}
          <div className="relative sm:hidden shrink-0" ref={mobileMenuRef}>
            <button
              id="btn-header-mobile-menu"
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              className={`ghpr-header-icon-btn rounded-xl border transition cursor-pointer flex items-center justify-center shrink-0 relative ${
                isMobileMenuOpen
                  ? "bg-blue-50 border-blue-300 text-blue-700"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
              aria-label="Menu akun dan pengaturan"
              aria-expanded={isMobileMenuOpen}
            >
              {isMobileMenuOpen ? <X size={18} /> : <MoreVertical size={18} />}
              {(!isOnline || pendingOfflineCount > 0) && !isMobileMenuOpen && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
              )}
            </button>

            {isMobileMenuOpen && (
              <div
                id="popover-header-mobile-menu"
                className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-slate-200 bg-white shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              >
                {currentUser ? (
                  <div className="px-3.5 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center text-sm font-black shrink-0">
                      {currentUser.nama.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="text-[13px] font-bold text-slate-900 truncate">
                        {currentUser.nama}
                      </div>
                      <div className="text-[11px] font-semibold text-blue-700 truncate mt-0.5">
                        {currentUser.username.toLowerCase() === "admin" || currentUser.isKoordinator || currentUser.kelurahan === "Semua"
                          ? "Admin • Semua Wilayah"
                          : `PJ Wilayah Kel. ${currentUser.kelurahan}`}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 text-[12px] font-semibold text-slate-600">
                    Mode Publik (Belum Login)
                  </div>
                )}

                <div className="py-1.5 divide-y divide-slate-100">
                  <div className="px-1.5 space-y-0.5 pb-1.5">
                    {currentUser && (currentUser.username.toLowerCase() === "admin" || currentUser.role === "admin") && onOpenLogin && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          onOpenLogin();
                        }}
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-xl text-left text-[13px] font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5 cursor-pointer"
                      >
                        <UserCheck size={16} className="text-blue-600 shrink-0" />
                        <span>Ganti Profil Petugas</span>
                      </button>
                    )}

                    {currentUser?.username?.toLowerCase() === "admin" && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          toggleAdminMode();
                        }}
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-xl text-left text-[13px] font-semibold text-indigo-800 hover:bg-indigo-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <ShieldCheck size={16} className="text-indigo-600 shrink-0" />
                        <span>{isAdminMode ? "Tutup Mode Admin" : "Tampilan Admin / Pengaturan"}</span>
                      </button>
                    )}

                    {isAdminMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          handleOpenAccountSettings();
                        }}
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-xl text-left text-[13px] font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Settings2 size={16} className="text-slate-600 shrink-0" />
                        <span>Pengaturan Sistem</span>
                      </button>
                    )}

                    {onOpenOfflineSync && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          onOpenOfflineSync();
                        }}
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-xl text-left text-[13px] font-semibold text-slate-800 hover:bg-slate-100 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {isOnline ? (
                            <Wifi size={16} className="text-emerald-600 shrink-0" />
                          ) : (
                            <WifiOff size={16} className="text-amber-600 shrink-0" />
                          )}
                          <span className="truncate">
                            {isOnline ? "Status Online / Antrean" : "Mode Offline (Antrean)"}
                          </span>
                        </span>
                        {pendingOfflineCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-black shrink-0">
                            {pendingOfflineCount}
                          </span>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        if (typeof window !== "undefined" && window.triggerPWAInstallPrompt) {
                          window.triggerPWAInstallPrompt();
                        }
                      }}
                      className="w-full px-3 py-2.5 min-h-[42px] rounded-xl text-left text-[13px] font-semibold text-sky-800 hover:bg-sky-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Download size={16} className="text-sky-600 shrink-0" />
                      <span>Install Aplikasi</span>
                    </button>
                  </div>

                  <div className="px-1.5 pt-1.5">
                    {currentUser && onLogout ? (
                      <button
                        id="btn-header-logout-mobile"
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full px-3 py-2.5 min-h-[42px] rounded-xl text-left text-[13px] font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <LogOut size={16} className="text-rose-600 shrink-0" />
                        <span>Keluar (Log Out)</span>
                      </button>
                    ) : (
                      onOpenLogin && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMobileMenuOpen(false);
                            onOpenLogin();
                          }}
                          className="w-full px-3 py-2.5 min-h-[42px] rounded-xl text-left text-[13px] font-bold text-blue-700 hover:bg-blue-50 flex items-center gap-2.5 cursor-pointer"
                        >
                          <LogIn size={16} className="text-blue-600 shrink-0" />
                          <span>Masuk Petugas</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Status User Logged In & Tombol Log Out (Desktop/Tablet >= 640px tidak berubah) */}
          {currentUser ? (
            <div className="hidden sm:flex items-center gap-2 md:gap-1.5 md:bg-slate-50 md:border md:border-slate-200 md:hover:border-slate-300 md:rounded-xl md:p-1 lg:pr-2 transition md:shadow-2xs shrink-0">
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
                  <div className="text-[11px] font-bold text-slate-900 truncate max-w-[200px]">
                    {currentUser.username.toLowerCase() === "admin"
                      ? currentUser.nama.split(",")[0]
                      : `${currentUser.nama.split(/[,\s]+/)[0]} • ${
                          currentUser.isKoordinator || currentUser.kelurahan === "Semua"
                            ? "Koordinator"
                            : `PJ Kel. ${currentUser.kelurahan}`
                        }`}
                  </div>
                  <div className="text-[10px] text-blue-700 font-semibold truncate max-w-[200px]">
                    {currentUser.username.toLowerCase() === "admin" || currentUser.isKoordinator || currentUser.kelurahan === "Semua"
                      ? "Admin • Semua Wilayah"
                      : `PJ Wilayah Kel. ${currentUser.kelurahan}`}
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
                className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white px-3.5 py-1.5 text-xs font-bold transition shadow-xs cursor-pointer ring-2 ring-blue-500/20 whitespace-nowrap shrink-0"
                title="Masuk ke Akun Petugas Puskesmas / Admin"
              >
                <LogIn size={15} />
                <span>Masuk Petugas</span>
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

          {/* Controls Khusus Admin Mode / Koordinator (Setting Login, Sheets, GitHub ada di panel MODE ADMIN agar tidak duplikat) */}
          {isAdminMode && (
            <>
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

        {/* Baris 2 Tablet Kecil (640px-767px): di HP <640px dipindah ke menu titik tiga */}
        {!isAdminMode && currentUser?.username?.toLowerCase() === "admin" && (
          <div className="hidden sm:block md:hidden mt-2.5 w-full">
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
