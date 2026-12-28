import React, { useState } from "react";
import {
  FileText,
  Users,
  PlusCircle,
  ShieldCheck,
  KeyRound,
  Settings,
  Clock,
  Sparkles,
  LogOut,
  Home,
  LogIn
} from "lucide-react";
import { UserAccessProfile } from "../types";

export type ActiveAppTab = "home" | "monitoring" | "form" | "settings";

interface NavigationTabsProps {
  activeTab: ActiveAppTab;
  setActiveTab: (tab: ActiveAppTab) => void;
  activePatientCount: number;
  userProfile: UserAccessProfile | null;
  editingCaseId: string | null;
  onNewInputClick: () => void;
  isAdminMode?: boolean;
  dueCount?: number;
  newPatientCount?: number;
  onLogout?: () => void;
  onOpenLogin?: () => void;
}

export const NavigationTabs: React.FC<NavigationTabsProps> = ({
  activeTab,
  setActiveTab,
  activePatientCount,
  userProfile,
  editingCaseId,
  onNewInputClick,
  isAdminMode = false,
  dueCount = 0,
  newPatientCount = 0,
  onLogout,
  onOpenLogin
}) => {
  const [showLogoutModal, setShowLogoutModal] = useState<boolean>(false);
  const isAdmin = (userProfile?.username || "").toLowerCase() === "admin";

  const hasFormTab = isAdmin || Boolean(editingCaseId);

  return (
    <div className="bg-white border-b border-slate-200 shadow-2xs print:hidden w-full max-w-full">
      <div className="mx-auto w-full max-w-[1200px] px-3 sm:px-4 md:px-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 md:gap-3 w-full py-1 sm:py-2">
          {/* Main Navigation Tabs: Grid 3 kolom sama rata di HP, flex sebaris di desktop */}
          <div className={`ghpr-nav-tabs-grid ${hasFormTab ? "" : "ghpr-nav-cols-2"} md:flex md:items-center md:gap-2 md:w-auto md:shrink-0`}>
            {/* Tab 1: Beranda Infografis Publik */}
            <button
              id="nav-tab-home"
              type="button"
              onClick={() => setActiveTab("home")}
              className={`ghpr-nav-tab-item relative flex md:flex-row items-center justify-center md:gap-2 md:px-4 md:py-2.5 md:min-h-0 md:w-auto md:h-auto rounded-[10px] sm:rounded-[12px] md:rounded-xl text-[12px] md:text-sm transition-all cursor-pointer md:whitespace-nowrap md:shrink-0 ${
                activeTab === "home"
                  ? "bg-blue-600 text-white font-semibold md:font-bold shadow-sm ring-2 ring-blue-500/20"
                  : "bg-slate-100 text-slate-800 md:text-slate-700 font-medium md:font-bold hover:bg-slate-200"
              }`}
            >
              <Home size={16} className="shrink-0" />
              <span className="ghpr-nav-tab-label">Beranda</span>
            </button>

            {/* Tab 2: Formulir PE GHPR: HANYA TAMPIL UNTUK USERNAME ADMIN ATAU EDIT KASUS */}
            {hasFormTab && (
              <button
                id="nav-tab-form"
                type="button"
                onClick={() => setActiveTab("form")}
                className={`ghpr-nav-tab-item relative flex md:flex-row items-center justify-center md:gap-2 md:px-4 md:py-2.5 md:min-h-0 md:w-auto md:h-auto rounded-[10px] sm:rounded-[12px] md:rounded-xl text-[12px] md:text-sm transition-all cursor-pointer md:whitespace-nowrap md:shrink-0 ${
                  activeTab === "form"
                    ? "bg-blue-600 text-white font-semibold md:font-bold shadow-sm ring-2 ring-blue-500/20"
                    : "bg-slate-100 text-slate-800 md:text-slate-700 font-medium md:font-bold hover:bg-slate-200"
                }`}
              >
                <FileText size={16} className="shrink-0" />
                <span className="ghpr-nav-tab-label md:hidden">
                  {editingCaseId ? "Edit Form" : "Formulir PE"}
                </span>
                <span className="hidden md:inline">
                  {editingCaseId ? "Edit Form Kasus" : "Formulir PE GHPR"}
                </span>
                {editingCaseId && (
                  <span className="absolute -top-1 -right-1 sm:top-1 sm:right-1 md:static bg-amber-400 text-slate-900 text-[9px] md:text-[10px] font-extrabold px-1 md:px-1.5 py-0.5 rounded md:ml-1 animate-pulse leading-none">
                    Edit
                  </span>
                )}
              </button>
            )}

            {/* Tab 3: Daftar Pasien Dipantau (Memerlukan Login Petugas) */}
            <button
              id="nav-tab-monitoring"
              type="button"
              onClick={() => {
                if (!userProfile && onOpenLogin) {
                  onOpenLogin();
                } else {
                  setActiveTab("monitoring");
                }
              }}
              className={`ghpr-nav-tab-item relative flex md:flex-row items-center justify-center md:gap-2 md:px-4 md:py-2.5 md:min-h-0 md:w-auto md:h-auto rounded-[10px] sm:rounded-[12px] md:rounded-xl text-[12px] md:text-sm transition-all cursor-pointer md:whitespace-nowrap md:shrink-0 ${
                activeTab === "monitoring"
                  ? "bg-blue-600 text-white font-semibold md:font-bold shadow-sm ring-2 ring-blue-500/20"
                  : "bg-slate-100 text-slate-800 md:text-slate-700 font-medium md:font-bold hover:bg-slate-200"
              }`}
            >
              <Users size={16} className="shrink-0" />
              <span className="ghpr-nav-tab-label md:hidden">Daftar Pasien</span>
              <span className="hidden md:inline">Daftar Pasien Dipantau</span>
              {userProfile && dueCount > 0 && (
                <span
                  className={`absolute -top-1 -right-1 sm:top-1.5 sm:right-1.5 md:static text-[9px] md:text-[10px] font-black min-w-[16px] h-[16px] md:min-w-0 md:h-auto px-1 md:px-2 md:py-0.5 rounded-full transition leading-none pointer-events-none inline-flex items-center justify-center gap-0.5 ring-2 ring-white md:ring-0 ${
                    activeTab === "monitoring"
                      ? "bg-amber-400 text-amber-950 shadow-2xs"
                      : "bg-amber-500 text-white"
                  }`}
                  title={`${dueCount} pasien terlambat / jatuh tempo hari ini`}
                >
                  <Clock size={9} className="hidden md:inline shrink-0" />
                  <span>{dueCount}</span>
                </span>
              )}
            </button>
          </div>

          {/* Quick Info / Quick Action Button / Log Out (Desktop inline kanan, Mobile rapi di bawah grid tanpa overflow) */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            {userProfile ? (
              <>
                {activeTab === "monitoring" && isAdmin ? (
                  <button
                    id="btn-quick-new-case"
                    type="button"
                    onClick={onNewInputClick}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white px-3.5 py-2 text-xs font-bold transition shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                    title="Buka form input kasus baru (Khusus Admin)"
                  >
                    <PlusCircle size={15} />
                    <span>+ Input Pasien Baru</span>
                  </button>
                ) : (
                  <div className="hidden sm:flex items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-600">
                    <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                    <span className="truncate max-w-[220px]">
                      {userProfile.isKoordinator
                        ? `Semua Kelurahan (${userProfile.nama.split(",")[0]})`
                        : `Kel. ${userProfile.kelurahan} (${userProfile.nama.split(",")[0]})`}
                    </span>
                  </div>
                )}

                {/* Tombol Logout Cepat di Nav Tabs */}
                {onLogout && (
                  <button
                    id="btn-nav-logout"
                    type="button"
                    onClick={() => setShowLogoutModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-2 text-xs font-bold text-rose-700 hover:text-rose-800 transition shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
                    title="Keluar (Log Out) dari akun petugas"
                  >
                    <LogOut size={14} className="text-rose-600" />
                    <span className="hidden md:inline">Log Out</span>
                  </button>
                )}
              </>
            ) : (
              /* Jika Belum Login: Tampilkan Tombol Masuk Petugas */
              onOpenLogin && (
                <button
                  id="btn-nav-login"
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-bold transition shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
                  title="Masuk ke Akun Petugas Puskesmas"
                >
                  <LogIn size={15} />
                  <span>Masuk Petugas</span>
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Modal Konfirmasi Log Out dari Tab Navigasi */}
      {showLogoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 text-center animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-200">
              <LogOut size={24} />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Konfirmasi Keluar (Log Out)
            </h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              Apakah Anda yakin ingin keluar dari akun <span className="font-bold text-slate-800">{userProfile.nama}</span>? Anda dapat login kembali kapan saja.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Batal
              </button>
              <button
                id="btn-confirm-nav-logout"
                type="button"
                onClick={() => {
                  setShowLogoutModal(false);
                  if (onLogout) onLogout();
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
