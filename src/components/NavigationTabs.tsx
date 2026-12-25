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

  return (
    <div className="bg-white border-b border-slate-200 shadow-2xs print:hidden w-full max-w-full">
      <div className="mx-auto w-full max-w-[1200px] px-4 md:px-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 md:gap-3 w-full py-2">
          {/* Main Navigation Tabs: Grid 3 kolom sama rata di HP, flex sebaris di desktop */}
          <div className="ghpr-nav-tabs-grid md:flex md:items-center md:gap-2 md:w-auto md:shrink-0">
            {/* Tab 1: Beranda Infografis Publik */}
            <button
              id="nav-tab-home"
              type="button"
              onClick={() => setActiveTab("home")}
              className={`ghpr-nav-tab-item relative flex md:flex-row items-center justify-start md:justify-center md:gap-2 md:px-4 md:py-2.5 md:min-h-0 md:w-auto md:h-auto rounded-[12px] md:rounded-xl text-[12px] md:text-sm transition-all cursor-pointer md:whitespace-nowrap md:shrink-0 ${
                activeTab === "home"
                  ? "bg-blue-600 text-white font-semibold md:font-bold shadow-sm ring-2 ring-blue-500/20"
                  : "bg-slate-100 text-slate-800 md:text-slate-700 font-medium md:font-bold hover:bg-slate-200"
              }`}
            >
              <Home size={16} className="shrink-0" />
              <span className="ghpr-nav-tab-label">Beranda</span>
            </button>

            {/* Tab 2: Formulir PE GHPR: HANYA TAMPIL UNTUK USERNAME ADMIN ATAU EDIT KASUS */}
            {(isAdmin || editingCaseId) && (
              <button
                id="nav-tab-form"
                type="button"
                onClick={() => setActiveTab("form")}
                className={`ghpr-nav-tab-item relative flex md:flex-row items-center justify-start md:justify-center md:gap-2 md:px-4 md:py-2.5 md:min-h-0 md:w-auto md:h-auto rounded-[12px] md:rounded-xl text-[12px] md:text-sm transition-all cursor-pointer md:whitespace-nowrap md:shrink-0 ${
                  activeTab === "form"
                    ? "bg-blue-600 text-white font-semibold md:font-bold shadow-sm ring-2 ring-blue-500/20"
                    : "bg-slate-100 text-slate-800 md:text-slate-700 font-medium md:font-bold hover:bg-slate-200"
                }`}
              >
                <FileText size={16} className="shrink-0" />
                <span className="ghpr-nav-tab-label">
                  {editingCaseId ? "Edit Form Kasus" : "Formulir PE GHPR"}
                </span>
                {editingCaseId && (
                  <span className="absolute top-1 right-1 md:static bg-amber-400 text-slate-900 text-[9px] md:text-[10px] font-extrabold px-1 md:px-1.5 py-0.5 rounded md:ml-1 animate-pulse">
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
              className={`ghpr-nav-tab-item relative flex md:flex-row items-center justify-start md:justify-center md:gap-2 md:px-4 md:py-2.5 md:min-h-0 md:w-auto md:h-auto rounded-[12px] md:rounded-xl text-[12px] md:text-sm transition-all cursor-pointer md:whitespace-nowrap md:shrink-0 ${
                activeTab === "monitoring"
                  ? "bg-blue-600 text-white font-semibold md:font-bold shadow-sm ring-2 ring-blue-500/20"
                  : "bg-slate-100 text-slate-800 md:text-slate-700 font-medium md:font-bold hover:bg-slate-200"
              }`}
            >
              <Users size={16} className="shrink-0" />
              <span className="ghpr-nav-tab-label md:hidden">Daftar Pasien</span>
              <span className="hidden md:inline">Daftar Pasien Dipantau</span>
              <span
                className={`absolute top-1.5 right-1.5 md:static text-[9px] md:text-[10px] font-black px-1.5 md:px-2 py-0.2 md:py-0.5 rounded-full transition leading-tight pointer-events-none ${
                  activeTab === "monitoring"
                    ? "bg-white text-blue-700 shadow-2xs"
                    : "bg-blue-600 text-white"
                }`}
                title="Jumlah kasus aktif dalam pemantauan di wilayah Anda"
              >
                {activePatientCount}
              </span>

              {/* Alert Badge if there are due VAR or new patients */}
              {dueCount > 0 && (
                <span
                  className="hidden md:flex bg-amber-400 text-amber-950 font-black text-[9px] px-1.5 py-0.2 rounded-full items-center gap-0.5 shadow-2xs animate-bounce"
                  title={`${dueCount} pasien memiliki jadwal jatuh tempo / terlambat`}
                >
                  <Clock size={10} />
                  <span>{dueCount} Jatuh Tempo</span>
                </span>
              )}

              {dueCount === 0 && newPatientCount > 0 && (
                <span
                  className="hidden md:flex bg-emerald-400 text-emerald-950 font-black text-[9px] px-1.5 py-0.2 rounded-full items-center gap-0.5 shadow-2xs"
                  title={`${newPatientCount} pasien baru ditambahkan`}
                >
                  <Sparkles size={10} />
                  <span>{newPatientCount} Baru</span>
                </span>
              )}
            </button>

            {/* TAB SETTING LOGIN & AKUN - Hanya tampil di desktop (> 768px) karena di HP sudah ada 1 tombol di bar hitam Mode Admin */}
            {isAdminMode && (
              <button
                id="nav-tab-settings"
                type="button"
                onClick={() => setActiveTab("settings")}
                className={`hidden md:flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === "settings"
                    ? "bg-indigo-700 text-white shadow-sm ring-2 ring-indigo-500/20"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
                title="Buka panel pengaturan username, kata sandi login, dan integrasi sistem (Hanya Admin)"
              >
                <KeyRound size={16} className={`shrink-0 ${activeTab === "settings" ? "text-amber-300" : "text-slate-600"}`} />
                <span>Setting Login & Akun</span>
                <span className="bg-amber-400 text-slate-900 text-[9px] font-extrabold px-1.5 py-0.2 rounded ml-0.5">
                  Admin
                </span>
              </button>
            )}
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
