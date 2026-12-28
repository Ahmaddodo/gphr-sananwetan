import React, { useState, useEffect, useRef } from "react";
import {
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  Calendar,
  User,
  MapPin,
  Activity,
  Syringe,
  Save,
  PlusCircle,
  FileText,
  Shield,
  Edit3,
  Trash2,
  Check,
  Dog,
  HeartPulse,
  History,
  Loader2,
  RefreshCw,
  Building2,
  Lock,
  ChevronDown
} from "lucide-react";
import {
  PatientMonitoringItem,
  StatusPemantauanPasien,
  StatusHewanObservasi,
  UserAccessProfile,
  VarDoseItem,
  MonitoringDailyLog,
  SubmissionPayload
} from "../types";
import {
  addPatientMonitoringLog,
  upsertPatient,
  normalizeDateToIso,
  calculateObservationDay,
  parseChronologicalLogs,
  deduplicateAndSortLogs,
  serializeDailyLogs,
  serializeVarDose
} from "../lib/patientMonitoring";
import { sendToAppsScript, DEFAULT_WEB_APP_URL } from "../lib/googleSheets";
import { addToOfflineQueue, isAppOnline } from "../lib/offlineSyncService";
import { getWebAppUrl } from "../lib/config";
import { DEFAULT_PELAKSANA_NAMA, DEFAULT_PELAKSANA_NIP } from "./SignatureData";
import {
  applyCorrectionMetadata,
  evaluatePatientCorrectionAccess,
  formatShortIndoDate,
  formatWibDateTime,
  getUserRoleLabel,
  OBSERVATION_DAYS,
  STATUS_SELESAI_OBSERVASI
} from "../lib/correctionWindow";

interface PatientUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: PatientMonitoringItem | null;
  currentUser: UserAccessProfile;
  onPatientUpdated: (updated: PatientMonitoringItem) => void;
  onOpenFullFormEdit: (patient: PatientMonitoringItem) => void;
  webAppUrl?: string;
}

function formatCleanAge(raw?: string | number | null): string {
  if (raw === null || raw === undefined) return "";
  const str = String(raw).trim();
  if (!str || str === "-") return "";
  const lower = str.toLowerCase();
  const numMatch = str.match(/\d+(?:[.,]\d+)?/);
  if (!numMatch) return str.replace(/\b(tahun|thn|th)\b/gi, "").trim() || "";
  const num = numMatch[0];
  if (lower.includes("bulan") || lower.includes("bln")) return `${num} bulan`;
  if (lower.includes("hari")) return `${num} hari`;
  return `${num} tahun`;
}

function formatCleanGender(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === "-") return "";
  const lower = trimmed.toLowerCase();
  if (lower === "l" || lower.startsWith("laki")) return "Laki-laki";
  if (lower === "p" || lower.startsWith("perempuan") || lower === "wanita") return "Perempuan";
  return trimmed;
}

function formatIndoDateSafe(raw?: string | null): string {
  if (!raw) return "-";
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === "-") return "-";
  const isoMatch = trimmed.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return formatShortIndoDate(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`);
  }
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, "0");
    const mm = dmyMatch[2].padStart(2, "0");
    return formatShortIndoDate(`${dmyMatch[3]}-${mm}-${dd}`);
  }
  return trimmed;
}

const STATUS_PEMANTAUAN_OPTIONS: { value: StatusPemantauanPasien; label: string; activeClass: string }[] = [
  { value: "Dalam Pemantauan (Aktif)", label: "Dalam Pemantauan (Aktif)", activeClass: "bg-blue-600 text-white border-blue-600 shadow-xs" },
  { value: "Selesai Observasi (14 Hari)", label: "Selesai Observasi (14 Hari)", activeClass: "bg-emerald-600 text-white border-emerald-600 shadow-xs" },
  { value: "Perlu Follow-up VAR", label: "Perlu Follow-up VAR", activeClass: "bg-amber-600 text-white border-amber-600 shadow-xs" },
  { value: "Dirujuk / Perawatan Lanjut", label: "Dirujuk / Perawatan Lanjut", activeClass: "bg-indigo-600 text-white border-indigo-600 shadow-xs" },
  { value: "Meninggal Dunia (Kasus Rabies)", label: "Meninggal Dunia (Rabies)", activeClass: "bg-rose-700 text-white border-rose-700 shadow-xs" }
];

const STATUS_HEWAN_OPTIONS: { value: StatusHewanObservasi; label: string; activeClass: string }[] = [
  { value: "Sehat / Normal (Observasi)", label: "Sehat / Normal", activeClass: "bg-emerald-600 text-white border-emerald-600 shadow-xs" },
  { value: "Mati dalam 14 Hari", label: "Mati (≤14 Hari)", activeClass: "bg-rose-600 text-white border-rose-600 shadow-xs" },
  { value: "Hilang / Kabur", label: "Hilang / Kabur", activeClass: "bg-amber-600 text-white border-amber-600 shadow-xs" },
  { value: "Positif Rabies (FAT Lab)", label: "Positif Rabies (Lab)", activeClass: "bg-red-700 text-white border-red-700 shadow-xs" },
  { value: "Hewan Dieliminasi", label: "Dieliminasi", activeClass: "bg-slate-800 text-white border-slate-800 shadow-xs" }
];

const VAR_STATUS_OPTIONS: { value: VarDoseItem["status"]; label: string; activeClass: string }[] = [
  { value: "Belum Diberikan", label: "Belum Diberikan", activeClass: "bg-slate-700 text-white border-slate-700" },
  { value: "Terjadwal", label: "Terjadwal", activeClass: "bg-amber-600 text-white border-amber-600" },
  { value: "Sudah Diberikan", label: "Sudah Diberikan", activeClass: "bg-emerald-600 text-white border-emerald-600" },
  { value: "Tidak Perlu", label: "Tidak Perlu", activeClass: "bg-slate-500 text-white border-slate-500" }
];

export const PatientUpdateModal: React.FC<PatientUpdateModalProps> = ({
  isOpen,
  onClose,
  patient,
  currentUser,
  onPatientUpdated,
  onOpenFullFormEdit,
  webAppUrl
}) => {
  const [showPatientDetail, setShowPatientDetail] = useState<boolean>(false);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const modalContentRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const focusScrollTimerRef = useRef<number | null>(null);
  const viewportScrollTimerRef = useRef<number | null>(null);
  const [statusPemantauan, setStatusPemantauan] = useState<StatusPemantauanPasien>(
    patient?.statusPemantauan || "Dalam Pemantauan (Aktif)"
  );
  const [statusHewan, setStatusHewan] = useState<StatusHewanObservasi>(
    patient?.statusHewanObservasi || "Sehat / Normal (Observasi)"
  );
  const [hariObservasi, setHariObservasi] = useState<number>(
    typeof patient?.hariObservasiKe === "number" && Number.isFinite(patient.hariObservasiKe)
      ? Math.min(OBSERVATION_DAYS, Math.max(0, patient.hariObservasiKe))
      : 1
  );
  const [kondisiLuka, setKondisiLuka] = useState<string>(patient?.kondisiLuka || "");
  const [kondisiUmumKorban, setKondisiUmumKorban] = useState<string>(
    patient?.kondisiUmumKorban || patient?.kondisiKorban || patient?.fullData?.kondisiUmumKorban || patient?.fullData?.kondisiKorban || ""
  );
  const [lokasiLuka, setLokasiLuka] = useState<string>(patient?.lokasiLuka || patient?.fullData?.lokasiLuka || "");
  const [pertolonganPertama, setPertolonganPertama] = useState<string>(patient?.pertolonganPertama || patient?.fullData?.pertolonganPertama || "");
  const [tindakanKasus, setTindakanKasus] = useState<string>(patient?.tindakanKasus || patient?.fullData?.tindakanKasus || "");
  const [tanggalBerkunjungFaskes, setTanggalBerkunjungFaskes] = useState<string>(
    patient?.tanggalBerkunjungFaskes || patient?.fullData?.tanggalBerkunjungFaskes || ""
  );
  const [sumberLaporan, setSumberLaporan] = useState<string>(
    patient?.sumberLaporan || patient?.fullData?.sumberLaporan || ""
  );
  const [namaFaskes, setNamaFaskes] = useState<string>(
    patient?.namaFaskes || patient?.fullData?.namaFaskes || ""
  );
  const [kondisiHewanText, setKondisiHewanText] = useState<string>(patient?.kondisiHewan || "");
  const [rekomendasi, setRekomendasi] = useState<string>(patient?.rekomendasi || "");

  // VAR Doses state
  const [jadwalVAR, setJadwalVAR] = useState<{
    dosis0: VarDoseItem;
    dosis3: VarDoseItem;
    dosis7: VarDoseItem;
    dosis21?: VarDoseItem;
  }>(patient?.jadwalVAR || {
    dosis0: { tanggal: "", status: "Belum Diberikan" as const, lokasiPemberian: "", keterangan: "" },
    dosis3: { tanggal: "", status: "Belum Diberikan" as const, lokasiPemberian: "", keterangan: "" },
    dosis7: { tanggal: "", status: "Belum Diberikan" as const, lokasiPemberian: "", keterangan: "" },
    dosis21: { tanggal: "", status: "Belum Diberikan" as const, lokasiPemberian: "", keterangan: "" }
  });

  // Daily Logs state
  const [logsList, setLogsList] = useState<MonitoringDailyLog[]>(patient?.riwayatLog || []);
  const [showAddLog, setShowAddLog] = useState<boolean>(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);

  // Sub-form input states (Kosong saat pertama kali atau saat tambah baru)
  const [logTanggal, setLogTanggal] = useState<string>("");
  const [logHariKe, setLogHariKe] = useState<string>("");
  const [logKondisiKorban, setLogKondisiKorban] = useState<string>("");
  const [logStatusLuka, setLogStatusLuka] = useState<string>("");
  const [logKondisiHewan, setLogKondisiHewan] = useState<string>("");
  const [logSuhu, setLogSuhu] = useState<string>("");
  const [logTindakan, setLogTindakan] = useState<string>("");
  const [logCatatan, setLogCatatan] = useState<string>("");

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string>("");
  const [saveErrorMsg, setSaveErrorMsg] = useState<string>("");
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Helper reset seluruh inputan sub-form catatan harian menjadi benar-benar kosong/bersih
  const resetLogSubForm = () => {
    setEditingLogId(null);
    setLogTanggal("");
    setLogHariKe("");
    setLogKondisiKorban("");
    setLogStatusLuka("");
    setLogKondisiHewan("");
    setLogSuhu("");
    setLogTindakan("");
    setLogCatatan("");
  };

  useEffect(() => {
    if (patient) {
      setStatusPemantauan(patient.statusPemantauan);
      setStatusHewan(patient.statusHewanObservasi);
      const obsDay =
        typeof patient.hariObservasiKe === "number" && Number.isFinite(patient.hariObservasiKe)
          ? Math.min(OBSERVATION_DAYS, Math.max(0, patient.hariObservasiKe))
          : calculateObservationDay(patient);
      setHariObservasi(obsDay);
      setKondisiLuka(patient.kondisiLuka || "");
      setKondisiUmumKorban(patient.kondisiUmumKorban || patient.kondisiKorban || patient.fullData?.kondisiUmumKorban || patient.fullData?.kondisiKorban || "");
      setLokasiLuka(patient.lokasiLuka || patient.fullData?.lokasiLuka || "");
      setPertolonganPertama(patient.pertolonganPertama || patient.fullData?.pertolonganPertama || "");
      setTindakanKasus(patient.tindakanKasus || patient.fullData?.tindakanKasus || "");
      setTanggalBerkunjungFaskes(patient.tanggalBerkunjungFaskes || patient.fullData?.tanggalBerkunjungFaskes || "");
      setNamaFaskes((patient.namaFaskes || patient.fullData?.namaFaskes || "").trim());
      setSumberLaporan((patient.sumberLaporan || patient.fullData?.sumberLaporan || "").trim());
      setKondisiHewanText(patient.kondisiHewan || "");
      setRekomendasi(patient.rekomendasi || "");
      setJadwalVAR(patient.jadwalVAR || {
        dosis0: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
        dosis3: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
        dosis7: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
        dosis21: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" }
      });
      const parsedLogs = parseChronologicalLogs(patient);
      setLogsList(parsedLogs);
      setShowAddLog(false);
      setEditingLogId(null);
      resetLogSubForm();
      setSaveSuccessMsg("");
      setSaveErrorMsg("");
      setValidationErrors({});
      setShowPatientDetail(false);
    }
  }, [patient, isOpen]);

  // Geser kolom aktif ke area terlihat & sesuaikan tinggi modal saat keyboard HP muncul
  useEffect(() => {
    if (!isOpen) return;

    const clearViewportOverrides = () => {
      if (overlayRef.current) {
        overlayRef.current.style.height = "";
        overlayRef.current.style.top = "";
      }
      if (modalContentRef.current) {
        modalContentRef.current.style.height = "";
      }
    };

    const syncMobileViewport = () => {
      const overlay = overlayRef.current;
      const content = modalContentRef.current;
      if (!overlay || !content) return;

      if (window.innerWidth >= 640) {
        clearViewportOverrides();
        return;
      }

      const vv = window.visualViewport;
      if (vv) {
        overlay.style.height = `${vv.height}px`;
        overlay.style.top = `${vv.offsetTop}px`;
        content.style.height = "100%";
      } else {
        clearViewportOverrides();
      }

      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        scrollContainerRef.current?.contains(active) &&
        (active.tagName === "INPUT" || active.tagName === "SELECT" || active.tagName === "TEXTAREA") &&
        (active as HTMLInputElement).type !== "range"
      ) {
        if (viewportScrollTimerRef.current !== null) {
          window.clearTimeout(viewportScrollTimerRef.current);
        }
        viewportScrollTimerRef.current = window.setTimeout(() => {
          active.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
      }
    };

    syncMobileViewport();
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", syncMobileViewport);
      vv.addEventListener("scroll", syncMobileViewport);
    }
    window.addEventListener("resize", syncMobileViewport);

    return () => {
      if (vv) {
        vv.removeEventListener("resize", syncMobileViewport);
        vv.removeEventListener("scroll", syncMobileViewport);
      }
      window.removeEventListener("resize", syncMobileViewport);
      clearViewportOverrides();
      if (focusScrollTimerRef.current !== null) {
        window.clearTimeout(focusScrollTimerRef.current);
        focusScrollTimerRef.current = null;
      }
      if (viewportScrollTimerRef.current !== null) {
        window.clearTimeout(viewportScrollTimerRef.current);
        viewportScrollTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const handleFieldFocusCapture = (e: React.FocusEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.tagName !== "INPUT" &&
      target.tagName !== "SELECT" &&
      target.tagName !== "TEXTAREA"
    ) {
      return;
    }
    if ((target as HTMLInputElement).type === "range") return;

    if (focusScrollTimerRef.current !== null) {
      window.clearTimeout(focusScrollTimerRef.current);
    }
    focusScrollTimerRef.current = window.setTimeout(() => {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 250);
  };

  const handleClearAllVarDates = () => {
    setJadwalVAR({
      dosis0: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
      dosis3: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
      dosis7: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
      dosis21: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" }
    });
  };

  const handleAutoCalculateVarDates = () => {
    if (!patient) return;
    const baseDateStr = normalizeDateToIso(patient.waktuKejadian || patient.tglMulaiObservasi);
    setJadwalVAR({
      dosis0: { tanggal: baseDateStr, status: "Sudah Diberikan", lokasiPemberian: "Puskesmas Sananwetan (FKTP)" },
      dosis3: { tanggal: "", status: "Tidak Perlu", lokasiPemberian: "", keterangan: "Regimen standar VAR Dosis 0, 7, dan 21" },
      dosis7: { tanggal: normalizeDateToIso(baseDateStr, 7), status: "Terjadwal", lokasiPemberian: "Puskesmas Sananwetan (FKTP)" },
      dosis21: { tanggal: normalizeDateToIso(baseDateStr, 21), status: "Terjadwal", lokasiPemberian: "Puskesmas Sananwetan (FKTP)" }
    });
  };

  const handleUpdateVarDose = (
    doseKey: "dosis0" | "dosis3" | "dosis7" | "dosis21",
    field: keyof VarDoseItem,
    value: string
  ) => {
    setJadwalVAR((prev) => ({
      ...prev,
      [doseKey]: {
        ...prev[doseKey],
        [field]: value
      }
    }));
  };

  // Handler untuk Buka Form Catatan Baru (Membersihkan Form dari data sebelumnya secara tuntas)
  const handleOpenNewLogForm = () => {
    resetLogSubForm();
    setShowAddLog(true);
  };

  // Handler untuk Memulai Edit Catatan yang Sudah Ada
  const handleStartEditLog = (log: MonitoringDailyLog) => {
    const targetId = log.id || `log-${log.tanggal}-${log.hariKe}`;
    log.id = targetId;
    setEditingLogId(targetId);
    setLogTanggal(log.tanggal || "");
    setLogHariKe(log.hariKe ? String(log.hariKe) : "");
    setLogKondisiKorban(log.kondisiKorban || "");
    setLogStatusLuka(log.statusLuka || "");
    setLogKondisiHewan(log.kondisiHewan || "");
    setLogSuhu((log.suhuTubuh || "").replace(" °C", "").replace("°C", "").trim() || "36.5");
    setLogTindakan(log.tindakanDilakukan || "");
    setLogCatatan(log.catatanKhusus || "");
    setShowAddLog(true);
  };

  // Handler untuk Menyimpan Catatan Baru atau Perubahan Edit ke logsList
  const handleSaveLogItem = () => {
    if (!patient) return;

    const chosenDate = logTanggal || new Date().toISOString().slice(0, 10);
    const chosenHari = Number(logHariKe) > 0 ? Number(logHariKe) : (hariObservasi || 1);
    const formattedSuhu = logSuhu.trim() ? (logSuhu.includes("°C") ? logSuhu.trim() : `${logSuhu.trim()} °C`) : "";

    if (editingLogId) {
      // Update item yang sedang diedit
      setLogsList((prev) =>
        prev.map((item) => {
          const itemId = item.id || `log-${item.tanggal}-${item.hariKe}`;
          if (itemId === editingLogId || item.id === editingLogId) {
            return {
              ...item,
              id: item.id || editingLogId,
              tanggal: chosenDate,
              hariKe: chosenHari,
              petugasNama: currentUser.nama || item.petugasNama,
              petugasNIP: currentUser.nip || item.petugasNIP,
              kondisiKorban: logKondisiKorban,
              statusLuka: logStatusLuka,
              kondisiHewan: logKondisiHewan,
              suhuTubuh: formattedSuhu,
              tindakanDilakukan: logTindakan,
              catatanKhusus: logCatatan
            };
          }
          return item;
        })
      );
    } else {
      // Tambah item catatan baru
      const newLog: MonitoringDailyLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tanggal: chosenDate,
        hariKe: chosenHari,
        petugasNama: currentUser.nama,
        petugasNIP: currentUser.nip,
        kelurahan: patient.kelurahan,
        kondisiKorban: logKondisiKorban,
        statusLuka: logStatusLuka,
        kondisiHewan: logKondisiHewan,
        suhuTubuh: formattedSuhu,
        tindakanDilakukan: logTindakan,
        catatanKhusus: logCatatan
      };
      // Terapkan deduplikasi cerdas agar tidak ada duplikasi record pada hari/tanggal yang sama
      setLogsList((prev) => deduplicateAndSortLogs([...prev, newLog]));
    }

    if (logStatusLuka && !kondisiLuka) setKondisiLuka(logStatusLuka);
    if (logKondisiHewan && !kondisiHewanText) setKondisiHewanText(logKondisiHewan);
    if (chosenHari > Number(hariObservasi)) setHariObservasi(chosenHari);

    // Reset dan tutup form catatan secara bersih
    resetLogSubForm();
    setShowAddLog(false);
  };

  // Handler untuk Menghapus Catatan
  const handleDeleteLogItem = (targetLog: MonitoringDailyLog, index: number) => {
    const targetId = targetLog.id || `log-${targetLog.tanggal}-${targetLog.hariKe}`;
    if (window.confirm(`Apakah Anda yakin ingin menghapus catatan hari ke-${targetLog.hariKe} (${targetLog.tanggal})?`)) {
      setLogsList((prev) => prev.filter((item, idx) => {
        const itemId = item.id || `log-${item.tanggal}-${item.hariKe}`;
        return itemId !== targetId && item.id !== targetId && idx !== index;
      }));
      if (editingLogId === targetId) {
        resetLogSubForm();
        setShowAddLog(false);
      }
    }
  };

  const handleSaveAllUpdates = async () => {
    if (!patient || isSaving) return;

    setSaveSuccessMsg("");
    setSaveErrorMsg("");

    // Validasi ulang hak akses domisili & batas masa koreksi 7 hari sebelum menyimpan
    const accessCheck = evaluatePatientCorrectionAccess(patient, currentUser);
    if (!accessCheck.canEdit) {
      const msg =
        accessCheck.blockReason === "wrong_domicile"
          ? `Akses ditolak: Anda hanya dapat memperbarui pasien domisili Kel. ${currentUser.kelurahan}. Data di Spreadsheet tidak berubah.`
          : "Masa koreksi 7 hari setelah selesai observasi sudah berakhir. Hubungi Admin/Koordinator untuk membuka kunci data pasien ini. Data di Spreadsheet tidak berubah.";
      setSaveErrorMsg(msg);
      const contentEl = document.getElementById("patient-update-modal-scroll");
      if (contentEl) contentEl.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const errors: Record<string, string> = {};
    if (!statusPemantauan) errors.statusPemantauan = "Wajib dipilih";
    if (!statusHewan) errors.statusHewan = "Wajib dipilih";
    if (!kondisiLuka || !kondisiLuka.trim()) errors.kondisiLuka = "Wajib pilih kondisi luka korban";
    if (!kondisiHewanText || !kondisiHewanText.trim()) errors.kondisiHewanText = "Wajib isi catatan kondisi hewan";

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      setSaveErrorMsg("Mohon lengkapi isian bertanda bintang (*) sebelum menyimpan update pemantauan.");
      const contentEl = document.getElementById("patient-update-modal-scroll");
      if (contentEl) contentEl.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setValidationErrors({});
    setIsSaving(true);

    let updatedLogs = [...logsList];

    // Jika form log baru atau edit sedang terbuka saat menekan tombol Simpan Utama
    if (showAddLog) {
      const chosenDate = logTanggal || new Date().toISOString().slice(0, 10);
      const chosenHari = Number(logHariKe) > 0 ? Number(logHariKe) : (hariObservasi || 1);
      const formattedSuhu = logSuhu.trim() ? (logSuhu.includes("°C") ? logSuhu.trim() : `${logSuhu.trim()} °C`) : "";
      if (editingLogId) {
        updatedLogs = updatedLogs.map((item) => {
          const itemId = item.id || `log-${item.tanggal}-${item.hariKe}`;
          if (itemId === editingLogId || item.id === editingLogId) {
            return {
              ...item,
              id: item.id || editingLogId,
              tanggal: chosenDate,
              hariKe: chosenHari,
              petugasNama: currentUser.nama || item.petugasNama,
              petugasNIP: currentUser.nip || item.petugasNIP,
              kondisiKorban: logKondisiKorban,
              statusLuka: logStatusLuka,
              kondisiHewan: logKondisiHewan,
              suhuTubuh: formattedSuhu,
              tindakanDilakukan: logTindakan,
              catatanKhusus: logCatatan
            };
          }
          return item;
        });
      } else if (logCatatan.trim() || (logKondisiKorban.trim() && logKondisiKorban !== "Kondisi umum baik, tidak demam.") || (logTindakan.trim() && logTindakan !== "Pemantauan berkala & edukasi perawatan luka.")) {
        const newLog: MonitoringDailyLog = {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tanggal: chosenDate,
          hariKe: chosenHari,
          petugasNama: currentUser.nama,
          petugasNIP: currentUser.nip,
          kelurahan: patient.kelurahan,
          kondisiKorban: logKondisiKorban,
          statusLuka: logStatusLuka,
          kondisiHewan: logKondisiHewan,
          suhuTubuh: formattedSuhu,
          tindakanDilakukan: logTindakan,
          catatanKhusus: logCatatan
        };
        updatedLogs.push(newLog);
      }
    }

    // Pastikan log bersih, terurut, dan tidak ganda (1 entri per hari observasi)
    updatedLogs = deduplicateAndSortLogs(updatedLogs);

    const rawDailyText = serializeDailyLogs(updatedLogs);

    // Gunakan nilai slider Hari Observasi secara langsung (jangan timpa dengan 14 atau progressDays)
    const wasCompleted = patient.statusPemantauan === STATUS_SELESAI_OBSERVASI;
    const finalStatusPemantauan: StatusPemantauanPasien =
      wasCompleted && statusPemantauan === STATUS_SELESAI_OBSERVASI
        ? STATUS_SELESAI_OBSERVASI
        : statusPemantauan;
    const finalHariObservasi = Math.min(OBSERVATION_DAYS, Math.max(0, Number(hariObservasi) || 0));

    // Pertahankan tag buka kunci Admin dan catat koreksi terakhir di kolom Catatan Perkembangan Harian
    const existingCatatan =
      patient.catatanPerkembanganHarian ||
      patient.fullData?.catatanPerkembanganHarian ||
      "";
    const nowWibLabel = formatWibDateTime();
    const catatanLogText = applyCorrectionMetadata(
      rawDailyText || (existingCatatan !== "-" ? existingCatatan : ""),
      {
        unlock: accessCheck.unlockInfo,
        lastCorrection: wasCompleted
          ? {
              by: currentUser.nama,
              role: getUserRoleLabel(currentUser),
              at: nowWibLabel
            }
          : accessCheck.lastCorrection
      }
    );

    const lastUpdateTimestamp = new Date().toLocaleString("id-ID");
    const rawData: Record<string, any> = patient.fullData || {};

    // Jaga pemisahan tegas antara namaFaskes, sumberLaporan, dan sumberInfo
    const finalFaskes = namaFaskes.trim() || patient.namaFaskes || rawData.namaFaskes || "";
    const finalSumberLaporan = sumberLaporan.trim() || patient.sumberLaporan || rawData.sumberLaporan || "";
    const finalSumberInfo = String(rawData.sumberInfo || patient.sumberInfo || "").trim();

    // Jangan timpa nama & NIP pelaksana asli dengan DEFAULT_PELAKSANA_* kecuali memang kosong
    const resolvedPelaksanaNama = String(rawData.pelaksanaNama || "").trim() || String(patient.petugasPJ || "").trim() || DEFAULT_PELAKSANA_NAMA;
    const resolvedPelaksanaNIP = String(rawData.pelaksanaNIP || "").trim() || String(patient.nipPJ || "").trim() || DEFAULT_PELAKSANA_NIP;

    const cleanOrEmpty = (v: any): string => {
      if (v === null || v === undefined) return "";
      const s = String(v).trim();
      return s === "-" ? "" : s;
    };

    const resolvedKondisiUmum = cleanOrEmpty(kondisiUmumKorban);
    const resolvedLokasiLuka = cleanOrEmpty(lokasiLuka);
    const resolvedPertolongan = cleanOrEmpty(pertolonganPertama);
    const resolvedTindakanKasus = cleanOrEmpty(tindakanKasus);
    const resolvedTanggalKunjung = cleanOrEmpty(tanggalBerkunjungFaskes || patient.tanggalBerkunjungFaskes || rawData.tanggalBerkunjungFaskes);

    // Ambil suhu dan tanggal terakhir dari log kronologis (urut naik, jadi ambil yang paling belakang)
    let latestSuhu = "";
    let latestLogDate = "";
    for (let i = updatedLogs.length - 1; i >= 0; i--) {
      if (!latestSuhu) {
        const s = cleanOrEmpty(updatedLogs[i]?.suhuTubuh);
        if (s) latestSuhu = s;
      }
      if (!latestLogDate) {
        const d = cleanOrEmpty(updatedLogs[i]?.tanggal);
        if (d) latestLogDate = d;
      }
      if (latestSuhu && latestLogDate) break;
    }
    if (!latestSuhu) latestSuhu = cleanOrEmpty(patient.suhuTubuhTerkini || rawData.suhuTubuhTerkini);
    if (!latestLogDate) latestLogDate = cleanOrEmpty(patient.tanggalPemantauan || rawData.tanggalPemantauan);

    const resolvedPetugasPJMonitoring = currentUser.nama
      ? `${currentUser.nama}${currentUser.nip ? ` (${currentUser.nip})` : ""}`
      : cleanOrEmpty(patient.petugasPJ || rawData.petugasPJMonitoring);
    const resolvedNipPJMonitoring = cleanOrEmpty(currentUser.nip || patient.nipPJMonitoring || patient.nipPJ || rawData.nipPJMonitoring);

    const resolvedNikKorban = cleanOrEmpty(patient.nikKorban || rawData.nikKorban);
    const resolvedTandaTanganUrl = cleanOrEmpty(patient.tandaTanganUrl || rawData.tandaTanganUrl);
    const resolvedJenisTandaTangan = cleanOrEmpty(patient.jenisTandaTangan || rawData.jenisTandaTangan);
    const resolvedTandaTanganOtomatis =
      typeof patient.tandaTanganOtomatis === "boolean"
        ? patient.tandaTanganOtomatis
        : (typeof rawData.tandaTanganOtomatis === "boolean" ? rawData.tandaTanganOtomatis : undefined);

    const resolvedTanggalObservasi = cleanOrEmpty(latestLogDate || patient.tanggalObservasi || rawData.tanggalObservasi);

    const updatedItem: PatientMonitoringItem = {
      ...patient,
      tanggalBerkunjungFaskes: resolvedTanggalKunjung,
      namaFaskes: finalFaskes,
      sumberLaporan: finalSumberLaporan,
      sumberInfo: finalSumberInfo,
      statusPemantauan: finalStatusPemantauan,
      statusHewanObservasi: statusHewan,
      hariObservasiKe: finalHariObservasi,
      hariPemantauan: String(finalHariObservasi),
      tanggalPemantauan: latestLogDate,
      tanggalObservasi: resolvedTanggalObservasi,
      tglMulaiObservasi: accessCheck.incidentYmd || patient.tglMulaiObservasi || "",
      tglSelesaiObservasi: accessCheck.completionYmd || patient.tglSelesaiObservasi || "",
      kondisiLuka,
      kondisiUmumKorban: resolvedKondisiUmum,
      kondisiKorban: resolvedKondisiUmum,
      lokasiLuka: resolvedLokasiLuka,
      pertolonganPertama: resolvedPertolongan,
      tindakanKasus: resolvedTindakanKasus,
      kondisiHewan: kondisiHewanText,
      rekomendasi,
      jadwalVAR,
      riwayatLog: updatedLogs,
      catatanPerkembanganHarian: catatanLogText,
      petugasPJ: currentUser.nama || patient.petugasPJ || "",
      nipPJ: currentUser.nip || patient.nipPJ || "",
      nipPJMonitoring: resolvedNipPJMonitoring,
      suhuTubuhTerkini: latestSuhu,
      nikKorban: resolvedNikKorban,
      tandaTanganUrl: resolvedTandaTanganUrl,
      tandaTanganOtomatis: resolvedTandaTanganOtomatis,
      jenisTandaTangan: (resolvedJenisTandaTangan || undefined) as any,
      lastUpdated: lastUpdateTimestamp,
      fullData: {
        ...(patient.fullData || {}),
        tanggalBerkunjungFaskes: resolvedTanggalKunjung,
        namaFaskes: finalFaskes,
        sumberLaporan: finalSumberLaporan,
        sumberInfo: finalSumberInfo,
        pelaksanaNama: resolvedPelaksanaNama,
        pelaksanaNIP: resolvedPelaksanaNIP,
        kondisiLuka,
        kondisiUmumKorban: resolvedKondisiUmum,
        kondisiKorban: resolvedKondisiUmum,
        lokasiLuka: resolvedLokasiLuka,
        pertolonganPertama: resolvedPertolongan,
        tindakanKasus: resolvedTindakanKasus,
        kondisiHewan: kondisiHewanText,
        rekomendasi,
        statusPemantauan: finalStatusPemantauan,
        hariObservasiKe: finalHariObservasi,
        hariPemantauan: String(finalHariObservasi),
        tanggalPemantauan: latestLogDate,
        tanggalObservasi: resolvedTanggalObservasi,
        statusHewanObservasi: statusHewan,
        catatanPerkembanganHarian: catatanLogText,
        nikKorban: resolvedNikKorban,
        suhuTubuhTerkini: latestSuhu,
        nipPJMonitoring: resolvedNipPJMonitoring,
        tandaTanganUrl: resolvedTandaTanganUrl,
        tandaTanganOtomatis: resolvedTandaTanganOtomatis,
        jenisTandaTangan: (resolvedJenisTandaTangan || undefined) as any,
      } as any
    };

    // 1. Simpan ke Local Storage Monitoring
    upsertPatient(updatedItem);

    // 2. Siapkan Payload Update Komprehensif untuk Google Spreadsheet (tanpa fallback karangan)
    const var0Text = serializeVarDose(jadwalVAR?.dosis0);
    const var3Text = serializeVarDose(jadwalVAR?.dosis3);
    const var7Text = serializeVarDose(jadwalVAR?.dosis7);
    const var21Text = serializeVarDose(jadwalVAR?.dosis21);

    const rawUmurKorban = (() => {
      const v = cleanOrEmpty(patient.umurKorban || rawData.umurKorban);
      if (!v) return "";
      if (/\b(tahun|thn|th|bulan|bln|hari)\b/i.test(v)) return v;
      const digits = v.replace(/[^\d.,]/g, "");
      return digits ? `${digits} Tahun` : v;
    })();

    const rawUmurHewan = cleanOrEmpty((patient as any).umurHewan || rawData.umurHewan);
    const rawPakan = cleanOrEmpty((patient as any).pakan || rawData.pakan);
    const rawBiosekuriti = cleanOrEmpty((patient as any).biosekuriti || rawData.biosekuriti || rawData["Biosekuriti Kandang"]);
    const rawAsalHewan = cleanOrEmpty((patient as any).asalHewan || rawData.asalHewan);
    const rawSumberAir = cleanOrEmpty((patient as any).sumberAir || rawData.sumberAir);
    const rawTindakanMasyarakat = cleanOrEmpty((patient as any).tindakanMasyarakat || rawData.tindakanMasyarakat);
    const rawNoHpKorban = cleanOrEmpty(patient.noHpKorban || patient.kontakKorban || rawData.noHpKorban || rawData.kontakKorban);

    const rawKelKejadian = cleanOrEmpty(patient.kelurahanKejadian || rawData.kelurahan_final || rawData.kelurahan);
    const rawKecKejadian = cleanOrEmpty(patient.kecamatanKejadian || rawData.kecamatan_final || rawData.kecamatan);
    const rawKabKejadian = cleanOrEmpty(patient.kabupatenKotaKejadian || rawData.kabupatenKota_final || rawData.kabupatenKota);
    const rawProvKejadian = cleanOrEmpty(patient.provinsiKejadian || rawData.provinsi);

    const rawKelDom = cleanOrEmpty(patient.kelurahanDomisili || rawData.kelurahanDomisili);
    const rawKecDom = cleanOrEmpty(patient.kecamatanDomisili || rawData.kecamatanDomisili);
    const rawKabDom = cleanOrEmpty(patient.kabupatenKotaDomisili || rawData.kabupatenKotaDomisili);
    const rawProvDom = cleanOrEmpty(patient.provinsiDomisili || rawData.provinsiDomisili);

    const rawTanggalKejadian = cleanOrEmpty(patient.tanggalKejadian || rawData.tanggalKejadian);
    const rawJamKejadian = cleanOrEmpty(patient.jamKejadian || rawData.jamKejadian);
    const rawWaktuKejadian = cleanOrEmpty(patient.waktuKejadian || rawData.waktuKejadian);

    const updatePayload: SubmissionPayload = {
      id_kasus: patient.id_kasus,
      timestamp_submit: cleanOrEmpty(patient.timestamp_submit || rawData.timestamp_submit),
      waktuKejadian: rawWaktuKejadian,
      tanggalKejadian: rawTanggalKejadian,
      jamKejadian: rawJamKejadian,
      tanggalBerkunjungFaskes: resolvedTanggalKunjung,
      namaFaskes: finalFaskes,
      alamatKejadian: cleanOrEmpty(patient.alamatKejadian || rawData.alamatKejadian),
      kelurahan: rawKelKejadian,
      kelurahanCustom: cleanOrEmpty(rawData.kelurahanCustom),
      kelurahan_final: rawKelKejadian,
      kecamatan: rawKecKejadian,
      kecamatanCustom: cleanOrEmpty(rawData.kecamatanCustom),
      kecamatan_final: rawKecKejadian,
      kabupatenKota: rawKabKejadian,
      kabupatenKotaCustom: cleanOrEmpty(rawData.kabupatenKotaCustom),
      kabupatenKota_final: rawKabKejadian,
      provinsi: rawProvKejadian,
      sumberInfo: finalSumberInfo,
      kronologi: cleanOrEmpty((patient as any).kronologi || rawData.kronologi),
      spesiesHPR: cleanOrEmpty(patient.spesiesHPR || rawData.spesiesHPR),
      spesiesLain: cleanOrEmpty(rawData.spesiesLain),
      spesies_final: cleanOrEmpty(patient.spesiesHPR || rawData.spesies_final || rawData.spesiesHPR),
      ras: cleanOrEmpty(patient.rasHewan || rawData.ras),
      jkHewan: cleanOrEmpty(rawData.jkHewan),
      umurHewan: rawUmurHewan,
      satuanUmur: cleanOrEmpty(rawData.satuanUmur),
      metodePelihara: cleanOrEmpty(rawData.metodePelihara),
      asalHewan: rawAsalHewan,
      pakan: rawPakan,
      biosekuriti: rawBiosekuriti,
      sumberAir: rawSumberAir,
      kondisiHewan: cleanOrEmpty(kondisiHewanText),
      riwayatVaksin: cleanOrEmpty(rawData.riwayatVaksin),
      tanggalVaksin: cleanOrEmpty(rawData.tanggalVaksin),
      pemilikHewan: cleanOrEmpty(patient.pemilikHewan || rawData.pemilikHewan),
      alamatPemilik: cleanOrEmpty(patient.alamatPemilik || rawData.alamatPemilik),
      kontakPemilik: cleanOrEmpty(patient.kontakPemilik || rawData.kontakPemilik),
      namaKorban: cleanOrEmpty(patient.namaKorban),
      noHpKorban: rawNoHpKorban,
      nikKorban: resolvedNikKorban,
      umurKorban: rawUmurKorban,
      alamatKorban: cleanOrEmpty(patient.alamatKorban || rawData.alamatKorban),
      kelurahanDomisili: rawKelDom,
      kecamatanDomisili: rawKecDom,
      kabupatenKotaDomisili: rawKabDom,
      provinsiDomisili: rawProvDom,
      jkKorban: cleanOrEmpty(patient.jkKorban || rawData.jkKorban),
      kondisiKorban: resolvedKondisiUmum,
      kondisiUmumKorban: resolvedKondisiUmum,
      kondisiLuka: cleanOrEmpty(kondisiLuka),
      lokasiLuka: resolvedLokasiLuka,
      pertolonganPertama: resolvedPertolongan,
      detailPertolongan: cleanOrEmpty(patient.detailPertolongan || rawData.detailPertolongan),
      tindakanKasus: resolvedTindakanKasus,
      tindakanHPR: cleanOrEmpty(patient.tindakanHPR || rawData.tindakanHPR),
      tindakanMasyarakat: rawTindakanMasyarakat,
      rekomendasi: cleanOrEmpty(rekomendasi),
      sumberLaporan: finalSumberLaporan,
      timKetua: cleanOrEmpty(rawData.timKetua),
      timAnggota: cleanOrEmpty(rawData.timAnggota),
      tanggalPelaksanaan: cleanOrEmpty(rawData.tanggalPelaksanaan),
      pelaksanaNama: resolvedPelaksanaNama,
      pelaksanaNIP: resolvedPelaksanaNIP,
      tandaTanganUrl: resolvedTandaTanganUrl,
      tandaTanganOtomatis: resolvedTandaTanganOtomatis,
      jenisTandaTangan: (resolvedJenisTandaTangan || undefined) as any,
      statusPemantauan: finalStatusPemantauan,
      hariObservasi: finalHariObservasi,
      hariObservasiKe: finalHariObservasi,
      hariPemantauan: finalHariObservasi,
      tanggalPemantauan: latestLogDate,
      tanggalObservasi: resolvedTanggalObservasi,
      suhuTubuhTerkini: latestSuhu,
      statusHewanObservasi: statusHewan,
      jadwalVAR_0: var0Text,
      jadwalVAR_3: var3Text,
      jadwalVAR_7: var7Text,
      jadwalVAR_21: var21Text,
      catatanPerkembanganHarian: catatanLogText,
      petugasPJMonitoring: resolvedPetugasPJMonitoring,
      nipPJMonitoring: resolvedNipPJMonitoring,
      lastUpdated: lastUpdateTimestamp,
      // Header names untuk Google Spreadsheet
      "Tanggal Kejadian": rawTanggalKejadian,
      "Jam Kejadian": rawJamKejadian,
      "Tanggal Berkunjung ke Faskes": resolvedTanggalKunjung,
      "Nama Faskes": finalFaskes,
      "Sumber Laporan": finalSumberLaporan,
      "Sumber Informasi": finalSumberInfo,
      "Asal Hewan": rawAsalHewan,
      "Biosekuriti": rawBiosekuriti,
      "Pakan": rawPakan,
      "Sumber Air": rawSumberAir,
      "Umur Hewan": rawUmurHewan,
      "Umur Korban": rawUmurKorban,
      "NIK Korban": resolvedNikKorban,
      "Suhu Tubuh Terkini": latestSuhu,
      "NIP PJ Monitoring": resolvedNipPJMonitoring,
      "Tanda Tangan URL": resolvedTandaTanganUrl,
      "Jenis Tanda Tangan": resolvedJenisTandaTangan,
      "Alamat Kejadian": cleanOrEmpty(patient.alamatKejadian || rawData.alamatKejadian),
      "Kelurahan Kejadian": rawKelKejadian,
      "Kecamatan Kejadian": rawKecKejadian,
      "Kabupaten/Kota Kejadian": rawKabKejadian,
      "Provinsi Kejadian": rawProvKejadian,
      "Alamat Korban": cleanOrEmpty(patient.alamatKorban || rawData.alamatKorban),
      "Kelurahan Domisili": rawKelDom,
      "Kecamatan Domisili": rawKecDom,
      "Kabupaten/Kota Domisili": rawKabDom,
      "Provinsi Domisili": rawProvDom,
      "Kondisi Umum Korban": resolvedKondisiUmum,
      "Kondisi Korban": resolvedKondisiUmum,
      "Kondisi Luka": cleanOrEmpty(kondisiLuka),
      "Lokasi Luka": resolvedLokasiLuka,
      "Pertolongan Pertama": resolvedPertolongan,
      "Tindakan Kasus": resolvedTindakanKasus,
      "Tindakan terhadap HPR": cleanOrEmpty(patient.tindakanHPR || rawData.tindakanHPR),
      "Tindakan Masyarakat": rawTindakanMasyarakat,
      "Rekomendasi": cleanOrEmpty(rekomendasi),
      "Status Pemantauan": finalStatusPemantauan,
      "Hari Observasi": finalHariObservasi,
      "Hari Pemantauan": finalHariObservasi,
      "Tanggal Pemantauan": latestLogDate,
      "Tanggal Observasi": resolvedTanggalObservasi,
      "Status Hewan Observasi": statusHewan,
      "Jadwal VAR Dosis 0": var0Text,
      "Jadwal VAR Dosis 3": var3Text,
      "Jadwal VAR Dosis 7": var7Text,
      "Jadwal VAR Dosis 21": var21Text,
      "Catatan Perkembangan Harian": catatanLogText,
      "Petugas PJ Monitoring": resolvedPetugasPJMonitoring,
      "Terakhir Diperbarui": lastUpdateTimestamp,
      action: "update",
      is_update: true
    } as any;

    // 3. Update Riwayat Pengiriman Lokal
    try {
      const savedHistory = localStorage.getItem("ghpr_recorded_submissions") || "[]";
      const parsed = JSON.parse(savedHistory);
      const existingIdx = parsed.findIndex((item: any) => item.id_kasus === patient.id_kasus);
      if (existingIdx >= 0) {
        parsed[existingIdx] = {
          ...parsed[existingIdx],
          ...updatePayload,
          kondisiLuka: cleanOrEmpty(kondisiLuka),
          kondisiUmumKorban: resolvedKondisiUmum,
          kondisiKorban: resolvedKondisiUmum,
          lokasiLuka: resolvedLokasiLuka,
          pertolonganPertama: resolvedPertolongan,
          tindakanKasus: resolvedTindakanKasus,
          kondisiHewan: cleanOrEmpty(kondisiHewanText),
          rekomendasi: cleanOrEmpty(rekomendasi),
          timestamp_recorded: new Date().toISOString()
        };
      } else {
        parsed.unshift({
          ...updatePayload,
          kondisiLuka: cleanOrEmpty(kondisiLuka),
          kondisiUmumKorban: resolvedKondisiUmum,
          kondisiKorban: resolvedKondisiUmum,
          lokasiLuka: resolvedLokasiLuka,
          pertolonganPertama: resolvedPertolongan,
          tindakanKasus: resolvedTindakanKasus,
          timestamp_recorded: new Date().toISOString()
        });
      }
      localStorage.setItem("ghpr_recorded_submissions", JSON.stringify(parsed));
    } catch (e) {
      console.warn("Gagal update local submission history:", e);
    }

    // 4. Sinkronisasi Langsung ke Google Sheets / Google Apps Script atau Masuk Antrean Offline
    const targetUrl = (webAppUrl || getWebAppUrl() || DEFAULT_WEB_APP_URL || "").trim();
    let sheetSyncSuccess = false;
    const onlineNow = isAppOnline();

    if (!onlineNow) {
      // Tambahkan ke antrean offline jika sedang tanpa koneksi
      addToOfflineQueue({
        type: showAddLog && logCatatan.trim() ? "daily_log" : "update_var",
        caseId: patient.id_kasus,
        patientName: patient.namaKorban,
        kelurahan: patient.kelurahan,
        payload: updatePayload
      });
    } else if (targetUrl && targetUrl.includes("script.google.com")) {
      try {
        await sendToAppsScript(targetUrl, updatePayload, "update");
        sheetSyncSuccess = true;
      } catch (err: any) {
        console.warn("Sinkronisasi Apps Script gagal saat update, masuk antrean offline:", err);
        addToOfflineQueue({
          type: showAddLog && logCatatan.trim() ? "daily_log" : "update_var",
          caseId: patient.id_kasus,
          patientName: patient.namaKorban,
          kelurahan: patient.kelurahan,
          payload: updatePayload
        });
      }
    }

    onPatientUpdated(updatedItem);

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ghpr_patient_data_updated", { detail: { updatedItem } }));
    }

    if (sheetSyncSuccess) {
      setSaveSuccessMsg(`Terkirim ke Google Sheets, silakan Tarik Data untuk verifikasi.`);
    } else if (!onlineNow) {
      setSaveSuccessMsg(`Mode Offline: Pembaruan pasien disimpan ke memori lokal & antrean sinkronisasi. Otomatis terkirim saat online!`);
    } else {
      setSaveSuccessMsg(`Data pasien dan catatan harian diperbarui di sistem pemantauan lokal.`);
    }

    setIsSaving(false);
    setTimeout(() => {
      setSaveSuccessMsg("");
      onClose();
    }, 1500);
  };

  if (!isOpen || !patient) return null;

  const correctionInfo = evaluatePatientCorrectionAccess(patient, currentUser);
  const cleanAgeLabel = formatCleanAge(patient.umurKorban);
  const cleanGenderLabel = formatCleanGender(patient.jkKorban);
  const patientIdentitySummary = [
    patient.namaKorban,
    cleanAgeLabel,
    cleanGenderLabel
  ].filter(Boolean).join(" • ");
  const mobileSummaryParts = [
    `Kel. ${patient.kelurahanDomisili || patient.kelurahan || "-"}`,
    `${patient.spesiesHPR || "-"}${patient.rasHewan ? ` (${patient.rasHewan})` : ""}`,
    correctionInfo.isIncidentDateMissing
      ? "Tgl kejadian belum diisi"
      : `Hari ke-${correctionInfo.progressDays}/14`,
    !correctionInfo.isIncidentDateMissing && correctionInfo.completionYmd
      ? `Selesai ${formatShortIndoDate(correctionInfo.completionYmd)}`
      : ""
  ].filter(Boolean).join(" • ");

  return (
    <div
      ref={overlayRef}
      id="patient-update-modal-overlay"
      className="fixed inset-0 z-[80] flex items-stretch sm:items-center justify-center bg-slate-900/70 backdrop-blur-xs p-0 sm:p-4 overflow-hidden sm:overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalContentRef}
        id="patient-update-modal-content"
        className="relative w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-3xl bg-white rounded-none sm:rounded-2xl shadow-none sm:shadow-2xl border-0 sm:border sm:border-slate-200 overflow-hidden flex flex-col animate-in fade-in sm:zoom-in-95 duration-200"
      >
        {/* Header Modal — 2 baris ringkas di HP, tetap lengkap di desktop/tablet */}
        <div className="shrink-0 bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-900 text-white px-4 py-2.5 sm:px-6 sm:py-4 flex items-center justify-between gap-2 border-b border-blue-700">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="hidden sm:flex h-9 w-9 rounded-xl bg-white/15 border border-white/20 items-center justify-center text-blue-200 shrink-0">
              <HeartPulse size={20} />
            </div>
            <div className="min-w-0 flex-1">
              {/* Baris 1 */}
              <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
                <h3 className="text-[15px] sm:text-base font-bold text-white leading-tight">
                  <span className="sm:hidden">Update Pemantauan</span>
                  <span className="hidden sm:inline">Update Pemantauan Pasien GHPR</span>
                </h3>
                <span className="text-[13px] sm:text-[10px] uppercase font-bold tracking-wider bg-blue-500/40 text-blue-100 border border-blue-400/30 px-2 py-0.5 rounded shrink-0">
                  Kel. {patient.kelurahan}
                </span>
              </div>
              {/* Baris 2 */}
              <p className="text-[14px] sm:text-xs text-blue-100 sm:text-blue-200 leading-snug mt-0.5 break-words">
                {patientIdentitySummary}
                {" • "}
                <span className="font-mono text-[13.5px] sm:text-xs">{patient.id_kasus}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            id="btn-close-patient-update-modal"
            onClick={onClose}
            aria-label="Tutup modal update pemantauan"
            className="text-blue-100 hover:text-white min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-xl sm:rounded-lg hover:bg-white/10 active:bg-white/20 transition cursor-pointer flex items-center justify-center shrink-0"
          >
            <X size={22} className="sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div
          ref={scrollContainerRef}
          id="patient-update-modal-scroll"
          onFocusCapture={handleFieldFocusCapture}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 space-y-4 sm:space-y-6 overscroll-contain"
        >
          {saveSuccessMsg && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-[14px] sm:text-xs text-emerald-800 flex items-start gap-2 font-bold animate-in fade-in break-words">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          {saveErrorMsg && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-[14px] sm:text-xs text-rose-800 flex items-start gap-2 font-bold animate-in fade-in break-words">
              <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <span>{saveErrorMsg}</span>
            </div>
          )}

          {/* Ringkasan Pasien Dilipat (HP) */}
          <div className="sm:hidden space-y-2">
            <button
              type="button"
              id="btn-toggle-patient-summary-mobile"
              onClick={() => setShowPatientDetail((prev) => !prev)}
              aria-expanded={showPatientDetail}
              className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-left transition active:bg-slate-100 flex items-start justify-between gap-2 cursor-pointer"
            >
              <span className="text-[14px] font-medium text-slate-700 leading-snug break-words min-w-0 flex-1">
                {mobileSummaryParts}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[14px] font-bold text-blue-700 shrink-0 pt-0.5 whitespace-nowrap">
                {showPatientDetail ? "Tutup detail" : "Lihat detail"}
                <ChevronDown
                  size={16}
                  className={`transition-transform ${showPatientDetail ? "rotate-180" : ""}`}
                />
              </span>
            </button>

            {showPatientDetail && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3 text-[15px] leading-[1.45] animate-in fade-in">
                <div>
                  <span className="text-slate-600 block font-bold text-[13px] uppercase tracking-wide">Korban & Domisili</span>
                  <span className="font-bold text-slate-900 break-words">
                    {patient.namaKorban}{cleanGenderLabel ? ` (${cleanGenderLabel})` : ""}{cleanAgeLabel ? ` • ${cleanAgeLabel}` : ""}
                  </span>
                  <p className="text-slate-700 break-words">{patient.alamatKorban || "-"}</p>
                  <p className="text-slate-600 text-[14px] break-words">
                    Domisili: Kel. {patient.kelurahanDomisili || patient.kelurahan || "-"}, Kec. {patient.kecamatanDomisili || patient.kecamatan || "-"}
                  </p>
                  {patient.alamatKejadian && (
                    <p className="text-amber-700 text-[14px] break-words mt-0.5 font-medium">
                      TKP: {patient.alamatKejadian} (Kel. {patient.kelurahanKejadian || patient.kelurahan || "-"})
                    </p>
                  )}
                  {patient.tanggalBerkunjungFaskes && (
                    <p className="text-blue-700 text-[14px] break-words mt-0.5 font-medium">
                      Kunjungan Faskes: {formatIndoDateSafe(patient.tanggalBerkunjungFaskes)} ({patient.namaFaskes || "Puskesmas"})
                    </p>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-2.5">
                  <span className="text-slate-600 block font-bold text-[13px] uppercase tracking-wide">Hewan Penular (HPR)</span>
                  <span className="font-bold text-slate-900 break-words">
                    {patient.spesiesHPR || "-"}{patient.rasHewan ? ` (${patient.rasHewan})` : ""}
                  </span>
                  <p className="text-slate-600 break-words">Pemilik: {patient.pemilikHewan || "Tidak Diketahui"}</p>
                </div>

                <div className="border-t border-slate-200 pt-2.5">
                  <span className="text-slate-600 block font-bold text-[13px] uppercase tracking-wide">Masa Observasi 14 Hari</span>
                  {correctionInfo.isIncidentDateMissing ? (
                    <span className="font-bold text-amber-700 inline-flex items-center gap-1 mt-0.5">
                      <AlertTriangle size={14} className="shrink-0" />
                      Tanggal kejadian belum diisi
                    </span>
                  ) : (
                    <>
                      <span className="font-bold text-blue-700">
                        Hari ke-{correctionInfo.progressDays} dari 14 Hari
                      </span>
                      <p className="text-slate-600 break-words">
                        Kejadian: {formatShortIndoDate(correctionInfo.incidentYmd)} • Selesai: {formatShortIndoDate(correctionInfo.completionYmd)}
                      </p>
                      {correctionInfo.isCompleted && correctionInfo.effectiveDeadlineYmd && (
                        <p className={`text-[14px] font-semibold mt-0.5 break-words ${correctionInfo.isExpired ? "text-slate-600" : "text-amber-700"}`}>
                          Koreksi s.d. {formatShortIndoDate(correctionInfo.effectiveDeadlineYmd)} (23.59 WIB)
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Tautan kecil Edit Form Lengkap dipindahkan dari footer di HP */}
            <button
              type="button"
              onClick={() => {
                onOpenFullFormEdit(patient);
                onClose();
              }}
              className={`inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-semibold px-3.5 py-2 rounded-lg border transition cursor-pointer ${
                correctionInfo.canEdit
                  ? "text-blue-800 bg-blue-50/80 hover:bg-blue-100 border-blue-200"
                  : "text-slate-600 bg-slate-100 hover:bg-slate-200 border-slate-200"
              }`}
            >
              {correctionInfo.canEdit ? (
                <Edit3 size={15} className="shrink-0" />
              ) : (
                <Lock size={15} className="shrink-0" />
              )}
              <span>Edit Form Lengkap PE GHPR</span>
            </button>
          </div>

          {/* Quick Summary Banner (Desktop / Tablet) */}
          <div className="hidden sm:grid rounded-xl bg-slate-50 border border-slate-200 p-4 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-slate-400 block font-semibold text-[11px]">KORBAN & DOMISILI</span>
              <span className="font-bold text-slate-800 break-words">
                {patient.namaKorban}{cleanGenderLabel ? ` (${cleanGenderLabel})` : ""}
              </span>
              <p className="text-slate-600 break-words">{patient.alamatKorban || "-"}</p>
              <p className="text-slate-500 text-[11px] break-words">
                Domisili: Kel. {patient.kelurahanDomisili || patient.kelurahan || "-"}, Kec. {patient.kecamatanDomisili || patient.kecamatan || "-"}
              </p>
              {patient.alamatKejadian && (
                <p className="text-amber-700 text-[11px] break-words mt-0.5 font-medium">
                  TKP: {patient.alamatKejadian} (Kel. {patient.kelurahanKejadian || patient.kelurahan || "-"})
                </p>
              )}
              {patient.tanggalBerkunjungFaskes && (
                <p className="text-blue-700 text-[11px] break-words mt-0.5 font-medium">
                  Kunjungan Faskes: {formatIndoDateSafe(patient.tanggalBerkunjungFaskes)} ({patient.namaFaskes || "Puskesmas"})
                </p>
              )}
            </div>
            <div>
              <span className="text-slate-400 block font-semibold text-[11px]">HEWAN PENULAR (HPR)</span>
              <span className="font-bold text-slate-800 break-words">{patient.spesiesHPR} {patient.rasHewan ? `(${patient.rasHewan})` : ""}</span>
              <p className="text-slate-500 break-words">Pemilik: {patient.pemilikHewan || "Tidak Diketahui"}</p>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold text-[11px]">MASA OBSERVASI 14 HARI</span>
              {correctionInfo.isIncidentDateMissing ? (
                <span className="font-bold text-amber-700 inline-flex items-center gap-1 mt-0.5">
                  <AlertTriangle size={12} className="shrink-0" />
                  Tanggal kejadian belum diisi
                </span>
              ) : (
                <>
                  <span className="font-bold text-blue-700">
                    Hari ke-{correctionInfo.progressDays} dari 14 Hari
                  </span>
                  <p className="text-slate-500 break-words">
                    Kejadian: {formatShortIndoDate(correctionInfo.incidentYmd)} • Selesai: {formatShortIndoDate(correctionInfo.completionYmd)}
                  </p>
                  {correctionInfo.isCompleted && correctionInfo.effectiveDeadlineYmd && (
                    <p className={`text-[11px] font-semibold mt-0.5 break-words ${correctionInfo.isExpired ? "text-slate-500" : "text-amber-700"}`}>
                      Koreksi s.d. {formatShortIndoDate(correctionInfo.effectiveDeadlineYmd)} (23.59 WIB)
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          {/* 1. Status Utama Pemantauan */}
          <div className="space-y-4">
            <h4 className="text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 uppercase tracking-wide sm:tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-1.5 sm:pb-2">
              <Activity size={16} className="text-blue-600 shrink-0 sm:w-[15px] sm:h-[15px]" />
              1. Status Pemantauan & Perkembangan
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Status Pemantauan Pasien */}
              <div>
                <label
                  htmlFor="select-status-pemantauan"
                  className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1.5 sm:mb-1.5"
                >
                  <span>Status Pemantauan Korban</span>
                  <span className="text-rose-500 font-bold ml-1 text-sm leading-none" title="Wajib diisi">*</span>
                </label>
                {/* Pilihan chip besar di HP */}
                <div className="grid grid-cols-1 gap-2 sm:hidden">
                  {STATUS_PEMANTAUAN_OPTIONS.map((opt) => {
                    const selected = statusPemantauan === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setStatusPemantauan(opt.value);
                          if (validationErrors.statusPemantauan) {
                            setValidationErrors((prev) => ({ ...prev, statusPemantauan: "" }));
                          }
                        }}
                        className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border-2 text-[15px] font-semibold text-left leading-snug transition cursor-pointer flex items-center justify-between gap-2 ${
                          selected
                            ? opt.activeClass
                            : "bg-white text-slate-800 border-slate-300 active:bg-slate-50"
                        }`}
                      >
                        <span className="break-words">{opt.label}</span>
                        {selected && <Check size={18} className="shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {/* Dropdown asli di desktop/tablet */}
                <select
                  id="select-status-pemantauan"
                  value={statusPemantauan}
                  onChange={(e) => {
                    setStatusPemantauan(e.target.value as StatusPemantauanPasien);
                    if (validationErrors.statusPemantauan) {
                      setValidationErrors((prev) => ({ ...prev, statusPemantauan: "" }));
                    }
                  }}
                  className={`hidden sm:block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
                    validationErrors.statusPemantauan ? "border-rose-400 bg-rose-50/40" : "border-slate-300"
                  }`}
                >
                  <option value="Dalam Pemantauan (Aktif)">Dalam Pemantauan (Aktif)</option>
                  <option value="Selesai Observasi (14 Hari)">Selesai Observasi (14 Hari - Sembuh & Aman)</option>
                  <option value="Perlu Follow-up VAR">Perlu Follow-up VAR (Jadwal Mendatang / Tertunda)</option>
                  <option value="Dirujuk / Perawatan Lanjut">Dirujuk / Perawatan Lanjut</option>
                  <option value="Meninggal Dunia (Kasus Rabies)">Meninggal Dunia (Kasus Rabies)</option>
                </select>
                {validationErrors.statusPemantauan && (
                  <span className="text-[14px] sm:text-[11px] text-rose-600 font-semibold flex items-center gap-1 mt-1">
                    <AlertTriangle size={14} className="shrink-0" /> {validationErrors.statusPemantauan}
                  </span>
                )}
              </div>

              {/* Status Hewan Observasi */}
              <div>
                <label
                  htmlFor="select-status-hewan"
                  className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1.5"
                >
                  <span>Status Hewan HPR (Observasi 14 Hari)</span>
                  <span className="text-rose-500 font-bold ml-1 text-sm leading-none" title="Wajib diisi">*</span>
                </label>
                {/* Pilihan chip besar di HP */}
                <div className="flex flex-wrap gap-2 sm:hidden">
                  {STATUS_HEWAN_OPTIONS.map((opt) => {
                    const selected = statusHewan === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setStatusHewan(opt.value);
                          if (validationErrors.statusHewan) {
                            setValidationErrors((prev) => ({ ...prev, statusHewan: "" }));
                          }
                        }}
                        className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border-2 text-[15px] font-semibold leading-snug transition cursor-pointer inline-flex items-center gap-1.5 ${
                          selected
                            ? opt.activeClass
                            : "bg-white text-slate-800 border-slate-300 active:bg-slate-50"
                        }`}
                      >
                        {selected && <Check size={16} className="shrink-0" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                {/* Dropdown asli di desktop/tablet */}
                <select
                  id="select-status-hewan"
                  value={statusHewan}
                  onChange={(e) => {
                    setStatusHewan(e.target.value as StatusHewanObservasi);
                    if (validationErrors.statusHewan) {
                      setValidationErrors((prev) => ({ ...prev, statusHewan: "" }));
                    }
                  }}
                  className={`hidden sm:block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
                    validationErrors.statusHewan ? "border-rose-400 bg-rose-50/40" : "border-slate-300"
                  }`}
                >
                  <option value="Sehat / Normal (Observasi)">Sehat / Normal (Dalam Observasi)</option>
                  <option value="Mati dalam 14 Hari">Mati dalam 14 Hari (Waspada Rabies)</option>
                  <option value="Hilang / Kabur">Hilang / Kabur (Hewan Liar)</option>
                  <option value="Positif Rabies (FAT Lab)">Positif Rabies (Hasil Uji Lab FAT)</option>
                  <option value="Hewan Dieliminasi">Hewan Dieliminasi</option>
                </select>
                {validationErrors.statusHewan && (
                  <span className="text-[14px] sm:text-[11px] text-rose-600 font-semibold flex items-center gap-1 mt-1">
                    <AlertTriangle size={14} className="shrink-0" /> {validationErrors.statusHewan}
                  </span>
                )}
              </div>
            </div>

            {/* Slider / Input Hari Observasi */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap text-[15px] sm:text-xs">
                <span className="font-bold text-slate-800 sm:text-slate-700">Kemajuan Observasi Hari Ke:</span>
                <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                  Hari Ke-{hariObservasi} / 14
                </span>
              </div>
              <div className="py-2 sm:py-0">
                <input
                  type="range"
                  min={1}
                  max={14}
                  value={hariObservasi}
                  onChange={(e) => setHariObservasi(Number(e.target.value))}
                  className="w-full h-3 sm:h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              <div className="flex justify-between gap-2 text-[13.5px] sm:text-[10px] text-slate-600 sm:text-slate-400 font-semibold px-0.5 leading-tight">
                <span>Hari 1</span>
                <span className="text-center">Hari 7 (VAR)</span>
                <span className="text-right">Hari 14 (Tuntas)</span>
              </div>
            </div>

            {/* Kondisi Umum, Luka & Hewan saat ini */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Kondisi Umum Korban */}
              <div>
                <label className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1">
                  <span>Kondisi Umum Korban Saat Ini</span>
                  <span className="text-rose-500 font-bold ml-1 text-sm leading-none" title="Wajib diisi">*</span>
                </label>
                <div className="space-y-2 sm:space-y-1.5">
                  <input
                    type="text"
                    value={kondisiUmumKorban}
                    onChange={(e) => setKondisiUmumKorban(e.target.value)}
                    placeholder="Contoh: Sehat, Sadar Baik, Tidak Demam"
                    className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:py-2 text-[16px] sm:text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {/* Quick Select Chips Kondisi Umum */}
                  <div className="flex flex-wrap gap-2 sm:gap-1 items-center pt-0.5">
                    <span className="hidden sm:inline text-[10px] text-slate-400 font-semibold mr-0.5">Pilihan:</span>
                    {[
                      "Sehat",
                      "Sadar Baik",
                      "Demam",
                      "Lemas",
                      "Nyeri Luka",
                      "Gelisah"
                    ].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setKondisiUmumKorban(opt)}
                        className={`min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3.5 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded-md border font-semibold sm:font-medium transition cursor-pointer ${
                          kondisiUmumKorban.toLowerCase() === opt.toLowerCase()
                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                            : "bg-slate-100 text-slate-700 sm:text-slate-600 border-slate-300 sm:border-slate-200 hover:bg-slate-200"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Kondisi Luka Korban */}
              <div>
                <label
                  htmlFor="select-kondisi-luka-modal"
                  className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1"
                >
                  <span>Kondisi Luka Korban Saat Ini</span>
                  <span className="text-rose-500 font-bold ml-1 text-sm leading-none" title="Wajib diisi">*</span>
                </label>
                <div className="space-y-2 sm:space-y-1.5">
                  <select
                    id="select-kondisi-luka-modal"
                    value={kondisiLuka}
                    onChange={(e) => {
                      setKondisiLuka(e.target.value);
                      if (validationErrors.kondisiLuka) {
                        setValidationErrors((prev) => ({ ...prev, kondisiLuka: "" }));
                      }
                    }}
                    className={`hidden sm:block w-full rounded-xl border bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
                      validationErrors.kondisiLuka ? "border-rose-400 bg-rose-50/40" : "border-slate-300"
                    }`}
                  >
                    <option value="">-- Pilih Kondisi Luka --</option>
                    <option value="Kategori 1">Kategori 1 (Menyentuh/Menjilat Kulit Utuh / Luka Sangat Ringan)</option>
                    <option value="Kategori 2">Kategori 2 (Gigitan / Cakaran Dangkal / Tidak Berdarah Parah)</option>
                    <option value="Kategori 3">Kategori 3 (Luka Robek Dalam / Multiple / Mukosa / Berdarah Aktif)</option>
                    <option value="Kategori 4">Kategori 4 (Gigitan Risiko Sangat Tinggi / Leher, Muka, Jari)</option>
                  </select>
                  {/* Quick Select Chips — di HP jadi pilihan utama besar */}
                  <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2 sm:gap-1.5 items-stretch sm:items-center pt-0.5">
                    {[
                      { val: "Kategori 1", desc: "Kulit utuh / luka sangat ringan" },
                      { val: "Kategori 2", desc: "Dangkal / tidak berdarah parah" },
                      { val: "Kategori 3", desc: "Robek dalam / multiple / berdarah" },
                      { val: "Kategori 4", desc: "Risiko tinggi (leher, muka, jari)" }
                    ].map((opt) => {
                      const selected = kondisiLuka === opt.val || kondisiLuka.startsWith(opt.val);
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => {
                            setKondisiLuka(opt.val);
                            if (validationErrors.kondisiLuka) {
                              setValidationErrors((prev) => ({ ...prev, kondisiLuka: "" }));
                            }
                          }}
                          className={`min-h-[48px] sm:min-h-0 text-[15px] sm:text-xs px-3.5 py-2.5 sm:px-2 sm:py-0.5 rounded-xl sm:rounded-md border-2 sm:border font-bold transition cursor-pointer text-left sm:text-center flex items-center justify-between gap-2 ${
                            selected
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : validationErrors.kondisiLuka
                              ? "bg-rose-50/50 text-slate-800 border-rose-300"
                              : "bg-white sm:bg-slate-100 text-slate-800 sm:text-slate-700 border-slate-300 sm:border-slate-200 hover:bg-slate-200"
                          }`}
                        >
                          <span className="leading-snug break-words">
                            <span>{opt.val}</span>
                            <span className={`sm:hidden block text-[14px] font-medium ${selected ? "text-blue-100" : "text-slate-600"}`}>
                              {opt.desc}
                            </span>
                          </span>
                          {selected && <Check size={16} className="sm:hidden shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  {validationErrors.kondisiLuka && (
                    <span className="text-[14px] sm:text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                      <AlertTriangle size={14} className="shrink-0" /> {validationErrors.kondisiLuka}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Lokasi Luka & Catatan Kondisi Hewan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Lokasi Luka */}
              <div>
                <label className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1">
                  <span>Lokasi Luka Gigitan / Cakaran</span>
                </label>
                <div className="space-y-2 sm:space-y-1.5">
                  <input
                    type="text"
                    value={lokasiLuka}
                    onChange={(e) => setLokasiLuka(e.target.value)}
                    placeholder="Contoh: Tangan kanan / Jari telunjuk"
                    className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:py-2 text-[16px] sm:text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <div className="flex flex-wrap gap-2 sm:gap-1 items-center pt-0.5">
                    <span className="hidden sm:inline text-[10px] text-slate-400 font-semibold mr-0.5">Pilihan:</span>
                    {["Tangan / Jari", "Kaki / Betis", "Paha", "Lengan", "Wajah / Kepala", "Leher"].map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => setLokasiLuka(loc)}
                        className={`min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3.5 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded-md border font-semibold sm:font-medium transition cursor-pointer ${
                          lokasiLuka.toLowerCase() === loc.toLowerCase()
                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                            : "bg-slate-100 text-slate-700 sm:text-slate-600 border-slate-300 sm:border-slate-200 hover:bg-slate-200"
                        }`}
                      >
                        {loc}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Catatan Kondisi Hewan */}
              <div>
                <label className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1">
                  <span>Catatan Kondisi Hewan</span>
                  <span className="text-rose-500 font-bold ml-1 text-sm leading-none" title="Wajib diisi">*</span>
                </label>
                <div className="space-y-2 sm:space-y-1.5">
                  <input
                    type="text"
                    value={kondisiHewanText}
                    onChange={(e) => {
                      setKondisiHewanText(e.target.value);
                      if (validationErrors.kondisiHewanText) {
                        setValidationErrors((prev) => ({ ...prev, kondisiHewanText: "" }));
                      }
                    }}
                    placeholder="Contoh: Anjing sehat diikat, makan normal"
                    className={`w-full min-h-[52px] sm:min-h-0 rounded-xl border bg-white px-3.5 py-3 sm:py-2 text-[16px] sm:text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
                      validationErrors.kondisiHewanText ? "border-rose-400 bg-rose-50/40" : "border-slate-300"
                    }`}
                  />
                  {validationErrors.kondisiHewanText && (
                    <span className="text-[14px] sm:text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                      <AlertTriangle size={14} className="shrink-0" /> {validationErrors.kondisiHewanText}
                    </span>
                  )}
                  {/* Quick Select Chips Hewan */}
                  <div className="flex flex-wrap gap-2 sm:gap-1 items-center pt-0.5">
                    <span className="hidden sm:inline text-[10px] text-slate-400 font-semibold mr-0.5">Pilihan:</span>
                    {[
                      "Sehat & aktif (dikandangkan/diikat)",
                      "Nafsu makan baik, tidak agresif",
                      "Sakit / menunjukkan gejala",
                      "Mati dalam masa observasi",
                      "Hilang / kabur"
                    ].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setKondisiHewanText(opt);
                          if (validationErrors.kondisiHewanText) {
                            setValidationErrors((prev) => ({ ...prev, kondisiHewanText: "" }));
                          }
                        }}
                        className={`min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3.5 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded-md border font-semibold sm:font-medium text-left leading-snug transition cursor-pointer ${
                          kondisiHewanText.toLowerCase() === opt.toLowerCase()
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-slate-100 text-slate-700 sm:text-slate-600 border-slate-300 sm:border-slate-200 hover:bg-slate-200"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Pertolongan Pertama, Tindakan Medis & Rekomendasi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Pertolongan Pertama */}
              <div>
                <label className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1">
                  <span>Pertolongan Pertama yang Diberikan</span>
                </label>
                <div className="space-y-2 sm:space-y-1.5">
                  <input
                    type="text"
                    value={pertolonganPertama}
                    onChange={(e) => setPertolonganPertama(e.target.value)}
                    placeholder="Contoh: Cuci luka sabun air mengalir <12 jam"
                    className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:py-2 text-[16px] sm:text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <div className="flex flex-wrap gap-2 sm:gap-1 items-center pt-0.5">
                    <span className="hidden sm:inline text-[10px] text-slate-400 font-semibold mr-0.5">Pilihan:</span>
                    {[
                      "Cuci luka sabun air mengalir <12 jam",
                      "Cuci luka sabun air mengalir >12 jam",
                      "Diberi Antiseptik (Betadine)",
                      "VAR Dosis 1",
                      "SAR"
                    ].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPertolonganPertama(opt)}
                        className={`min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3.5 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded-md border font-semibold sm:font-medium text-left leading-snug transition cursor-pointer ${
                          pertolonganPertama.toLowerCase() === opt.toLowerCase()
                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                            : "bg-slate-100 text-slate-700 sm:text-slate-600 border-slate-300 sm:border-slate-200 hover:bg-slate-200"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Tindakan Medis Korban */}
              <div>
                <label className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1">
                  <span>Tindakan Medis terhadap Kasus</span>
                </label>
                <div className="space-y-2 sm:space-y-1.5">
                  <input
                    type="text"
                    value={tindakanKasus}
                    onChange={(e) => setTindakanKasus(e.target.value)}
                    placeholder="Contoh: Perawatan luka berkala, edukasi observasi HPR"
                    className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:py-2 text-[16px] sm:text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <div className="flex flex-wrap gap-2 sm:gap-1 items-center pt-0.5">
                    <span className="hidden sm:inline text-[10px] text-slate-400 font-semibold mr-0.5">Pilihan:</span>
                    {[
                      "Perawatan luka & observasi",
                      "Pemberian VAR lengkap",
                      "Rujuk ke RSUD",
                      "Edukasi pencegahan rabies"
                    ].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setTindakanKasus(opt)}
                        className={`min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3.5 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded-md border font-semibold sm:font-medium text-left leading-snug transition cursor-pointer ${
                          tindakanKasus.toLowerCase() === opt.toLowerCase()
                            ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                            : "bg-slate-100 text-slate-700 sm:text-slate-600 border-slate-300 sm:border-slate-200 hover:bg-slate-200"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Riwayat Kunjungan Faskes Korban */}
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-3.5 sm:p-4">
              <div className="flex items-center gap-2 mb-3">
                <Building2 size={16} className="text-blue-600 shrink-0" />
                <span className="text-[15px] sm:text-xs font-bold text-blue-950 uppercase tracking-wide leading-snug">
                  Kunjungan Fasilitas Kesehatan (Faskes)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1 flex items-center gap-1.5">
                    <Calendar size={14} className="text-blue-600 shrink-0" />
                    <span>Tanggal Berkunjung ke Faskes</span>
                  </label>
                  <input
                    type="date"
                    value={tanggalBerkunjungFaskes}
                    onChange={(e) => setTanggalBerkunjungFaskes(e.target.value)}
                    className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:py-2 text-[16px] sm:text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <span className="text-[14px] sm:text-[10px] text-slate-600 sm:text-slate-500 block mt-1">
                    {tanggalBerkunjungFaskes
                      ? `Terpilih: ${formatIndoDateSafe(tanggalBerkunjungFaskes)}`
                      : "Tanggal pertama kali korban berobat ke faskes."}
                  </span>
                </div>

                <div>
                  <label className="text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1 flex items-center gap-1.5">
                    <Building2 size={14} className="text-blue-600 shrink-0" />
                    <span>Nama Fasilitas Kesehatan (Faskes)</span>
                  </label>
                  <input
                    type="text"
                    list="nama-faskes-options-modal"
                    value={namaFaskes}
                    onChange={(e) => {
                      setNamaFaskes(e.target.value);
                    }}
                    placeholder={sumberLaporan ? `Sumber Laporan: ${sumberLaporan}` : "Contoh: Puskesmas Sananwetan"}
                    className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:py-2 text-[16px] sm:text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <datalist id="nama-faskes-options-modal">
                    <option value="Puskesmas Sananwetan" />
                    <option value="RSUD Mardi Waluyo Kota Blitar" />
                    <option value="Puskesmas Kepanjenkidul" />
                    <option value="Puskesmas Sukorejo" />
                    <option value="RS Syuhada Haji" />
                    <option value="RS Aminah Blitar" />
                    <option value="Klinik Pratama" />
                  </datalist>
                  <span className="text-[14px] sm:text-[10px] text-slate-600 sm:text-slate-500 block mt-1">
                    Puskesmas, RS, atau Klinik tempat pemeriksaan.
                  </span>
                  {Boolean(sumberLaporan && !namaFaskes) && (
                    <button
                      type="button"
                      onClick={() => setNamaFaskes(sumberLaporan)}
                      className="mt-1.5 min-h-[44px] sm:min-h-0 text-[14px] sm:text-xs text-blue-700 hover:text-blue-800 font-semibold underline flex items-center gap-1 cursor-pointer text-left"
                    >
                      Samakan dengan Sumber Laporan ({sumberLaporan})
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Rekomendasi & Tindak Lanjut */}
            <div>
              <label className="block text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 mb-1">
                <span>Rekomendasi & Rencana Tindak Lanjut</span>
              </label>
              <div className="space-y-2 sm:space-y-1.5">
                <textarea
                  rows={3}
                  value={rekomendasi}
                  onChange={(e) => setRekomendasi(e.target.value)}
                  placeholder="Contoh: Lanjutkan observasi hewan s/d hari ke-14. Ingatkan jadwal VAR Dosis 3 & 7 jika hewan mati/sakit."
                  className="w-full min-h-[96px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:py-2 text-[16px] sm:text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <div className="flex flex-wrap gap-2 sm:gap-1 items-center pt-0.5">
                  <span className="hidden sm:inline text-[10px] text-slate-400 font-semibold mr-0.5">Pilihan Cepat:</span>
                  {[
                    "Lanjutkan observasi hewan s/d hari ke-14",
                    "Ingatkan jadwal VAR Dosis 3 & 7",
                    "Kontrol puskesmas segera jika demam atau hewan sakit",
                    "Selesai pemantauan - hewan sehat & korban sembuh"
                  ].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setRekomendasi(opt)}
                      className={`min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3.5 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded-md border font-semibold sm:font-medium text-left leading-snug transition cursor-pointer ${
                        rekomendasi.toLowerCase() === opt.toLowerCase()
                          ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                          : "bg-slate-100 text-slate-700 sm:text-slate-600 border-slate-300 sm:border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Jadwal & Status Vaksin Anti Rabies (VAR) */}
          <div className="space-y-4 sm:space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-2 border-b border-slate-200 pb-2">
              <div>
                <h4 className="text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 uppercase tracking-wide sm:tracking-wider flex items-center gap-1.5">
                  <Syringe size={16} className="text-emerald-600 shrink-0 sm:w-[15px] sm:h-[15px]" />
                  2. Jadwal & Pemberian Vaksin Anti Rabies (VAR)
                </h4>
                <p className="text-[14px] sm:text-[11px] text-slate-600 sm:text-slate-500 mt-0.5 leading-snug">
                  Regimen standar VAR: <b>Dosis 0</b> (Hari ke-0), <b>Dosis 7</b> (Hari ke-7), dan <b>Dosis 21</b> (Hari ke-21).
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={handleClearAllVarDates}
                  className="min-h-[48px] sm:min-h-0 px-3 py-2 sm:px-2.5 sm:py-1 text-[14px] sm:text-[11px] font-bold text-slate-700 sm:text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl sm:rounded-lg transition-colors cursor-pointer"
                  title="Kosongkan seluruh isian tanggal VAR"
                >
                  Kosongkan Jadwal
                </button>
                <button
                  type="button"
                  onClick={handleAutoCalculateVarDates}
                  className="min-h-[48px] sm:min-h-0 px-3 py-2 sm:px-2.5 sm:py-1 text-[14px] sm:text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl sm:rounded-lg transition-colors flex items-center justify-center gap-1.5 sm:gap-1 cursor-pointer"
                  title="Bantu isi tanggal otomatis regimen Dosis 0, 7, dan 21 berdasarkan tanggal kejadian"
                >
                  <RefreshCw size={14} className="sm:w-3 sm:h-3 shrink-0" />
                  Hitung Otomatis (0, 7, 21)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-3 text-[14px] sm:text-xs">
              {(
                [
                  { key: "dosis0" as const, title: "VAR Dosis 0 (Hari ke-0)", badge: "Dosis Awal", isOptional: false, placeholder: "Lokasi faskes (Puskesmas / RSUD)" },
                  { key: "dosis7" as const, title: "VAR Dosis 7 (Hari ke-7)", badge: "Dosis Lanjutan", isOptional: false, placeholder: "Lokasi faskes (Puskesmas / RSUD)" },
                  { key: "dosis21" as const, title: "VAR Dosis 21 (Hari ke-21)", badge: "Dosis Akhir", isOptional: false, placeholder: "Lokasi faskes (Puskesmas / RSUD)" },
                  { key: "dosis3" as const, title: "VAR Dosis 3 (Opsional / Khusus)", badge: "Bila Diperlukan", isOptional: true, placeholder: "Lokasi faskes (opsional)" }
                ]
              ).map((dose) => {
                const doseData = jadwalVAR[dose.key];
                const defaultStatus = dose.isOptional ? "Tidak Perlu" : "Belum Diberikan";
                const currentStatus = doseData?.status || defaultStatus;
                return (
                  <div
                    key={dose.key}
                    className={`border border-slate-200 rounded-xl p-3.5 sm:p-3 space-y-4 sm:space-y-2 ${
                      dose.isOptional ? "bg-slate-50/70" : "bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`font-bold text-[15px] sm:text-xs ${dose.isOptional ? "text-slate-700" : "text-slate-900 sm:text-slate-800"}`}>
                        {dose.title}
                      </span>
                      <span
                        className={`text-[13px] sm:text-[10px] font-bold px-2.5 py-0.5 sm:px-2 rounded shrink-0 ${
                          dose.isOptional
                            ? "text-slate-700 sm:text-slate-600 bg-slate-200/70"
                            : "text-emerald-800 sm:text-emerald-700 bg-emerald-50 border border-emerald-200"
                        }`}
                      >
                        {dose.badge}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-2">
                      <div>
                        <label className="text-[15px] sm:text-[10px] text-slate-800 sm:text-slate-500 font-bold sm:font-semibold block mb-1 sm:mb-0.5">
                          Tanggal
                        </label>
                        <input
                          type="date"
                          value={doseData?.tanggal || ""}
                          onChange={(e) => handleUpdateVarDose(dose.key, "tanggal", e.target.value)}
                          className="w-full min-h-[52px] sm:min-h-0 rounded-xl sm:rounded-lg border border-slate-300 sm:border-slate-200 bg-white px-3.5 py-3 sm:p-1.5 text-[16px] sm:text-xs text-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        />
                        {doseData?.tanggal && (
                          <span className="text-[14px] sm:hidden text-emerald-700 font-medium block mt-1">
                            {formatIndoDateSafe(doseData.tanggal)}
                          </span>
                        )}
                      </div>

                      <div>
                        <label className="text-[15px] sm:text-[10px] text-slate-800 sm:text-slate-500 font-bold sm:font-semibold block mb-1 sm:mb-0.5">
                          Status
                        </label>
                        {/* Chip pilihan besar di HP */}
                        <div className="flex flex-wrap gap-2 sm:hidden">
                          {VAR_STATUS_OPTIONS.map((opt) => {
                            const selected = currentStatus === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => handleUpdateVarDose(dose.key, "status", opt.value)}
                                className={`min-h-[48px] px-3 py-2 rounded-xl border-2 text-[14px] font-semibold transition cursor-pointer ${
                                  selected
                                    ? opt.activeClass
                                    : "bg-white text-slate-700 border-slate-300"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        {/* Dropdown di desktop/tablet */}
                        <select
                          value={currentStatus}
                          onChange={(e) => handleUpdateVarDose(dose.key, "status", e.target.value)}
                          className="hidden sm:block w-full rounded-lg border border-slate-200 p-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 bg-white"
                        >
                          {dose.isOptional ? (
                            <>
                              <option value="Tidak Perlu">Tidak Perlu (Regimen 0, 7, 21)</option>
                              <option value="Belum Diberikan">Belum Diberikan</option>
                              <option value="Terjadwal">Terjadwal</option>
                              <option value="Sudah Diberikan">Sudah Diberikan</option>
                            </>
                          ) : (
                            <>
                              <option value="Belum Diberikan">Belum Diberikan</option>
                              <option value="Terjadwal">Terjadwal</option>
                              <option value="Sudah Diberikan">Sudah Diberikan</option>
                              <option value="Tidak Perlu">Tidak Perlu</option>
                            </>
                          )}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3 sm:space-y-2">
                      <div>
                        <label className="text-[15px] sm:text-[10px] text-slate-800 sm:text-slate-500 font-bold sm:font-semibold block mb-1 sm:mb-0.5">
                          Lokasi Faskes
                        </label>
                        <input
                          type="text"
                          placeholder={dose.placeholder}
                          value={doseData?.lokasiPemberian || ""}
                          onChange={(e) => handleUpdateVarDose(dose.key, "lokasiPemberian", e.target.value)}
                          className="w-full min-h-[52px] sm:min-h-0 rounded-xl sm:rounded-lg border border-slate-300 sm:border-slate-200 bg-white px-3.5 py-3 sm:px-2 sm:py-1 text-[16px] sm:text-[11px] text-slate-800 sm:text-slate-700 placeholder:text-slate-400"
                        />
                      </div>

                      <div>
                        <label className="text-[15px] sm:text-[10px] text-slate-800 sm:text-slate-500 font-bold sm:font-semibold block mb-1 sm:mb-0.5">
                          Keterangan
                        </label>
                        <input
                          type="text"
                          placeholder={dose.isOptional ? "Keterangan khusus (default: Tidak Perlu)" : "Keterangan tambahan (opsional)"}
                          value={doseData?.keterangan || ""}
                          onChange={(e) => handleUpdateVarDose(dose.key, "keterangan", e.target.value)}
                          className="w-full min-h-[52px] sm:min-h-0 rounded-xl sm:rounded-lg border border-slate-300 sm:border-slate-200 bg-white px-3.5 py-3 sm:px-2 sm:py-1 text-[16px] sm:text-[11px] text-slate-800 sm:text-slate-700 placeholder:text-slate-400"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Riwayat & Tambah Catatan Pemantauan Harian */}
          <div className="space-y-4 sm:space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h4 className="text-[15px] sm:text-xs font-bold text-slate-800 sm:text-slate-700 uppercase tracking-wide sm:tracking-wider flex items-center gap-1.5 flex-wrap">
                <History size={16} className="text-indigo-600 shrink-0 sm:w-[15px] sm:h-[15px]" />
                <span>3. Log Catatan Perkembangan Harian</span>
                <span className="text-[13px] sm:text-[10px] bg-slate-100 text-slate-700 sm:text-slate-600 font-bold px-2.5 py-0.5 sm:px-2 rounded-full">
                  {logsList.length} Catatan
                </span>
              </h4>
              <button
                type="button"
                id="btn-toggle-add-log"
                onClick={() => {
                  if (showAddLog && !editingLogId) {
                    setShowAddLog(false);
                  } else {
                    handleOpenNewLogForm();
                  }
                }}
                className="min-h-[48px] sm:min-h-0 w-full sm:w-auto justify-center text-[14px] sm:text-xs font-bold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1.5 sm:gap-1 bg-blue-50 hover:bg-blue-100 px-3.5 py-2.5 sm:px-3 sm:py-1.5 rounded-xl border border-blue-200 transition cursor-pointer"
              >
                <PlusCircle size={16} className="sm:w-3.5 sm:h-3.5 shrink-0" />
                <span>{showAddLog && !editingLogId ? "Tutup Form" : "Tambah Catatan Baru"}</span>
              </button>
            </div>

            {/* Sub-form input catatan perkembangan baru / edit catatan */}
            {showAddLog && (
              <div className="rounded-2xl border-2 border-blue-300 bg-gradient-to-br from-blue-50/80 to-indigo-50/50 p-3.5 sm:p-5 space-y-4 shadow-sm animate-in fade-in sm:zoom-in-95">
                <div className="flex items-start justify-between gap-2 text-xs font-bold text-blue-950 border-b border-blue-200/70 pb-2.5">
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <div className="h-7 w-7 sm:h-6 sm:w-6 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                      {editingLogId ? <Edit3 size={13} /> : <PlusCircle size={13} />}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[15px] sm:text-sm font-bold text-blue-900 block leading-snug break-words">
                        {editingLogId ? `Edit Catatan Perkembangan (Hari ke-${logHariKe})` : "Input Catatan Perkembangan Baru"}
                      </span>
                      <p className="text-[14px] sm:text-[10px] font-normal text-blue-800 sm:text-blue-700 break-words">
                        {editingLogId ? "Perbarui informasi observasi log ini" : `Petugas: ${currentUser.nama}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetLogSubForm();
                      setShowAddLog(false);
                    }}
                    aria-label="Tutup form catatan"
                    className="text-slate-500 hover:text-slate-700 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1 rounded-lg hover:bg-white/60 transition flex items-center justify-center shrink-0"
                    title="Batal"
                  >
                    <X size={18} className="sm:w-4 sm:h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[15px] sm:text-[11px] font-bold text-slate-800 sm:text-slate-700 block">Tanggal Pemantauan</label>
                      <button
                        type="button"
                        onClick={() => setLogTanggal(new Date().toISOString().slice(0, 10))}
                        className="text-[14px] sm:text-[10px] text-blue-700 hover:text-blue-900 font-bold sm:font-semibold cursor-pointer underline decoration-dotted"
                      >
                        Hari Ini
                      </button>
                    </div>
                    <input
                      type="date"
                      value={logTanggal}
                      onChange={(e) => setLogTanggal(e.target.value)}
                      className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:p-2 text-[16px] sm:text-xs font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                    />
                    {logTanggal && (
                      <span className="text-[14px] sm:hidden text-blue-700 font-medium block mt-1">
                        {formatIndoDateSafe(logTanggal)}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[15px] sm:text-[11px] font-bold text-slate-800 sm:text-slate-700 block">Observasi Hari Ke (1-14)</label>
                      {hariObservasi > 0 && (
                        <button
                          type="button"
                          onClick={() => setLogHariKe(String(hariObservasi))}
                          className="text-[14px] sm:text-[10px] text-blue-700 hover:text-blue-900 font-bold sm:font-semibold cursor-pointer underline decoration-dotted"
                        >
                          Hari ke-{hariObservasi}
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={14}
                      placeholder="Contoh: 1, 3, 7, 14"
                      value={logHariKe}
                      onChange={(e) => setLogHariKe(e.target.value)}
                      className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:p-2 text-[16px] sm:text-xs font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                    />
                  </div>
                  <div>
                    <label className="text-[15px] sm:text-[11px] font-bold text-slate-800 sm:text-slate-700 block mb-1">Suhu Tubuh Korban (°C)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={logSuhu}
                      onChange={(e) => setLogSuhu(e.target.value)}
                      placeholder="Contoh: 36.5"
                      className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:p-2 text-[16px] sm:text-xs font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-3">
                  <div>
                    <label className="text-[15px] sm:text-[11px] font-bold text-slate-800 sm:text-slate-700 block mb-1">Kondisi Umum Korban</label>
                    <input
                      type="text"
                      value={logKondisiKorban}
                      onChange={(e) => setLogKondisiKorban(e.target.value)}
                      placeholder="Contoh: Sehat, tidak ada demam"
                      className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:p-2 text-[16px] sm:text-xs font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                    />
                    <div className="flex flex-wrap gap-2 sm:gap-1 mt-2 sm:mt-1">
                      {["Kondisi umum baik, tidak demam", "Sadar baik & aktif", "Ada demam/pusing"].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setLogKondisiKorban(chip)}
                          className="min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded bg-blue-100/80 sm:bg-blue-100/60 hover:bg-blue-200 text-blue-900 sm:text-blue-800 font-semibold sm:font-normal text-left leading-snug transition cursor-pointer"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-[15px] sm:text-[11px] font-bold text-slate-800 sm:text-slate-700 block mb-1">Status & Perkembangan Luka</label>
                    <input
                      type="text"
                      value={logStatusLuka}
                      onChange={(e) => setLogStatusLuka(e.target.value)}
                      placeholder="Contoh: Luka bersih & mulai mengering"
                      className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:p-2 text-[16px] sm:text-xs font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                    />
                    <div className="flex flex-wrap gap-2 sm:gap-1 mt-2 sm:mt-1">
                      {["Luka bersih & mengering", "Tidak ada tanda infeksi", "Luka sembuh total"].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setLogStatusLuka(chip)}
                          className="min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded bg-amber-100/80 sm:bg-amber-100/60 hover:bg-amber-200 text-amber-900 sm:text-amber-800 font-semibold sm:font-normal text-left leading-snug transition cursor-pointer"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-[15px] sm:text-[11px] font-bold text-slate-800 sm:text-slate-700 block mb-1">Kondisi Hewan (HPR)</label>
                    <input
                      type="text"
                      value={logKondisiHewan}
                      onChange={(e) => setLogKondisiHewan(e.target.value)}
                      placeholder="Contoh: Hewan sehat, nafsu makan baik"
                      className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:p-2 text-[16px] sm:text-xs font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                    />
                    <div className="flex flex-wrap gap-2 sm:gap-1 mt-2 sm:mt-1">
                      {["Hewan sehat & aktif", "Nafsu makan baik, tidak agresif", "Mati saat observasi"].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setLogKondisiHewan(chip)}
                          className="min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded bg-emerald-100/80 sm:bg-emerald-100/60 hover:bg-emerald-200 text-emerald-900 sm:text-emerald-800 font-semibold sm:font-normal text-left leading-snug transition cursor-pointer"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[15px] sm:text-[11px] font-bold text-slate-800 sm:text-slate-700 block mb-1">Tindakan / Edukasi yang Diberikan</label>
                  <input
                    type="text"
                    value={logTindakan}
                    onChange={(e) => setLogTindakan(e.target.value)}
                    placeholder="Contoh: Pemantauan berkala & edukasi perawatan luka"
                    className="w-full min-h-[52px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:p-2 text-[16px] sm:text-xs font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                  />
                  <div className="flex flex-wrap gap-2 sm:gap-1 mt-2 sm:mt-1">
                    {["Pemantauan berkala & edukasi perawatan luka", "Edukasi jadwal vaksin VAR berikutnya", "KIE pencegahan rabies"].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setLogTindakan(chip)}
                        className="min-h-[48px] sm:min-h-0 text-[14px] sm:text-[10px] px-3 py-2 sm:px-2 sm:py-0.5 rounded-xl sm:rounded bg-indigo-100/80 sm:bg-indigo-100/60 hover:bg-indigo-200 text-indigo-900 sm:text-indigo-800 font-semibold sm:font-normal text-left leading-snug transition cursor-pointer"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[15px] sm:text-[11px] font-bold text-slate-800 sm:text-slate-700 block mb-1">Catatan Khusus Perkembangan Korban / Hewan</label>
                  <textarea
                    rows={3}
                    value={logCatatan}
                    onChange={(e) => setLogCatatan(e.target.value)}
                    placeholder="Tuliskan evaluasi perkembangan luka, keluhan korban, atau keterangan observasi hewan..."
                    className="w-full min-h-[96px] sm:min-h-0 rounded-xl border border-slate-300 bg-white px-3.5 py-3 sm:p-2.5 text-[16px] sm:text-xs font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs"
                  />
                </div>

                {/* Tombol Simpan / Batal Form Catatan */}
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      resetLogSubForm();
                      setShowAddLog(false);
                    }}
                    className="min-h-[48px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[14px] sm:text-xs font-bold text-slate-700 sm:text-slate-600 transition cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    id="btn-save-log-item"
                    onClick={handleSaveLogItem}
                    className="min-h-[48px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 sm:py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[14px] sm:text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <Check size={15} className="sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span>{editingLogId ? "Simpan Perubahan Catatan" : "Tambahkan ke Daftar Catatan"}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Riwayat Logs dengan Tombol Edit ditiap Catatan */}
            <div className="space-y-2.5 sm:max-h-56 sm:overflow-y-auto sm:pr-1">
              {logsList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center">
                  <p className="text-[14px] sm:text-xs text-slate-600 sm:text-slate-500 font-medium">Belum ada riwayat catatan harian yang tersimpan.</p>
                  <button
                    type="button"
                    onClick={handleOpenNewLogForm}
                    className="mt-2 min-h-[44px] sm:min-h-0 text-[15px] sm:text-xs font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer"
                  >
                    + Buat Catatan Pertama Sekarang
                  </button>
                </div>
              ) : (
                logsList.map((log, idx) => {
                  const targetId = log.id || `log-${log.tanggal}-${log.hariKe}`;
                  const isCurrentEditing = editingLogId === targetId;

                  return (
                    <div
                      key={targetId}
                      className={`rounded-xl border p-3.5 sm:p-3 text-[15px] sm:text-xs leading-[1.45] space-y-2 sm:space-y-1.5 transition ${
                        isCurrentEditing
                          ? "border-blue-400 bg-blue-50/60 ring-2 ring-blue-500/20"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md break-words">
                            Hari ke-{log.hariKe} • {formatIndoDateSafe(log.tanggal)}
                          </span>
                          {log.suhuTubuh && (
                            <span className="text-[13.5px] sm:text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
                              {log.suhuTubuh}
                            </span>
                          )}
                          <span className="text-[13px] sm:text-[10px] text-blue-800 sm:text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md break-words">
                            Petugas: {log.petugasNama || "-"}
                          </span>
                        </div>

                        {/* Kolom Tombol Edit & Hapus ditiap Catatan */}
                        <div className="flex items-center gap-1.5 sm:gap-1 shrink-0">
                          <button
                            type="button"
                            id={`btn-edit-log-${idx}`}
                            onClick={() => handleStartEditLog(log)}
                            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1 px-3 sm:px-2.5 py-1 text-[14px] sm:text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition cursor-pointer"
                            title="Edit catatan observasi ini"
                          >
                            <Edit3 size={14} className="sm:w-3 sm:h-3 shrink-0" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            id={`btn-delete-log-${idx}`}
                            onClick={() => handleDeleteLogItem(log, idx)}
                            aria-label="Hapus catatan"
                            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-slate-200 sm:border-transparent hover:border-rose-200 transition cursor-pointer flex items-center justify-center"
                            title="Hapus catatan ini"
                          >
                            <Trash2 size={15} className="sm:w-3.5 sm:h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-700 sm:text-slate-600 pt-0.5">
                        <div className="break-words">
                          <span className="font-semibold text-slate-800 sm:text-slate-700">Korban & Luka:</span> {log.kondisiKorban || log.statusLuka || "-"}
                        </div>
                        <div className="break-words">
                          <span className="font-semibold text-slate-800 sm:text-slate-700">Kondisi HPR:</span> {log.kondisiHewan || "-"}
                        </div>
                      </div>

                      {log.tindakanDilakukan && (
                        <div className="text-slate-700 sm:text-slate-600 text-[14px] sm:text-[11px] break-words">
                          <span className="font-semibold text-slate-800 sm:text-slate-700">Tindakan:</span> {log.tindakanDilakukan}
                        </div>
                      )}

                      {log.catatanKhusus && (
                        <p className="text-slate-700 italic bg-slate-50 border border-slate-100 p-2 rounded-lg text-[14px] sm:text-[11px] break-words">
                          "{log.catatanKhusus}"
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer Actions — sticky di bawah, 2 tombol besar di HP */}
        <div className="shrink-0 bg-slate-50 border-t border-slate-200 px-3.5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3.5 sm:pb-3.5 flex items-center justify-between gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              onOpenFullFormEdit(patient);
              onClose();
            }}
            className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border transition cursor-pointer ${
              correctionInfo.canEdit
                ? "text-blue-800 bg-blue-50 hover:bg-blue-100 border-blue-200"
                : "text-slate-500 bg-slate-100 hover:bg-slate-200 border-slate-200"
            }`}
          >
            {correctionInfo.canEdit ? (
              <Edit3 size={13} />
            ) : (
              <Lock size={13} />
            )}
            <span>Edit Form Lengkap PE GHPR</span>
          </button>

          <div className="flex items-center gap-2.5 sm:gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[52px] sm:min-h-0 px-4 py-2 rounded-xl border border-slate-300 bg-white sm:bg-transparent hover:bg-slate-100 text-[15px] sm:text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              id="btn-save-patient-updates"
              type="button"
              disabled={isSaving}
              onClick={handleSaveAllUpdates}
              className={`flex-[1.6] sm:flex-none min-h-[52px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-xl text-white px-4 sm:px-5 py-2 text-[15px] sm:text-xs font-bold transition shadow-sm cursor-pointer whitespace-nowrap ${
                isSaving
                  ? "bg-blue-400 cursor-not-allowed"
                  : "bg-blue-600 hover:bg-blue-700 active:scale-[0.98]"
              }`}
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="sm:w-3.5 sm:h-3.5 animate-spin shrink-0" />
                  <span className="sm:hidden">Menyimpan...</span>
                  <span className="hidden sm:inline">Menyimpan ke Google Sheets...</span>
                </>
              ) : (
                <>
                  <Save size={16} className="sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="sm:hidden">Simpan Update</span>
                  <span className="hidden sm:inline">Simpan Update Pemantauan</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
