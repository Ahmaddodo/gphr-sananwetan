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
  LogOut,
  Plus,
  SlidersHorizontal,
  X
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
  upsertPatient,
  classifyPatientMonitoring,
  computePatientMonitoringStats,
  getPatientAnimalCondition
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
import { getPatientDataQualityIssues } from "../lib/dataQualityChecks";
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
  patientsList = [],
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
  const safePatientsList = useMemo(
    () => (Array.isArray(patientsList) ? patientsList.filter((p): p is PatientMonitoringItem => Boolean(p && typeof p === "object")) : []),
    [patientsList]
  );
  const [selectedKelurahanFilter, setSelectedKelurahanFilter] = useState<string>(
    currentUser?.isKoordinator ? "Semua" : (currentUser?.kelurahan || "Semua")
  );
  const [statusFilter, setStatusFilter] = useState<string>("Semua");
  const [quickFilter, setQuickFilter] = useState<"all" | "due" | "aktif" | "selesai" | "locked" | "new" | "incomplete">("all");
  const [sortBy, setSortBy] = useState<"priority" | "newest" | "oldest" | "name_asc">("priority");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isProfilePanelOpen, setIsProfilePanelOpen] = useState<boolean>(false);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);
  const [expandedDataCheckId, setExpandedDataCheckId] = useState<string | null>(null);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState<boolean>(false);
  const [isIncompleteOpen, setIsIncompleteOpen] = useState<boolean>(() => {
    if (typeof window !== "undefined" && window.innerWidth < 640) return false;
    return isAdminOrKoordinator(currentUser);
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => {
    try {
      return localStorage.getItem("ghpr_last_synced_at_v1") || "";
    } catch {
      return "";
    }
  });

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

  const recordLastSyncedNow = () => {
    const stamp = formatWibDateTime();
    setLastSyncedAt(stamp);
    try {
      localStorage.setItem("ghpr_last_synced_at_v1", stamp);
    } catch {
      // Ignore storage quota errors
    }
  };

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

  // Helper presentasi badge kondisi hewan (klasifikasi tunggal dari patientMonitoring.ts)
  const getAnimalConditionInfo = (
    p: PatientMonitoringItem
  ): {
    kind: "positif" | "mati" | "hilang" | "sakit" | "sehat";
    label: string;
    className: string;
    barClassName: string;
    isAbnormal: boolean;
  } => {
    const info = getPatientAnimalCondition(p);
    if (info.kind === "positif" || info.kind === "mati") {
      return {
        ...info,
        className: "bg-rose-100 text-rose-900 border-rose-300",
        barClassName: "bg-rose-600"
      };
    }
    if (info.kind === "hilang" || info.kind === "sakit") {
      return {
        ...info,
        className: "bg-amber-100 text-amber-900 border-amber-300",
        barClassName: "bg-amber-500"
      };
    }
    return {
      ...info,
      className: "",
      barClassName: ""
    };
  };

  // Helper badge status efektif (utamakan kondisi hewan abnormal jika mati/sakit/hilang/positif)
  const getEffectiveStatusBadge = (p: PatientMonitoringItem): { label: string; className: string } => {
    const animalInfo = getAnimalConditionInfo(p);
    if (animalInfo.isAbnormal) {
      return {
        label: animalInfo.label,
        className: animalInfo.className
      };
    }
    return getStatusBadgeInfo(p.statusPemantauan);
  };

  // Deteksi field inti kosong / data belum lengkap (dipisahkan dari daftar utama & statistik)
  const getIncompleteReasons = (p?: PatientMonitoringItem | null): string[] => {
    if (!p || typeof p !== "object") return ["Data kosong"];
    const reasons: string[] = [];
    const idUpper = String(p.id_kasus || "").trim().toUpperCase();
    if (idUpper.includes("TEST")) {
      reasons.push("ID TEST");
    }
    const nama = String(p.namaKorban || "").trim();
    if (!nama || nama === "-" || nama.toLowerCase() === "tanpa nama") {
      reasons.push("Nama pasien");
    }
    if (formatPatientAge(p.umurKorban).isMissing) {
      reasons.push("Umur");
    }
    const st = String(p.statusPemantauan || "").trim();
    if (!st || st === "-") {
      reasons.push("Status pemantauan");
    }
    return reasons;
  };

  const getEntryDateDisplay = (p?: PatientMonitoringItem | null): string => {
    const raw = String(p?.timestamp_submit || p?.tanggalKejadian || p?.waktuKejadian || "").trim();
    if (!raw) return "Tanggal masuk belum tercatat";
    const ymdMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (ymdMatch) return formatShortIndoDate(ymdMatch[1]);
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
    }
    return raw.slice(0, 16);
  };

  const getPatientTimestamp = (p?: PatientMonitoringItem | null): number => {
    const raw = String(p?.timestamp_submit || p?.tanggalKejadian || p?.waktuKejadian || "").trim();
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
      if (res.success) {
        recordLastSyncedNow();
      }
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
  const syncInFlightRef = React.useRef<boolean>(false);

  // Handler auto-open saat ada notifikasi yang diklik
  useEffect(() => {
    if (initialTargetPatientId && safePatientsList.length > 0) {
      const found = safePatientsList.find((p) => p?.id_kasus === initialTargetPatientId);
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
  }, [initialTargetPatientId, initialTargetAction, safePatientsList]);

  // Handler auto-sync saat dashboard dimuat & saat kembali aktif ke tab (window focus)
  useEffect(() => {
    let isMounted = true;
    const runAutoSync = async () => {
      if (syncInFlightRef.current) return;
      if (typeof navigator !== "undefined" && navigator.onLine) {
        syncInFlightRef.current = true;
        try {
          const res = await pullAllCloudData(webAppUrl || "");
          if (isMounted) {
            if (res?.success) {
              recordLastSyncedNow();
            }
            onRefreshPatientsRef.current();
            if (res?.sessionSyncWarning) {
              setToastMessage(res.sessionSyncWarning);
              setTimeout(() => {
                if (isMounted) setToastMessage("");
              }, 5000);
            } else if (res?.success && res.patientsCount > 0) {
              setToastMessage(`Sinkronisasi Google Sheets: ${res.patientsCount} data pasien selaras dengan spreadsheet.`);
              setTimeout(() => {
                if (isMounted) setToastMessage("");
              }, 4000);
            }
          }
        } catch (e) {
          // Silent fallback on background sync
        } finally {
          syncInFlightRef.current = false;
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
      if (now - lastFocusSync < 15000 || syncInFlightRef.current) return;
      lastFocusSync = now;
      if (typeof navigator !== "undefined" && navigator.onLine) {
        syncInFlightRef.current = true;
        pullAllCloudData(webAppUrl || "")
          .then((res) => {
            if (isMounted) {
              if (res?.success) recordLastSyncedNow();
              onRefreshPatientsRef.current();
            }
          })
          .catch(() => {})
          .finally(() => {
            syncInFlightRef.current = false;
          });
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
  const isAdminUser = String(currentUser?.username || "").toLowerCase() === "admin";

  // Hak akses hapus: Admin & Koordinator (untuk membersihkan data kosong / TEST)
  const canDelete = useMemo(() => {
    return canUserDeleteCases(currentUser);
  }, [currentUser]);

  // 1) Pool data berdasarkan filter wilayah aktif & pencarian (tanpa statusFilter agar Data Belum Lengkap konsisten)
  const regionAndSearchPatients = useMemo(() => {
    if (!currentUser) return [];
    return getFilteredPatientsByAccess(
      currentUser,
      selectedKelurahanFilter,
      "Semua",
      searchQuery,
      safePatientsList
    );
  }, [safePatientsList, currentUser, selectedKelurahanFilter, searchQuery]);

  // 2) Pisahkan secara tegas Data Lengkap vs Data Belum Lengkap (nama/umur/status kosong atau ID TEST)
  const { completeRegionList, incompleteRegionList } = useMemo(() => {
    const complete: PatientMonitoringItem[] = [];
    const incomplete: PatientMonitoringItem[] = [];
    for (const p of regionAndSearchPatients || []) {
      if (!p) continue;
      if (getIncompleteReasons(p).length > 0) {
        incomplete.push(p);
      } else {
        complete.push(p);
      }
    }
    return { completeRegionList: complete, incompleteRegionList: incomplete };
  }, [regionAndSearchPatients]);

  // Label wilayah statistik selalu mengikuti filter wilayah aktif
  const activeRegionLabel = useMemo(() => {
    if (selectedKelurahanFilter === "Semua") return "Seluruh 7 Kelurahan";
    return formatPatientKelurahan(selectedKelurahanFilter);
  }, [selectedKelurahanFilter]);

  // 3) Statistik tunggal dari patientMonitoring.ts (dipakai bersama oleh Dashboard Desktop, Bar HP, dan Chip Filter)
  const stats = useMemo(
    () =>
      computePatientMonitoringStats(
        completeRegionList,
        Array.isArray(incompleteRegionList) ? incompleteRegionList.length : 0,
        currentUser
      ),
    [completeRegionList, incompleteRegionList, currentUser]
  );

  // 4) Daftar utama yang ditampilkan (memakai helper tunggal classifyPatientMonitoring)
  const displayedPatients = useMemo(() => {
    if (quickFilter === "incomplete") return [];

    let list = [...completeRegionList];

    if (statusFilter !== "Semua") {
      list = list.filter((p) => {
        if (statusFilter === "Selesai Observasi (14 Hari)") {
          return classifyPatientMonitoring(p, currentUser).isSelesai;
        }
        return p.statusPemantauan === statusFilter;
      });
    }

    if (quickFilter === "due") {
      list = list.filter((p) => classifyPatientMonitoring(p, currentUser).isVarTempo);
    } else if (quickFilter === "aktif") {
      list = list.filter((p) => classifyPatientMonitoring(p, currentUser).isObservasi);
    } else if (quickFilter === "selesai") {
      list = list.filter((p) => classifyPatientMonitoring(p, currentUser).isSelesai);
    } else if (quickFilter === "locked") {
      list = list.filter((p) => classifyPatientMonitoring(p, currentUser).isTerkunci);
    } else if (quickFilter === "new") {
      list = list.filter((p) => checkPatientNotificationBadge(p).isNew);
    }

    const getPriorityMeta = (
      p: PatientMonitoringItem
    ): { rank: number; obsDay: number; isLate: number; ts: number } => {
      const cls = classifyPatientMonitoring(p, currentUser);
      const obsDay = cls.progressDays;
      const isLate = cls.varDueLabel.includes("Terlambat") ? 0 : 1;
      const ts = getPatientTimestamp(p);

      // (a) Hewan sakit, mati, positif, atau hilang/kabur dalam masa observasi
      if (cls.animalCondition.isAbnormal) {
        return { rank: 0, obsDay, isLate: 0, ts };
      }
      // (b) VAR jatuh tempo hari ini atau terlambat (data lengkap)
      if (cls.isVarTempo) {
        return { rank: 1, obsDay, isLate, ts };
      }
      // (e) Selesai Observasi & masih masa koreksi vs (f) Selesai & terkunci
      if (cls.isSelesai) {
        return { rank: cls.access.isExpired ? 5 : 4, obsDay, isLate: 1, ts };
      }
      // (c) Observasi aktif hari ke-12 sampai 14
      if (obsDay >= 12 && obsDay <= 14) {
        return { rank: 2, obsDay, isLate: 1, ts };
      }
      // (d) Observasi aktif lainnya — hari observasi terbesar di atas
      return { rank: 3, obsDay, isLate: 1, ts };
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

      // Default: Prioritas (a -> b -> c -> d -> e -> f)
      const metaA = getPriorityMeta(a);
      const metaB = getPriorityMeta(b);
      if (metaA.rank !== metaB.rank) return metaA.rank - metaB.rank;

      if (metaA.rank === 1 && metaA.isLate !== metaB.isLate) {
        return metaA.isLate - metaB.isLate;
      }

      if ((metaA.rank === 2 || metaA.rank === 3) && metaA.obsDay !== metaB.obsDay) {
        return metaB.obsDay - metaA.obsDay; // Hari observasi terbesar di atas
      }

      return metaB.ts - metaA.ts;
    });

    return list;
  }, [completeRegionList, statusFilter, quickFilter, sortBy, currentUser]);

  const handleSelectQuickFilter = (next: "all" | "due" | "aktif" | "selesai" | "locked" | "new" | "incomplete") => {
    setQuickFilter(next);
    if (next !== "all") {
      setStatusFilter("Semua");
    }
    if (next === "incomplete") {
      setIsIncompleteOpen(true);
      setTimeout(() => {
        document.getElementById("section-incomplete-patients")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  };

  const activeAdvancedFilterCount =
    (statusFilter !== "Semua" ? 1 : 0) +
    (sortBy !== "priority" ? 1 : 0) +
    (currentUser?.isKoordinator && selectedKelurahanFilter !== "Semua" ? 1 : 0);

  const handleDeleteConfirmed = async (id_kasus: string) => {
    const honestMessage =
      "Data dihapus dari tampilan. Tarik data ulang untuk memastikan data juga hilang dari Spreadsheet.";
    try {
      await deletePatientById(id_kasus, webAppUrl);
      onRefreshPatients();
      setToastMessage(honestMessage);
      setTimeout(() => setToastMessage(""), 6000);
    } catch (err) {
      console.error("Gagal menghapus pasien dari layar:", err);
      onRefreshPatients();
      setToastMessage(honestMessage);
      setTimeout(() => setToastMessage(""), 6000);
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
    return safePatientsList.find((p) => p?.id_kasus === selectedPatientForDetail.id_kasus) || selectedPatientForDetail;
  }, [selectedPatientForDetail, safePatientsList]);

  const formatDayMonthIndo = (ymd?: string | null): string => {
    if (!ymd) return "";
    const full = formatShortIndoDate(ymd);
    return full.replace(/\s+\d{4}$/, "");
  };

  const getCompactMobileStatusLabel = (label: string): string => {
    if (label === "Selesai Observasi (14 Hari)") return "Selesai";
    if (label === "Dalam Pemantauan (Aktif)") return "Observasi";
    if (label === "Perlu Follow-up VAR") return "Follow-up VAR";
    if (label === "Dirujuk / Perawatan Lanjut") return "Dirujuk";
    if (label === "Hewan Mati dalam Observasi") return "Hewan Mati";
    return label;
  };

  return (
    <div className="space-y-2.5 sm:space-y-6 pb-28 sm:pb-0 animate-in fade-in duration-200 max-w-full overflow-x-clip">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 sm:p-4 text-xs font-bold text-emerald-800 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span className="break-words">{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage("")}
            className="text-emerald-600 hover:text-emerald-800 text-sm font-black shrink-0"
            aria-label="Tutup pesan"
          >
            ×
          </button>
        </div>
      )}

      {/* 1. Kartu Profil Petugas Ringkas 1 Baris (dipadatkan di HP) */}
      <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <button
          id="btn-toggle-profile-panel"
          type="button"
          onClick={() => setIsProfilePanelOpen((prev) => !prev)}
          className="w-full px-3 py-2 sm:px-4 sm:py-3 flex items-center justify-between gap-2 sm:gap-2.5 text-left hover:bg-slate-50/70 transition cursor-pointer min-h-[42px] sm:min-h-0"
          aria-expanded={isProfilePanelOpen}
        >
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <div className="h-7 w-7 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
              <UserCheck size={15} className="sm:hidden" />
              <UserCheck size={18} className="hidden sm:block" />
            </div>
            {/* Mobile: 1 baris ringkas */}
            <div className="sm:hidden flex items-center gap-1.5 min-w-0 flex-1 text-[14px] whitespace-nowrap overflow-hidden">
              <span className="font-bold text-slate-900 truncate">{String(currentUser?.nama || "Petugas").split(",")[0]}</span>
              <span className="text-slate-500 shrink-0">•</span>
              <span className="font-semibold text-blue-700 shrink-0">
                {currentUser?.isKoordinator ? "Admin" : `PJ ${currentUser?.kelurahan || ""}`}
              </span>
            </div>
            {/* Desktop/Tablet: tetap seperti semula */}
            <div className="hidden sm:flex items-center gap-2 min-w-0 flex-nowrap">
              <span className="text-sm font-bold text-slate-900 truncate">
                {currentUser?.nama || "Petugas"}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                  currentUser?.isKoordinator
                    ? "bg-purple-100 text-purple-800 border border-purple-200"
                    : "bg-blue-100 text-blue-800 border border-blue-200"
                }`}
              >
                {currentUser?.isKoordinator ? "Admin • Semua Wilayah" : `PJ Kel. ${currentUser?.kelurahan || ""}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 text-slate-500">
            <span className="hidden sm:inline text-[11px] font-semibold">Profil</span>
            <Settings size={15} className="text-slate-600" />
            {isProfilePanelOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </div>
        </button>

        {isProfilePanelOpen && (
          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-150">
            <div className="text-xs text-slate-600 min-w-0">
              <div className="font-semibold text-slate-800">{currentUser?.role || ""}</div>
              <div className="text-[11px] text-slate-500">{currentUser?.jabatan || ""}</div>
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

      {/* 2a. Mobile KPI Grid: 5 kolom dari helper tunggal patientMonitoring.ts (VAR Tempo & Terkunci dapat tumpang tindih) */}
      <div className="sm:hidden grid grid-cols-5 gap-1 w-full">
        <button
          type="button"
          onClick={() => handleSelectQuickFilter("all")}
          className={`min-w-0 py-2.5 px-[1px] rounded-xl border transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
            quickFilter === "all" && statusFilter === "Semua"
              ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
              : "bg-white text-slate-800 border-slate-200"
          }`}
        >
          <span className="text-[22px] font-black leading-none tabular-nums">{stats.total}</span>
          <span
            className={`text-[12px] min-[390px]:text-[13px] font-bold tracking-[-0.02em] leading-[1.15] text-center whitespace-normal break-words max-w-full ${
              quickFilter === "all" && statusFilter === "Semua" ? "text-slate-200" : "text-slate-600"
            }`}
          >
            Total
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQuickFilter("aktif")}
          className={`min-w-0 py-2.5 px-[1px] rounded-xl border transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
            quickFilter === "aktif"
              ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
              : "bg-blue-50/70 text-blue-700 border-blue-200"
          }`}
        >
          <span className="text-[22px] font-black leading-none tabular-nums">{stats.observasi}</span>
          <span
            className={`text-[12px] min-[390px]:text-[13px] font-bold tracking-[-0.03em] leading-[1.15] text-center whitespace-normal break-normal max-w-full ${
              quickFilter === "aktif" ? "text-blue-100" : "text-blue-800"
            }`}
          >
            Observasi
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQuickFilter("due")}
          className={`min-w-0 py-2.5 px-[1px] rounded-xl border transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
            quickFilter === "due"
              ? "bg-amber-600 text-white border-amber-600 shadow-2xs"
              : "bg-amber-50/80 text-amber-700 border-amber-200"
          }`}
        >
          <span className="text-[22px] font-black leading-none tabular-nums">{stats.varTempo}</span>
          <span
            className={`text-[12px] min-[390px]:text-[13px] font-bold tracking-[-0.02em] leading-[1.15] text-center whitespace-normal max-w-full ${
              quickFilter === "due" ? "text-amber-100" : "text-amber-800"
            }`}
          >
            VAR Tempo
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQuickFilter("selesai")}
          className={`min-w-0 py-2.5 px-[1px] rounded-xl border transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
            quickFilter === "selesai"
              ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
              : "bg-emerald-50/80 text-emerald-700 border-emerald-200"
          }`}
        >
          <span className="text-[22px] font-black leading-none tabular-nums">{stats.selesai}</span>
          <span
            className={`text-[12px] min-[390px]:text-[13px] font-bold tracking-[-0.02em] leading-[1.15] text-center whitespace-normal max-w-full ${
              quickFilter === "selesai" ? "text-emerald-100" : "text-emerald-800"
            }`}
          >
            Selesai
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectQuickFilter("locked")}
          className={`min-w-0 py-2.5 px-[1px] rounded-xl border transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
            quickFilter === "locked"
              ? "bg-slate-700 text-white border-slate-700 shadow-2xs"
              : "bg-slate-100/90 text-slate-700 border-slate-300"
          }`}
        >
          <span className="text-[22px] font-black leading-none tabular-nums">{stats.terkunci}</span>
          <span
            className={`text-[12px] min-[390px]:text-[13px] font-bold tracking-[-0.02em] leading-[1.15] text-center whitespace-normal max-w-full ${
              quickFilter === "locked" ? "text-slate-200" : "text-slate-600"
            }`}
          >
            Terkunci
          </span>
        </button>
      </div>

      {/* 2b. Desktop/Tablet KPI Summary Statistics Cards (tidak berubah) */}
      <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
              {activeRegionLabel}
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

      {/* 3. Filter & Search Toolbar (static di HP agar tidak menutupi kartu saat header+nav sticky, sticky di desktop) */}
      <div className="relative sm:sticky sm:top-0 z-20 rounded-xl sm:rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-xs p-2.5 sm:p-4 shadow-xs sm:shadow-sm space-y-2 sm:space-y-2.5">
        {/* Baris Judul + Tarik Data Khusus HP */}
        <div className="flex sm:hidden items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-black text-slate-900 leading-tight">
              Daftar Pasien
            </h2>
            <div className="text-[14px] text-slate-600 font-medium leading-snug whitespace-normal break-words mt-0.5">
              Terakhir ditarik: {lastSyncedAt || "Belum ditarik"}
            </div>
          </div>
          <button
            id="btn-sync-sheets-dashboard-mobile"
            type="button"
            onClick={handleSyncFromGoogleSheets}
            disabled={isSyncingSheets}
            className="shrink-0 h-[44px] min-h-[44px] px-3.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-[15px] font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            title="Tarik seluruh data laporan terbaru dari Google Spreadsheet"
          >
            <RefreshCw size={15} className={`text-emerald-700 shrink-0 ${isSyncingSheets ? "animate-spin" : ""}`} />
            <span>{isSyncingSheets ? "Sinkron..." : "Tarik Data"}</span>
          </button>
        </div>

        <div className="flex flex-row items-center justify-between gap-2">
          {/* Search Input (full width di HP) */}
          <div className="relative flex-1 min-w-0">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              id="input-search-monitoring-patient"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pasien"
              className="w-full pl-9 pr-16 py-2 rounded-xl border border-slate-300 bg-white text-[16px] sm:text-sm text-slate-900 placeholder-slate-500 sm:placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition min-h-[44px] h-[44px] sm:h-auto sm:min-h-0"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[14px] sm:text-[11px] font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Action Buttons Desktop/Tablet (>=640px tidak berubah) */}
          <div className="hidden sm:flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              id="btn-sync-sheets-dashboard"
              type="button"
              onClick={handleSyncFromGoogleSheets}
              disabled={isSyncingSheets}
              className="px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              title="Tarik seluruh data laporan terbaru dari Google Spreadsheet ke sistem pemantauan"
            >
              <RefreshCw size={14} className={`text-emerald-700 shrink-0 ${isSyncingSheets ? "animate-spin" : ""}`} />
              <span>{isSyncingSheets ? "Sinkron..." : "Tarik Data"}</span>
            </button>

            <button
              id="btn-refresh-monitoring-data"
              type="button"
              onClick={onRefreshPatients}
              className="hidden sm:flex p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer items-center gap-1.5 whitespace-nowrap"
              title="Perbarui tampilan daftar data"
              aria-label="Refresh daftar pasien"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>

            {isAdminUser && (
              <button
                id="btn-dashboard-new-patient"
                type="button"
                onClick={onNewInputCase}
                className="hidden sm:inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white px-4 py-2 text-xs font-bold transition shadow-xs cursor-pointer whitespace-nowrap"
              >
                <PlusCircle size={14} className="shrink-0" />
                <span>Input Pasien Baru</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Quick Filter Chips (geser horizontal dengan fade gradien jelas di tepi kanan) */}
        <div className="relative sm:hidden border-t border-slate-100 pt-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar ghpr-chip-rail pr-10 -mx-0.5 px-0.5">
            <button
              type="button"
              onClick={() => handleSelectQuickFilter("all")}
              className={`shrink-0 px-3.5 h-[44px] min-h-[44px] rounded-xl text-[15px] font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                quickFilter === "all"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-800"
              }`}
            >
              Semua ({stats.total})
            </button>

            <button
              type="button"
              onClick={() => handleSelectQuickFilter("due")}
              className={`shrink-0 px-3.5 h-[44px] min-h-[44px] rounded-xl text-[15px] font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                quickFilter === "due"
                  ? "bg-amber-600 text-white shadow-2xs"
                  : "bg-amber-50 text-amber-800 border border-amber-200"
              }`}
            >
              Jatuh Tempo ({stats.dueCount})
            </button>

            <button
              type="button"
              onClick={() => handleSelectQuickFilter("aktif")}
              className={`shrink-0 px-3.5 h-[44px] min-h-[44px] rounded-xl text-[15px] font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                quickFilter === "aktif"
                  ? "bg-blue-600 text-white shadow-2xs"
                  : "bg-blue-50 text-blue-800 border border-blue-200"
              }`}
            >
              Observasi ({stats.aktif})
            </button>

            <button
              type="button"
              onClick={() => handleSelectQuickFilter("selesai")}
              className={`shrink-0 px-3.5 h-[44px] min-h-[44px] rounded-xl text-[15px] font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                quickFilter === "selesai"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
              }`}
            >
              Selesai ({stats.selesai})
            </button>

            <button
              type="button"
              onClick={() => handleSelectQuickFilter("locked")}
              className={`shrink-0 px-3.5 h-[44px] min-h-[44px] rounded-xl text-[15px] font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                quickFilter === "locked"
                  ? "bg-slate-700 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-700 border border-slate-300"
              }`}
            >
              Terkunci ({stats.terkunci})
            </button>

            <button
              type="button"
              onClick={() => handleSelectQuickFilter("incomplete")}
              className={`shrink-0 px-3.5 h-[44px] min-h-[44px] rounded-xl text-[15px] font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                quickFilter === "incomplete"
                  ? "bg-rose-600 text-white shadow-2xs"
                  : "bg-rose-50 text-rose-800 border border-rose-200"
              }`}
            >
              Belum Lengkap ({stats.incomplete})
            </button>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-2 bottom-0 w-9 bg-linear-to-l from-white via-white/85 to-transparent"
          />
        </div>

        {/* Desktop Quick Filter Buttons, Dropdown Filter & Sort (tetap seperti semula) */}
        <div className="hidden sm:flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectQuickFilter("all")}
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
              onClick={() => handleSelectQuickFilter("due")}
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
              onClick={() => handleSelectQuickFilter("new")}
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
              {currentUser?.isKoordinator ? (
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
                  Kel. {currentUser?.kelurahan || ""}
                </span>
              )}
            </div>

            {/* Filter Status Pemantauan */}
            <div className="flex items-center gap-1.5">
              <Filter size={12} className="text-slate-400 shrink-0" />
              <select
                id="filter-status-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  if (quickFilter === "incomplete") setQuickFilter("all");
                }}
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

        {/* Baris Hasil Filter (HP: wrap rapi min 14px + Filter & Urut 44px; Desktop: seperti semula) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] sm:text-[11px] text-slate-600 font-medium pt-0.5 sm:pt-1">
          <span className="min-w-0 leading-snug whitespace-normal break-words">
            {quickFilter === "incomplete" ? (
              <>
                <span className="sm:hidden">
                  <b className="text-slate-900">{incompleteRegionList.length}</b> belum lengkap
                </span>
                <span className="hidden sm:inline">
                  Menampilkan <b className="text-slate-900">{incompleteRegionList.length}</b> data belum lengkap
                </span>
              </>
            ) : (
              <>
                Menampilkan <b className="text-slate-900">{displayedPatients.length}</b> dari <b className="text-slate-900">{completeRegionList.length}</b> pasien
              </>
            )}
            <span className="hidden sm:inline">
              {selectedKelurahanFilter !== "Semua" && ` • ${formatPatientKelurahan(selectedKelurahanFilter)}`}
              {statusFilter !== "Semua" && ` • ${statusFilter}`}
              {quickFilter === "due" && " • Jatuh Tempo VAR / Hewan"}
              {quickFilter === "aktif" && " • Observasi Aktif"}
              {quickFilter === "selesai" && " • Selesai Observasi Aman"}
              {quickFilter === "locked" && " • Terkunci"}
              {quickFilter === "new" && " • Pasien Baru"}
            </span>
          </span>

          <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
            {(selectedKelurahanFilter !== (currentUser?.isKoordinator ? "Semua" : (currentUser?.kelurahan || "Semua")) ||
              statusFilter !== "Semua" ||
              quickFilter !== "all" ||
              searchQuery.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedKelurahanFilter(currentUser?.isKoordinator ? "Semua" : (currentUser?.kelurahan || "Semua"));
                  setStatusFilter("Semua");
                  setQuickFilter("all");
                  setSearchQuery("");
                }}
                className="underline text-blue-700 hover:text-blue-900 font-bold shrink-0 cursor-pointer text-[14px] sm:text-[11px] min-h-[44px] sm:min-h-0 inline-flex items-center whitespace-nowrap"
              >
                Reset
              </button>
            )}

            <button
              id="btn-mobile-filter-sort"
              type="button"
              onClick={() => setIsFilterSheetOpen(true)}
              className={`sm:hidden inline-flex items-center gap-1.5 px-3.5 h-[44px] min-h-[44px] rounded-xl border text-[15px] font-bold transition cursor-pointer whitespace-nowrap ${
                activeAdvancedFilterCount > 0
                  ? "bg-blue-50 text-blue-800 border-blue-300"
                  : "bg-slate-50 text-slate-800 border-slate-300"
              }`}
            >
              <SlidersHorizontal size={15} className="shrink-0" />
              <span>Filter & Urut</span>
              {activeAdvancedFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[13px] font-black leading-none">
                  {activeAdvancedFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 4. Table & Cards of Monitored Patients (disembunyikan saat tab Belum Lengkap dipilih di HP) */}
      {quickFilter !== "incomplete" && (
      <div className="rounded-2xl md:border md:border-slate-200 md:bg-white md:shadow-xs overflow-visible md:overflow-hidden">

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
                  : "Belum ada rekam pemantauan pasien lengkap di wilayah kerja ini."}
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
                                  getAnimalConditionInfo(patient).isAbnormal
                                    ? getAnimalConditionInfo(patient).barClassName
                                    : obsDay >= 14 || access.isCompleted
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
                          const st = getEffectiveStatusBadge(patient);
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

                        {(() => {
                          const dq = getPatientDataQualityIssues(patient);
                          if (!dq.needsCheck) return null;
                          const isOpen = expandedDataCheckId === patient.id_kasus;
                          return (
                            <div className="max-w-[240px]">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedDataCheckId(isOpen ? null : patient.id_kasus);
                                }}
                                title={dq.reasons.join(" • ")}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold cursor-pointer transition"
                              >
                                <AlertTriangle size={10} className="shrink-0 text-amber-700" />
                                <span>Perlu Cek Data</span>
                              </button>
                              {isOpen && (
                                <ul className="mt-1 rounded-md border border-amber-200 bg-amber-50/90 px-2 py-1.5 text-[10.5px] text-amber-900 space-y-0.5 list-disc list-inside leading-snug">
                                  {dq.reasons.map((r, idx) => (
                                    <li key={idx}>{r}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          );
                        })()}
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

            {/* Mobile Cards View (ringkas ~132px untuk selesai/terkunci; padding 12px, radius 14px, gap 10px) */}
            <div className="md:hidden space-y-[10px]">
              {displayedPatients.map((patient) => {
                const age = formatPatientAge(patient.umurKorban);
                const animalInfo = getAnimalConditionInfo(patient);
                const statusBadge = getEffectiveStatusBadge(patient);
                const notifBadge = checkPatientNotificationBadge(patient);
                const access = evaluatePatientCorrectionAccess(patient, currentUser);
                const obsDay = access.progressDays;
                const percent = Math.min(100, Math.round((obsDay / 14) * 100));
                const isMenuOpen = openCardMenuId === patient.id_kasus;
                const isEffectivelyLocked = !access.canEdit || (access.isExpired && !access.isUnlockedByAdmin);
                const showProgressBar = !(access.isCompleted && (isEffectivelyLocked || (obsDay >= 14 && access.isExpired && !access.isUnlockedByAdmin)));

                // Badge kanan atas selalu menampilkan status klinis; status Terkunci hanya teks kecil di baris waktu
                const mobileBadgeText = animalInfo.isAbnormal
                  ? getCompactMobileStatusLabel(statusBadge.label)
                  : notifBadge.isDue
                  ? "Jatuh Tempo"
                  : getCompactMobileStatusLabel(statusBadge.label);
                const mobileBadgeClass = animalInfo.isAbnormal
                  ? statusBadge.className
                  : notifBadge.isDue
                  ? "bg-amber-100 text-amber-900 border-amber-300"
                  : statusBadge.className;

                const incidentShort = access.incidentYmd ? formatDayMonthIndo(access.incidentYmd) : "";
                const deadlineShort = access.effectiveDeadlineYmd ? formatDayMonthIndo(access.effectiveDeadlineYmd) : "";
                const deadlineFull = access.effectiveDeadlineYmd ? formatShortIndoDate(access.effectiveDeadlineYmd) : "";

                let compactTimeLine = "";
                let compactTimeTone = "text-slate-600";
                if (isEffectivelyLocked && access.isExpired) {
                  compactTimeLine = deadlineFull
                    ? `Terkunci • koreksi berakhir ${deadlineFull}`
                    : "Terkunci • masa koreksi berakhir";
                  compactTimeTone = "text-slate-600";
                } else if (access.statusBadgeType === "missing_date") {
                  compactTimeLine = "Tanggal kejadian belum diisi";
                  compactTimeTone = "text-amber-700 font-semibold";
                } else if (access.isUnlockedByAdmin && access.unlockInfo) {
                  compactTimeLine = `Dibuka s.d. ${formatDayMonthIndo(access.unlockInfo.untilYmd)} oleh ${access.unlockInfo.by}`;
                  compactTimeTone = "text-emerald-700 font-semibold";
                } else if (access.isCompleted && (access.statusBadgeType === "window_open" || access.statusBadgeType === "last_day")) {
                  const sisaText = access.remainingDays === 0 ? "hari terakhir" : `sisa ${access.remainingDays} hari`;
                  compactTimeLine = `${incidentShort ? `Kejadian ${incidentShort} • ` : ""}Koreksi s.d. ${deadlineShort} • ${sisaText}`;
                  compactTimeTone = "text-amber-800 font-semibold";
                } else if (incidentShort) {
                  compactTimeLine = `Kejadian ${incidentShort}${!access.isCompleted ? ` • Hari ke-${obsDay}/14` : ""}`;
                  compactTimeTone = "text-slate-600";
                }

                return (
                  <div
                    key={patient.id_kasus}
                    className="rounded-[14px] border border-slate-200 bg-white p-3.5 relative shadow-2xs"
                  >
                    {/* Baris 1: Nama pasien 15px (maks 2 baris, tanpa diperbesar) + Menu 3 titik */}
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <h4 className="text-[15px] font-bold text-slate-900 leading-[1.3] line-clamp-2 break-words flex-1 min-w-0">
                        {patient.namaKorban && patient.namaKorban.trim()
                          ? patient.namaKorban
                          : "Nama belum diisi"}
                      </h4>

                      <div className="relative shrink-0 -mr-2 -mt-2">
                        <button
                          id={`btn-card-menu-${patient.id_kasus}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenCardMenuId(isMenuOpen ? null : patient.id_kasus);
                          }}
                          className="w-[44px] h-[44px] min-w-[44px] min-h-[44px] rounded-xl hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                          aria-label="Menu lainnya"
                          aria-expanded={isMenuOpen}
                        >
                          <MoreVertical size={18} />
                        </button>

                        {isMenuOpen && (
                          <div
                            className="absolute right-1 top-full mt-0 z-30 w-52 rounded-xl border border-slate-200 bg-white shadow-xl py-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              id={`btn-edit-full-mob-${patient.id_kasus}`}
                              type="button"
                              onClick={() => {
                                setOpenCardMenuId(null);
                                requestEditPatient(patient, "form");
                              }}
                              className={`w-full px-3.5 py-2.5 text-left text-[15px] font-bold flex items-center gap-2.5 cursor-pointer min-h-[46px] ${
                                access.canEdit
                                  ? "text-blue-700 hover:bg-blue-50"
                                  : "text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              {access.canEdit ? (
                                <Edit3 size={16} className="shrink-0" />
                              ) : (
                                <Lock size={16} className="shrink-0" />
                              )}
                              <span>Form PE</span>
                            </button>

                            {onPrintPatientCase && (
                              <button
                                id={`btn-print-patient-mob-${patient.id_kasus}`}
                                type="button"
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  onPrintPatientCase(patient);
                                }}
                                className="w-full px-3.5 py-2.5 text-left text-[15px] font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer min-h-[46px]"
                              >
                                <Printer size={16} className="shrink-0" />
                                <span>Cetak</span>
                              </button>
                            )}

                            {isAdminKoordinator && access.isExpired && (
                              <button
                                id={`btn-unlock-7d-mob-${patient.id_kasus}`}
                                type="button"
                                disabled={unlockingPatientId === patient.id_kasus}
                                onClick={() => {
                                  setOpenCardMenuId(null);
                                  handleAdminUnlock7Days(patient);
                                }}
                                className="w-full px-3.5 py-2.5 text-left text-[15px] font-bold text-indigo-700 hover:bg-indigo-50 flex items-center gap-2.5 cursor-pointer disabled:opacity-50 min-h-[46px]"
                              >
                                <Unlock size={16} className="shrink-0" />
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
                                className="w-full px-3.5 py-2.5 text-left text-[15px] font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer border-t border-slate-100 mt-1 pt-2.5 min-h-[46px]"
                              >
                                <Trash2 size={16} className="shrink-0" />
                                <span>Hapus Data</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Baris 2: Badge status klinis pada baris sendiri di bawah nama (tidak terpotong) */}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[13px] font-bold border leading-snug whitespace-normal break-words max-w-full ${mobileBadgeClass}`}
                      >
                        {mobileBadgeText}
                      </span>
                      {(() => {
                        const dq = getPatientDataQualityIssues(patient);
                        if (!dq.needsCheck) return null;
                        const isOpen = expandedDataCheckId === patient.id_kasus;
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedDataCheckId(isOpen ? null : patient.id_kasus);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[12px] font-bold border bg-amber-50 text-amber-900 border-amber-300 leading-snug cursor-pointer"
                            aria-expanded={isOpen}
                          >
                            <AlertTriangle size={12} className="shrink-0 text-amber-700" />
                            <span>Perlu Cek Data</span>
                          </button>
                        );
                      })()}
                    </div>
                    {(() => {
                      if (expandedDataCheckId !== patient.id_kasus) return null;
                      const dq = getPatientDataQualityIssues(patient);
                      if (!dq.needsCheck) return null;
                      return (
                        <div className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[13px] text-amber-900 leading-snug">
                          <ul className="list-disc list-inside space-y-0.5">
                            {dq.reasons.map((r, idx) => (
                              <li key={idx}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      );
                    })()}

                    {/* Baris 3: ID kasus minimal 13.5px monospace slate-600 */}
                    <div className="font-mono text-[13.5px] font-semibold text-slate-600 leading-[1.4] whitespace-normal break-all mt-1.5">
                      {patient.id_kasus}
                    </div>

                    {/* Baris 4: Umur • Kelurahan • Spesies minimal 15px line-height 1.45 */}
                    <p className="text-[15px] text-slate-700 leading-[1.45] whitespace-normal break-words mt-1.5">
                      <span className={age.isMissing ? "text-amber-700 font-semibold" : ""}>
                        {age.text}
                      </span>
                      {" • "}
                      <span className="font-semibold text-slate-900">{formatPatientKelurahan(patient.kelurahan)}</span>
                      {" • "}
                      <span>{patient.spesiesHPR || "HPR belum diisi"}</span>
                    </p>

                    {/* Baris 5: Info waktu ringkas minimal 14px slate-600 */}
                    {compactTimeLine && (
                      <div className={`text-[14px] leading-[1.45] whitespace-normal break-words mt-1 flex items-start gap-1.5 ${compactTimeTone}`}>
                        {isEffectivelyLocked && access.isExpired && (
                          <Lock size={14} className="shrink-0 mt-1" />
                        )}
                        <span className="min-w-0">{compactTimeLine}</span>
                      </div>
                    )}

                    {/* Progress bar HANYA untuk observasi aktif atau masa koreksi (sembunyi jika selesai & terkunci) */}
                    {showProgressBar && (
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              animalInfo.isAbnormal
                                ? animalInfo.barClassName
                                : obsDay >= 14 || access.isCompleted
                                ? "bg-emerald-500"
                                : "bg-blue-600"
                            }`}
                            style={{ width: `${access.isIncidentDateMissing ? 0 : percent}%` }}
                          />
                        </div>
                        <span className="text-[13.5px] font-bold text-slate-600 tabular-nums shrink-0">
                          {access.isIncidentDateMissing ? "-" : `${obsDay}/14 (${percent}%)`}
                        </span>
                      </div>
                    )}

                    {/* Tombol Aksi: tinggi minimal 44px, teks 15px */}
                    <div className="flex items-center gap-2 mt-2.5">
                      {!isEffectivelyLocked ? (
                        <>
                          <button
                            type="button"
                            onClick={() => requestEditPatient(patient, "update")}
                            className="w-[60%] h-[44px] min-h-[44px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-[15px] font-bold transition shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Activity size={16} className="shrink-0" />
                            <span>Update</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPatientForDetail(patient)}
                            className="w-[40%] h-[44px] min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.99] text-slate-800 border border-slate-200 text-[15px] font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Eye size={16} className="shrink-0" />
                            <span>Detail</span>
                          </button>
                        </>
                      ) : isAdminKoordinator && access.isExpired ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setLockedModalInfo({ patient, access })}
                            className="w-[62%] min-h-[44px] py-2 px-2.5 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.99] text-slate-700 border border-slate-300 text-[14px] font-bold leading-tight transition flex items-center justify-center gap-1.5 cursor-pointer text-center"
                          >
                            <Unlock size={15} className="shrink-0 text-slate-600" />
                            <span>Lihat / Buka Kunci</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPatientForDetail(patient)}
                            className="w-[38%] h-[44px] min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.99] text-slate-800 border border-slate-200 text-[15px] font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Eye size={16} className="shrink-0" />
                            <span>Detail</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedPatientForDetail(patient)}
                          className="w-full h-[44px] min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.99] text-slate-800 border border-slate-200 text-[15px] font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Eye size={16} className="shrink-0" />
                          <span>Detail</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      )}

      {/* 4b. Bagian Terpisah: Data Belum Lengkap (tidak dicampur ke daftar utama & statistik) */}
      {(incompleteRegionList.length > 0 || quickFilter === "incomplete") && (
        <section
          id="section-incomplete-patients"
          className="rounded-[14px] sm:rounded-2xl border border-amber-300 bg-amber-50/40 shadow-xs overflow-hidden"
        >
          <button
            id="btn-toggle-incomplete-section"
            type="button"
            onClick={() => setIsIncompleteOpen((prev) => !prev)}
            className="w-full px-3 py-2.5 sm:px-4 sm:py-3.5 bg-amber-50 hover:bg-amber-100/70 transition flex items-center justify-between gap-2 text-left cursor-pointer min-h-[44px] sm:min-h-[52px]"
            aria-expanded={isIncompleteOpen}
          >
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <AlertTriangle size={16} className="text-amber-700 shrink-0 sm:w-[18px] sm:h-[18px]" />
              <div className="min-w-0">
                <h3 className="text-[15px] sm:text-sm font-bold text-amber-950 leading-snug whitespace-normal sm:truncate">
                  <span className="sm:hidden">Data Belum Lengkap ({incompleteRegionList.length})</span>
                  <span className="hidden sm:inline">
                    Data Belum Lengkap ({incompleteRegionList.length}) - perlu dilengkapi atau dihapus Admin
                  </span>
                </h3>
                <p className="hidden sm:block text-[11px] text-amber-800/90 mt-0.5">
                  Tidak dihitung dalam statistik Total, Observasi Aktif, Perlu Follow-up VAR, maupun Selesai.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 sm:bg-transparent border border-amber-300 sm:border-0 px-2.5 sm:px-0 py-1.5 sm:py-0 text-[13.5px] sm:text-xs font-bold text-amber-900 sm:text-amber-800 shrink-0 whitespace-nowrap">
              <span className="sm:hidden">{isIncompleteOpen ? "Tutup" : "Buka"}</span>
              {isIncompleteOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </span>
          </button>

          {isIncompleteOpen && (
            <div className="divide-y divide-amber-200/70 border-t border-amber-200 bg-white">
              {incompleteRegionList.length === 0 ? (
                <div className="p-4 sm:p-5 text-center text-[14px] sm:text-xs font-medium text-slate-600 sm:text-slate-500">
                  Tidak ada data belum lengkap pada wilayah atau kata kunci saat ini.
                </div>
              ) : (
                incompleteRegionList.map((patient) => {
                  const reasons = getIncompleteReasons(patient);
                  const entryDate = getEntryDateDisplay(patient);
                  return (
                    <div
                      key={patient.id_kasus}
                      id={`incomplete-card-${patient.id_kasus}`}
                      className="p-3 sm:p-4 space-y-2 sm:space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-mono text-[13.5px] sm:text-[12px] font-bold text-slate-800 sm:text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded inline-block break-all whitespace-normal max-w-full">
                              {patient.id_kasus || "Tanpa ID"}
                            </span>
                            <span className="text-[14px] sm:text-[12px] text-slate-600 whitespace-normal">
                              {entryDate} • <span className="font-semibold text-slate-800">{formatPatientKelurahan(patient.kelurahan)}</span>
                            </span>
                          </div>
                        </div>

                        <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10.5px] font-bold whitespace-nowrap shrink-0">
                          Belum Lengkap
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="hidden sm:inline text-[11px] font-semibold text-slate-600">Field kosong:</span>
                        {reasons.map((r) => (
                          <span
                            key={r}
                            className="inline-flex items-center px-2 py-1 rounded-md bg-rose-50 text-rose-800 border border-rose-200 text-[13px] sm:text-[11px] font-bold leading-tight"
                          >
                            {r}
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-row items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => requestEditPatient(patient, "form")}
                          className="flex-1 sm:flex-none h-[44px] min-h-[44px] sm:h-auto sm:min-h-0 px-3 sm:px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[15px] sm:text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 size={15} className="shrink-0" />
                          <span className="sm:hidden">Lengkapi</span>
                          <span className="hidden sm:inline">Lengkapi lewat Form PE</span>
                        </button>

                        {canDelete && (
                          <button
                            id={`btn-delete-incomplete-${patient.id_kasus}`}
                            type="button"
                            onClick={() => setSelectedPatientForDelete(patient)}
                            className="h-[44px] min-h-[44px] sm:h-auto sm:min-h-0 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[15px] sm:text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Trash2 size={15} className="shrink-0" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      )}

      {/* 5. Panduan Pengisian PE GHPR Sananwetan (ringkas 1 baris di HP saat tertutup) */}
      <FillingGuideExampleSection
        defaultOpen={false}
        compactOnMobile={true}
        id="panduan-pengisian-monitoring"
      />

      {/* Tombol Mengambang + Input Pasien Baru Khusus Admin di HP (aman di atas safe-area) */}
      {isAdminUser && (
        <button
          id="btn-fab-new-patient-mobile"
          type="button"
          onClick={onNewInputCase}
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 z-30 sm:hidden h-14 w-14 rounded-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-xl flex items-center justify-center transition cursor-pointer ring-4 ring-white"
          aria-label="Input Pasien Baru"
          title="Input Pasien Baru"
        >
          <Plus size={26} strokeWidth={2.75} />
        </button>
      )}

      {/* Sheet Filter & Urut Khusus HP (gabung Kelurahan, Status, Urut) */}
      {isFilterSheetOpen && (
        <div
          id="mobile-filter-sort-sheet"
          className="fixed inset-0 z-[90] sm:hidden bg-slate-900/55 backdrop-blur-xs flex items-end animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFilterSheetOpen(false);
          }}
        >
          <div className="w-full rounded-t-3xl bg-white shadow-2xl border-t border-slate-200 p-4 pb-6 space-y-4 animate-in slide-in-from-bottom duration-200">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="text-[16px] font-bold text-slate-900 flex items-center gap-2">
                <SlidersHorizontal size={17} className="text-blue-600" />
                <span>Filter & Urutkan</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsFilterSheetOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
                aria-label="Tutup panel filter"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Kelurahan */}
              <div className="space-y-1.5">
                <label
                  htmlFor="mobile-filter-kelurahan"
                  className="text-[15px] font-bold text-slate-800 block"
                >
                  Wilayah Domisili
                </label>
                {currentUser?.isKoordinator ? (
                  <select
                    id="mobile-filter-kelurahan"
                    value={selectedKelurahanFilter}
                    onChange={(e) => setSelectedKelurahanFilter(e.target.value)}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-[16px] font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Semua">Semua Kelurahan (7 Wilayah)</option>
                    {KELURAHAN_LIST.map((kel) => (
                      <option key={kel} value={kel}>
                        Kel. {kel}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="min-h-[48px] rounded-xl border border-blue-200 bg-blue-50 px-3 flex items-center gap-2 text-[15px] font-bold text-blue-800">
                    <ShieldCheck size={16} className="text-blue-600 shrink-0" />
                    <span>Kel. {currentUser?.kelurahan || ""}</span>
                  </div>
                )}
              </div>

              {/* Status Pemantauan */}
              <div className="space-y-1.5">
                <label
                  htmlFor="mobile-filter-status"
                  className="text-[15px] font-bold text-slate-800 block"
                >
                  Status Pemantauan
                </label>
                <select
                  id="mobile-filter-status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    if (quickFilter === "incomplete") setQuickFilter("all");
                  }}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-[16px] font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Dalam Pemantauan (Aktif)">Dalam Pemantauan (Aktif)</option>
                  <option value="Perlu Follow-up VAR">Perlu Follow-up VAR</option>
                  <option value="Selesai Observasi (14 Hari)">Selesai Observasi (14 Hari)</option>
                  <option value="Dirujuk / Perawatan Lanjut">Dirujuk / Perawatan Lanjut</option>
                </select>
              </div>

              {/* Urutkan */}
              <div className="space-y-1.5">
                <label
                  htmlFor="mobile-sort-select"
                  className="text-[15px] font-bold text-slate-800 block"
                >
                  Urutkan Daftar
                </label>
                <select
                  id="mobile-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "priority" | "newest" | "oldest" | "name_asc")}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-[16px] font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="priority">Prioritas (Risiko & Hari Obs. Tertinggi)</option>
                  <option value="newest">Terbaru</option>
                  <option value="oldest">Terlama</option>
                  <option value="name_asc">Nama A-Z</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedKelurahanFilter(currentUser?.isKoordinator ? "Semua" : (currentUser?.kelurahan || "Semua"));
                  setStatusFilter("Semua");
                  setQuickFilter("all");
                  setSortBy("priority");
                  setIsFilterSheetOpen(false);
                }}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[15px] font-bold transition cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setIsFilterSheetOpen(false)}
                className="flex-[1.5] min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[15px] font-bold transition shadow-xs cursor-pointer"
              >
                Terapkan
              </button>
            </div>
          </div>
        </div>
      )}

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
                  : `Pasien ini berdomisili di Kel. ${lockedModalInfo.access.domisiliKelurahan || "-"}. Anda hanya dapat mengedit data pasien sesuai wilayah tugas Anda (Kel. ${currentUser?.kelurahan || "-"}).`}
              </p>
              {lockedModalInfo.access.blockReason === "expired" && lockedModalInfo.access.effectiveDeadlineYmd && (
                <p className="text-[11px] font-semibold text-slate-500">
                  Batas koreksi berakhir: {formatShortIndoDate(lockedModalInfo.access.effectiveDeadlineYmd)} pukul 23.59 WIB
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              {lockedModalInfo.access.isExpired && isAdminKoordinator ? (
                <>
                  <button
                    id="btn-modal-admin-unlock-7d"
                    type="button"
                    disabled={unlockingPatientId === lockedModalInfo.patient.id_kasus}
                    onClick={() => {
                      const target = lockedModalInfo.patient;
                      setLockedModalInfo(null);
                      handleAdminUnlock7Days(target);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    <Unlock size={15} className="shrink-0" />
                    <span>Buka Kunci 7 Hari</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = lockedModalInfo.patient;
                      setLockedModalInfo(null);
                      setSelectedPatientForDetail(target);
                    }}
                    className="sm:w-28 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-bold transition cursor-pointer"
                  >
                    Lihat Detail
                  </button>
                </>
              ) : (
                lockedModalInfo.access.blockReason === "expired" && (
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
                )
              )}
              <button
                type="button"
                onClick={() => setLockedModalInfo(null)}
                className={`${(lockedModalInfo.access.blockReason === "expired" || (lockedModalInfo.access.isExpired && isAdminKoordinator)) ? "sm:w-24" : "w-full"} py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer`}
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
              Apakah Anda yakin ingin keluar dari akun <span className="font-bold text-slate-800">{currentUser?.nama || "Petugas"}</span>? Anda akan dialihkan ke layar login petugas.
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
