import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Send,
  TriangleAlert,
  X,
  Printer,
  RotateCcw,
  PlusCircle,
  Save,
  ExternalLink,
  FileSpreadsheet,
  Search,
  Edit3,
  RefreshCw,
  Clock,
  Users,
  KeyRound,
  FileText,
  ShieldAlert,
  Github,
  Sparkles,
  ShieldCheck
} from "lucide-react";
import { FormGHPRData, FormErrors, SubmissionResult, UserAccessProfile, PatientMonitoringItem } from "./types";
import { Header } from "./components/Header";
import { StepTracker, stepsList } from "./components/StepTracker";
import { SidebarSummary } from "./components/SidebarSummary";
import { FormSteps } from "./components/FormSteps";
import { AccordionProgressBar } from "./components/AccordionProgressBar";
import {
  ACCORDION_SECTIONS,
  getAllSectionStatuses,
  getFirstErrorSection
} from "./components/accordionSections";
import { JsonModal } from "./components/JsonModal";
import { PrintPDFModal } from "./components/PrintPDFModal";
import { ResetConfirmModal } from "./components/ResetConfirmModal";
import {
  DraftRestoreBanner,
  DraftStatusIndicator,
  DraftSaveState
} from "./components/DraftStatusBar";
import {
  DRAFT_DEBOUNCE_MS,
  GHPRDraftPayload,
  clearDraft,
  formatDraftTimeOnly,
  hasMeaningfulDraftContent,
  loadDraft,
  saveDraft
} from "./lib/draftStorage";
import { AdminCaseSearchModal } from "./components/AdminCaseSearchModal";
import { NavigationTabs, ActiveAppTab } from "./components/NavigationTabs";
import { PatientMonitoringDashboard } from "./components/PatientMonitoringDashboard";
import { LoginModal } from "./components/LoginModal";
import { UserLoginView } from "./components/UserLoginView";
import { GHPRPublicHomeView } from "./components/GHPRPublicHomeView";
import { GoogleSheetsManager } from "./components/GoogleSheetsManager";
import { OfflineSyncModal } from "./components/OfflineSyncModal";
import { PWAInstallBanner } from "./components/PWAInstallBanner";
import { GvizSyncErrorBanner } from "./components/GvizSyncErrorBanner";
import {
  isAppOnline,
  getPendingQueueCount,
  addToOfflineQueue,
  syncAllPendingQueue
} from "./lib/offlineSyncService";
import {
  getAllPatients,
  getActiveUserProfile,
  saveActiveUserProfile,
  syncPatientFromFormSubmission,
  upsertPatient,
  deletePatientById,
  PREDEFINED_USER_PROFILES,
  logoutPetugas,
  recordUserActivity,
  getLastUserActivityTimestamp,
  INACTIVITY_TIMEOUT_MS,
  isRememberMeSession,
  getSessionExpiryReason,
  getLastLogoutReason,
  pullAllCloudData,
  syncOfficerProfilesFromGoogleSheets,
  syncPatientsFromGoogleSheets,
  isValidStatsRecord,
  serializeDailyLogs,
  serializeVarDose,
  splitDateAndTime
} from "./lib/patientMonitoring";
import {
  applyCorrectionMetadata,
  evaluatePatientCorrectionAccess,
  formatWibDateTime,
  getUserRoleLabel,
  isAdminOrKoordinator,
  OBSERVATION_DAYS,
  STATUS_SELESAI_OBSERVASI
} from "./lib/correctionWindow";
import {
  computeAppNotifications,
  checkPatientNotificationBadge,
  AppNotification
} from "./lib/notificationService";
import { OFFICIAL_SIGNATURE_STAMP_URL, DEFAULT_PELAKSANA_NAMA, DEFAULT_PELAKSANA_NIP, getOfficialSignatureUrl } from "./components/SignatureData";
import {
  sendToAppsScript,
  DEFAULT_WEB_APP_URL,
  StoredCaseItem,
  ConnectedSheetConfig,
  getSavedSheetConfig,
  saveSheetConfig
} from "./lib/googleSheets";

const STORAGE_KEY_FORM = "ghpr_form_draft_data_v1";
const STORAGE_KEY_STEP = "ghpr_form_draft_step_v1";
const STORAGE_KEY_SAVED_AT = "ghpr_form_draft_time_v1";
const STORAGE_KEY_EDITING_ID = "ghpr_form_editing_case_id_v1";
const STORAGE_KEY_FLEXIBLE_MODE = "ghpr_form_flexible_mode_v2";

interface CoreRequiredFieldItem {
  key: keyof FormGHPRData;
  label: string;
  sectionId: number;
}

const CORE_REQUIRED_FIELDS: CoreRequiredFieldItem[] = [
  { key: "namaKorban", label: "Nama Korban", sectionId: 1 },
  { key: "umurKorban", label: "Umur Korban", sectionId: 1 },
  { key: "jkKorban", label: "Jenis Kelamin Korban", sectionId: 1 },
  { key: "kelurahanDomisili", label: "Kelurahan Domisili", sectionId: 1 },
  { key: "tanggalKejadian", label: "Tanggal Kejadian", sectionId: 2 },
  { key: "kelurahan", label: "Kelurahan Lokasi Kejadian", sectionId: 2 },
  { key: "spesiesHPR", label: "Spesies HPR", sectionId: 3 },
  { key: "kondisiHewan", label: "Kondisi Hewan", sectionId: 3 }
];
const STORAGE_KEY_ACTIVE_TAB = "ghpr_active_app_tab_v2";

const initialFormState: FormGHPRData = {
  waktuKejadian: "",
  alamatKejadian: "",
  kelurahan: "",
  kelurahanCustom: "",
  kecamatan: "",
  kecamatanCustom: "",
  kabupatenKota: "",
  kabupatenKotaCustom: "",
  provinsi: "",
  sumberInfo: "",
  kronologi: "",
  spesiesHPR: "",
  spesiesLain: "",
  ras: "",
  jkHewan: "",
  umurHewan: "",
  satuanUmur: "",
  metodePelihara: "",
  asalHewan: "",
  pakan: "",
  biosekuriti: "",
  sumberAir: "",
  kondisiHewan: "",
  pemilikHewan: "",
  alamatPemilik: "",
  kontakPemilik: "",
  riwayatVaksin: "",
  tanggalVaksin: "",
  namaKorban: "",
  umurKorban: "",
  alamatKorban: "",
  noHpKorban: "",
  jkKorban: "",
  kondisiKorban: "",
  kondisiUmumKorban: "",
  pertolonganPertama: "",
  detailPertolongan: "",
  kondisiLuka: "",
  lokasiLuka: "",
  tindakanHPR: "",
  tindakanKasus: "",
  tindakanMasyarakat: "",
  rekomendasi: "",
  sumberLaporan: "",
  namaFaskes: "",
  kelurahanDomisili: "",
  kecamatanDomisili: "",
  kabupatenKotaDomisili: "",
  provinsiDomisili: "",
  fotoDokumentasi: "",
  timKetua: "",
  timAnggota: "",
  tanggalPelaksanaan: new Date().toISOString().slice(0, 10),
  pelaksanaNama: DEFAULT_PELAKSANA_NAMA,
  pelaksanaNIP: DEFAULT_PELAKSANA_NIP,
  tandaTanganUrl: OFFICIAL_SIGNATURE_STAMP_URL,
  tandaTanganOtomatis: false,
  jenisTandaTangan: "gambar"
};

const listKelurahan = [
  "Sananwetan",
  "Gedog",
  "Bendogerit",
  "Karangtengah",
  "Klampok",
  "Plosokerep",
  "Rembang"
];

const listKecamatan = ["Sananwetan", "Kepanjenkidul", "Sukorejo"];
const listKabKota = ["Kota Blitar", "Kab Blitar"];
const OTHER_VAL = "Lainnya";
const OTHER_DATALIST = "Lainnya - ketik manual";

export default function App() {
  // Baca draft sekali saat inisialisasi (key: draft_ghpr_sananwetan, otomatis kedaluwarsa > 7 hari)
  const initialDraftRef = useRef<GHPRDraftPayload | null | undefined>(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = loadDraft(initialFormState);
  }
  const initialRestoredDraft = initialDraftRef.current;

  const [step, setStep] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_STEP);
      if (saved) {
        const parsed = Number(saved);
        if (parsed >= 1 && parsed <= 4) return parsed;
      }
    } catch {
      // abaikan
    }
    return 1;
  });

  // State Accordion 7 Bagian (pulihkan bagian terakhir dari draft jika ada, default Bagian 1)
  const [activeSection, setActiveSection] = useState<number | null>(() =>
    initialRestoredDraft ? initialRestoredDraft.activeSection : 1
  );
  const [headerHeight, setHeaderHeight] = useState<number>(64);
  const [progressBarHeight, setProgressBarHeight] = useState<number>(52);

  const [formData, setFormData] = useState<FormGHPRData>(() => {
    if (initialRestoredDraft) {
      return {
        ...initialFormState,
        ...initialRestoredDraft.formData,
        pelaksanaNama: DEFAULT_PELAKSANA_NAMA,
        pelaksanaNIP: DEFAULT_PELAKSANA_NIP,
        tandaTanganUrl: getOfficialSignatureUrl(initialRestoredDraft.formData.tandaTanganUrl),
        jenisTandaTangan: "gambar",
        tandaTanganOtomatis: false
      };
    }
    return initialFormState;
  });

  const [draftSaveState, setDraftSaveState] = useState<DraftSaveState>(() =>
    initialRestoredDraft ? "saved" : "idle"
  );
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(() =>
    initialRestoredDraft ? initialRestoredDraft.savedAt : null
  );
  const [hasSavedDraft, setHasSavedDraft] = useState<boolean>(() => Boolean(initialRestoredDraft));
  const [showDraftRestoreBanner, setShowDraftRestoreBanner] = useState<boolean>(() =>
    Boolean(initialRestoredDraft)
  );
  const [showDeleteDraftModal, setShowDeleteDraftModal] = useState<boolean>(false);

  const [lastSavedTime, setLastSavedTime] = useState<string | null>(() =>
    initialRestoredDraft ? formatDraftTimeOnly(initialRestoredDraft.savedAt) : null
  );

  // Refs untuk debounce auto-draft, mencegah penimpaan timestamp saat baru dimuat, dan cegah kirim dobel
  const isFirstDraftRenderRef = useRef<boolean>(true);
  const suppressNextAutoSaveRef = useRef<boolean>(false);
  const draftDebounceTimerRef = useRef<number | null>(null);
  const latestDraftSnapshotRef = useRef<{
    formData: FormGHPRData;
    activeSection: number;
    editingCaseId: string | null;
  }>({
    formData: initialRestoredDraft ? initialRestoredDraft.formData : initialFormState,
    activeSection: initialRestoredDraft ? initialRestoredDraft.activeSection : 1,
    editingCaseId: initialRestoredDraft?.editingCaseId || null
  });
  const isSubmittingRef = useRef<boolean>(false);

  const [errors, setErrors] = useState<FormErrors>({});
  const [webAppUrl, setWebAppUrl] = useState<string>(() => {
    // Check URL parameters first for cross-domain sharing
    if (typeof window !== "undefined") {
      try {
        const params = new URLSearchParams(window.location.search);
        const ep = params.get("endpoint") || params.get("webAppUrl") || params.get("url");
        if (ep && ep.includes("script.google.com") && ep.startsWith("http")) {
          localStorage.setItem("ghpr_google_sheets_url_v1", ep);
          return ep;
        }
      } catch (err) {}
    }
    try {
      const saved = localStorage.getItem("ghpr_google_sheets_url_v1");
      if (saved && saved.trim() && saved.startsWith("https://script.google.com/macros/s/")) {
        return saved.trim();
      }
    } catch (e) {
      console.warn("Gagal membaca webAppUrl dari localStorage:", e);
    }
    return DEFAULT_WEB_APP_URL;
  });
  const [isAdminMode, setIsAdminMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const params = new URLSearchParams(window.location.search);
        if (
          params.get("admin") === "1" ||
          params.get("admin") === "true" ||
          params.get("mode") === "admin" ||
          params.get("dev") === "1"
        ) {
          return true;
        }
        const saved = localStorage.getItem("ghpr_app_view_mode");
        if (saved === "admin") return true;
      } catch (e) {}
    }
    return false;
  });

  const [showConfig, setShowConfig] = useState<boolean>(false);
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [editingCaseId, setEditingCaseId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_EDITING_ID);
    } catch {
      return null;
    }
  });
  const [showJsonModal, setShowJsonModal] = useState<boolean>(false);
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittedData, setSubmittedData] = useState<SubmissionResult | null>(null);
  const [submitError, setSubmitError] = useState<string>("");
  const [feedbackCount, setFeedbackCount] = useState<number>(0);

  // Tab Navigasi & Hak Akses Pengguna (Default: "home" untuk Portal Publikasi Infografis Kasus GHPR)
  const [activeTab, setActiveTab] = useState<ActiveAppTab>(() => {
    try {
      const saved = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(STORAGE_KEY_ACTIVE_TAB) : null;
      if (saved === "home" || saved === "monitoring" || saved === "form" || saved === "settings") {
        return saved as ActiveAppTab;
      }
    } catch (e) {}
    return "home";
  });

  const [adminSettingsSubTab, setAdminSettingsSubTab] = useState<"accounts" | "sync" | "sheets" | "github" | "flexible_form">("flexible_form");
  const [sheetConfig, setSheetConfig] = useState<ConnectedSheetConfig>(() => getSavedSheetConfig());

  const [currentUser, setCurrentUser] = useState<UserAccessProfile | null>(() => {
    return getActiveUserProfile();
  });

  // Mode Form Fleksibel (Bebas Bintang): default false untuk semua pengguna (kunci versi baru, abaikan kunci lama)
  const [isFlexibleMode, setIsFlexibleMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_FLEXIBLE_MODE);
      return stored === "true";
    } catch {
      return false;
    }
  });
  const [missingCoreFields, setMissingCoreFields] = useState<CoreRequiredFieldItem[]>([]);

  const isAdminOrKoordinatorUser = isAdminOrKoordinator(currentUser);
  const isEffectiveFlexibleMode = isAdminOrKoordinatorUser && isFlexibleMode;

  const toggleFlexibleMode = (val?: boolean) => {
    if (!isAdminOrKoordinator(currentUser)) return;
    const nextVal = typeof val === "boolean" ? val : !isFlexibleMode;
    setIsFlexibleMode(nextVal);
    try {
      localStorage.setItem(STORAGE_KEY_FLEXIBLE_MODE, String(nextVal));
    } catch (e) {}
    setErrors({});
    setMissingCoreFields([]);
    setSubmitError("");
  };

  // Notifikasi Sesi Berakhir Otomatis (hanya jika benar-benar kedaluwarsa atau tidak aktif 1 jam)
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    const active = getActiveUserProfile();
    if (active) return "";
    const last = getLastLogoutReason();
    if (last?.reason === "tidak-aktif-1-jam") {
      return "Sesi Anda telah berakhir secara otomatis karena tidak ada aktivitas selama 1 jam. Silakan masuk kembali.";
    }
    if (last?.reason === "kedaluwarsa") {
      return "Masa berlaku sesi login Anda telah habis. Silakan masuk kembali.";
    }
    return "";
  });

  // Peringatan ringan bila sinkronisasi akun belum memuat username aktif (sesi tetap berjalan)
  const [accountSyncWarning, setAccountSyncWarning] = useState<string>("");
  const currentUserRef = useRef<UserAccessProfile | null>(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Listener Aktivitas Pengguna & Pemantau Inaktivitas 1 Jam (HANYA untuk sesi tanpa "Ingat saya")
  useEffect(() => {
    if (!currentUser) return;

    // Catat aktivitas awal saat login aktif
    recordUserActivity();

    let lastRecordedTs = 0;
    const handleUserActivity = () => {
      const now = Date.now();
      // Throttle: simpan maksimal tiap 3 detik untuk efisiensi
      if (now - lastRecordedTs > 3000) {
        lastRecordedTs = now;
        recordUserActivity();
      }
    };

    const activityEvents = [
      "mousemove",
      "mousedown",
      "keydown",
      "touchstart",
      "scroll",
      "click",
      "focus"
    ];

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    // Pengecekan interval berkala setiap 10 detik
    const inactivityInterval = setInterval(() => {
      // Sesi "Ingat saya" tidak boleh logout karena tidak aktif 1 jam — hanya cek kedaluwarsa 7 hari
      if (isRememberMeSession()) {
        const expReason = getSessionExpiryReason();
        if (expReason === "kedaluwarsa") {
          logoutPetugas("kedaluwarsa");
          setCurrentUser(null);
          setSessionExpiredNotice("Masa berlaku sesi login Anda telah habis. Silakan masuk kembali.");
        }
        return;
      }

      const lastActive = getLastUserActivityTimestamp();
      if (lastActive > 0 && Date.now() - lastActive >= INACTIVITY_TIMEOUT_MS) {
        // Otomatis logout karena tidak aktif selama 1 jam (tanpa Ingat Saya)
        logoutPetugas("tidak-aktif-1-jam");
        setCurrentUser(null);
        setShowLoginModal(false);
        setShowSearchModal(false);
        setShowJsonModal(false);
        setShowPdfModal(false);
        setShowResetModal(false);
        setShowConfig(false);
        setShowOfflineModal(false);
        setSessionExpiredNotice(
          "Sesi Anda telah berakhir secara otomatis karena tidak ada aktivitas selama 1 jam. Silakan masuk kembali."
        );
        return;
      }

      const expReason = getSessionExpiryReason();
      if (expReason) {
        logoutPetugas(expReason);
        setCurrentUser(null);
        setSessionExpiredNotice(
          expReason === "tidak-aktif-1-jam"
            ? "Sesi Anda telah berakhir secara otomatis karena tidak ada aktivitas selama 1 jam. Silakan masuk kembali."
            : "Masa berlaku sesi login Anda telah habis. Silakan masuk kembali."
        );
      }
    }, 10000);

    return () => {
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      clearInterval(inactivityInterval);
    };
  }, [currentUser]);

  // State untuk navigasi dari notifikasi langsung ke pasien tertentu di dashboard
  const [targetNotificationPatientId, setTargetNotificationPatientId] = useState<string | null>(null);
  const [targetNotificationAction, setTargetNotificationAction] = useState<"update_var" | "open_detail" | "update_log" | null>(null);

  // Otomatis sinkronisasi data publik dari Google Sheets saat aplikasi pertama kali dibuka
  useEffect(() => {
    const syncInitialPublicData = async () => {
      try {
        await Promise.allSettled([
          syncOfficerProfilesFromGoogleSheets(),
          syncPatientsFromGoogleSheets()
        ]);
        setPatientsList(getAllPatients());
      } catch (err) {
        console.warn("Public initial sync notice:", err);
      }
    };
    syncInitialPublicData();
  }, []);

  useEffect(() => {
    const handleOfficersSync = () => {
      const refreshed = getActiveUserProfile();
      // Jangan pernah mengosongkan currentUser dari event sinkronisasi latar belakang
      if (refreshed) {
        setCurrentUser(refreshed);
      }
    };
    const handlePatientDataSync = () => {
      setPatientsList(getAllPatients());
    };
    window.addEventListener("ghpr_officers_updated", handleOfficersSync);
    window.addEventListener("ghpr_patient_data_updated", handlePatientDataSync);
    window.addEventListener("storage", handleOfficersSync);
    window.addEventListener("storage", handlePatientDataSync);
    return () => {
      window.removeEventListener("ghpr_officers_updated", handleOfficersSync);
      window.removeEventListener("ghpr_patient_data_updated", handlePatientDataSync);
      window.removeEventListener("storage", handleOfficersSync);
      window.removeEventListener("storage", handlePatientDataSync);
    };
  }, []);

  // Otomatis logout & buka modal login jika server secara eksplisit menolak sesi (bukan karena token kosong)
  useEffect(() => {
    const handleSessionInvalid = (evt: Event) => {
      const detail = (evt as CustomEvent<{ reason?: string; code?: string }>).detail;
      if (detail?.code === "empty_token") return;
      logoutPetugas("kedaluwarsa");
      setCurrentUser(null);
      setIsAdminMode(false);
      setActiveTab("home");
      setSessionExpiredNotice(
        detail?.reason || "Masa berlaku sesi login Anda telah habis. Silakan login kembali."
      );
      setLoginModalKey((k) => k + 1);
      setShowLoginModal(true);
    };
    window.addEventListener("ghpr_session_invalid", handleSessionInvalid);
    return () => {
      window.removeEventListener("ghpr_session_invalid", handleSessionInvalid);
    };
  }, []);

  const [showLoginModal, setShowLoginModal] = useState<boolean>(false);
  const [loginModalKey, setLoginModalKey] = useState<number>(0);
  const [patientsList, setPatientsList] = useState<PatientMonitoringItem[]>(() => getAllPatients());

  // State Manajemen Mode Offline & Antrean Sinkronisasi
  const [isOnline, setIsOnline] = useState<boolean>(() => isAppOnline());
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(() => getPendingQueueCount());
  const [showOfflineModal, setShowOfflineModal] = useState<boolean>(false);

  useEffect(() => {
    const handleNetworkChange = () => {
      setIsOnline(isAppOnline());
      setPendingOfflineCount(getPendingQueueCount());
    };

    const handleBackOnline = async () => {
      handleNetworkChange();
      const count = getPendingQueueCount();
      if (count > 0 && isAppOnline()) {
        try {
          const res = await syncAllPendingQueue(webAppUrl);
          setPendingOfflineCount(getPendingQueueCount());
          handleRefreshPatients();
          if (res.succeeded > 0) {
            setResetSuccessMessage(
              `Sinkronisasi Otomatis: ${res.succeeded} data laporan & pemantauan offline berhasil dikirim ke Google Sheets!`
            );
            setTimeout(() => setResetSuccessMessage(""), 5000);
          }
        } catch (e) {
          console.warn("Gagal auto sync saat kembali online:", e);
        }
      }
    };

    window.addEventListener("online", handleBackOnline);
    window.addEventListener("offline", handleNetworkChange);
    window.addEventListener("ghpr-offline-queue-updated", handleNetworkChange);

    return () => {
      window.removeEventListener("online", handleBackOnline);
      window.removeEventListener("offline", handleNetworkChange);
      window.removeEventListener("ghpr-offline-queue-updated", handleNetworkChange);
    };
  }, [webAppUrl]);

  useEffect(() => {
    // Jalankan sinkronisasi cloud otomatis saat aplikasi pertama kali dimuat (tidak pernah logout)
    pullAllCloudData(webAppUrl)
      .then((res) => {
        handleRefreshPatients();
        if (res.sessionSyncWarning && currentUserRef.current) {
          setAccountSyncWarning(res.sessionSyncWarning);
        } else {
          setAccountSyncWarning("");
        }
        const refreshedUser = getActiveUserProfile();
        if (refreshedUser) {
          setCurrentUser(refreshedUser);
        }
      })
      .catch((err) => {
        console.warn("Startup cloud sync notice:", err);
      });
  }, []);

  const handleRefreshPatients = useCallback(() => {
    setPatientsList(getAllPatients());
  }, []);

  // Sistem Notifikasi Pemantauan Pasien & Jatuh Tempo VAR
  const monitoringNotifications = useMemo(() => {
    if (!currentUser) return [];
    return computeAppNotifications(patientsList, currentUser);
  }, [patientsList, currentUser]);

  const dueNotificationCount = useMemo(() => {
    if (!currentUser) return 0;
    return patientsList.filter((p) => {
      if (!isValidStatsRecord(p)) return false;
      if (!currentUser.isKoordinator && currentUser.kelurahan !== "Semua") {
        if ((p.kelurahan || "").toLowerCase() !== (currentUser.kelurahan || "").toLowerCase()) {
          return false;
        }
      }
      return checkPatientNotificationBadge(p).isDue;
    }).length;
  }, [patientsList, currentUser]);

  const newPatientNotificationCount = useMemo(() => {
    return monitoringNotifications.filter((n) => n.type === "new_patient").length;
  }, [monitoringNotifications]);

  const handleSelectNotificationAction = (
    patientId: string,
    actionType?: "update_var" | "open_detail" | "update_log"
  ) => {
    setTargetNotificationPatientId(patientId);
    setTargetNotificationAction(actionType || "open_detail");
    handleSwitchTab("monitoring");
  };

  const handleLoginSuccess = (user: UserAccessProfile) => {
    setCurrentUser(user);
    setSessionExpiredNotice("");
    setAccountSyncWarning("");

    const isUserAdmin = (user.username || "").toLowerCase() === "admin";
    const wilayahLabel =
      isUserAdmin || user.isKoordinator || user.kelurahan === "Semua"
        ? "Semua Wilayah"
        : `Kel. ${user.kelurahan}`;

    // Sesuaikan data form awal dengan identitas dan hak akses petugas yang login
    setFormData((prev) => ({
      ...prev,
      kelurahan: !user.isKoordinator && user.kelurahan !== "Semua" ? user.kelurahan : prev.kelurahan || "Sananwetan",
      kelurahanCustom: "",
      timKetua: user.nama || prev.timKetua,
      pelaksanaNama: user.nama || prev.pelaksanaNama,
      pelaksanaNIP: user.nip && user.nip !== "-" ? user.nip : prev.pelaksanaNIP
    }));

    if (isUserAdmin) {
      setActiveTab("monitoring");
      setIsAdminMode(true);
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "monitoring");
        }
        localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "monitoring");
        localStorage.setItem("ghpr_app_view_mode", "admin");
      } catch (e) {}
    } else {
      // Selain username admin, formulir PE GHPR & input pasien baru dihilangkan, langsung ke Daftar Pasien Dipantau
      setActiveTab("monitoring");
      setIsAdminMode(false);
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "monitoring");
        }
        localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "monitoring");
        localStorage.setItem("ghpr_app_view_mode", "public");
      } catch (e) {}
    }

    setResetSuccessMessage(`Selamat datang, ${user.nama}. Anda masuk untuk wilayah ${wilayahLabel}.`);

    // Segarkan data dari Google Sheets / Cloud seketika setelah login berhasil
    pullAllCloudData(webAppUrl)
      .then(() => {
        handleRefreshPatients();
      })
      .catch((err) => {
        console.warn("Login cloud sync notice:", err);
      });

    setTimeout(() => setResetSuccessMessage(""), 5000);
  };

  const handleLogout = () => {
    logoutPetugas("manual");
    setLoginModalKey((k) => k + 1);
    setCurrentUser(null);
    setAccountSyncWarning("");
    setShowLoginModal(false);
    setSessionExpiredNotice("");
    setActiveTab("home");
    setIsAdminMode(false);
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "home");
      }
      localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "home");
    } catch (e) {}

    // Segarkan ulang data dari Google Sheets / Cloud saat logout
    pullAllCloudData(webAppUrl)
      .then(() => {
        handleRefreshPatients();
      })
      .catch((err) => {
        console.warn("Logout cloud sync notice:", err);
      });
  };

  const flushPendingDraftNow = useCallback(() => {
    if (draftDebounceTimerRef.current === null) return;
    window.clearTimeout(draftDebounceTimerRef.current);
    draftDebounceTimerRef.current = null;
    const snap = latestDraftSnapshotRef.current;
    if (!hasMeaningfulDraftContent(snap.formData, initialFormState)) return;
    const now = Date.now();
    const ok = saveDraft({
      version: 1,
      formData: snap.formData,
      activeSection: snap.activeSection,
      savedAt: now,
      editingCaseId: snap.editingCaseId
    });
    if (ok) {
      setDraftSaveState("saved");
      setDraftSavedAt(now);
      setLastSavedTime(formatDraftTimeOnly(now));
      setHasSavedDraft(true);
    } else {
      setDraftSaveState("error");
    }
  }, []);

  const handleSwitchTab = (tab: ActiveAppTab) => {
    if (activeTab === "form" && tab !== "form") {
      flushPendingDraftNow();
    }

    if (tab === "home") {
      setActiveTab("home");
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "home");
        }
        localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "home");
      } catch (e) {}
      return;
    }

    const activeProfile = currentUserRef.current || currentUser || getActiveUserProfile();
    if (tab === "monitoring" && !activeProfile) {
      setShowLoginModal(true);
      return;
    }
    if (tab === "monitoring" && !currentUser && activeProfile) {
      setCurrentUser(activeProfile);
    }

    const isUserAdmin = (activeProfile?.username || "").toLowerCase() === "admin";
    if (!isUserAdmin) {
      if (tab === "settings") {
        setActiveTab(activeProfile ? "monitoring" : "home");
        return;
      }
      if (tab === "form" && !editingCaseId) {
        setActiveTab(activeProfile ? "monitoring" : "home");
        return;
      }
    }
    if (tab === "settings" && !isAdminMode) {
      setActiveTab(activeProfile ? "monitoring" : "home");
      return;
    }
    setActiveTab(tab);
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem(STORAGE_KEY_ACTIVE_TAB, tab);
      }
      localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, tab);
    } catch (e) {}

    if (tab === "monitoring") {
      pullAllCloudData(webAppUrl)
        .then((res) => {
          handleRefreshPatients();
          if (res.sessionSyncWarning && (currentUserRef.current || getActiveUserProfile())) {
            setAccountSyncWarning(res.sessionSyncWarning);
          } else {
            setAccountSyncWarning("");
          }
        })
        .catch(() => {
          if (currentUserRef.current || getActiveUserProfile()) {
            setAccountSyncWarning("Data akun belum tersinkron, sesi tetap berjalan.");
          }
        });
    }
  };

  const handleStartNewPatientInput = () => {
    const isUserAdmin = (currentUser?.username || "").toLowerCase() === "admin";
    if (!isUserAdmin) {
      setResetSuccessMessage("Formulir PE GHPR dan Input Pasien Baru hanya dapat diakses oleh username Admin.");
      setTimeout(() => setResetSuccessMessage(""), 4000);
      return;
    }

    flushPendingDraftNow();

    // Jangan hapus draft pasien baru yang sudah tersimpan; pulihkan agar petugas bisa melanjutkan
    const existingDraft = loadDraft(initialFormState);
    if (existingDraft && !existingDraft.editingCaseId) {
      const restoredForm: FormGHPRData = {
        ...initialFormState,
        ...existingDraft.formData,
        pelaksanaNama: DEFAULT_PELAKSANA_NAMA,
        pelaksanaNIP: DEFAULT_PELAKSANA_NIP,
        tandaTanganUrl: getOfficialSignatureUrl(existingDraft.formData.tandaTanganUrl),
        jenisTandaTangan: "gambar",
        tandaTanganOtomatis: false
      };
      suppressNextAutoSaveRef.current = false;
      latestDraftSnapshotRef.current = {
        formData: restoredForm,
        activeSection: existingDraft.activeSection,
        editingCaseId: null
      };
      setFormData(restoredForm);
      setEditingCaseId(null);
      setActiveSection(existingDraft.activeSection);
      setHasSavedDraft(true);
      setDraftSavedAt(existingDraft.savedAt);
      setLastSavedTime(formatDraftTimeOnly(existingDraft.savedAt));
      setDraftSaveState("saved");
      setShowDraftRestoreBanner(true);
      setErrors({});
      setMissingCoreFields([]);
      setSubmitError("");
      setSubmittedData(null);
      try {
        localStorage.removeItem(STORAGE_KEY_EDITING_ID);
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.removeItem(STORAGE_KEY_EDITING_ID);
        }
      } catch (e) {}
    } else {
      handleNewReport();
    }

    setActiveTab("form");
    setIsAdminMode(true);
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "form");
      }
      localStorage.setItem(STORAGE_KEY_ACTIVE_TAB, "form");
    } catch (e) {}
  };

  const handleOpenPatientFullFormEdit = (patient: PatientMonitoringItem) => {
    const access = evaluatePatientCorrectionAccess(patient, currentUser);
    if (!access.canEdit) {
      setSubmitError(
        access.blockReason === "wrong_domicile"
          ? `Akses ditolak: Anda hanya dapat mengedit pasien domisili Kel. ${currentUser?.kelurahan || "-"}.`
          : "Masa koreksi 7 hari setelah selesai observasi sudah berakhir. Hubungi Admin/Koordinator untuk membuka kunci data pasien ini."
      );
      return;
    }

    const raw: Record<string, any> = patient.fullData || {};

    const cleanUmurKorban = (() => {
      const val = String(patient.umurKorban || raw.umurKorban || "").trim();
      const digits = val.replace(/[^\d]/g, "");
      return digits || (val !== "-" ? val : "");
    })();

    const cleanUmurHewan = (() => {
      const val = String(raw.umurHewan || patient.fullData?.umurHewan || "").trim();
      if (!val || val === "-") return "";
      const m = val.match(/^(\d+(?:[.,]\d+)?)/);
      return m ? m[1] : val.replace(/[^\d.,]/g, "").trim();
    })();

    const resolvedSatuanUmur = (() => {
      const val = String(raw.umurHewan || patient.fullData?.umurHewan || "").trim().toLowerCase();
      if (val.includes("bulan")) return "Bulan";
      if (val.includes("hari")) return "Hari";
      return raw.satuanUmur || patient.fullData?.satuanUmur || "Tahun";
    })();

    const cleanNoHpKorban = (() => {
      const val = String(patient.noHpKorban || patient.kontakKorban || raw.noHpKorban || raw.kontakKorban || "").trim();
      return val !== "-" ? val : "";
    })();

    const cleanPakan = (() => {
      const val = String(raw.pakan || patient.fullData?.pakan || "").trim();
      return (val === "-" || val === "Sisa Makanan Rumah Tangga") ? "" : val;
    })();

    const cleanBiosekuriti = (() => {
      const val = String(raw.biosekuriti || raw["Biosekuriti Kandang"] || raw["Biosecurity"] || patient.fullData?.biosekuriti || "").trim();
      return val === "-" ? "" : val;
    })();

    const updatedForm: FormGHPRData = {
      ...initialFormState,
      waktuKejadian: patient.waktuKejadian || raw.waktuKejadian || "",
      tanggalKejadian: patient.tanggalKejadian || patient.waktuKejadian || raw.waktuKejadian || "",
      jamKejadian: patient.jamKejadian || raw.jamKejadian || "",
      tanggalBerkunjungFaskes: patient.tanggalBerkunjungFaskes || raw.tanggalBerkunjungFaskes || "",
      namaFaskes: "", // Isian di awal dikosongkan sesuai permintaan
      alamatKejadian: patient.alamatKorban || raw.alamatKejadian || "",
      kelurahan: patient.kelurahan || raw.kelurahan || "",
      kelurahanCustom: patient.kelurahan || "",
      kecamatan: patient.kecamatan || "Sananwetan",
      kecamatanCustom: "",
      kabupatenKota: patient.kabupatenKota || "Kota Blitar",
      kabupatenKotaCustom: "",
      provinsi: "Jawa Timur",
      sumberInfo: raw.sumberInfo || raw.sumberLaporan || "Laporan Petugas Puskesmas",
      sumberLaporan: raw.sumberLaporan || raw.sumberInfo || "Laporan Faskes",
      kronologi: raw.kronologi || `Kasus gigitan HPR di wilayah Kel. ${patient.kelurahan}`,
      spesiesHPR: patient.spesiesHPR || "Anjing",
      spesiesLain: "",
      ras: patient.rasHewan || "",
      jkHewan: raw.jkHewan || "Jantan",
      umurHewan: cleanUmurHewan,
      satuanUmur: resolvedSatuanUmur,
      metodePelihara: raw.metodePelihara || "Diliarkan / Bebas",
      asalHewan: raw.asalHewan || "Lokal",
      pakan: cleanPakan,
      biosekuriti: cleanBiosekuriti,
      sumberAir: raw.sumberAir || "Sumur",
      kondisiHewan: patient.kondisiHewan || "Dalam Observasi",
      pemilikHewan: patient.pemilikHewan || "",
      alamatPemilik: patient.alamatPemilik || "",
      kontakPemilik: patient.kontakPemilik || "",
      riwayatVaksin: raw.riwayatVaksin || "Tidak Tahu",
      tanggalVaksin: raw.tanggalVaksin || "",
      namaKorban: patient.namaKorban || "",
      umurKorban: cleanUmurKorban,
      noHpKorban: cleanNoHpKorban,
      alamatKorban: patient.alamatKorban || "",
      kelurahanDomisili: patient.kelurahanDomisili || raw.kelurahanDomisili || "",
      kelurahanDomisiliCustom: "",
      kecamatanDomisili: patient.kecamatanDomisili || raw.kecamatanDomisili || "",
      kecamatanDomisiliCustom: "",
      kabupatenKotaDomisili: patient.kabupatenKotaDomisili || raw.kabupatenKotaDomisili || "",
      kabupatenKotaDomisiliCustom: "",
      provinsiDomisili: patient.provinsiDomisili || raw.provinsiDomisili || "",
      jkKorban: patient.jkKorban || "Laki-laki",
      kondisiKorban: raw.kondisiUmumKorban || raw.kondisiKorban || patient.kondisiUmumKorban || patient.kondisiKorban || "Sehat",
      kondisiUmumKorban: raw.kondisiUmumKorban || raw.kondisiKorban || patient.kondisiUmumKorban || patient.kondisiKorban || "Sehat",
      pertolonganPertama: patient.pertolonganPertama || "Cuci luka sabun air mengalir 15 menit",
      detailPertolongan: patient.detailPertolongan || "",
      kondisiLuka: patient.kondisiLuka || "Luka gigitan",
      lokasiLuka: patient.lokasiLuka || "",
      tindakanHPR: patient.tindakanHPR || "Observasi 14 Hari",
      tindakanKasus: patient.tindakanKasus || "Pemberian VAR",
      tindakanMasyarakat: raw.tindakanMasyarakat || "",
      rekomendasi: patient.rekomendasi || "Observasi harian kondisi hewan dan korban",
      fotoDokumentasi: raw.fotoDokumentasi || "",
      timKetua: raw.timKetua || currentUser.nama,
      timAnggota: raw.timAnggota || "Kader Kesehatan Kelurahan",
      tanggalPelaksanaan: raw.tanggalPelaksanaan || new Date().toISOString().slice(0, 10),
      pelaksanaNama: DEFAULT_PELAKSANA_NAMA,
      pelaksanaNIP: DEFAULT_PELAKSANA_NIP,
      tandaTanganUrl: OFFICIAL_SIGNATURE_STAMP_URL,
      tandaTanganOtomatis: false,
      jenisTandaTangan: "gambar"
    };

    setFormData(updatedForm);
    setEditingCaseId(patient.id_kasus);
    try {
      localStorage.setItem(STORAGE_KEY_EDITING_ID, patient.id_kasus);
    } catch (e) {}
    setStep(1);
    setActiveSection(1);
    setSubmittedData(null);
    setSubmitError("");
    setResetSuccessMessage(
      `Kasus ${patient.id_kasus} (${patient.namaKorban}) siap diedit di formulir. Silakan sesuaikan data dan simpan.`
    );
    handleSwitchTab("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOpenPatientPdfPrint = (patient: PatientMonitoringItem) => {
    const raw: Record<string, any> = patient.fullData || {};
    const effectiveTglBerkunjung = patient.tanggalBerkunjungFaskes || raw.tanggalBerkunjungFaskes || raw["Tgl berkunjung difaskes"] || raw["Tanggal Berkunjung ke Faskes"] || "";
    const effectiveFaskesOrSumber = patient.sumberLaporan || raw.sumberLaporan || patient.namaFaskes || raw.namaFaskes || raw["Sumber Laporan"] || raw["Nama Faskes"] || "";

    const printForm: FormGHPRData = {
      ...initialFormState,
      ...(patient.fullData || {}),
      id_kasus: patient.id_kasus,
      waktuKejadian: patient.waktuKejadian || raw.waktuKejadian || "",
      tanggalKejadian: patient.tanggalKejadian || patient.waktuKejadian || raw.tanggalKejadian || raw.waktuKejadian || "",
      jamKejadian: patient.jamKejadian || raw.jamKejadian || "",
      tanggalBerkunjungFaskes: effectiveTglBerkunjung,
      namaFaskes: effectiveFaskesOrSumber || "Puskesmas Sananwetan",
      alamatKejadian: patient.alamatKorban || raw.alamatKejadian || "",
      kelurahan: patient.kelurahan || raw.kelurahan || "",
      kelurahanCustom: patient.kelurahan || "",
      kecamatan: patient.kecamatan || raw.kecamatan || "Sananwetan",
      kecamatanCustom: "",
      kabupatenKota: patient.kabupatenKota || raw.kabupatenKota || "Kota Blitar",
      kabupatenKotaCustom: "",
      provinsi: raw.provinsi || "Jawa Timur",
      sumberInfo: raw.sumberInfo || "Laporan Petugas Puskesmas",
      kronologi: raw.kronologi || `Kasus gigitan HPR di wilayah Kel. ${patient.kelurahan || "-"}`,
      spesiesHPR: patient.spesiesHPR || raw.spesiesHPR || "Anjing",
      spesiesLain: raw.spesiesLain || "",
      ras: patient.rasHewan || raw.ras || "Lokal",
      jkHewan: raw.jkHewan || "Jantan",
      umurHewan: (() => {
        const val = String(raw.umurHewan || patient.fullData?.umurHewan || "").trim();
        if (!val || val === "-") return "";
        const m = val.match(/^(\d+(?:[.,]\d+)?)/);
        return m ? m[1] : val.replace(/[^\d.,]/g, "").trim();
      })(),
      satuanUmur: raw.satuanUmur || "Tahun",
      metodePelihara: raw.metodePelihara || "Diliarkan / Bebas",
      asalHewan: raw.asalHewan || "Lokal",
      pakan: (raw.pakan && raw.pakan !== "-" && raw.pakan !== "Sisa Makanan Rumah Tangga") ? raw.pakan : "",
      biosekuriti: (raw.biosekuriti && raw.biosekuriti !== "-") ? raw.biosekuriti : (raw["Biosekuriti Kandang"] || ""),
      sumberAir: raw.sumberAir || "Sumur",
      kondisiHewan: patient.kondisiHewan || raw.kondisiHewan || "Dalam Observasi",
      pemilikHewan: patient.pemilikHewan || raw.pemilikHewan || "-",
      alamatPemilik: patient.alamatPemilik || raw.alamatPemilik || "-",
      kontakPemilik: patient.kontakPemilik || raw.kontakPemilik || "-",
      riwayatVaksin: raw.riwayatVaksin || "Tidak Tahu",
      tanggalVaksin: raw.tanggalVaksin || "",
      namaKorban: patient.namaKorban || raw.namaKorban || "",
      umurKorban: (() => {
        const val = String(patient.umurKorban || raw.umurKorban || "").trim();
        return val.replace(/[^\d]/g, "") || (val !== "-" ? val : "");
      })(),
      noHpKorban: patient.noHpKorban || patient.kontakKorban || raw.noHpKorban || raw.kontakKorban || "-",
      alamatKorban: patient.alamatKorban || raw.alamatKorban || "-",
      kelurahanDomisili: patient.kelurahanDomisili || raw.kelurahanDomisili || "",
      kecamatanDomisili: patient.kecamatanDomisili || raw.kecamatanDomisili || "",
      kabupatenKotaDomisili: patient.kabupatenKotaDomisili || raw.kabupatenKotaDomisili || "",
      provinsiDomisili: patient.provinsiDomisili || raw.provinsiDomisili || "",
      jkKorban: patient.jkKorban || raw.jkKorban || "Laki-laki",
      kondisiKorban: raw.kondisiKorban || "Luka gigitan dalam perawatan",
      pertolonganPertama: patient.pertolonganPertama || raw.pertolonganPertama || "Cuci luka sabun air mengalir 15 menit",
      detailPertolongan: patient.detailPertolongan || raw.detailPertolongan || patient.pertolonganPertama || "",
      kondisiLuka: patient.kondisiLuka || raw.kondisiLuka || "Kategori 2",
      lokasiLuka: patient.lokasiLuka || raw.lokasiLuka || "Tangan",
      tindakanHPR: patient.tindakanHPR || raw.tindakanHPR || "Observasi 14 Hari",
      tindakanKasus: patient.tindakanKasus || raw.tindakanKasus || "Pemberian VAR",
      tindakanMasyarakat: raw.tindakanMasyarakat || "-",
      rekomendasi: patient.rekomendasi || raw.rekomendasi || "Observasi harian kondisi hewan dan korban",
      sumberLaporan: effectiveFaskesOrSumber || raw.sumberLaporan || "Laporan Petugas Faskes",
      fotoDokumentasi: raw.fotoDokumentasi || "",
      timKetua: raw.timKetua || currentUser?.nama || "Petugas Puskesmas",
      timAnggota: raw.timAnggota || "Kader Kesehatan Kelurahan",
      tanggalPelaksanaan: raw.tanggalPelaksanaan || patient.waktuKejadian || new Date().toISOString().slice(0, 10),
      pelaksanaNama: DEFAULT_PELAKSANA_NAMA,
      pelaksanaNIP: DEFAULT_PELAKSANA_NIP,
      statusPemantauan: patient.statusPemantauan || raw.statusPemantauan,
      hariObservasiKe: patient.hariObservasiKe || raw.hariObservasiKe,
      statusHewanObservasi: patient.statusHewanObservasi || raw.statusHewanObservasi,
      jadwalVAR: patient.jadwalVAR || raw.jadwalVAR,
      catatanPerkembanganHarian: patient.catatanPerkembanganHarian || raw.catatanPerkembanganHarian,
      riwayatLog: patient.riwayatLog || raw.riwayatLog,
      tandaTanganUrl: OFFICIAL_SIGNATURE_STAMP_URL,
      tandaTanganOtomatis: false,
      jenisTandaTangan: "gambar"
    };

    setFormData(printForm);
    setShowPdfModal(true);
  };

  // Simpan snapshot terbaru agar bisa langsung diamankan saat layar HP terkunci / browser ditutup
  useEffect(() => {
    latestDraftSnapshotRef.current = {
      formData,
      activeSection: activeSection ?? 1,
      editingCaseId
    };
  }, [formData, activeSection, editingCaseId]);

  // Sinkronkan editingCaseId secara terpisah
  useEffect(() => {
    try {
      if (editingCaseId) {
        localStorage.setItem(STORAGE_KEY_EDITING_ID, editingCaseId);
      } else {
        localStorage.removeItem(STORAGE_KEY_EDITING_ID);
      }
    } catch {
      // abaikan
    }
  }, [editingCaseId]);

  // Simpan draft otomatis ke localStorage ("draft_ghpr_sananwetan") dengan debounce 500ms
  useEffect(() => {
    if (isFirstDraftRenderRef.current) {
      isFirstDraftRenderRef.current = false;
      return;
    }

    if (suppressNextAutoSaveRef.current) {
      suppressNextAutoSaveRef.current = false;
      return;
    }

    if (draftDebounceTimerRef.current !== null) {
      window.clearTimeout(draftDebounceTimerRef.current);
      draftDebounceTimerRef.current = null;
    }

    const hasContent = hasMeaningfulDraftContent(formData, initialFormState);
    if (!hasContent) {
      clearDraft();
      setHasSavedDraft(false);
      setDraftSavedAt(null);
      setLastSavedTime(null);
      setDraftSaveState("idle");
      setShowDraftRestoreBanner(false);
      return;
    }

    setDraftSaveState("saving");
    draftDebounceTimerRef.current = window.setTimeout(() => {
      draftDebounceTimerRef.current = null;
      const now = Date.now();
      const ok = saveDraft({
        version: 1,
        formData,
        activeSection: activeSection ?? 1,
        savedAt: now,
        editingCaseId
      });
      if (ok) {
        setDraftSaveState("saved");
        setDraftSavedAt(now);
        setLastSavedTime(formatDraftTimeOnly(now));
        setHasSavedDraft(true);
      } else {
        setDraftSaveState("error");
      }
    }, DRAFT_DEBOUNCE_MS);

    return () => {
      if (draftDebounceTimerRef.current !== null) {
        window.clearTimeout(draftDebounceTimerRef.current);
        draftDebounceTimerRef.current = null;
      }
    };
  }, [formData, activeSection, editingCaseId]);

  // Pastikan perubahan terakhir ikut tersimpan saat petugas mengunci HP / menutup tab sebelum 500ms selesai
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushPendingDraftNow();
      }
    };

    window.addEventListener("pagehide", flushPendingDraftNow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushPendingDraftNow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [flushPendingDraftNow]);

  const handleResetForm = () => {
    setShowResetModal(true);
  };

  const handleCancelEdit = () => {
    setEditingCaseId(null);
    try {
      localStorage.removeItem(STORAGE_KEY_EDITING_ID);
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem(STORAGE_KEY_EDITING_ID);
      }
    } catch (e) {}
    setResetSuccessMessage("Mode edit dibatalkan. Kembali ke Daftar Pasien Dipantau.");
    setTimeout(() => setResetSuccessMessage(""), 4000);
    handleSwitchTab("monitoring");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSelectCaseForEdit = (caseItem: StoredCaseItem) => {
    const raw = caseItem.fullData || {};
    const updatedForm: FormGHPRData = {
      ...initialFormState,
      waktuKejadian: raw["Waktu Kejadian"] || caseItem.waktuKejadian || "",
      alamatKejadian: raw["Alamat Kejadian"] || caseItem.alamatKejadian || "",
      kelurahan: raw["Kelurahan"] || caseItem.kelurahan || "",
      kelurahanCustom: raw["Kelurahan"] || "",
      kecamatan: raw["Kecamatan"] || caseItem.kecamatan || "",
      kecamatanCustom: raw["Kecamatan"] || "",
      kabupatenKota: raw["Kabupaten/Kota"] || "Kota Blitar",
      kabupatenKotaCustom: "",
      provinsi: raw["Provinsi"] || "Jawa Timur",
      sumberInfo: raw["Sumber Info"] || raw["Sumber Informasi"] || "",
      kronologi: raw["Kronologi Kejadian"] || raw["Kronologi"] || "",
      spesiesHPR: raw["Spesies HPR"] || caseItem.spesiesHPR || "",
      spesiesLain: raw["Spesies Lainnya"] || "",
      ras: raw["Ras Hewan"] || raw["Ras"] || "",
      jkHewan: raw["Jenis Kelamin Hewan"] || raw["JK Hewan"] || "",
      umurHewan: raw["Umur Hewan"] || "",
      satuanUmur: "Tahun",
      metodePelihara: raw["Metode Pemeliharaan"] || raw["Cara Pelihara"] || "",
      asalHewan: raw["Asal Hewan"] || "",
      pakan: raw["Pakan"] || "",
      biosekuriti: raw["Biosekuriti"] || "",
      sumberAir: raw["Sumber Air"] || "",
      kondisiHewan: raw["Kondisi Hewan"] || "",
      pemilikHewan: raw["Nama Pemilik Hewan"] || raw["Pemilik Hewan"] || "",
      alamatPemilik: raw["Alamat Pemilik"] || "",
      kontakPemilik: raw["Kontak Pemilik"] || "",
      riwayatVaksin: raw["Riwayat Vaksinasi"] || raw["Riwayat Vaksin"] || "",
      tanggalVaksin: raw["Tanggal Vaksinasi"] || raw["Tanggal Vaksin"] || "",
      namaKorban: raw["Nama Korban"] || caseItem.namaKorban || "",
      umurKorban: raw["Umur Korban"] || caseItem.umurKorban || "",
      alamatKorban: raw["Alamat Korban"] || "",
      jkKorban: raw["Jenis Kelamin Korban"] || raw["JK Korban"] || "",
      kondisiKorban: raw["Kondisi Umum Korban"] || raw["Kondisi Umum"] || raw["Kondisi Korban"] || "",
      kondisiUmumKorban: raw["Kondisi Umum Korban"] || raw["Kondisi Umum"] || raw["Kondisi Korban"] || "",
      pertolonganPertama: raw["Pertolongan Pertama"] || "",
      detailPertolongan: raw["Detail Pertolongan"] || "",
      kondisiLuka: raw["Kondisi Luka"] || caseItem.kondisiLuka || "",
      lokasiLuka: raw["Lokasi Luka"] || "",
      tindakanHPR: raw["Tindakan terhadap HPR"] || raw["Tindakan HPR"] || "",
      tindakanKasus: raw["Tindakan terhadap Korban"] || raw["Tindakan Kasus"] || "",
      tindakanMasyarakat: raw["Tindakan Masyarakat"] || "",
      rekomendasi: raw["Rekomendasi"] || "",
      sumberLaporan: raw["Sumber Laporan"] || "",
      fotoDokumentasi: raw["Foto Dokumentasi"] || "",
      timKetua: raw["Ketua Tim"] || "",
      timAnggota: raw["Anggota Tim"] || "",
      tanggalPelaksanaan: raw["Tanggal Pelaksanaan"] || new Date().toISOString().slice(0, 10),
      pelaksanaNama: DEFAULT_PELAKSANA_NAMA,
      pelaksanaNIP: DEFAULT_PELAKSANA_NIP,
      tandaTanganUrl: OFFICIAL_SIGNATURE_STAMP_URL,
      tandaTanganOtomatis: false,
      jenisTandaTangan: "gambar"
    };

    setFormData(updatedForm);
    setEditingCaseId(caseItem.id_kasus);
    try {
      localStorage.setItem(STORAGE_KEY_EDITING_ID, caseItem.id_kasus);
    } catch (e) {}
    setStep(1);
    setActiveSection(1);
    setSubmittedData(null);
    setSubmitError("");
    setResetSuccessMessage(
      `Laporan ${caseItem.id_kasus} (${caseItem.namaKorban}) berhasil dimuat ke formulir untuk diperbaiki. Silakan tinjau/ubah data di Langkah 1-4 lalu simpan perbaruan.`
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const buildBlankFormState = (): FormGHPRData => ({
    ...initialFormState,
    tanggalPelaksanaan: new Date().toISOString().slice(0, 10),
    kelurahan:
      currentUser && !currentUser.isKoordinator && currentUser.kelurahan !== "Semua"
        ? currentUser.kelurahan
        : initialFormState.kelurahan,
    timKetua: currentUser?.nama || initialFormState.timKetua,
    pelaksanaNama: currentUser?.nama || initialFormState.pelaksanaNama,
    pelaksanaNIP:
      currentUser?.nip && currentUser.nip !== "-"
        ? currentUser.nip
        : initialFormState.pelaksanaNIP
  });

  // Fungsi khusus bersihkan draft & penanda edit form — TIDAK PERNAH menyentuh kunci sesi login
  const clearFormDraftOnly = () => {
    if (draftDebounceTimerRef.current !== null) {
      window.clearTimeout(draftDebounceTimerRef.current);
      draftDebounceTimerRef.current = null;
    }
    suppressNextAutoSaveRef.current = true;
    clearDraft();
    try {
      localStorage.removeItem(STORAGE_KEY_EDITING_ID);
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem(STORAGE_KEY_EDITING_ID);
      }
    } catch {
      // abaikan
    }
  };

  const clearDraftAndResetState = (noticeMessage: string, preserveSubmittedData = false) => {
    clearFormDraftOnly();

    const resetState = buildBlankFormState();
    latestDraftSnapshotRef.current = {
      formData: resetState,
      activeSection: 1,
      editingCaseId: null
    };

    setFormData(resetState);
    setEditingCaseId(null);
    setStep(1);
    setActiveSection(1);
    setHasSavedDraft(false);
    setDraftSavedAt(null);
    setLastSavedTime(null);
    setDraftSaveState("idle");
    setShowDraftRestoreBanner(false);
    setErrors({});
    setMissingCoreFields([]);
    if (!preserveSubmittedData) {
      setSubmittedData(null);
    }
    setSubmitError("");
    setShowResetModal(false);
    setShowDeleteDraftModal(false);

    if (noticeMessage) {
      setResetSuccessMessage(noticeMessage);
      setTimeout(() => {
        setResetSuccessMessage("");
      }, 4000);
    }
  };

  const confirmResetForm = () => {
    clearDraftAndResetState("Formulir dan draft lokal berhasil dikosongkan.");
  };

  const confirmDeleteDraft = () => {
    clearDraftAndResetState("Draft berhasil dihapus. Formulir dimulai dari awal (Bagian 1).");
  };

  const handleNewReport = () => {
    confirmResetForm();
  };

  const updateField = (field: keyof FormGHPRData, value: string) => {
    // Pastikan edit nyata dari pengguna tidak pernah terlewati oleh suppressNextAutoSaveRef
    suppressNextAutoSaveRef.current = false;
    setFormData((prev) => ({
      ...prev,
      [field]: value,
      ...(field === "kondisiKorban" ? { kondisiUmumKorban: value } : {}),
      ...(field === "kondisiUmumKorban" ? { kondisiKorban: value } : {})
    }));
    setErrors((prev) => {
      if (
        !prev[field] &&
        !(field === "kelurahan" && prev.kelurahanCustom) &&
        !(field === "kecamatan" && prev.kecamatanCustom) &&
        !(field === "kabupatenKota" && prev.kabupatenKotaCustom) &&
        !(field === "spesiesHPR" && prev.spesiesLain) &&
        !(field === "riwayatVaksin" && prev.tanggalVaksin) &&
        !(field === "tanggalKejadian" && prev.waktuKejadian)
      ) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      if (field === "kelurahan" && !isOther(value)) delete next.kelurahanCustom;
      if (field === "kecamatan" && !isOther(value)) delete next.kecamatanCustom;
      if (field === "kabupatenKota" && !isOther(value)) delete next.kabupatenKotaCustom;
      if (field === "spesiesHPR" && value !== "Lainnya") delete next.spesiesLain;
      if (field === "riwayatVaksin" && value !== "Ya") delete next.tanggalVaksin;
      if (field === "tanggalKejadian") delete next.waktuKejadian;
      return next;
    });
    setMissingCoreFields((prev) => {
      if (prev.length === 0) return prev;
      return prev.filter((item) => {
        if (item.key === field) return false;
        if (field === "kelurahanCustom" && item.key === "kelurahan") return false;
        if (field === "kelurahanDomisiliCustom" && item.key === "kelurahanDomisili") return false;
        if (field === "spesiesLain" && item.key === "spesiesHPR") return false;
        if (field === "waktuKejadian" && item.key === "tanggalKejadian") return false;
        return true;
      });
    });
  };

  const isOther = (val?: string) => {
    const trimmed = (val || "").trim().toLowerCase();
    return (
      trimmed === "lainnya" ||
      trimmed === "lainnya - ketik manual" ||
      trimmed.startsWith("lainnya")
    );
  };

  const isExactOther = (val?: string) => (val || "").trim().toLowerCase() === "lainnya";

  const getFinalKelurahan = (data = formData) => {
    if (isOther(data.kelurahan)) return (data.kelurahanCustom || "").trim();
    return (data.kelurahan || "").trim();
  };

  const getFinalKecamatan = (data = formData) => {
    if (isOther(data.kecamatan)) return (data.kecamatanCustom || "").trim();
    return (data.kecamatan || "").trim();
  };

  const getFinalKabKota = (data = formData) => {
    if (isOther(data.kabupatenKota)) return (data.kabupatenKotaCustom || "").trim();
    return (data.kabupatenKota || "").trim();
  };

  const collectCoreRequiredErrors = (): { errs: FormErrors; missing: CoreRequiredFieldItem[] } => {
    const errs: FormErrors = {};
    const missing: CoreRequiredFieldItem[] = [];

    if (!formData.namaKorban?.trim()) {
      errs.namaKorban = "Wajib diisi";
      missing.push(CORE_REQUIRED_FIELDS[0]);
    }
    if (!formData.umurKorban?.toString().trim()) {
      errs.umurKorban = "Wajib diisi";
      missing.push(CORE_REQUIRED_FIELDS[1]);
    }
    if (!formData.jkKorban?.trim()) {
      errs.jkKorban = "Wajib dipilih";
      missing.push(CORE_REQUIRED_FIELDS[2]);
    }

    const domisiliRaw = (formData.kelurahanDomisili || "").trim();
    const domisiliFinal = isOther(domisiliRaw)
      ? (formData.kelurahanDomisiliCustom || "").trim()
      : domisiliRaw;
    if (!domisiliRaw) {
      errs.kelurahanDomisili = "Wajib diisi";
      missing.push(CORE_REQUIRED_FIELDS[3]);
    } else if (isOther(domisiliRaw) && !domisiliFinal) {
      errs.kelurahanDomisili = "Wajib ketik kelurahan domisili manual";
      missing.push(CORE_REQUIRED_FIELDS[3]);
    }

    const hasTanggalKejadian = Boolean(
      formData.tanggalKejadian?.trim() || formData.waktuKejadian?.trim()
    );
    if (!hasTanggalKejadian) {
      errs.tanggalKejadian = "Wajib diisi";
      missing.push(CORE_REQUIRED_FIELDS[4]);
    }

    const kel = getFinalKelurahan();
    if (!formData.kelurahan?.trim()) {
      errs.kelurahan = "Wajib diisi";
      missing.push(CORE_REQUIRED_FIELDS[5]);
    } else if (isOther(formData.kelurahan) && !kel) {
      errs.kelurahanCustom = "Wajib ketik kelurahan manual";
      missing.push(CORE_REQUIRED_FIELDS[5]);
    }

    if (!formData.spesiesHPR?.trim()) {
      errs.spesiesHPR = "Wajib dipilih";
      missing.push(CORE_REQUIRED_FIELDS[6]);
    } else if (formData.spesiesHPR === "Lainnya" && !formData.spesiesLain?.trim()) {
      errs.spesiesLain = "Wajib sebutkan spesies";
      missing.push(CORE_REQUIRED_FIELDS[6]);
    }

    if (!formData.kondisiHewan?.trim()) {
      errs.kondisiHewan = "Wajib dipilih";
      missing.push(CORE_REQUIRED_FIELDS[7]);
    }

    return { errs, missing };
  };

  const validateStep = (currentStep: number): boolean => {
    // Mode Bebas Bintang hanya aktif jika diaktifkan manual oleh Admin/Koordinator
    if (isEffectiveFlexibleMode && !editingCaseId) {
      setErrors({});
      setMissingCoreFields([]);
      return true;
    }

    // Untuk Simpan Pasien Baru, hanya validasi 8 field inti agar field lain tidak menghalangi
    if (!editingCaseId) {
      const { errs, missing } = collectCoreRequiredErrors();
      setErrors(errs);
      setMissingCoreFields(missing);
      return missing.length === 0;
    }

    const errs: FormErrors = {};

    if (currentStep === 1) {
      if (!formData.waktuKejadian?.trim()) errs.waktuKejadian = "Wajib diisi";
      if (!formData.sumberInfo?.trim()) errs.sumberInfo = "Wajib diisi";
      if (!formData.alamatKejadian?.trim()) errs.alamatKejadian = "Wajib diisi";
      
      const kel = getFinalKelurahan();
      if (!formData.kelurahan?.trim()) {
        errs.kelurahan = "Wajib diisi";
      } else if (isOther(formData.kelurahan) && !kel) {
        errs.kelurahanCustom = "Wajib ketik kelurahan manual";
      }

      const kec = getFinalKecamatan();
      if (!formData.kecamatan?.trim()) {
        errs.kecamatan = "Wajib diisi";
      } else if (isOther(formData.kecamatan) && !kec) {
        errs.kecamatanCustom = "Wajib ketik kecamatan manual";
      }

      const kab = getFinalKabKota();
      if (!formData.kabupatenKota?.trim()) {
        errs.kabupatenKota = "Wajib diisi";
      } else if (isOther(formData.kabupatenKota) && !kab) {
        errs.kabupatenKotaCustom = "Wajib ketik kab/kota manual";
      }

      if (!formData.provinsi?.trim()) errs.provinsi = "Wajib diisi";
      if (!formData.kronologi?.trim()) errs.kronologi = "Wajib diisi kronologi";
    }

    if (currentStep === 2) {
      if (!formData.spesiesHPR?.trim()) errs.spesiesHPR = "Wajib pilih spesies";
      if (formData.spesiesHPR === "Lainnya" && !formData.spesiesLain?.trim()) errs.spesiesLain = "Wajib sebutkan spesies";
      if (!formData.jkHewan?.trim()) errs.jkHewan = "Wajib pilih jenis kelamin";
      if (!formData.metodePelihara?.trim()) errs.metodePelihara = "Wajib pilih metode pemeliharaan";
      if (!formData.kondisiHewan?.trim()) errs.kondisiHewan = "Wajib pilih kondisi hewan";
      if (!formData.riwayatVaksin?.trim()) errs.riwayatVaksin = "Wajib pilih riwayat vaksin";
      if (formData.riwayatVaksin === "Ya" && !formData.tanggalVaksin?.trim()) errs.tanggalVaksin = "Wajib isi tanggal vaksin";
    }

    if (currentStep === 3) {
      if (!formData.namaKorban?.trim()) errs.namaKorban = "Wajib isi nama korban";
      if (!formData.umurKorban?.toString().trim()) errs.umurKorban = "Wajib isi umur korban";
      if (!formData.alamatKorban?.trim()) errs.alamatKorban = "Wajib isi alamat korban";
      if (!formData.jkKorban?.trim()) errs.jkKorban = "Wajib pilih jenis kelamin korban";
      if (!formData.kondisiLuka?.trim()) errs.kondisiLuka = "Wajib pilih kondisi luka";
      if (!formData.tindakanHPR?.trim()) errs.tindakanHPR = "Wajib isi tindakan terhadap HPR";
      if (!formData.tindakanKasus?.trim()) errs.tindakanKasus = "Wajib isi tindakan terhadap kasus";
    }

    if (currentStep === 4) {
      if (!formData.rekomendasi?.trim()) errs.rekomendasi = "Wajib isi rekomendasi tindak lanjut";
      if (!formData.timKetua?.trim()) errs.timKetua = "Wajib isi ketua tim";
      if (!formData.tanggalPelaksanaan?.trim()) errs.tanggalPelaksanaan = "Wajib isi tanggal pelaksanaan";
      if (!formData.pelaksanaNama?.trim()) errs.pelaksanaNama = "Wajib isi nama pelaksana";
      if (!formData.pelaksanaNIP?.trim()) errs.pelaksanaNIP = "Wajib isi NIP pelaksana";
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const collectAllValidationErrors = (): FormErrors => {
    // Mode Bebas Bintang hanya aktif jika diaktifkan manual oleh Admin/Koordinator
    if (isEffectiveFlexibleMode && !editingCaseId) {
      return {};
    }

    // Simpan Pasien Baru hanya mewajibkan 8 field inti; field bintang lain cukup diberi penanda belum lengkap
    if (!editingCaseId) {
      return collectCoreRequiredErrors().errs;
    }

    const errs: FormErrors = {};

    // Mode edit: aturan validasi lengkap
    if (!formData.waktuKejadian?.trim()) errs.waktuKejadian = "Wajib diisi";
    if (!formData.sumberInfo?.trim()) errs.sumberInfo = "Wajib diisi";
    if (!formData.alamatKejadian?.trim()) errs.alamatKejadian = "Wajib diisi";

    const kel = getFinalKelurahan();
    if (!formData.kelurahan?.trim()) {
      errs.kelurahan = "Wajib diisi";
    } else if (isOther(formData.kelurahan) && !kel) {
      errs.kelurahanCustom = "Wajib ketik kelurahan manual";
    }

    const kec = getFinalKecamatan();
    if (!formData.kecamatan?.trim()) {
      errs.kecamatan = "Wajib diisi";
    } else if (isOther(formData.kecamatan) && !kec) {
      errs.kecamatanCustom = "Wajib ketik kecamatan manual";
    }

    const kab = getFinalKabKota();
    if (!formData.kabupatenKota?.trim()) {
      errs.kabupatenKota = "Wajib diisi";
    } else if (isOther(formData.kabupatenKota) && !kab) {
      errs.kabupatenKotaCustom = "Wajib ketik kab/kota manual";
    }

    if (!formData.provinsi?.trim()) errs.provinsi = "Wajib diisi";
    if (!formData.kronologi?.trim()) errs.kronologi = "Wajib diisi kronologi";

    if (!formData.spesiesHPR?.trim()) errs.spesiesHPR = "Wajib pilih spesies";
    if (formData.spesiesHPR === "Lainnya" && !formData.spesiesLain?.trim()) errs.spesiesLain = "Wajib sebutkan spesies";
    if (!formData.jkHewan?.trim()) errs.jkHewan = "Wajib pilih jenis kelamin";
    if (!formData.metodePelihara?.trim()) errs.metodePelihara = "Wajib pilih metode pemeliharaan";
    if (!formData.kondisiHewan?.trim()) errs.kondisiHewan = "Wajib pilih kondisi hewan";
    if (!formData.riwayatVaksin?.trim()) errs.riwayatVaksin = "Wajib pilih riwayat vaksin";
    if (formData.riwayatVaksin === "Ya" && !formData.tanggalVaksin?.trim()) errs.tanggalVaksin = "Wajib isi tanggal vaksin";

    if (!formData.namaKorban?.trim()) errs.namaKorban = "Wajib isi nama korban";
    if (!formData.umurKorban?.toString().trim()) errs.umurKorban = "Wajib isi umur korban";
    if (!formData.alamatKorban?.trim()) errs.alamatKorban = "Wajib isi alamat korban";
    if (!formData.jkKorban?.trim()) errs.jkKorban = "Wajib pilih jenis kelamin korban";
    if (!formData.kondisiLuka?.trim()) errs.kondisiLuka = "Wajib pilih kondisi luka";
    if (!formData.tindakanHPR?.trim()) errs.tindakanHPR = "Wajib isi tindakan terhadap HPR";
    if (!formData.tindakanKasus?.trim()) errs.tindakanKasus = "Wajib isi tindakan terhadap kasus";

    if (!formData.rekomendasi?.trim()) errs.rekomendasi = "Wajib isi rekomendasi tindak lanjut";
    if (!formData.timKetua?.trim()) errs.timKetua = "Wajib isi ketua tim";
    if (!formData.tanggalPelaksanaan?.trim()) errs.tanggalPelaksanaan = "Wajib isi tanggal pelaksanaan";
    if (!formData.pelaksanaNama?.trim()) errs.pelaksanaNama = "Wajib isi nama pelaksana";
    if (!formData.pelaksanaNIP?.trim()) errs.pelaksanaNIP = "Wajib isi NIP pelaksana";

    return errs;
  };

  // Hitung status live setiap bagian accordion (Belum diisi / Sebagian / Lengkap)
  const sectionStatuses = useMemo(
    () => getAllSectionStatuses(formData, isOther),
    [formData]
  );

  const completedSectionCount = useMemo(
    () => ACCORDION_SECTIONS.filter((sec) => sectionStatuses[sec.id] === "complete").length,
    [sectionStatuses]
  );

  // Ukur tinggi header & progress bar sticky agar scroll accordion tidak tertutup
  useEffect(() => {
    const updateOffsets = () => {
      const hdr = document.querySelector("header");
      if (hdr) {
        const isSticky = window.getComputedStyle(hdr).position === "sticky";
        setHeaderHeight(isSticky ? Math.round(hdr.getBoundingClientRect().height) : 0);
      }
      const prog = document.getElementById("ghpr-accordion-progress-bar");
      if (prog) {
        setProgressBarHeight(Math.round(prog.getBoundingClientRect().height));
      }
    };
    updateOffsets();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateOffsets) : null;
    const hdrEl = document.querySelector("header");
    const progEl = document.getElementById("ghpr-accordion-progress-bar");
    if (ro && hdrEl) ro.observe(hdrEl);
    if (ro && progEl) ro.observe(progEl);
    window.addEventListener("resize", updateOffsets);

    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener("resize", updateOffsets);
    };
  }, [activeTab, currentUser, editingCaseId]);

  const accordionScrollMarginTop = headerHeight + progressBarHeight + 12;

  const scrollToSectionHeader = useCallback((sectionId: number, delayMs = 90) => {
    setTimeout(() => {
      const el = document.getElementById(`ghpr-accordion-section-${sectionId}`);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, delayMs);
  }, []);

  const handleToggleSection = useCallback(
    (sectionId: number) => {
      setActiveSection((prev) => {
        const next = prev === sectionId ? null : sectionId;
        if (next !== null) {
          scrollToSectionHeader(next, 90);
        }
        return next;
      });
    },
    [scrollToSectionHeader]
  );

  const handleGoToSection = useCallback(
    (sectionId: number) => {
      // Tidak memaksa validasi saat pindah bagian agar petugas bebas mengisi tidak urut
      setActiveSection(sectionId);
      scrollToSectionHeader(sectionId, 90);
    },
    [scrollToSectionHeader]
  );

  const handleReviewAndSubmit = useCallback(() => {
    const target =
      document.getElementById("btn-submit-form") ||
      document.getElementById("ghpr-form-submit-card");
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  const scrollToFirstError = () => {
    setTimeout(() => {
      const firstErr = document.querySelector('[data-error="true"]');
      if (firstErr && typeof (firstErr as HTMLElement).scrollIntoView === "function") {
        (firstErr as HTMLElement).scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 200);
  };

  const handleJumpToMissingField = (item: CoreRequiredFieldItem) => {
    setActiveSection(item.sectionId);
    setTimeout(() => {
      const fieldContainer = document.querySelector(`[data-field="${String(item.key)}"]`) as HTMLElement | null;
      if (fieldContainer) {
        fieldContainer.scrollIntoView({ behavior: "smooth", block: "center" });
        const focusable = fieldContainer.querySelector("input, select, textarea") as HTMLElement | null;
        if (focusable && typeof focusable.focus === "function") {
          focusable.focus({ preventScroll: true });
        }
      } else {
        scrollToSectionHeader(item.sectionId, 0);
      }
    }, 150);
  };

  const nextStep = () => {
    setSubmitError("");
    if (!validateStep(step)) {
      setSubmitError(`Mohon lengkapi isian bertanda bintang (*) pada Langkah ${step} sebelum melanjutkan.`);
      scrollToFirstError();
      return;
    }
    setStep((prev) => Math.min(4, prev + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const prevStep = () => {
    setSubmitError("");
    setStep((prev) => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const previewJsonPayload = useMemo(() => {
    const generatedId = `GHPR-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const finalKel = getFinalKelurahan();
    const finalKec = getFinalKecamatan();
    const finalKab = getFinalKabKota();
    const kel = finalKel || formData.kelurahan || "";
    const kec = finalKec || formData.kecamatan || "";
    const kab = finalKab || formData.kabupatenKota || "";

    const finalKelDom = formData.kelurahanDomisili === "Lainnya"
      ? (formData.kelurahanDomisiliCustom || "")
      : (formData.kelurahanDomisili || "");
    const finalKecDom = formData.kecamatanDomisiliCustom && formData.kecamatanDomisili === "Lainnya"
      ? (formData.kecamatanDomisiliCustom || "")
      : (formData.kecamatanDomisili || "");
    const finalKabDom = formData.kabupatenKotaDomisiliCustom && formData.kabupatenKotaDomisili === "Lainnya"
      ? (formData.kabupatenKotaDomisiliCustom || "")
      : (formData.kabupatenKotaDomisili || "");
    const finalProvDom = formData.provinsiDomisili || "";

    // Cari data pasien eksisting untuk mempertahankan riwayat pemantauan harian & jadwal VAR saat edit form
    const currentCaseId = editingCaseId || submittedData?.id || generatedId;
    let existingPat: PatientMonitoringItem | undefined = undefined;
    try {
      const allP = getAllPatients();
      existingPat = allP.find((p) => p.id_kasus === currentCaseId);
      if (!existingPat && formData.namaKorban && !editingCaseId) {
        const cleanName = formData.namaKorban.toLowerCase().trim();
        existingPat = allP.find((p) => (p.namaKorban || "").toLowerCase().trim() === cleanName);
      }
    } catch (e) {}

    // Ekstrak catatan riwayat perkembangan harian pasien agar TIDAK terhapus/menjadi '-' saat edit form
    const serializedExistingLogs =
      existingPat?.riwayatLog && existingPat.riwayatLog.length > 0
        ? serializeDailyLogs(existingPat.riwayatLog)
        : "";
    const resolvedCatatanPerkembangan =
      existingPat?.catatanPerkembanganHarian && existingPat.catatanPerkembanganHarian !== "-"
        ? existingPat.catatanPerkembanganHarian
        : serializedExistingLogs;

    const jVAR0 =
      serializeVarDose(existingPat?.jadwalVAR?.dosis0) ||
      ((existingPat as any)?.jadwalVAR_0 && (existingPat as any)?.jadwalVAR_0 !== "-" ? (existingPat as any).jadwalVAR_0 : "");
    const jVAR3 =
      serializeVarDose(existingPat?.jadwalVAR?.dosis3) ||
      ((existingPat as any)?.jadwalVAR_3 && (existingPat as any)?.jadwalVAR_3 !== "-" ? (existingPat as any).jadwalVAR_3 : "");
    const jVAR7 =
      serializeVarDose(existingPat?.jadwalVAR?.dosis7) ||
      ((existingPat as any)?.jadwalVAR_7 && (existingPat as any)?.jadwalVAR_7 !== "-" ? (existingPat as any).jadwalVAR_7 : "");
    const jVAR21 =
      serializeVarDose(existingPat?.jadwalVAR?.dosis21) ||
      ((existingPat as any)?.jadwalVAR_21 && (existingPat as any)?.jadwalVAR_21 !== "-" ? (existingPat as any).jadwalVAR_21 : "");

    // Pisahkan tanggal & jam kejadian secara konsisten
    const splitWaktu = splitDateAndTime(formData.waktuKejadian || existingPat?.waktuKejadian || "");
    const resolvedTanggalKejadian = formData.tanggalKejadian || splitWaktu.date || existingPat?.tanggalKejadian || "";
    const resolvedJamKejadian = formData.jamKejadian || splitWaktu.time || existingPat?.jamKejadian || "";

    // Jaga pemisahan tegas antara namaFaskes, sumberLaporan, dan sumberInfo
    const resolvedNamaFaskes = formData.namaFaskes || existingPat?.namaFaskes || "";
    const resolvedSumberLaporan = formData.sumberLaporan || existingPat?.sumberLaporan || "";
    const resolvedSumberInfo = formData.sumberInfo || existingPat?.sumberInfo || "";

    // Ambil NIK, suhu terkini, NIP PJ, dan tanda tangan
    const resolvedNikKorban = formData.nikKorban || existingPat?.nikKorban || "";
    const resolvedSuhuTerkini = formData.suhuTubuhTerkini || existingPat?.suhuTubuhTerkini || "";
    const resolvedPetugasPJMonitoring = existingPat?.petugasPJ || formData.petugasPJMonitoring || formData.pelaksanaNama || "";
    const resolvedNipPJMonitoring = existingPat?.nipPJMonitoring || existingPat?.nipPJ || formData.nipPJMonitoring || formData.pelaksanaNIP || "";
    const resolvedTandaTanganUrl = formData.tandaTanganUrl || existingPat?.tandaTanganUrl || "";
    const resolvedTandaTanganOtomatis =
      typeof formData.tandaTanganOtomatis === "boolean"
        ? formData.tandaTanganOtomatis
        : existingPat?.tandaTanganOtomatis;
    const resolvedJenisTandaTangan: "otomatis" | "gambar" | "pad" | undefined =
      formData.jenisTandaTangan || existingPat?.jenisTandaTangan || undefined;
    const resolvedTanggalPemantauan = formData.tanggalPemantauan || existingPat?.tanggalPemantauan || "";
    const resolvedTanggalObservasi = formData.tanggalObservasi || existingPat?.tanggalObservasi || "";
    const resolvedHariObservasi =
      existingPat?.statusPemantauan === STATUS_SELESAI_OBSERVASI
        ? (typeof existingPat?.hariObservasiKe === "number" ? existingPat.hariObservasiKe : OBSERVATION_DAYS)
        : (typeof existingPat?.hariObservasiKe === "number"
            ? existingPat.hariObservasiKe
            : ((existingPat as any)?.hariObservasi ?? ""));
    const resolvedHariPemantauan =
      formData.hariPemantauan ?? existingPat?.hariPemantauan ?? resolvedHariObservasi;

    const resolvedStatusPemantauan = existingPat?.statusPemantauan || (editingCaseId ? "" : "Dalam Pemantauan (Aktif)");
    const resolvedStatusHewanObs = existingPat?.statusHewanObservasi || "";

    return {
      id_kasus: currentCaseId,
      timestamp_submit: new Date().toISOString(),
      ...formData,
      action: editingCaseId ? "update" : "create",
      is_update: !!editingCaseId,
      tanggalKejadian: resolvedTanggalKejadian,
      "Tanggal Kejadian": resolvedTanggalKejadian,
      jamKejadian: resolvedJamKejadian,
      "Jam Kejadian": resolvedJamKejadian,
      kelurahan: kel,
      kecamatan: kec,
      kabupatenKota: kab,
      provinsi: formData.provinsi || "",
      spesies_final: formData.spesiesHPR === "Lainnya" ? (formData.spesiesLain || "") : (formData.spesiesHPR || ""),
      kelurahan_final: kel,
      kecamatan_final: kec,
      kabupatenKota_final: kab,
      namaKorban: formData.namaKorban || "",
      noHpKorban: formData.noHpKorban || "",
      nikKorban: resolvedNikKorban,
      "NIK Korban": resolvedNikKorban,
      suhuTubuhTerkini: resolvedSuhuTerkini,
      "Suhu Tubuh Terkini": resolvedSuhuTerkini,
      kondisiLuka: formData.kondisiLuka || "",
      // Field Domisili Korban
      kelurahanDomisili: finalKelDom || existingPat?.kelurahanDomisili || "",
      "Kelurahan Domisili": finalKelDom || existingPat?.kelurahanDomisili || "",
      kecamatanDomisili: finalKecDom || existingPat?.kecamatanDomisili || "",
      "Kecamatan Domisili": finalKecDom || existingPat?.kecamatanDomisili || "",
      kabupatenKotaDomisili: finalKabDom || existingPat?.kabupatenKotaDomisili || "",
      "Kabupaten/Kota Domisili": finalKabDom || existingPat?.kabupatenKotaDomisili || "",
      provinsiDomisili: finalProvDom || existingPat?.provinsiDomisili || "",
      "Provinsi Domisili": finalProvDom || existingPat?.provinsiDomisili || "",
      // Sinkronisasi Faskes & Sumber Laporan (tetap terpisah)
      tanggalBerkunjungFaskes: formData.tanggalBerkunjungFaskes || existingPat?.tanggalBerkunjungFaskes || "",
      "Tanggal Berkunjung ke Faskes": formData.tanggalBerkunjungFaskes || existingPat?.tanggalBerkunjungFaskes || "",
      namaFaskes: resolvedNamaFaskes,
      "Nama Faskes": resolvedNamaFaskes,
      sumberLaporan: resolvedSumberLaporan,
      "Sumber Laporan": resolvedSumberLaporan,
      sumberInfo: resolvedSumberInfo,
      "Sumber Informasi": resolvedSumberInfo,
      // Tanda tangan & petugas PJ
      tandaTanganUrl: resolvedTandaTanganUrl,
      "Tanda Tangan URL": resolvedTandaTanganUrl,
      tandaTanganOtomatis: resolvedTandaTanganOtomatis,
      jenisTandaTangan: resolvedJenisTandaTangan,
      "Jenis Tanda Tangan": resolvedJenisTandaTangan,
      // Proteksi Data Pemantauan Harian & VAR
      statusPemantauan: resolvedStatusPemantauan,
      "Status Pemantauan": resolvedStatusPemantauan,
      hariObservasi: resolvedHariObservasi,
      "Hari Observasi": resolvedHariObservasi,
      hariPemantauan: resolvedHariPemantauan,
      "Hari Pemantauan": resolvedHariPemantauan,
      tanggalPemantauan: resolvedTanggalPemantauan,
      "Tanggal Pemantauan": resolvedTanggalPemantauan,
      tanggalObservasi: resolvedTanggalObservasi,
      "Tanggal Observasi": resolvedTanggalObservasi,
      statusHewanObservasi: resolvedStatusHewanObs,
      "Status Hewan Observasi": resolvedStatusHewanObs,
      jadwalVAR_0: jVAR0,
      "Jadwal VAR Dosis 0": jVAR0,
      jadwalVAR_3: jVAR3,
      "Jadwal VAR Dosis 3": jVAR3,
      jadwalVAR_7: jVAR7,
      "Jadwal VAR Dosis 7": jVAR7,
      jadwalVAR_21: jVAR21,
      "Jadwal VAR Dosis 21": jVAR21,
      catatanPerkembanganHarian: resolvedCatatanPerkembangan,
      "Catatan Perkembangan Harian": resolvedCatatanPerkembangan,
      catatanLogHarian: resolvedCatatanPerkembangan,
      riwayatLog: existingPat?.riwayatLog || [],
      petugasPJMonitoring: resolvedPetugasPJMonitoring,
      "Petugas PJ Monitoring": resolvedPetugasPJMonitoring,
      nipPJMonitoring: resolvedNipPJMonitoring,
      "NIP PJ Monitoring": resolvedNipPJMonitoring
    };
  }, [formData, submittedData, editingCaseId, getFinalKelurahan, getFinalKecamatan, getFinalKabKota]);

  const handleSubmit = async () => {
    setSubmitError("");

    const allErrs = collectAllValidationErrors();
    if (Object.keys(allErrs).length > 0) {
      setErrors(allErrs);
      if (!editingCaseId) {
        const { missing } = collectCoreRequiredErrors();
        setMissingCoreFields(missing);
        setSubmitError(
          `Tidak dapat menyimpan pasien baru. Lengkapi ${missing.length} field inti berikut (klik nama field untuk langsung membuka bagiannya):`
        );
      } else {
        setMissingCoreFields([]);
        const firstErrSection = getFirstErrorSection(allErrs);
        const sectionMeta = ACCORDION_SECTIONS.find((sec) => sec.id === firstErrSection);
        if (firstErrSection !== null) {
          setActiveSection(firstErrSection);
        }
        setSubmitError(
          sectionMeta
            ? `Mohon lengkapi isian bertanda bintang (*) pada Bagian ${sectionMeta.id}: ${sectionMeta.title} sebelum menyimpan.`
            : "Mohon lengkapi seluruh isian wajib bertanda bintang (*) sebelum menyimpan."
        );
      }
      const firstErrSection = getFirstErrorSection(allErrs);
      if (firstErrSection !== null) {
        setActiveSection(firstErrSection);
      }
      scrollToFirstError();
      return;
    }
    setErrors({});
    setMissingCoreFields([]);

    const targetUrl = webAppUrl ? webAppUrl.trim() : "";
    if (!targetUrl) {
      setSubmitError("Isi Google Sheets Web App URL di Pengaturan Google Sheets terlebih dahulu.");
      setShowConfig(true);
      return;
    }

    // Validasi ulang hak edit domisili & batas masa koreksi 7 hari saat simpan Form PE (mode edit)
    const isUpdateMode = !!editingCaseId;
    let correctionPayload = previewJsonPayload;
    let formDataForSync = formData;
    if (isUpdateMode && editingCaseId) {
      const existingForCheck = getAllPatients().find(
        (p) => (p.id_kasus || "").trim().toLowerCase() === editingCaseId.trim().toLowerCase()
      );
      if (existingForCheck) {
        const accessCheck = evaluatePatientCorrectionAccess(existingForCheck, currentUser);
        if (!accessCheck.canEdit) {
          setSubmitError(
            accessCheck.blockReason === "wrong_domicile"
              ? `Akses ditolak: Anda hanya dapat mengedit pasien domisili Kel. ${currentUser?.kelurahan || "-"}. Data di Spreadsheet tidak berubah.`
              : "Masa koreksi 7 hari setelah selesai observasi sudah berakhir. Hubungi Admin/Koordinator untuk membuka kunci data pasien ini. Data di Spreadsheet tidak berubah."
          );
          return;
        }
        if (accessCheck.isCompleted && currentUser) {
          const updatedCatatan = applyCorrectionMetadata(
            existingForCheck.catatanPerkembanganHarian || previewJsonPayload.catatanPerkembanganHarian,
            {
              unlock: accessCheck.unlockInfo,
              lastCorrection: {
                by: currentUser.nama,
                role: getUserRoleLabel(currentUser),
                at: formatWibDateTime()
              }
            }
          );
          correctionPayload = {
            ...previewJsonPayload,
            statusPemantauan: STATUS_SELESAI_OBSERVASI,
            "Status Pemantauan": STATUS_SELESAI_OBSERVASI,
            hariObservasi: OBSERVATION_DAYS,
            "Hari Observasi": OBSERVATION_DAYS,
            catatanPerkembanganHarian: updatedCatatan,
            "Catatan Perkembangan Harian": updatedCatatan,
            catatanLogHarian: updatedCatatan
          };
          formDataForSync = {
            ...formData,
            catatanPerkembanganHarian: updatedCatatan
          };
        }
      }
    }

    // Cegah kirim dobel jika proses kirim sedang berjalan
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    let backendSucceeded = false;
    const payload = correctionPayload;

    const saveLocalHistory = () => {
      try {
        const savedHistory = localStorage.getItem("ghpr_recorded_submissions") || "[]";
        let parsed = JSON.parse(savedHistory);
        if (isUpdateMode) {
          parsed = parsed.filter((it: any) => it.id_kasus !== payload.id_kasus);
        }
        parsed.unshift({ ...payload, timestamp_recorded: new Date().toISOString() });
        localStorage.setItem("ghpr_recorded_submissions", JSON.stringify(parsed));

        // Update totalRecorded if sheet config exists
        const sheetConfigStr = localStorage.getItem("ghpr_google_sheet_config_v1");
        if (sheetConfigStr && !isUpdateMode) {
          const cfg = JSON.parse(sheetConfigStr);
          cfg.totalRecorded = (cfg.totalRecorded || 0) + 1;
          localStorage.setItem("ghpr_google_sheet_config_v1", JSON.stringify(cfg));
        }
      } catch (e) {
        console.warn("Gagal simpan histori lokal:", e);
      }
    };

    const onlineNow = isAppOnline();

    // JIKA PERANGKAT OFFLINE: Simpan langsung ke antrean sinkronisasi & database lokal
    if (!onlineNow) {
      try {
        addToOfflineQueue({
          type: isUpdateMode ? "edit_case" : "new_case",
          caseId: payload.id_kasus,
          patientName: formData.namaKorban,
          kelurahan: formData.kelurahan,
          payload: payload
        });

        setSubmittedData({
          id: payload.id_kasus,
          time: new Date().toLocaleString("id-ID")
        });
        saveLocalHistory();

        syncPatientFromFormSubmission(formDataForSync, payload.id_kasus, isUpdateMode);
        handleRefreshPatients();

        if (isUpdateMode) {
          setEditingCaseId(null);
          try {
            localStorage.removeItem(STORAGE_KEY_EDITING_ID);
            if (typeof sessionStorage !== "undefined") {
              sessionStorage.removeItem(STORAGE_KEY_EDITING_ID);
            }
          } catch (e) {}
        }

        setResetSuccessMessage(
          isUpdateMode
            ? `Mode Offline: Pembaruan Laporan ${payload.id_kasus} (${formData.namaKorban}) disimpan ke memori lokal & antrean. Otomatis dikirim ke Google Sheets saat online kembali.`
            : `Mode Offline: Laporan ${payload.id_kasus} (${formData.namaKorban}) berhasil disimpan ke memori perangkat dan masuk antrean sinkronisasi. Data akan otomatis dikirim ke Google Sheets saat Anda terhubung online kembali.`
        );

        setTimeout(() => {
          handleSwitchTab("monitoring");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }, 400);
      } catch (errOffline) {
        console.error("Gagal simpan offline:", errOffline);
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
      return;
    }

    try {
      // Untuk endpoint Google Apps Script, gunakan modul transmisi multi-kanal
      if (targetUrl.includes("script.google.com")) {
        await sendToAppsScript(targetUrl, payload, isUpdateMode ? "update" : "create");

        setSubmittedData({
          id: payload.id_kasus,
          time: new Date().toLocaleString("id-ID")
        });
        saveLocalHistory();

        // Otomatis sinkronkan data kasus ke sistem pemantauan pasien
        try {
          syncPatientFromFormSubmission(formDataForSync, payload.id_kasus, isUpdateMode);
          handleRefreshPatients();
        } catch (e) {
          console.warn("Gagal sinkron pasien ke monitoring:", e);
        }

        if (isUpdateMode) {
          setResetSuccessMessage(
            `Pembaruan Laporan ${payload.id_kasus} (${formData.namaKorban}): Terkirim ke Google Sheets, silakan Tarik Data untuk verifikasi.`
          );
        } else {
          setResetSuccessMessage(
            `Laporan ${payload.id_kasus} (${formData.namaKorban}): Terkirim ke Google Sheets, silakan Tarik Data untuk verifikasi. Formulir siap untuk pasien berikutnya.`
          );
        }

        // Draft HANYA dihapus setelah backend benar-benar merespon sukses
        backendSucceeded = true;
        clearDraftAndResetState("", true);

        // Langsung alihkan ke profil header daftar pasien dipantau
        setTimeout(() => {
          handleSwitchTab("monitoring");
          window.scrollTo({ top: 0, behavior: "smooth" });
          isSubmittingRef.current = false;
          setIsSubmitting(false);
        }, 500);
      } else {
        // Untuk custom backend / API endpoint biasa
        const response = await fetch(targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        let resJson: { status?: string; id?: string; id_kasus?: string } = {};
        try {
          const text = await response.text();
          resJson = JSON.parse(text);
        } catch {
          resJson = { status: "ok", id: payload.id_kasus };
        }

        const finalId = resJson.id || resJson.id_kasus || payload.id_kasus;
        setSubmittedData({
          id: finalId,
          time: new Date().toLocaleString("id-ID")
        });
        saveLocalHistory();

        // Otomatis sinkronkan data kasus ke sistem pemantauan pasien
        try {
          syncPatientFromFormSubmission(formDataForSync, finalId, isUpdateMode);
          handleRefreshPatients();
        } catch (e) {
          console.warn("Gagal sinkron pasien ke monitoring:", e);
        }

        if (isUpdateMode) {
          setResetSuccessMessage(
            `Pembaruan Laporan ${finalId} (${formData.namaKorban}) berhasil diperbarui!`
          );
        } else {
          setResetSuccessMessage(
            `Laporan ${finalId} (${formData.namaKorban}) berhasil disimpan! Formulir siap untuk pasien berikutnya.`
          );
        }

        // Draft HANYA dihapus setelah backend benar-benar merespon sukses
        backendSucceeded = true;
        clearDraftAndResetState("", true);

        // Langsung alihkan ke profil header daftar pasien dipantau
        setTimeout(() => {
          handleSwitchTab("monitoring");
          window.scrollTo({ top: 0, behavior: "smooth" });
          isSubmittingRef.current = false;
          setIsSubmitting(false);
        }, 500);
      }
    } catch (err: any) {
      console.warn("Koneksi gagal saat kirim data, mengamankan ke antrean offline:", err);
      // Fallback otomatis ke antrean offline jika koneksi mendadak terputus saat submit
      addToOfflineQueue({
        type: isUpdateMode ? "edit_case" : "new_case",
        caseId: payload.id_kasus,
        patientName: formData.namaKorban,
        kelurahan: formData.kelurahan,
        payload: payload
      });
      setSubmittedData({
        id: payload.id_kasus,
        time: new Date().toLocaleString("id-ID")
      });
      saveLocalHistory();
      syncPatientFromFormSubmission(formData, payload.id_kasus, isUpdateMode);
      handleRefreshPatients();

      if (isUpdateMode) {
        setEditingCaseId(null);
        try {
          localStorage.removeItem(STORAGE_KEY_EDITING_ID);
        } catch (e) {}
      }

      setResetSuccessMessage(
        `Koneksi terputus: Data laporan (${payload.id_kasus}) telah diamankan ke Antrean Offline Lokal dan akan otomatis disinkronkan ke Google Sheets ketika jaringan kembali online.`
      );
      
      // Langsung alihkan ke profil header daftar pasien dipantau
      setTimeout(() => {
        handleSwitchTab("monitoring");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }, 500);
    } finally {
      // Aktifkan tombol kembali segera jika kirim gagal; saat sukses tetap terkunci sampai pengalihan selesai
      if (!backendSucceeded) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  const currentStepItem = stepsList[step - 1] || stepsList[0];

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-800 font-sans antialiased flex flex-col print:bg-white">
      {/* Header + NavigationTabs sticky bersama di HP (<640px, total tinggi <=104px) */}
      <div className="max-sm:sticky max-sm:top-0 max-sm:z-40 max-sm:shadow-xs max-sm:bg-white sm:contents">
        {/* Header */}
        <Header
          webAppUrl={webAppUrl}
          defaultUrl={DEFAULT_WEB_APP_URL}
          showConfig={showConfig}
          setShowConfig={setShowConfig}
          setShowJsonModal={setShowJsonModal}
          setShowPdfModal={setShowPdfModal}
          setWebAppUrl={setWebAppUrl}
          lastSavedTime={lastSavedTime}
          handleResetForm={handleResetForm}
          onOpenSearchModal={() => setShowSearchModal(true)}
          editingCaseId={editingCaseId}
          onCancelEdit={handleCancelEdit}
          isAdminMode={isAdminMode}
          setIsAdminMode={setIsAdminMode}
          currentUser={currentUser}
          onOpenLogin={() => setShowLoginModal(true)}
          onLogout={handleLogout}
          onOpenSettingsTab={(targetSubTab) => {
            if (targetSubTab) {
              setAdminSettingsSubTab(targetSubTab);
            }
            handleSwitchTab("settings");
          }}
          notifications={monitoringNotifications}
          onSelectNotificationAction={handleSelectNotificationAction}
          isOnline={isOnline}
          pendingOfflineCount={pendingOfflineCount}
          onOpenOfflineSync={() => setShowOfflineModal(true)}
          isFlexibleMode={isEffectiveFlexibleMode}
          onToggleFlexibleMode={() => toggleFlexibleMode()}
        />

        {/* Navigation Tabs: Beranda vs Daftar Pasien Dipantau vs Form Input vs Setting Login */}
        <NavigationTabs
          activeTab={activeTab}
          setActiveTab={handleSwitchTab}
          activePatientCount={
            patientsList.filter((p) =>
              !currentUser || currentUser.isKoordinator
                ? p.statusPemantauan === "Dalam Pemantauan (Aktif)"
                : p.kelurahan.toLowerCase() === currentUser.kelurahan.toLowerCase() &&
                  p.statusPemantauan === "Dalam Pemantauan (Aktif)"
            ).length
          }
          userProfile={currentUser}
          editingCaseId={editingCaseId}
          onNewInputClick={handleStartNewPatientInput}
          isAdminMode={isAdminMode}
          dueCount={dueNotificationCount}
          newPatientCount={newPatientNotificationCount}
          onLogout={handleLogout}
          onOpenLogin={() => setShowLoginModal(true)}
        />
      </div>

      {/* Global Sync Error Banner if Sheet is unshared */}
      <GvizSyncErrorBanner
        onRetry={() =>
          pullAllCloudData(webAppUrl).then((res) => {
            handleRefreshPatients();
            if (res.sessionSyncWarning && currentUserRef.current) {
              setAccountSyncWarning(res.sessionSyncWarning);
            } else {
              setAccountSyncWarning("");
            }
            const refreshed = getActiveUserProfile();
            if (refreshed) setCurrentUser(refreshed);
          })
        }
      />

      {/* Peringatan kecil jika data akun belum tersinkron (sesi tetap berjalan) */}
      {currentUser && accountSyncWarning && (
        <div className="mx-auto max-w-[1200px] w-full px-4 md:px-6 pt-3 print:hidden">
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <TriangleAlert size={14} className="text-amber-600 shrink-0" />
              <span className="font-medium">{accountSyncWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setAccountSyncWarning("")}
              className="text-amber-600 hover:text-amber-900 shrink-0 cursor-pointer"
              aria-label="Tutup peringatan"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Success Notification Banner */}
      {submittedData && (
        <div className="mx-auto max-w-[1200px] w-full px-4 md:px-6 pt-4 md:pt-6 print:hidden">
          <div className={`rounded-xl text-white p-4 md:p-5 flex items-start gap-3 md:gap-4 shadow-md border ${
            editingCaseId
              ? "bg-amber-600 border-amber-500"
              : "bg-emerald-600 border-emerald-500"
          }`}>
            <div className="h-10 w-10 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
              <CircleCheck size={22} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-base">
                {editingCaseId ? "Laporan Berhasil Diperbarui di Spreadsheet & Monitoring!" : "Laporan Berhasil Disimpan & Masuk ke Pemantauan Pasien!"}
              </h3>
              <p className="text-sm text-white/90 mt-0.5">
                 ID Kasus:{" "}
                <b className="font-mono tracking-wider bg-white text-slate-900 px-2 py-0.5 rounded ml-1">
                  {submittedData.id}
                </b>
              </p>
              <p className="text-xs text-white/90 mt-1">
                {editingCaseId
                  ? `Baris laporan telah berhasil diperbarui di Google Sheets & data pemantauan pada ${submittedData.time}.`
                  : `Tersimpan ke Google Sheets pada ${submittedData.time}. Pasien otomatis masuk ke daftar pemantauan wilayah Kel. ${formData.kelurahan || "Sananwetan"}.`}
              </p>
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => handleSwitchTab("monitoring")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white text-blue-900 px-3.5 py-1.5 text-xs font-bold shadow-sm hover:bg-slate-100 transition cursor-pointer"
                >
                  <Users size={14} /> Lihat Daftar Pasien Dipantau
                </button>
                {isAdminMode && (
                  <a
                    href="https://docs.google.com/spreadsheets/d/1jRDFTZWEFTlNSVSP73LI_JGRrRlWyWsXeKrgEiAsBrg/edit"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-black/30 hover:bg-black/40 text-white px-3.5 py-1.5 text-xs font-bold shadow-sm transition border border-white/30"
                  >
                    <FileSpreadsheet size={14} /> Buka Google Sheets <ExternalLink size={12} />
                  </a>
                )}
                <button
                  onClick={() => setShowPdfModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white px-3.5 py-1.5 text-xs font-bold transition border border-white/30 cursor-pointer"
                >
                  <Printer size={14} /> Cetak Form PDF
                </button>
                <button
                  onClick={handleNewReport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 bg-white/10 hover:bg-white/20 text-white px-3.5 py-1.5 text-xs font-bold transition cursor-pointer"
                >
                  <PlusCircle size={14} /> Buat Laporan Baru
                </button>
              </div>
            </div>
            <button
              onClick={() => setSubmittedData(null)}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* RENDER TAB KONTEN */}
      {activeTab === "home" ? (
        <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 py-5 sm:py-6 flex-1 print:hidden">
          <GHPRPublicHomeView
            patientsList={patientsList}
            currentUser={currentUser}
            onOpenLogin={() => setShowLoginModal(true)}
            onNavigateToMonitoring={() => {
              if (!currentUser) {
                setShowLoginModal(true);
              } else {
                handleSwitchTab("monitoring");
              }
            }}
            onNavigateToForm={() => handleSwitchTab("form")}
          />
        </main>
      ) : activeTab === "monitoring" ? (
        <main className="mx-auto w-full max-w-[1200px] px-3 sm:px-6 py-3 sm:py-6 flex-1 print:hidden">
          {!currentUser ? (
            <div className="max-w-md mx-auto my-8">
              <UserLoginView
                key={loginModalKey}
                onLoginSuccess={handleLoginSuccess}
                sessionExpiredNotice={sessionExpiredNotice}
              />
            </div>
          ) : (
            <PatientMonitoringDashboard
              patientsList={patientsList}
              currentUser={currentUser}
              onRefreshPatients={handleRefreshPatients}
              onNewInputCase={handleStartNewPatientInput}
              onEditFullFormCase={handleOpenPatientFullFormEdit}
              onPrintPatientCase={handleOpenPatientPdfPrint}
              onOpenLoginModal={currentUser.username.toLowerCase() === "admin" || currentUser.role === "admin" ? () => setShowLoginModal(true) : undefined}
              onLogout={handleLogout}
              onOpenSettings={isAdminMode ? () => {
                setAdminSettingsSubTab("accounts");
                handleSwitchTab("settings");
              } : undefined}
              onOpenGitHubSync={isAdminMode ? () => {
                setAdminSettingsSubTab("github");
                handleSwitchTab("settings");
              } : undefined}
              onOpenOfflineSync={() => setShowOfflineModal(true)}
              webAppUrl={webAppUrl}
              initialTargetPatientId={targetNotificationPatientId}
              initialTargetAction={targetNotificationAction}
              onClearTargetPatient={() => {
                setTargetNotificationPatientId(null);
                setTargetNotificationAction(null);
              }}
            />
          )}
        </main>
      ) : (activeTab === "settings" && isAdminMode) ? (
        <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 py-5 sm:py-6 flex-1 print:hidden space-y-5 animate-in fade-in">
          {/* Header Panel Pengaturan */}
          <div className="rounded-2xl border border-indigo-200 bg-linear-to-r from-indigo-900 via-blue-900 to-slate-900 p-5 sm:p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center shrink-0 border border-white/20 shadow-inner">
                <KeyRound size={26} className="text-amber-300" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                    Pusat Pengaturan Login & Integrasi Admin
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-200 border border-emerald-400/40">
                    Enkripsi SHA-256 Aktif
                  </span>
                </div>
                <p className="text-xs text-indigo-100/90 mt-1 max-w-2xl leading-relaxed">
                  Halaman khusus pengembang dan admin untuk mengedit username, password petugas, penugasan wilayah kelurahan, konfigurasi Google Sheets Apps Script, dan sinkronisasi repositori GitHub.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => handleSwitchTab("form")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition border border-white/20 shadow-2xs cursor-pointer"
              >
                <FileText size={14} /> Ke Formulir PE
              </button>
              <button
                type="button"
                onClick={() => handleSwitchTab("monitoring")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-xs font-bold transition shadow-md cursor-pointer"
              >
                <Users size={14} /> Ke Monitoring Pasien
              </button>
            </div>
          </div>

          {/* Pengelola Akun & Google Sheets Manager Component */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6">
            <GoogleSheetsManager
              sheetConfig={sheetConfig}
              setSheetConfig={setSheetConfig}
              webAppUrl={webAppUrl}
              setWebAppUrl={(newUrl) => {
                setWebAppUrl(newUrl);
                try {
                  localStorage.setItem("ghpr_google_sheets_url_v1", newUrl);
                } catch (e) {}
              }}
              initialTab={adminSettingsSubTab}
              onAccountsUpdated={() => {
                const refreshed = getActiveUserProfile();
                if (refreshed) {
                  setCurrentUser(refreshed);
                }
              }}
              onSwitchToMonitoring={() => handleSwitchTab("monitoring")}
            />
          </div>
        </main>
      ) : (
        <>
          {/* Indikator Progres Sticky 1 Baris di bawah Header */}
          <AccordionProgressBar
            activeSection={activeSection}
            completedCount={completedSectionCount}
            totalSections={ACCORDION_SECTIONS.length}
            stickyTopOffset={headerHeight}
          />

          {/* Main Grid Formulir */}
          <main className={`ghpr-form-shell mx-auto w-full px-4 md:px-6 py-4 md:py-5 items-start flex-1 print:hidden ${
            isAdminMode
              ? "max-w-[1200px] grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 lg:gap-8"
              : "max-w-3xl flex justify-center"
          }`}>
            {/* Main Form Accordion Container */}
            <div className={`${
              isAdminMode ? "lg:col-span-8" : "w-full"
            } flex flex-col space-y-3 md:space-y-4`}>
              {/* Pemberitahuan Pemulihan Draft (muncul hanya jika ada draft tidak kosong & belum kedaluwarsa) */}
              {showDraftRestoreBanner && draftSavedAt && (
                <DraftRestoreBanner
                  savedAt={draftSavedAt}
                  onContinue={() => setShowDraftRestoreBanner(false)}
                  onDeleteAndRestart={() => setShowDeleteDraftModal(true)}
                />
              )}

              {/* Ringkasan Judul Formulir */}
              <div className="rounded-[12px] bg-white border border-slate-200 shadow-xs px-4 py-3 md:px-5 md:py-3.5">
                <h2 className="ghpr-form-title text-[20px] leading-snug md:text-lg font-bold text-slate-900 tracking-tight">
                  Form Penyelidikan Epidemiologi GHPR
                </h2>
                <p className="text-[13px] md:text-xs font-medium text-slate-600 mt-0.5 leading-snug">
                  {editingCaseId
                    ? "Mode Edit Kasus — Lengkapi seluruh isian bertanda bintang (*) pada 7 bagian sebelum menyimpan pembaruan."
                    : isEffectiveFlexibleMode
                    ? "Mode Bebas Bintang sedang diaktifkan manual oleh Admin/Koordinator."
                    : "Wajib isi 8 field inti sebelum menyimpan pasien baru. Field lain tetap bisa dilengkapi menyusul."}
                </p>
              </div>

              {/* Indikator Simpan Draft Otomatis + Tombol Hapus Draft (jauh dari tombol Kirim) */}
              <DraftStatusIndicator
                status={draftSaveState}
                savedAt={draftSavedAt}
                hasDraft={hasSavedDraft}
                onRequestDeleteDraft={() => setShowDeleteDraftModal(true)}
              />

              {/* Ringkasan field inti kurang di bagian atas agar tetap terlihat di HP setelah scroll ke field pertama */}
              {missingCoreFields.length > 0 && !editingCaseId && (
                <div
                  role="alert"
                  className="rounded-[12px] border border-rose-300 bg-rose-50 px-3.5 py-3 text-[13px] md:text-xs text-rose-800 space-y-2 shadow-2xs"
                >
                  <div className="flex items-start gap-2 font-semibold">
                    <TriangleAlert size={16} className="shrink-0 mt-0.5 text-rose-600" />
                    <span>
                      Belum bisa menyimpan pasien baru. Lengkapi {missingCoreFields.length} field inti berikut (ketuk untuk langsung menuju kolom):
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pl-6">
                    {missingCoreFields.map((item) => (
                      <button
                        key={`top-${String(item.key)}`}
                        type="button"
                        onClick={() => handleJumpToMissingField(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white hover:bg-rose-100 text-rose-800 px-2 py-1 text-[11px] font-bold transition cursor-pointer"
                      >
                        <span>{item.label}</span>
                        <span className="text-[10px] font-medium text-rose-500">(Bag. {item.sectionId})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 7 Bagian Accordion */}
              <FormSteps
                step={step}
                formData={formData}
                errors={errors}
                updateField={updateField}
                listKelurahan={listKelurahan}
                listKecamatan={listKecamatan}
                listKabKota={listKabKota}
                OTHER_VAL={OTHER_VAL}
                OTHER_DATALIST={OTHER_DATALIST}
                isOther={isOther}
                isExactOther={isExactOther}
                getFinalKelurahan={getFinalKelurahan}
                getFinalKecamatan={getFinalKecamatan}
                getFinalKabKota={getFinalKabKota}
                isAdminMode={isAdminMode}
                isEditing={Boolean(editingCaseId)}
                editingCaseId={editingCaseId}
                showAsterisk={editingCaseId ? true : !isEffectiveFlexibleMode}
                activeSection={activeSection}
                onToggleSection={handleToggleSection}
                onGoToSection={handleGoToSection}
                onReviewAndSubmit={handleReviewAndSubmit}
                sectionStatuses={sectionStatuses}
                scrollMarginTop={accordionScrollMarginTop}
              />

              {/* Kartu Aksi Utama & Tombol Simpan / Kirim (Selalu Tersedia) */}
              <div
                id="ghpr-form-submit-card"
                className="rounded-[12px] bg-white border border-slate-200 shadow-xs p-4 md:p-5"
              >
                <div className="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-3">
                  <div className="grid grid-cols-2 md:flex md:items-center gap-2 w-full md:w-auto">
                    {editingCaseId ? (
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="ghpr-touch-btn inline-flex items-center justify-center gap-1.5 rounded-[10px] md:rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3.5 py-2.5 text-xs font-bold text-amber-900 transition cursor-pointer"
                        title="Batalkan proses edit dan kembali ke daftar pasien dipantau"
                      >
                        <X size={15} /> Batal Edit
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResetForm}
                        className="ghpr-touch-btn inline-flex items-center justify-center gap-1.5 rounded-[10px] md:rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 py-2.5 text-xs font-bold text-rose-700 transition cursor-pointer"
                        title="Kosongkan seluruh isian formulir"
                      >
                        <RotateCcw size={15} /> Reset Form
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowPdfModal(true)}
                      className="ghpr-touch-btn inline-flex items-center justify-center gap-2 rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-900 md:text-slate-700 uppercase tracking-wider transition cursor-pointer"
                    >
                      <Printer size={16} /> Cetak PDF
                    </button>
                  </div>

                  <div className="ghpr-mobile-sticky-bar flex items-center gap-2 md:static md:p-0 md:bg-transparent md:border-0 md:shadow-none md:w-auto">
                    {editingCaseId && (
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-4 py-3 text-xs font-bold text-amber-900 uppercase tracking-wider transition cursor-pointer"
                      >
                        Batal Edit
                      </button>
                    )}
                    <button
                      id="btn-submit-form"
                      type="button"
                      onClick={handleSubmit}
                      disabled={isSubmitting}
                      className={`inline-flex items-center justify-center gap-2 rounded-[10px] md:rounded-lg active:scale-[0.98] px-7 py-3 text-xs font-bold text-white uppercase tracking-wider shadow-md transition disabled:opacity-60 cursor-pointer ${
                        editingCaseId
                          ? "bg-amber-600 hover:bg-amber-700 ring-2 ring-amber-400/30"
                          : "bg-emerald-600 hover:bg-emerald-700"
                      }`}
                    >
                      {isSubmitting ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                          Mengirim...
                        </>
                      ) : editingCaseId ? (
                        <>
                          <RefreshCw size={16} /> Perbarui Data di Google Sheets
                        </>
                      ) : (
                        <>
                          <Send size={16} /> Simpan ke Google Sheets
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Indikator Perekaman Spreadsheet */}
                <div className={`mt-4 rounded-xl border p-3.5 flex items-center justify-between gap-3 text-xs flex-wrap ${
                  editingCaseId ? "border-amber-300 bg-amber-50/80" : "border-emerald-200 bg-emerald-50/70"
                }`}>
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet size={16} className={editingCaseId ? "text-amber-700 shrink-0" : "text-emerald-700 shrink-0"} />
                    <span className={editingCaseId ? "text-amber-900 font-medium" : "text-emerald-900 font-medium"}>
                      {editingCaseId ? (
                        <>Mode Perbaikan: Menyimpan akan <b>memperbarui baris data ({editingCaseId})</b> di Google Spreadsheet tanpa membuat duplikasi baris.</>
                      ) : isAdminMode ? (
                        <>Rekam ke Spreadsheet: <b className="break-all">1jRDFTZWEFTlNSVSP73LI_JGRrRlWyWsXeKrgEiAsBrg</b></>
                      ) : (
                        <>Data laporan dari seluruh 7 bagian akan langsung tersimpan ke <b>Database Spreadsheet Resmi GHPR</b> & sinkron ke pemantauan.</>
                      )}
                    </span>
                  </div>
                  {isAdminMode && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSearchModal(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-800 bg-white border border-blue-300 hover:bg-blue-100 px-2.5 py-1 rounded transition cursor-pointer"
                      >
                        <Search size={12} /> Cari Laporan Lain
                      </button>
                      <a
                        href="https://docs.google.com/spreadsheets/d/1jRDFTZWEFTlNSVSP73LI_JGRrRlWyWsXeKrgEiAsBrg/edit"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
                      >
                        Buka Spreadsheet <ExternalLink size={12} />
                      </a>
                    </div>
                  )}
                </div>

                {resetSuccessMessage && (
                  <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 flex items-center justify-between gap-2 font-medium animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <CircleCheck size={16} className="shrink-0 text-emerald-600" />
                      <span>{resetSuccessMessage}</span>
                    </div>
                    <button
                      onClick={() => setResetSuccessMessage("")}
                      className="text-emerald-600 hover:text-emerald-800"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="mt-4 rounded-[10px] md:rounded-lg border border-red-300 md:border-rose-200 bg-red-50 md:bg-rose-50 p-3.5 text-[13px] md:text-xs text-red-700 md:text-rose-700 font-semibold md:font-medium space-y-2"
                  >
                    <div className="flex items-start gap-2">
                      <TriangleAlert size={16} className="shrink-0 mt-0.5 text-red-600 md:text-rose-600" />
                      <span>{submitError}</span>
                    </div>
                    {missingCoreFields.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pl-6">
                        {missingCoreFields.map((item) => (
                          <button
                            key={String(item.key)}
                            type="button"
                            onClick={() => handleJumpToMissingField(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white hover:bg-rose-100 text-rose-800 px-2 py-1 text-[11px] font-bold transition cursor-pointer"
                          >
                            <span>{item.label}</span>
                            <span className="text-[10px] font-medium text-rose-500">(Bag. {item.sectionId})</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Sidebar Card (4 cols) - Khusus Admin Mode */}
            {isAdminMode && (
              <div className="lg:col-span-4 w-full">
                <SidebarSummary
                  formData={formData}
                  previewJsonPayload={previewJsonPayload}
                  step={step}
                  getFinalKelurahan={getFinalKelurahan}
                  getFinalKecamatan={getFinalKecamatan}
                  getFinalKabKota={getFinalKabKota}
                  setShowJsonModal={setShowJsonModal}
                  setShowPdfModal={setShowPdfModal}
                  setShowConfig={setShowConfig}
                  lastSavedTime={lastSavedTime}
                  handleResetForm={handleResetForm}
                  isAdminMode={isAdminMode}
                />
              </div>
            )}
          </main>
        </>
      )}

      {/* Admin Case Search & Edit Modal */}
      <AdminCaseSearchModal
        isOpen={showSearchModal}
        onClose={() => setShowSearchModal(false)}
        webAppUrl={webAppUrl}
        onSelectCaseForEdit={handleSelectCaseForEdit}
        activeEditingId={editingCaseId}
      />

      {/* Reset Confirmation Modal */}
      <ResetConfirmModal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        onConfirm={confirmResetForm}
      />

      {/* Delete Draft Confirmation Modal */}
      <ResetConfirmModal
        isOpen={showDeleteDraftModal}
        onClose={() => setShowDeleteDraftModal(false)}
        onConfirm={confirmDeleteDraft}
        title="Hapus Draft & Mulai Baru?"
        subtitle="Konfirmasi penghapusan draft di HP ini"
        description="Draft lokal (draft_ghpr_sananwetan) dan seluruh isian formulir saat ini akan dihapus permanen. Formulir akan kembali kosong pada Bagian 1."
        confirmLabel="Ya, Hapus Draft"
      />

      {/* Json Preview Modal */}
      <JsonModal
        showJsonModal={showJsonModal}
        setShowJsonModal={setShowJsonModal}
        previewJsonPayload={previewJsonPayload}
      />

      {/* Printable PDF Modal */}
      <PrintPDFModal
        showPdfModal={showPdfModal}
        setShowPdfModal={setShowPdfModal}
        formData={formData}
        setFormData={setFormData}
        getFinalKelurahan={getFinalKelurahan}
        getFinalKecamatan={getFinalKecamatan}
        getFinalKabKota={getFinalKabKota}
        patientsList={patientsList}
        onRefreshPatients={handleRefreshPatients}
        webAppUrl={webAppUrl}
        onSelectPatient={handleOpenPatientPdfPrint}
      />

      {/* Login Petugas Modal */}
      <LoginModal
        key={loginModalKey}
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onLoginSuccess={(user) => {
          setLoginModalKey((k) => k + 1);
          handleLoginSuccess(user);
        }}
        currentActiveUser={currentUser}
      />

      {/* Offline Sync Manager Modal */}
      <OfflineSyncModal
        isOpen={showOfflineModal}
        onClose={() => setShowOfflineModal(false)}
        webAppUrl={webAppUrl}
        onSyncComplete={handleRefreshPatients}
      />

      {/* Professional Footer with View Mode Switcher and GitHub Integration */}
      <footer className="mt-auto border-t border-slate-200 bg-white pt-3 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:py-4 px-3 sm:px-4 md:px-6 print:hidden w-full max-w-full overflow-hidden">
        <div className="mx-auto max-w-[1200px] flex flex-col md:flex-row items-center justify-between gap-2 sm:gap-3 text-[11px] sm:text-xs text-slate-500 text-center md:text-left">
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap justify-center md:justify-start min-w-0 max-w-full">
            <div id="app-footer-copyright" className="font-semibold text-slate-700 text-center md:text-left break-words leading-relaxed text-[11px] sm:text-xs">
              @2026_WidodoSuprianto A.Md.Kep FORM PE GHPR UPT PUSKESMAS SANANWETAN
            </div>
            {isAdminMode && (currentUser?.username?.toLowerCase() === "admin" || currentUser?.role === "admin") && (
              <>
                <span className="hidden md:inline text-slate-300">|</span>
                <a
                  id="footer-github-link"
                  href="https://github.com/ahmaddodo/form-ghpr-sananwetan"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] sm:text-xs transition border border-slate-200 shadow-2xs max-w-full"
                  title="Lihat Repositori Kode Sumber di GitHub"
                >
                  <Github size={13} className="text-slate-900 shrink-0" />
                  <span className="truncate">ahmaddodo/form-ghpr-sananwetan</span>
                  <ExternalLink size={11} className="text-slate-400 shrink-0" />
                </a>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-center md:justify-end">
            {currentUser?.username?.toLowerCase() === "admin" ? (
              isAdminMode ? (
                <div className="flex items-center flex-wrap justify-center gap-x-2 gap-y-0.5">
                  <span className="text-[11px] text-slate-400">
                    Tampilan: <strong className="text-slate-700">Mode Admin / Pengembang</strong>
                  </span>
                  <button
                    id="btn-footer-switch-to-public"
                    type="button"
                    onClick={() => {
                      setIsAdminMode(false);
                      try {
                        localStorage.setItem("ghpr_app_view_mode", "public");
                      } catch (e) {}
                      setShowConfig(false);
                    }}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 underline cursor-pointer whitespace-nowrap"
                  >
                    Ganti ke Tampilan Formulir Publik
                  </button>
                </div>
              ) : (
                <div className="flex items-center flex-wrap justify-center gap-x-2 gap-y-0.5">
                  <span className="text-[11px] text-slate-400">
                    Tampilan: <strong className="text-slate-700">Formulir Publik (Admin)</strong>
                  </span>
                  <button
                    id="btn-footer-switch-to-admin"
                    type="button"
                    onClick={() => {
                      setIsAdminMode(true);
                      try {
                        localStorage.setItem("ghpr_app_view_mode", "admin");
                      } catch (e) {}
                    }}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer whitespace-nowrap"
                  >
                    Beralih ke Tampilan Admin
                  </button>
                </div>
              )
            ) : null}
          </div>
        </div>
      </footer>
      <PWAInstallBanner />
    </div>
  );
}

