import React, { useState, useMemo, useEffect } from "react";
import {
  Users,
  Search,
  Filter,
  PlusCircle,
  Edit3,
  Trash2,
  Eye,
  CheckCircle2,
  AlertCircle,
  Clock,
  MapPin,
  Syringe,
  Dog,
  Activity,
  Shield,
  ShieldCheck,
  RotateCcw,
  Printer,
  Calendar,
  UserCheck,
  ArrowUpDown,
  RefreshCw,
  Sparkles,
  AlertTriangle,
  Settings,
  MoreVertical,
  ChevronDown,
  ChevronUp,
  Lock,
  Unlock,
  MessageCircle,
  Loader2,
  LogOut
} from "lucide-react";
import {
  PatientMonitoringItem,
  UserAccessProfile
} from "../types";
import {
  KELURAHAN_LIST,
  getFilteredPatientsByAccess,
  deletePatientById,
  canUserDeleteCases,
  pullAllCloudData,
  calculateObservationDay,
  isValidStatsRecord,
  upsertPatient
} from "../lib/patientMonitoring";
import {
  addDaysToYmd,
  applyCorrectionMetadata,
  buildUnlockRequestWhatsAppUrl,
  CorrectionAccessResult,
  evaluatePatientCorrectionAccess,
  formatShortIndoDate,
  formatWibDateTime,
  getTodayWibYmd,
  isAdminOrKoordinator
} from "../lib/correctionWindow";
import { sendToAppsScript, DEFAULT_WEB_APP_URL } from "../lib/googleSheets";
import { addToOfflineQueue, isAppOnline } from "../lib/offlineSyncService";
import { checkPatientNotificationBadge } from "../lib/notificationService";
import { PatientUpdateModal } from "./PatientUpdateModal";
import { PatientDetailModal } from "./PatientDetailModal";
import { DeletePatientConfirmModal } from "./DeletePatientConfirmModal";
import { FillingGuideExampleSection } from "./FillingGuideExampleSection";

interface PatientMonitoringDashboardProps {
  patientsList: PatientMonitoringItem[];
  currentUser: UserAccessProfile;
  onRefreshPatients: () => void;
  onNewInputCase: () => void;
  onEditFullFormCase: (patient: PatientMonitoringItem) => void;
  onPrintPatientCase?: (patient: PatientMonitoringItem) => void;
  onOpenLoginModal?: () => void;
  onLogout?: () => void;
  onOpenSettings?: () => void;
  onOpenGitHubSync?: () => void;
  onOpenOfflineSync?: () => void;
  webAppUrl?: string;
  initialTargetPatientId?: string | null;
  initialTargetAction?: "update_var" | "open_detail" | "update_log";
  onClearTargetPatient?: () => void;
}

export const PatientMonitoringDashboard: React.FC<PatientMonitoringDashboardProps> = ({
  patientsList,
  currentUser,
  onRefreshPatients,
  onNewInputCase,
  onEditFullFormCase,
  onPrintPatientCase,
  onOpenLoginModal,
  onLogout,
  onOpenSettings,
  onOpenGitHubSync,
  onOpenOfflineSync,
  webAppUrl,
  initialTargetPatientId,
  initialTargetAction,
  onClearTargetPatient
}) => {
  const [selectedKelurahanFilter, setSelectedKelurahanFilter] = useState<string>(
    currentUser.isKoordinator ? "Semua" : currentUser.kelurahan
  );
  const [statusFilter, setStatusFilter] = useState<string>("Semua");
  const [quickFilter, setQuickFilter] = useState<"all" | "due" | "new">("all");
  const [sortBy, setSortBy] = useState<"priority" | "newest" | "oldest" | "name_asc">("priority");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isProfilePanelOpen, setIsProfilePanelOpen] = useState<boolean>(false);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);

  // Modal states
  const [selectedPatientForUpdate, setSelectedPatientForUpdate] = useState<PatientMonitoringItem | null>(null);
  const [selectedPatientForDetail, setSelectedPatientForDetail] = useState<PatientMonitoringItem | null>(null);
  const [selectedPatientForDelete, setSelectedPatientForDelete] = useState<PatientMonitoringItem | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string>("");
  const [isSyncingSheets, setIsSyncingSheets] = useState<boolean>(false);
  const [lockedModalInfo, setLockedModalInfo] = useState<{
    patient: PatientMonitoringItem;
    access: CorrectionAccessResult;
  } | null>(null);
  const [confirmCorrectionInfo, setConfirmCorrectionInfo] = useState<{
    patient: PatientMonitoringItem;
    access: CorrectionAccessResult;
    target: "update" | "form";
  } | null>(null);
  const [unlockingPatientId, setUnlockingPatientId] = useState<string | null>(null);

  const isAdminKoordinator = isAdminOrKoordinator(currentUser);

  // Permintaan buka Update atau Form PE (patuhi masa koreksi 7 hari & konfirmasi)
  const requestEditPatient = (patient: PatientMonitoringItem, target: "update" | "form") => {
    const access = evaluatePatientCorrectionAccess(patient, currentUser);
    if (!access.canEdit) {
      setLockedModalInfo({ patient, access });
      return;
    }
    if (access.requiresCorrectionConfirm) {
      setConfirmCorrectionInfo({ patient, access, target });
      return;
    }
    if (target === "update") {
      setSelectedPatientForUpdate(patient);
    } else {
      onEditFullFormCase(patient);
    }
  };

  // Admin: Buka Kunci 7 Hari (simpan di kolom Catatan Perkembangan Harian yang sudah ada)
  const handleAdminUnlock7Days = async (patient: PatientMonitoringItem) => {
    if (!isAdminKoordinator || unlockingPatientId) return;
    setUnlockingPatientId(patient.id_kasus);
    try {
      const todayYmd = getTodayWibYmd();
      const newUntilYmd = addDaysToYmd(todayYmd, 7);
      const clickedAt = formatWibDateTime();
      const existingCatatan =
        patient.catatanPerkembanganHarian ||
        patient.fullData?.catatanPerkembanganHarian ||
        "";
      const updatedCatatan = applyCorrectionMetadata(existingCatatan, {
        unlock: {
          untilYmd: newUntilYmd,
          by: currentUser.nama,
          at: clickedAt
        }
      });

      const updatedPatient: PatientMonitoringItem = {
        ...patient,
        catatanPerkembanganHarian: updatedCatatan,
        lastUpdated: new Date().toLocaleString("id-ID"),
        fullData: {
          ...(patient.fullData || {}),
          catatanPerkembanganHarian: updatedCatatan
        } as any
      };

      upsertPatient(updatedPatient);

      const rawData: Record<string, any> = patient.fullData || {};
      const payload: Record<string, any> = {
        ...rawData,
        id_kasus: patient.id_kasus,
        action: "update",
        is_update: true,
        namaKorban: patient.namaKorban,
        waktuKejadian: patient.waktuKejadian || rawData.waktuKejadian || "",
        tanggalKejadian: patient.tanggalKejadian || patient.waktuKejadian || rawData.waktuKejadian || "",
        kelurahanDomisili: patient.kelurahanDomisili || patient.kelurahan || "",
        statusPemantauan: patient.statusPemantauan,
        "Status Pemantauan": patient.statusPemantauan,
        hariObservasiKe: 14,
        "Hari Observasi": 14,
        catatanPerkembanganHarian: updatedCatatan,
        "Catatan Perkembangan Harian": updatedCatatan,
        lastUpdated: updatedPatient.lastUpdated,
        "Terakhir Diperbarui": updatedPatient.lastUpdated
      };

      const targetUrl = (webAppUrl || DEFAULT_WEB_APP_URL).trim();
      if (isAppOnline() && targetUrl) {
        try {
          await sendToAppsScript(targetUrl, payload as any, "update");
        } catch {
          addToOfflineQueue({
            type: "status_update",
            caseId: patient.id_kasus,
            patientName: patient.namaKorban || patient.id_kasus,
            kelurahan: patient.kelurahanDomisili || patient.kelurahan || "",
            payload
          });
        }
      } else {
        addToOfflineQueue({
          type: "status_update",
          caseId: patient.id_kasus,
          patientName: patient.namaKorban || patient.id_kasus,
          kelurahan: patient.kelurahanDomisili || patient.kelurahan || "",
          payload
        });
      }

      onRefreshPatients();
      setToastMessage(
        `Kunci pasien ${patient.namaKorban || patient.id_kasus} dibuka 7 hari s.d. ${formatShortIndoDate(newUntilYmd)} pukul 23.59 WIB oleh ${currentUser.nama}.`
      );
      setTimeout(() => setToastMessage(""), 6000);
    } finally {
      setUnlockingPatientId(null);
    }
  };

  // Helper format umur ("70 Tahun Th" -> "70 th", kosong -> peringatan)
  const formatPatientAge = (raw?: string | number | null): { text: string; isMissing: boolean } => {
    if (raw === null || raw === undefined) return { text: "Umur belum diisi", isMissing: true };
    const s = String(raw).trim();
    if (!s || s === "-" || s.toLowerCase() === "null" || s.toLowerCase() === "undefined") {
      return { text: "Umur belum diisi", isMissing: true };
    }
    const lower = s.toLowerCase();
    if (lower.includes("bln") || lower.includes("bulan")) {
      const m = lower.match(/\d+/);
      return m ? { text: `${m[0]} bln`, isMissing: false } : { text: s, isMissing: false };
    }
    const numMatch = s.match(/\d+/);
    if (numMatch) {
      return { text: `${numMatch[0]} th`, isMissing: false };
    }
    const cleaned = s.replace(/\b(tahun|thn|th)\b/gi, "").trim();
    if (!cleaned || cleaned === "-") return { text: "Umur belum diisi", isMissing: true };
    return { text: `${cleaned} th`, isMissing: false };
  };

  // Helper format kelurahan (di luar 7 wilayah -> "Luar Wilayah (...)")
  const formatPatientKelurahan = (kel?: string): string => {
    const clean = (kel || "").trim();
    if (!clean || clean === "-") return "Kelurahan belum diisi";
    const matched = KELURAHAN_LIST.find((k) => k.toLowerCase() === clean.toLowerCase());
    if (matched) return `Kel. ${matched}`;
    if (clean.toLowerCase().startsWith("luar wilayah")) return clean;
    return `Luar Wilayah (${clean})`;
  };

  // Helper format status (kosong -> badge abu "Belum ada status")
  const getStatusBadgeInfo = (status?: string): { label: string; className: string } => {
    const clean = (status || "").trim();
    if (!clean || clean === "-") {
      return {
        label: "Belum ada status",
        className: "bg-slate-100 text-slate-600 border-slate-200"
      };
    }
    if (clean === "Selesai Observasi (14 Hari)") {
      return {
        label: clean,
        className: "bg-emerald-50 text-emerald-800 border-emerald-200"
      };
    }
    if (clean === "Perlu Follow-up VAR") {
      return {
        label: clean,
        className: "bg-amber-50 text-amber-800 border-amber-200"
      };
    }
    if (clean === "Dirujuk / Perawatan Lanjut") {
      return {
        label: clean,
        className: "bg-rose-50 text-rose-800 border-rose-200"
      };
    }
    return {
      label: clean,
      className: "bg-blue-50 text-blue-800 border-blue-200"
    };
  };

  // Predikat tunggal untuk Perlu Follow-up VAR === Filter Jatuh Tempo VAR / Hewan
  const isDueVarOrAnimal = (p: PatientMonitoringItem): boolean => {
    const badge = checkPatientNotificationBadge(p);
    if (badge.isDue) return true;
    const animalStatus = (p.statusHewanObservasi || "").trim();
    return (
      p.statusPemantauan !== "Selesai Observasi (14 Hari)" &&
      (animalStatus.includes("Mati") || animalStatus.includes("Positif"))
    );
  };

  const getPatientTimestamp = (p: PatientMonitoringItem): number => {
    const raw = (p.timestamp_submit || p.tanggalKejadian || p.waktuKejadian || "").trim();
    if (!raw) return 0;
    const d = new Date(raw);
    if (!isNaN(d.getTime())) return d.getTime();
    const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])).getTime();
    }
    return 0;
  };

  useEffect(() => {
    if (!openCardMenuId) return;
    const closeMenu = () => setOpenCardMenuId(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenCardMenuId(null);
    };
    window.addEventListener("click", closeMenu);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openCardMenuId]);

  // Handler sync dari Google Sheets
  const handleSyncFromGoogleSheets = async () => {
    setIsSyncingSheets(true);
    try {
      const res = await pullAllCloudData(webAppUrl || "");
      onRefreshPatients();
      setToastMessage(res.message);
      setTimeout(() => setToastMessage(""), 6000);
    } catch (err: any) {
      onRefreshPatients();
      setToastMessage("Gagal menyinkronkan data Google Sheets: " + (err?.message || ""));
      setTimeout(() => setToastMessage(""), 6000);
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const onRefreshPatientsRef = React.useRef(onRefreshPatients);
  onRefreshPatientsRef.current = onRefreshPatients;

  // Handler auto-open saat ada notifikasi yang diklik
  useEffect(() => {
    if (initialTargetPatientId && patientsList.length > 0) {
      const found = patientsList.find((p) => p.id_kasus === initialTargetPatientId);
      if (found) {
        if (initialTargetAction === "open_detail") {
          setSelectedPatientForDetail(found);
        } else {
          setSelectedPatientForUpdate(found);
        }
        if (onClearTargetPatient) {
          onClearTargetPatient();
        }
      }
    }
  }, [initialTargetPatientId, initialTargetAction, patientsList]);

  // Handler auto-sync saat dashboard dimuat & saat kembali aktif ke tab (window focus)
  useEffect(() => {
    let isMounted = true;
    const runAutoSync = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const res = await pullAllCloudData(webAppUrl || "");
          if (isMounted) {
            onRefreshPatientsRef.current();
            if (res.success && res.patientsCount > 0) {
              setToastMessage(`Sinkronisasi Google Sheets: ${res.patientsCount} data pasien selaras dengan spreadsheet.`);
              setTimeout(() => {
                if (isMounted) setToastMessage("");
              }, 4000);
            }
          }
        } catch (e) {
          // Silent fallback on background sync
        }
      }
    };
    runAutoSync();

    const handleDataEvent = () => {
      if (isMounted) onRefreshPatientsRef.current();
    };

    let lastFocusSync = 0;
    const handleWindowFocus = () => {
      const now = Date.now();
      // Mencegah spam sync saat kembali dari dialog cetak/tutup jendela
      if (now - lastFocusSync < 15000) return;
      lastFocusSync = now;
      if (typeof navigator !== "undefined" && navigator.onLine) {
        pullAllCloudData(webAppUrl || "")
          .then(() => {
            if (isMounted) onRefreshPatientsRef.current();
          })
          .catch(() => {});
      }
    };

    window.addEventListener("ghpr_patient_data_updated", handleDataEvent);
    window.addEventListener("focus", handleWindowFocus);

    return () => {
      isMounted = false;
      window.removeEventListener("ghpr_patient_data_updated", handleDataEvent);
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, [webAppUrl]);

  // Hak akses admin untuk input pasien baru & menu admin (hanya username admin)
  const isAdminUser = (currentUser?.username || "").toLowerCase() === "admin";

  // Hak akses hapus: Admin & Koordinator (untuk membersihkan data kosong / TEST)
  const canDelete = useMemo(() => {
    return canUserDeleteCases(currentUser);
  }, [currentUser]);

  // Basis data terfilter (Kelurahan + Status + Search) yang digunakan bersama oleh kartu statistik & daftar
  const baseFilteredPatients = useMemo(() => {
    return getFilteredPatientsByAccess(
      currentUser,
      selectedKelurahanFilter,
      statusFilter,
      searchQuery,
      patientsList
    );
  }, [patientsList, currentUser, selectedKelurahanFilter, statusFilter, searchQuery]);

  // Record valid untuk statistik (tanpa nama kosong / kode diawali TEST)
  const statsBaseList = useMemo(() => {
    return baseFilteredPatients.filter((p) => isValidStatsRecord(p));
  }, [baseFilteredPatients]);

  // Statistics calculation (100% konsisten dengan filter aktif di bawahnya)
  const stats = useMemo(() => {
    const total = statsBaseList.length;
    const aktif = statsBaseList.filter((p) => p.statusPemantauan === "Dalam Pemantauan (Aktif)").length;
    const dueCount = statsBaseList.filter((p) => isDueVarOrAnimal(p)).length;
    const perluVar = dueCount; // Identik dengan jumlah filter Jatuh Tempo VAR / Hewan
    const selesai = statsBaseList.filter((p) => p.statusPemantauan === "Selesai Observasi (14 Hari)").length;
    const newCount = statsBaseList.filter((p) => checkPatientNotificationBadge(p).isNew).length;

    return { total, aktif, perluVar, selesai, dueCount, newCount };
  }, [statsBaseList]);

  // Daftar pasien yang ditampilkan (dengan quickFilter + sorting Prioritas / Terbaru / Terlama / Nama A-Z)
  const displayedPatients = useMemo(() => {
    let list = [...baseFilteredPatients];

    if (quickFilter === "due") {
      list = list.filter((p) => isValidStatsRecord(p) && isDueVarOrAnimal(p));
    } else if (quickFilter === "new") {
      list = list.filter((p) => isValidStatsRecord(p) && checkPatientNotificationBadge(p).isNew);
    }

    const getPriorityRank = (p: PatientMonitoringItem): number => {
      if (!isValidStatsRecord(p)) return 4; // Data kosong / TEST di paling bawah (khusus cleanup)
      const badge = checkPatientNotificationBadge(p);
      if (badge.isDue || isDueVarOrAnimal(p)) return 0; // (a) Terlambat / Jatuh Tempo hari ini
      if (p.statusPemantauan === "Selesai Observasi (14 Hari)") return 3; // (d) Selesai paling bawah
      if (p.statusPemantauan === "Dalam Pemantauan (Aktif)" && !badge.isNew) return 1; // (b) Aktif urut hari terkecil
      if (badge.isNew) return 2; // (c) Pasien Baru
      return 1;
    };

    list.sort((a, b) => {
      if (sortBy === "newest") {
        return getPatientTimestamp(b) - getPatientTimestamp(a);
      }
      if (sortBy === "oldest") {
        return getPatientTimestamp(a) - getPatientTimestamp(b);
      }
      if (sortBy === "name_asc") {
        return (a.namaKorban || "").localeCompare(b.namaKorban || "", "id", { sensitivity: "base" });
      }

      // Default: Prioritas
      const rankA = getPriorityRank(a);
      const rankB = getPriorityRank(b);
      if (rankA !== rankB) return rankA - rankB;

      if (rankA === 0) {
        const badgeA = checkPatientNotificationBadge(a);
        const badgeB = checkPatientNotificationBadge(b);
        const lateA = (badgeA.dueLabel || "").includes("Terlambat") ? 0 : 1;
        const lateB = (badgeB.dueLabel || "").includes("Terlambat") ? 0 : 1;
        if (lateA !== lateB) return lateA - lateB;
      }

      if (rankA === 1) {
        return calculateObservationDay(a) - calculateObservationDay(b);
      }

      return getPatientTimestamp(b) - getPatientTimestamp(a);
    });

    return list;
  }, [baseFilteredPatients, quickFilter, sortBy]);

  const handleDeleteConfirmed = async (id_kasus: string) => {
    try {
      await deletePatientById(id_kasus, webAppUrl);
      onRefreshPatients();
      setToastMessage(`Data kasus ${id_kasus} berhasil dihapus dari sistem pemantauan dan disinkronkan ke Google Spreadsheet.`);
      setTimeout(() => setToastMessage(""), 5000);
    } catch (err) {
      console.error("Gagal menghapus pasien dari layar:", err);
      onRefreshPatients();
      setToastMessage(`Data pasien ${id_kasus} telah dihapus dari tampilan layar.`);
      setTimeout(() => setToastMessage(""), 4000);
    }
  };

  const handlePatientUpdated = (updated?: PatientMonitoringItem) => {
    onRefreshPatients();
    if (updated) {
      if (selectedPatientForDetail && selectedPatientForDetail.id_kasus === updated.id_kasus) {
        setSelectedPatientForDetail(updated);
      }
      if (selectedPatientForUpdate && selectedPatientForUpdate.id_kasus === updated.id_kasus) {
        setSelectedPatientForUpdate(updated);
      }
    }
    setToastMessage("Pembaruan status pemantauan pasien berhasil disimpan dan disinkronkan.");
    setTimeout(() => setToastMessage(""), 3500);
  };

  // Selalu gunakan data pasien paling baru (terupdate) saat modal detail dibuka
  const currentDetailPatient = useMemo(() => {
    if (!selectedPatientForDetail) return null;
    return patientsList.find((p) => p.id_kasus === selectedPatientForDetail.id_kasus) || selectedPatientForDetail;
  }, [selectedPatientForDetail, patientsList]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-800 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage("")}
            className="text-emerald-600 hover:text-emerald-800 text-sm font-black"
          >
            ×
          </button>
        </div>
      )}

      {/* 1. Kartu Profil Petugas Ringkas 1 Baris (tanpa NIP & tanpa tombol duplikat) */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <button
          id="btn-toggle-profile-panel"
          type="button"
          onClick={() => setIsProfilePanelOpen((prev) => !prev)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2.5 text-left hover:bg-slate-50/70 transition cursor-pointer"
          aria-expanded={isProfilePanelOpen}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
              <UserCheck size={18} />
            </div>
            <div className="flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
              <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {currentUser.nama}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                  currentUser.isKoordinator
                    ? "bg-purple-100 text-purple-800 border border-purple-200"
                    : "bg-blue-100 text-blue-800 border border-blue-200"
                }`}
              >
                {currentUser.isKoordinator ? "Admin • Semua Wilayah" : `PJ Kel. ${currentUser.kelurahan}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 text-slate-500">
            <span className="hidden sm:inline text-[11px] font-semibold">Profil</span>
            <Settings size={16} className="text-slate-600" />
            {isProfilePanelOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </div>
        </button>

        {isProfilePanelOpen && (
          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-150">
            <div className="text-xs text-slate-600 min-w-0">
              <div className="font-semibold text-slate-800">{currentUser.role}</div>
              <div className="text-[11px] text-slate-500">{currentUser.jabatan}</div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {onOpenOfflineSync && (
                <button
                  id="btn-offline-sync-dashboard"
                  type="button"
                  onClick={onOpenOfflineSync}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-2 text-xs font-bold text-blue-800 transition cursor-pointer whitespace-nowrap"
                  title="Buka panel antrean & sinkronisasi data offline"
                >
                  <RefreshCw size={14} className="text-blue-600" />
                  <span>Sinkron Offline</span>
                </button>
              )}

              {onOpenLoginModal && isAdminUser && (
                <button
                  id="btn-switch-account-dashboard"
                  type="button"
                  onClick={onOpenLoginModal}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition cursor-pointer whitespace-nowrap"
                  title="Ganti akun petugas"
                >
                  <UserCheck size={14} className="text-blue-600" />
                  <span>Ganti Akun</span>
                </button>
              )}

              {onLogout && (
                <button
                  id="btn-logout-dashboard"
                  type="button"
                  onClick={() => setShowLogoutConfirm(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 py-2 text-xs font-bold text-rose-700 hover:text-rose-800 transition cursor-pointer whitespace-nowrap"
                  title="Keluar dari sesi akun petugas saat ini"
                >
                  <LogOut size={14} className="text-rose-600" />
                  <span>Keluar (Log Out)</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. KPI Summary Statistics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Pasien */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Total Pasien Wilayah
            </span>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
              {stats.total}
            </div>
            <span className="text-[10px] text-slate-500 font-medium">
              {currentUser.isKoordinator ? "Seluruh 7 Kelurahan" : `Kel. ${currentUser.kelurahan}`}
            </span>
          </div>
          <div className="h-11 w-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Users size={22} />
          </div>
        </div>

        {/* Aktif Dipantau */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Observasi Aktif (14 Hari)
            </span>
            <div className="text-2xl sm:text-3xl font-black text-blue-600 mt-1">
              {stats.aktif}
            </div>
            <span className="text-[10px] text-slate-500 font-medium">
              Sedang dipantau harian
            </span>
          </div>
          <div className="h-11 w-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Activity size={22} />
          </div>
        </div>

        {/* Perlu Follow-up VAR */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Perlu Follow-up VAR
            </span>
            <div className="text-2xl sm:text-3xl font-black text-amber-600 mt-1">
              {stats.perluVar}
            </div>
            <span className="text-[10px] text-slate-500 font-medium">
              Jadwal VAR mendatang
            </span>
          </div>
          <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Syringe size={22} />
          </div>
        </div>

        {/* Selesai Observasi Aman */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Selesai Observasi (Aman)
            </span>
            <div className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1">
              {stats.selesai}
            </div>
            <span className="text-[10px] text-slate-500 font-medium">
              Tuntas 14 hari bebas rabies
            </span>
          </div>
          <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 size={22} />
          </div>
        </div>
      </div>

      {/* 3. Sticky Filter & Search Toolbar */}
      <div className="sticky top-0 z-20 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-xs p-3 sm:p-4 shadow-sm space-y-2.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="input-search-monitoring-patient"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, ID Kasus, NIK, hewan..."
              className="w-full pl-9 pr-14 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Action Buttons: Tarik Data Sheets, Refresh, Input Pasien Baru */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
            <button
              id="btn-sync-sheets-dashboard"
              type="button"
              onClick={handleSyncFromGoogleSheets}
              disabled={isSyncingSheets}
              className="flex-1 sm:flex-none px-2.5 sm:px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-[11px] sm:text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              title="Tarik seluruh data laporan terbaru dari Google Spreadsheet ke sistem pemantauan"
            >
              <RefreshCw size={13} className={`text-emerald-700 shrink-0 ${isSyncingSheets ? "animate-spin" : ""}`} />
              <span>{isSyncingSheets ? "Sinkron..." : "Tarik Data"}</span>
            </button>

            <button
              id="btn-refresh-monitoring-data"
              type="button"
              onClick={onRefreshPatients}
              className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              title="Perbarui tampilan daftar data"
              aria-label="Refresh daftar pasien"
            >
              <RefreshCw size={13} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {isAdminUser && (
              <button
                id="btn-dashboard-new-patient"
                type="button"
                onClick={onNewInputCase}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-bold transition shadow-xs cursor-pointer whitespace-nowrap"
              >
                <PlusCircle size={14} className="shrink-0" />
                <span>Input Pasien Baru</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Filter Buttons, Dropdown Filter & Sort */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setQuickFilter("all")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                quickFilter === "all"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Semua ({stats.total})
            </button>

            <button
              type="button"
              onClick={() => setQuickFilter("due")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                quickFilter === "due"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
              }`}
            >
              <Clock size={11} className="shrink-0" />
              <span>Jatuh Tempo VAR / Hewan ({stats.dueCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setQuickFilter("new")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                quickFilter === "new"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100"
              }`}
            >
              <Sparkles size={11} className="shrink-0" />
              <span>Pasien Baru ({stats.newCount})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Kelurahan */}
            <div className="flex items-center gap-1.5">
              <MapPin size={12} className="text-slate-400 shrink-0" />
              {currentUser.isKoordinator ? (
                <select
                  id="filter-kelurahan-select"
                  value={selectedKelurahanFilter}
                  onChange={(e) => setSelectedKelurahanFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 focus:border-blue-600 focus:outline-none"
                  aria-label="Filter Kelurahan"
                >
                  <option value="Semua">Semua Kelurahan</option>
                  {KELURAHAN_LIST.map((kel) => (
                    <option key={kel} value={kel}>
                      Kel. {kel}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200 px-2 py-1 font-bold text-blue-800 text-[11px] whitespace-nowrap">
                  <ShieldCheck size={11} className="text-blue-600 shrink-0" />
                  Kel. {currentUser.kelurahan}
                </span>
              )}
            </div>

            {/* Filter Status Pemantauan */}
            <div className="flex items-center gap-1.5">
              <Filter size={12} className="text-slate-400 shrink-0" />
              <select
                id="filter-status-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 focus:border-blue-600 focus:outline-none"
                aria-label="Filter Status"
              >
                <option value="Semua">Semua Status</option>
                <option value="Dalam Pemantauan (Aktif)">Dalam Pemantauan (Aktif)</option>
                <option value="Perlu Follow-up VAR">Perlu Follow-up VAR</option>
                <option value="Selesai Observasi (14 Hari)">Selesai Observasi (14 Hari)</option>
                <option value="Dirujuk / Perawatan Lanjut">Dirujuk / Lanjut</option>
              </select>
            </div>

            {/* Urutkan */}
            <div className="flex items-center gap-1.5">
              <ArrowUpDown size={12} className="text-slate-400 shrink-0" />
              <select
                id="sort-patients-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "priority" | "newest" | "oldest" | "name_asc")}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 focus:border-blue-600 focus:outline-none"
                aria-label="Urutkan Pasien"
              >
                <option value="priority">Urut: Prioritas</option>
                <option value="newest">Urut: Terbaru</option>
                <option value="oldest">Urut: Terlama</option>
                <option value="name_asc">Urut: Nama A-Z</option>
              </select>
            </div>
          </div>
        </div>

        {/* Baris Hasil Filter (Selalu Tampil) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 font-medium pt-1">
          <span>
            Menampilkan <b className="text-slate-900">{displayedPatients.length}</b> dari <b className="text-slate-900">{baseFilteredPatients.length}</b> pasien
            {selectedKelurahanFilter !== "Semua" && ` • ${formatPatientKelurahan(selectedKelurahanFilter)}`}
            {statusFilter !== "Semua" && ` • ${statusFilter}`}
            {quickFilter === "due" && " • Jatuh Tempo VAR / Hewan"}
            {quickFilter === "new" && " • Pasien Baru"}
          </span>

          {(selectedKelurahanFilter !== (currentUser.isKoordinator ? "Semua" : currentUser.kelurahan) ||
            statusFilter !== "Semua" ||
            quickFilter !== "all" ||
            searchQuery.trim() !== "") && (
            <button
              type="button"
              onClick={() => {
                setSelectedKelurahanFilter(currentUser.isKoordinator ? "Semua" : currentUser.kelurahan);
                setStatusFilter("Semua");
                setQuickFilter("all");
                setSearchQuery("");
              }}
              className="underline text-blue-700 hover:text-blue-900 font-bold shrink-0 cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* 4. Table & Cards of Monitored Patients */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-visible md:overflow-hidden">

        {displayedPatients.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
              <Users size={24} />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-slate-800">
                Tidak ada data pasien yang cocok
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {searchQuery
                  ? `Tidak ditemukan pasien dengan kata kunci "${searchQuery}" pada filter saat ini.`
                  : "Belum ada rekam pemantauan pasien di wilayah kerja ini."}
              </p>
            </div>
            {isAdminUser && (
              <button
                type="button"
                onClick={onNewInputCase}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition shadow-xs cursor-pointer mt-2"
              >
                <PlusCircle size={14} /> + Input Pasien Baru
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10.5px]">
                    <th className="py-3.5 px-4">ID Kasus & Tgl</th>
                    <th className="py-3.5 px-4">Nama Korban</th>
                    <th className="py-3.5 px-4">Kelurahan & Alamat</th>
                    <th className="py-3.5 px-4">HPR & Hewan</th>
                    <th className="py-3.5 px-4">Observasi 14 Hari</th>
                    <th className="py-3.5 px-4">Status Pemantauan</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedPatients.map((patient) => {
                    const access = evaluatePatientCorrectionAccess(patient, currentUser);
                    const obsDay = access.progressDays;
                    const percent = Math.min(100, Math.round((obsDay / 14) * 100));
                    return (
                    <tr
                      key={patient.id_kasus}
                      id={`patient-row-${patient.id_kasus}`}
                      className="hover:bg-slate-50/80 transition group"
                    >
                      {/* ID Kasus & Tgl */}
                      <td className="py-3.5 px-4 align-top">
                        <span className="font-mono font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded block w-fit">
                          {patient.id_kasus}
                        </span>
                        <span className="text-[11px] text-slate-400 block mt-1">
                          {access.incidentYmd ? formatShortIndoDate(access.incidentYmd) : "Belum diisi"}
                        </span>
                        {(patient.tanggalBerkunjungFaskes || patient.fullData?.tanggalBerkunjungFaskes) && (
                          <span className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-1 py-0.5 rounded block mt-0.5 w-fit font-medium" title={`Faskes: ${patient.namaFaskes || patient.fullData?.namaFaskes || "Puskesmas"}`}>
                            Faskes: {(patient.tanggalBerkunjungFaskes || patient.fullData?.tanggalBerkunjungFaskes || "").slice(0, 10)}
                          </span>
                        )}
                      </td>

                      {/* Nama Korban */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 text-xs">
                            {patient.namaKorban && patient.namaKorban.trim()
                              ? patient.namaKorban
                              : "Nama belum diisi"}
                          </span>
                          {(() => {
                            const badge = checkPatientNotificationBadge(patient);
                            if (badge.isDue) {
                              return (
                                <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold px-1.5 py-0.2 rounded-md flex items-center gap-0.5 animate-pulse">
                                  <Clock size={10} />
                                  <span>{badge.dueLabel || "Jatuh Tempo"}</span>
                                </span>
                              );
                            }
                            if (badge.isNew) {
                              return (
                                <span className="bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold px-1.5 py-0.2 rounded-md flex items-center gap-0.5">
                                  <Sparkles size={10} />
                                  <span>Pasien Baru</span>
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </div>
                        {(() => {
                          const age = formatPatientAge(patient.umurKorban);
                          return (
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              <span className={age.isMissing ? "text-amber-700 font-semibold" : ""}>
                                {age.text}
                              </span>
                              {patient.jkKorban ? ` • ${patient.jkKorban}` : ""}
                            </span>
                          );
                        })()}
                        {patient.kontakKorban && patient.kontakKorban !== "-" && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            Tel: {patient.kontakKorban}
                          </div>
                        )}
                      </td>

                      {/* Kelurahan & Alamat */}
                      <td className="py-3.5 px-4 align-top">
                        <span className="inline-block font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-[11px]">
                          {formatPatientKelurahan(patient.kelurahan)}
                        </span>
                        <p className="text-[11px] text-slate-500 truncate max-w-[180px] mt-0.5">
                          {patient.alamatKorban || "-"}
                        </p>
                      </td>

                      {/* HPR & Hewan */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-bold text-slate-800">
                          {patient.spesiesHPR} {patient.rasHewan ? `(${patient.rasHewan})` : ""}
                        </div>
                        <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded mt-0.5 ${
                          (patient.statusHewanObservasi || "").includes("Mati") || (patient.statusHewanObservasi || "").includes("Positif")
                            ? "bg-rose-100 text-rose-800"
                            : "bg-slate-100 text-slate-600"
                        }`}>
                          {patient.statusHewanObservasi || "-"}
                        </span>
                      </td>

                      {/* Observasi 14 Hari Progress */}
                      <td className="py-3.5 px-4 align-top">
                        {access.isIncidentDateMissing ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded-lg">
                            <AlertTriangle size={12} className="shrink-0" />
                            <span>Tanggal kejadian belum diisi</span>
                          </span>
                        ) : (
                          <>
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-1">
                              <span>Hari ke-{obsDay} / 14</span>
                              <span className="text-[10px] text-slate-500 font-mono">
                                {percent}%
                              </span>
                            </div>
                            <div className="w-28 h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200/60 shadow-inner">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  obsDay >= 14 || access.isCompleted
                                    ? "bg-emerald-500"
                                    : "bg-blue-600"
                                }`}
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                          </>
                        )}
                      </td>

                      {/* Status Pemantauan & Masa Koreksi Badge */}
                      <td className="py-3.5 px-4 align-top space-y-1">
                        {(() => {
                          const st = getStatusBadgeInfo(patient.statusPemantauan);
                          return (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${st.className}`}
                            >
                              {st.label}
                            </span>
                          );
                        })()}

                        {access.statusBadgeType === "locked" && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 border border-slate-300 text-[10px] font-bold max-w-[230px]">
                            <Lock size={10} className="shrink-0" />
                            <span className="leading-snug">{access.statusBadgeText}</span>
                          </div>
                        )}

                        {(access.statusBadgeType === "window_open" || access.statusBadgeType === "last_day") && (
                          <div className="inline-flex items-start gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold max-w-[240px]">
                            <Clock size={10} className="shrink-0 mt-0.5" />
                            <span className="leading-snug">{access.statusBadgeText}</span>
                          </div>
                        )}

                        {access.isUnlockedByAdmin && access.unlockInfo && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                            <Unlock size={10} className="shrink-0" />
                            <span>Dibuka s.d. {formatShortIndoDate(access.unlockInfo.untilYmd)}</span>
                          </div>
                        )}
                      </td>

                      {/* Action Buttons */}
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {/* Update Status Button */}
                            <button
                              id={`btn-update-patient-${patient.id_kasus}`}
                              type="button"
                              onClick={() => requestEditPatient(patient, "update")}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition shadow-2xs cursor-pointer ${
                                access.canEdit
                                  ? "bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white"
                                  : "bg-slate-200 hover:bg-slate-300 text-slate-600 border border-slate-300"
                              }`}
                              title={
                                access.canEdit
                                  ? "Update status pemantauan & log harian"
                                  : access.blockReason === "expired"
                                  ? "Masa koreksi berakhir (terkunci)"
                                  : "Di luar wilayah domisili Anda"
                              }
                            >
                              {access.canEdit ? <Activity size={12} /> : <Lock size={12} />}
                              <span>Update</span>
                            </button>

                            {/* Detail Button */}
                            <button
                              id={`btn-detail-patient-${patient.id_kasus}`}
                              type="button"
                              onClick={() => setSelectedPatientForDetail(patient)}
                              className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                              title="Lihat resume kartu pemantauan"
                            >
                              <Eye size={14} />
                            </button>

                            {/* Edit Full Form Button */}
                            <button
                              id={`btn-edit-full-${patient.id_kasus}`}
                              type="button"
                              onClick={() => requestEditPatient(patient, "form")}
                              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                access.canEdit
                                  ? "border-slate-200 bg-slate-50 hover:bg-blue-50 text-blue-700"
                                  : "border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-400"
                              }`}
                              title={
                                access.canEdit
                                  ? "Buka form penyelidikan PE GHPR lengkap (Edit)"
                                  : access.blockReason === "expired"
                                  ? "Form PE terkunci (masa koreksi berakhir)"
                                  : "Di luar wilayah domisili Anda"
                              }
                            >
                              {access.canEdit ? <Edit3 size={14} /> : <Lock size={14} />}
                            </button>

                            {/* Print / Cetak PDF Button */}
                            {onPrintPatientCase && (
                              <button
                                id={`btn-print-patient-${patient.id_kasus}`}
                                type="button"
                                onClick={() => onPrintPatientCase(patient)}
                                className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100 text-emerald-700 transition cursor-pointer"
                                title="Cetak & Pratinjau Form PE PDF Pasien Ini"
                              >
                                <Printer size={14} />
                              </button>
                            )}

                            {/* Delete Button (Admin / Koordinator) */}
                            {canDelete && (
                              <button
                                id={`btn-delete-patient-${patient.id_kasus}`}
                                type="button"
                                onClick={() => setSelectedPatientForDelete(patient)}
                                className="p-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 transition cursor-pointer"
                                title="Hapus data pasien"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>

                          {/* Tombol Khusus Admin: Buka Kunci 7 Hari pada pasien terkunci */}
                          {isAdminKoordinator && access.isExpired && (
                            <button
                              id={`btn-unlock-7d-${patient.id_kasus}`}
                              type="button"
                              disabled={unlockingPatientId === patient.id_kasus}
                              onClick={() => handleAdminUnlock7Days(patient)}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 px-2 py-1 text-[10.5px] font-bold transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              title="Perpanjang masa koreksi user selama 7 hari dari hari ini"
                            >
                              {unlockingPatientId === patient.id_kasus ? (
                                <Loader2 size={11} className="animate-spin shrink-0" />
                              ) : (
                                <Unlock size={11} className="shrink-0" />
                              )}
                              <span>Buka Kunci 7 Hari</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet Cards View (maks. 4 tombol 1 baris, Hapus & Buka Kunci di menu titik tiga) */}
            <div className="md:hidden divide-y divide-slate-200">
              {displayedPatients.map((patient) => {
                const age = formatPatientAge(patient.umurKorban);
                const statusBadge = getStatusBadgeInfo(patient.statusPemantauan);
                const notifBadge = checkPatientNotificationBadge(patient);
                const access = evaluatePatientCorrectionAccess(patient, currentUser);
                const obsDay = access.progressDays;
                const percent = Math.min(100, Math.round((obsDay / 14) * 100));
                const isMenuOpen = openCardMenuId === patient.id_kasus;
                const hasMenuItems = canDelete || (isAdminKoordinator && access.isExpired);

                return (
                  <div key={patient.id_kasus} className="p-3.5 space-y-2.5 relative">
                    {/* Baris atas: ID Kasus + Status Badge + Menu Titik Tiga */}
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded truncate max-w-[155px]">
                        {patient.id_kasus}
                      </span>

                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>

                        {hasMenuItems && (
                          <div className="relative">
                            <button
                              id={`btn-card-menu-${patient.id_kasus}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenCardMenuId(isMenuOpen ? null : patient.id_kasus);
                              }}
                              className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                              aria-label="Menu lainnya"
                              aria-expanded={isMenuOpen}
                            >
                              <MoreVertical size={16} />
                            </button>

                            {isMenuOpen && (
                              <div
                                className="absolute right-0 top-full mt-1 z-30 w-44 rounded-xl border border-slate-200 bg-white shadow-lg py-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {isAdminKoordinator && access.isExpired && (
                                  <button
                                    id={`btn-unlock-7d-mob-${patient.id_kasus}`}
                                    type="button"
                                    disabled={unlockingPatientId === patient.id_kasus}
                                    onClick={() => {
                                      setOpenCardMenuId(null);
                                      handleAdminUnlock7Days(patient);
                                    }}
                                    className="w-full px-3 py-2 text-left text-xs font-bold text-indigo-700 hover:bg-indigo-50 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                                  >
                                    <Unlock size={14} className="shrink-0" />
                                    <span>Buka Kunci 7 Hari</span>
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    id={`btn-delete-patient-mob-${patient.id_kasus}`}
                                    type="button"
                                    onClick={() => {
                                      setOpenCardMenuId(null);
                                      setSelectedPatientForDelete(patient);
                                    }}
                                    className="w-full px-3 py-2 text-left text-xs font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 size={14} className="shrink-0" />
                                    <span>Hapus Data</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Nama, Umur, Kelurahan, HPR */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="text-sm font-bold text-slate-900 break-words">
                          {patient.namaKorban && patient.namaKorban.trim()
                            ? patient.namaKorban
                            : "Nama belum diisi"}
                        </h4>
                        {notifBadge.isDue && (
                          <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5">
                            <Clock size={10} className="shrink-0" />
                            <span>{notifBadge.dueLabel || "Jatuh Tempo"}</span>
                          </span>
                        )}
                        {!notifBadge.isDue && notifBadge.isNew && (
                          <span className="bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5">
                            <Sparkles size={10} className="shrink-0" />
                            <span>Pasien Baru</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className={age.isMissing ? "text-amber-700 font-semibold" : ""}>
                          {age.text}
                        </span>
                        {" • "}
                        <b className="text-slate-700">{formatPatientKelurahan(patient.kelurahan)}</b>
                      </p>

                      <p className="text-xs text-slate-600 mt-0.5">
                        HPR: <b>{patient.spesiesHPR || "-"}</b>
                        {patient.statusHewanObservasi ? ` (${patient.statusHewanObservasi})` : ""}
                      </p>
                    </div>

                    {/* Badge Masa Koreksi / Terkunci / Buka Kunci Admin */}
                    {(access.statusBadgeType !== "none" || access.isUnlockedByAdmin) && (
                      <div className="flex flex-col gap-1">
                        {access.statusBadgeType === "missing_date" && (
                          <span className="inline-flex items-center gap-1.5 w-fit px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-bold">
                            <AlertTriangle size={12} className="shrink-0" />
                            <span>{access.statusBadgeText}</span>
                          </span>
                        )}
                        {access.statusBadgeType === "locked" && (
                          <span className="inline-flex items-center gap-1.5 w-fit px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 border border-slate-300 text-[10.5px] font-bold">
                            <Lock size={11} className="shrink-0" />
                            <span>{access.statusBadgeText}</span>
                          </span>
                        )}
                        {(access.statusBadgeType === "window_open" || access.statusBadgeType === "last_day") && (
                          <span className="inline-flex items-start gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-semibold leading-snug">
                            <Clock size={11} className="shrink-0 mt-0.5" />
                            <span>{access.statusBadgeText}</span>
                          </span>
                        )}
                        {access.isUnlockedByAdmin && access.unlockInfo && (
                          <span className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                            <Unlock size={10} className="shrink-0" />
                            <span>
                              Dibuka s.d. {formatShortIndoDate(access.unlockInfo.untilYmd)} oleh {access.unlockInfo.by}
                            </span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Progress Observasi */}
                    <div className="bg-slate-50 rounded-xl p-2.5 space-y-1 border border-slate-100">
                      <div className="flex justify-between text-[11px] font-bold text-slate-700">
                        <span>
                          {access.isIncidentDateMissing
                            ? "Observasi menunggu Tanggal Kejadian"
                            : `Observasi Hari ke-${obsDay} / 14`}
                        </span>
                        <span className="text-slate-500 font-mono">
                          {access.isIncidentDateMissing ? "-" : `${percent}%`}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            obsDay >= 14 || access.isCompleted
                              ? "bg-emerald-500"
                              : "bg-blue-600"
                          }`}
                          style={{ width: `${access.isIncidentDateMissing ? 0 : percent}%` }}
                        />
                      </div>
                    </div>

                    {/* Maks. 4 Tombol Aksi Mobile (1 baris, tidak pecah, tidak terpotong di 320px-430px) */}
                    <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setSelectedPatientForDetail(patient)}
                        className="w-full min-w-0 px-1 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Eye size={12} className="shrink-0" />
                        <span>Detail</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => requestEditPatient(patient, "form")}
                        className={`w-full min-w-0 px-1 py-2 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                          access.canEdit
                            ? "bg-blue-50 hover:bg-blue-100 text-blue-700"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-400 border border-slate-200"
                        }`}
                      >
                        {access.canEdit ? <Edit3 size={12} className="shrink-0" /> : <Lock size={11} className="shrink-0" />}
                        <span>Form PE</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onPrintPatientCase && onPrintPatientCase(patient)}
                        disabled={!onPrintPatientCase}
                        className="w-full min-w-0 px-1 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-700 text-[11px] font-bold transition flex items-center justify-center gap-1 whitespace-nowrap border border-emerald-200 cursor-pointer"
                        title="Cetak Form PE PDF"
                      >
                        <Printer size={12} className="shrink-0" />
                        <span>Cetak</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => requestEditPatient(patient, "update")}
                        className={`w-full min-w-0 px-1 py-2 rounded-lg text-[11px] font-bold transition shadow-2xs flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                          access.canEdit
                            ? "bg-blue-600 hover:bg-blue-700 text-white"
                            : "bg-slate-200 hover:bg-slate-300 text-slate-500 border border-slate-300"
                        }`}
                      >
                        {access.canEdit ? <Activity size={12} className="shrink-0" /> : <Lock size={11} className="shrink-0" />}
                        <span>Update</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 5. Panduan Pengisian PE GHPR Sananwetan (Contoh Statis - Bukan Data Pasien Asli) */}
      <FillingGuideExampleSection defaultOpen={false} id="panduan-pengisian-monitoring" />

      {/* Update Patient Modal */}
      <PatientUpdateModal
        isOpen={!!selectedPatientForUpdate}
        onClose={() => setSelectedPatientForUpdate(null)}
        patient={selectedPatientForUpdate}
        currentUser={currentUser}
        onPatientUpdated={handlePatientUpdated}
        onOpenFullFormEdit={(p) => requestEditPatient(p, "form")}
        webAppUrl={webAppUrl}
      />

      {/* Patient Detail Modal */}
      <PatientDetailModal
        isOpen={!!selectedPatientForDetail}
        onClose={() => setSelectedPatientForDetail(null)}
        patient={currentDetailPatient}
        currentUser={currentUser}
        onOpenUpdateModal={(p) => requestEditPatient(p, "update")}
        onOpenFullFormEdit={(p) => requestEditPatient(p, "form")}
        onPrintPatientCase={onPrintPatientCase}
      />

      {/* Delete Confirmation Modal */}
      <DeletePatientConfirmModal
        isOpen={!!selectedPatientForDelete}
        onClose={() => setSelectedPatientForDelete(null)}
        patient={selectedPatientForDelete}
        currentUser={currentUser}
        onConfirmDelete={handleDeleteConfirmed}
      />

      {/* Modal Terkunci / Di Luar Domisili */}
      {lockedModalInfo && (
        <div
          id="locked-correction-modal"
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLockedModalInfo(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 text-center space-y-4 animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto border border-slate-200">
              <Lock size={24} />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                {lockedModalInfo.access.blockReason === "expired"
                  ? "Data Pasien Terkunci"
                  : "Akses Wilayah Dibatasi"}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {lockedModalInfo.access.blockReason === "expired"
                  ? "Masa koreksi 7 hari setelah selesai observasi sudah berakhir. Hubungi Admin/Koordinator untuk membuka kunci data pasien ini."
                  : `Pasien ini berdomisili di Kel. ${lockedModalInfo.access.domisiliKelurahan || "-"}. Anda hanya dapat mengedit data pasien sesuai wilayah tugas Anda (Kel. ${currentUser.kelurahan}).`}
              </p>
              {lockedModalInfo.access.blockReason === "expired" && lockedModalInfo.access.effectiveDeadlineYmd && (
                <p className="text-[11px] font-semibold text-slate-500">
                  Batas koreksi berakhir: {formatShortIndoDate(lockedModalInfo.access.effectiveDeadlineYmd)} pukul 23.59 WIB
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              {lockedModalInfo.access.blockReason === "expired" && (
                <a
                  id="btn-request-unlock-wa"
                  href={buildUnlockRequestWhatsAppUrl(
                    lockedModalInfo.patient,
                    currentUser,
                    lockedModalInfo.access.incidentYmd
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs"
                >
                  <MessageCircle size={15} className="shrink-0" />
                  <span>Minta Buka Kunci</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setLockedModalInfo(null)}
                className={`${lockedModalInfo.access.blockReason === "expired" ? "sm:w-28" : "w-full"} py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer`}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Koreksi Pasien Selesai Observasi */}
      {confirmCorrectionInfo && (
        <div
          id="confirm-correction-modal"
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmCorrectionInfo(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 text-center space-y-4 animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
              <AlertTriangle size={24} />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                Konfirmasi Koreksi Data
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {confirmCorrectionInfo.access.isIncidentDateMissing
                  ? "Pasien ini sudah berstatus Selesai Observasi, namun Tanggal Kejadian belum diisi. Lanjutkan untuk melengkapi data?"
                  : confirmCorrectionInfo.access.isExpired && confirmCorrectionInfo.access.isAdmin
                  ? `Observasi sudah selesai pada ${formatShortIndoDate(confirmCorrectionInfo.access.completionYmd)} dan masa koreksi berakhir pada ${formatShortIndoDate(confirmCorrectionInfo.access.effectiveDeadlineYmd)}. Anda mengoreksi data sebagai Admin/Koordinator. Lanjutkan?`
                  : `Observasi sudah selesai pada ${formatShortIndoDate(confirmCorrectionInfo.access.completionYmd)}. Anda mengoreksi data dalam masa koreksi sampai ${formatShortIndoDate(confirmCorrectionInfo.access.effectiveDeadlineYmd)}. Lanjutkan?`}
              </p>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmCorrectionInfo(null)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Batal
              </button>
              <button
                id="btn-proceed-correction"
                type="button"
                onClick={() => {
                  const { patient, target } = confirmCorrectionInfo;
                  setConfirmCorrectionInfo(null);
                  if (target === "update") {
                    setSelectedPatientForUpdate(patient);
                  } else {
                    onEditFullFormCase(patient);
                  }
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
              >
                Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 text-center animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-200">
              <LogOut size={24} />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Konfirmasi Keluar (Log Out)
            </h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              Apakah Anda yakin ingin keluar dari akun <span className="font-bold text-slate-800">{currentUser.nama}</span>? Anda akan dialihkan ke layar login petugas.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Batal
              </button>
              <button
                id="btn-confirm-logout"
                type="button"
                onClick={() => {
                  setShowLogoutConfirm(false);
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
