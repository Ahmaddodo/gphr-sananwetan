import React, { useState, useMemo, useEffect } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Activity,
  AlertTriangle,
  Syringe,
  MapPin,
  Calendar,
  CheckCircle2,
  Phone,
  Clock,
  Info,
  Users,
  Building2,
  ChevronRight,
  TrendingUp,
  HeartPulse,
  Award,
  Sparkles,
  ExternalLink,
  LogIn
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
  LabelList
} from "recharts";
import { PatientMonitoringItem, UserAccessProfile } from "../types";
import { isValidStatsRecord } from "../lib/patientMonitoring";
import { PUSKESMAS_LOGO_URL } from "./SignatureData";
import { FillingGuideExampleSection } from "./FillingGuideExampleSection";

interface GHPRPublicHomeViewProps {
  patientsList: PatientMonitoringItem[];
  currentUser: UserAccessProfile | null;
  onOpenLogin: () => void;
  onNavigateToMonitoring: () => void;
  onNavigateToForm?: () => void;
}

const WILAYAH_SANANWETAN = [
  "Sananwetan",
  "Gedog",
  "Bendogerit",
  "Karangtengah",
  "Klampok",
  "Plosokerep",
  "Rembang"
];

const COLORS_PIE = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#64748B"];

const MONTHS_ID_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
];

function parseDateValue(raw?: string): Date | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;

  // Format YYYY-MM-DD atau ISO
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10) - 1;
    const d = parseInt(isoMatch[3], 10);
    const dt = new Date(y, m, d);
    if (!isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === m) {
      return dt;
    }
  }

  // Format DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10) - 1;
    const y = parseInt(dmyMatch[3], 10);
    const dt = new Date(y, m, d);
    if (!isNaN(dt.getTime()) && dt.getFullYear() === y && dt.getMonth() === m) {
      return dt;
    }
  }

  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatMonthYearId(raw?: string): string {
  const dt = parseDateValue(raw);
  if (!dt) return "-";
  return `${MONTHS_ID_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
}

function formatFullDateId(dt: Date | null): string {
  if (!dt) return "-";
  return `${dt.getDate()} ${MONTHS_ID_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
}

function parseAgeYears(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;
  // Jika tertulis hanya dalam bulan (tanpa tahun), kategorikan sebagai 0 tahun (Balita)
  if ((s.includes("bln") || s.includes("bulan")) && !s.includes("th") && !s.includes("tahun")) {
    return 0;
  }
  const match = s.match(/\d+/);
  if (!match) return null;
  const n = parseInt(match[0], 10);
  return isNaN(n) || n < 0 ? null : n;
}

function getAgeGroupLabel(raw?: string | number | null): string {
  const age = parseAgeYears(raw);
  if (age === null) return "-";
  if (age <= 4) return "Balita (0-4)";
  if (age <= 11) return "Anak (5-11)";
  if (age <= 18) return "Remaja (12-18)";
  if (age <= 59) return "Dewasa (19-59)";
  return "Lansia (≥60)";
}

const renderPiePercentLabel = (props: {
  cx?: number;
  cy?: number;
  midAngle?: number;
  innerRadius?: number;
  outerRadius?: number;
  percent?: number;
}) => {
  const { cx = 0, cy = 0, midAngle = 0, innerRadius = 0, outerRadius = 0, percent = 0 } = props;
  if (percent < 0.08) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text
      x={x}
      y={y}
      fill="#FFFFFF"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={12}
      fontWeight={800}
    >
      {`${Math.round(percent * 100)}%`}
    </text>
  );
};

export const GHPRPublicHomeView: React.FC<GHPRPublicHomeViewProps> = ({
  patientsList = [],
  currentUser,
  onOpenLogin,
  onNavigateToMonitoring,
  onNavigateToForm
}) => {
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedKelurahan, setSelectedKelurahan] = useState<string>("all");
  const [heroExpanded, setHeroExpanded] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mql.matches);
    update();
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", update);
      return () => mql.removeEventListener("change", update);
    }
    mql.addListener(update);
    return () => mql.removeListener(update);
  }, []);

  // Saring record kosong / diawali TEST agar tidak masuk ke statistik & infografis publik
  const validPublicPatients = useMemo(() => {
    const safePatients = Array.isArray(patientsList) ? patientsList : [];
    return safePatients.filter((p) => p && typeof p === "object" && isValidStatsRecord(p));
  }, [patientsList]);

  // Tanggal data terbaru untuk label "Data terakhir diperbarui"
  const lastUpdatedLabel = useMemo(() => {
    let latest: Date | null = null;
    validPublicPatients.forEach((p) => {
      const dt = parseDateValue(p?.tanggalKejadian || p?.waktuKejadian || "");
      if (dt && (!latest || dt.getTime() > latest.getTime())) {
        latest = dt;
      }
    });
    return formatFullDateId(latest);
  }, [validPublicPatients]);

  // Ekstrak daftar tahun yang tersedia dari data pasien
  const availableYears = useMemo(() => {
    const yearsSet = new Set<string>();
    validPublicPatients.forEach((p) => {
      const dateStr = String(p?.tanggalKejadian || p?.waktuKejadian || "");
      if (dateStr) {
        const year = dateStr.slice(0, 4);
        if (/^\d{4}$/.test(year)) {
          yearsSet.add(year);
        }
      }
    });
    return Array.from(yearsSet).sort().reverse();
  }, [validPublicPatients]);

  // Data terfilter berdasarkan tahun dan kelurahan
  const filteredPatients = useMemo(() => {
    return validPublicPatients.filter((p) => {
      const dateStr = String(p?.tanggalKejadian || p?.waktuKejadian || "");
      const year = dateStr.slice(0, 4);
      if (selectedYear !== "all" && year !== selectedYear) return false;

      const kel = String(p?.kelurahanKejadian || p?.kelurahan || "");
      if (selectedKelurahan !== "all") {
        if (selectedKelurahan === "Luar Wilayah") {
          if (WILAYAH_SANANWETAN.includes(kel)) return false;
        } else if (kel.toLowerCase() !== selectedKelurahan.toLowerCase()) {
          return false;
        }
      }
      return true;
    });
  }, [validPublicPatients, selectedYear, selectedKelurahan]);

  // Statistik Utama
  const metrics = useMemo(() => {
    const total = filteredPatients.length;
    let aktif = 0;
    let selesai = 0;
    let hewanRisiko = 0;
    let totalDosisVar = 0;
    let varLengkap = 0;

    filteredPatients.forEach((p) => {
      if (p.statusPemantauan === "Dalam Pemantauan (Aktif)") {
        aktif++;
      } else if (p.statusPemantauan === "Selesai Observasi (14 Hari)") {
        selesai++;
      }

      if (
        p.statusHewanObservasi === "Mati dalam 14 Hari" ||
        p.statusHewanObservasi === "Hilang / Kabur" ||
        p.statusHewanObservasi === "Positif Rabies (FAT Lab)" ||
        p.statusHewanObservasi === "Hewan Dieliminasi"
      ) {
        hewanRisiko++;
      }

      // Hitung dosis VAR yang diberikan (Regimen standar: Dosis 0, 7, dan 21)
      let dosesGiven = 0;
      let hasD0 = false;
      let hasD7 = false;
      let hasD21 = false;

      if (p.jadwalVAR) {
        if (p.jadwalVAR.dosis0?.status === "Sudah Diberikan") {
          totalDosisVar++;
          dosesGiven++;
          hasD0 = true;
        }
        if (p.jadwalVAR.dosis7?.status === "Sudah Diberikan") {
          totalDosisVar++;
          dosesGiven++;
          hasD7 = true;
        }
        if (p.jadwalVAR.dosis21?.status === "Sudah Diberikan") {
          totalDosisVar++;
          dosesGiven++;
          hasD21 = true;
        }
        // Jika terdapat dosis 3 pada catatan data sebelumnya
        if (p.jadwalVAR.dosis3?.status === "Sudah Diberikan") {
          totalDosisVar++;
          dosesGiven++;
        }
      }
      // Status lengkap terpenuhi bila dosis 0, 7, dan 21 telah diberikan (atau total minimal 3 dosis)
      if ((hasD0 && hasD7 && hasD21) || dosesGiven >= 3) {
        varLengkap++;
      }
    });

    const completionRate = total > 0 ? Math.round((selesai / total) * 100) : 100;

    return {
      total,
      aktif,
      selesai,
      hewanRisiko,
      totalDosisVar,
      varLengkap,
      completionRate
    };
  }, [filteredPatients]);

  // 1. Data Grafik Sebaran Kasus per Kelurahan
  const kelurahanBarData = useMemo(() => {
    const counts: Record<string, { total: number; aktif: number; selesai: number }> = {};
    
    // Inisialisasi 7 kelurahan
    WILAYAH_SANANWETAN.forEach((k) => {
      counts[k] = { total: 0, aktif: 0, selesai: 0 };
    });
    counts["Luar Wilayah"] = { total: 0, aktif: 0, selesai: 0 };

    filteredPatients.forEach((p) => {
      const kel = String(p?.kelurahanKejadian || p?.kelurahan || "");
      const isKnown = WILAYAH_SANANWETAN.find(
        (wk) => wk.toLowerCase() === kel.toLowerCase()
      );
      const targetKey = isKnown || "Luar Wilayah";

      if (!counts[targetKey]) {
        counts[targetKey] = { total: 0, aktif: 0, selesai: 0 };
      }
      counts[targetKey].total += 1;
      if (p?.statusPemantauan === "Dalam Pemantauan (Aktif)") {
        counts[targetKey].aktif += 1;
      } else {
        counts[targetKey].selesai += 1;
      }
    });

    return Object.entries(counts)
      .map(([name, data]) => ({
        kelurahan: name,
        Total: data.total,
        Aktif: data.aktif,
        Selesai: data.selesai
      }))
      .sort((a, b) => {
        if (b.Total !== a.Total) return b.Total - a.Total;
        return a.kelurahan.localeCompare(b.kelurahan);
      });
  }, [filteredPatients]);

  // 2. Data Grafik Spesies HPR (Pie Chart)
  const spesiesPieData = useMemo(() => {
    const speciesMap: Record<string, number> = {
      Anjing: 0,
      Kucing: 0,
      "Kera / Monyet": 0,
      Lainnya: 0
    };

    filteredPatients.forEach((p) => {
      const sp = String(p?.spesiesHPR || "").toLowerCase();
      if (sp.includes("anjing")) {
        speciesMap["Anjing"] += 1;
      } else if (sp.includes("kucing")) {
        speciesMap["Kucing"] += 1;
      } else if (sp.includes("kera") || sp.includes("monyet")) {
        speciesMap["Kera / Monyet"] += 1;
      } else {
        speciesMap["Lainnya"] += 1;
      }
    });

    return Object.entries(speciesMap)
      .map(([name, value]) => ({ name, value }))
      .filter((item) => item.value > 0);
  }, [filteredPatients]);

  // 3. Data Grafik Tren Bulanan
  const monthlyTrendData = useMemo(() => {
    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
      "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
    ];
    const monthCounts = new Array(12).fill(0);

    filteredPatients.forEach((p) => {
      const dateStr = String(p?.tanggalKejadian || p?.waktuKejadian || "");
      if (dateStr) {
        const parts = dateStr.split("-");
        if (parts.length >= 2) {
          const monthIdx = parseInt(parts[1], 10) - 1;
          if (monthIdx >= 0 && monthIdx < 12) {
            monthCounts[monthIdx] += 1;
          }
        }
      }
    });

    return monthNames.map((name, index) => ({
      bulan: name,
      Kasus: monthCounts[index]
    }));
  }, [filteredPatients]);

  // 4. Data Distribusi Kategori Usia (urutan tetap, semua kategori tetap tampil)
  const ageGroupData = useMemo(() => {
    const groups: Record<string, number> = {
      "0-4 th": 0,
      "5-11 th": 0,
      "12-18 th": 0,
      "19-59 th": 0,
      "≥60 th": 0
    };

    filteredPatients.forEach((p) => {
      const ageNum = parseAgeYears(p?.umurKorban);
      if (ageNum === null) return;

      if (ageNum <= 4) {
        groups["0-4 th"] += 1;
      } else if (ageNum <= 11) {
        groups["5-11 th"] += 1;
      } else if (ageNum <= 18) {
        groups["12-18 th"] += 1;
      } else if (ageNum <= 59) {
        groups["19-59 th"] += 1;
      } else {
        groups["≥60 th"] += 1;
      }
    });

    return Object.entries(groups).map(([name, count]) => ({
      kelompok: name,
      Jumlah: count
    }));
  }, [filteredPatients]);

  // 5. Data Status Hewan Observasi
  const animalStatusData = useMemo(() => {
    const statusMap = {
      "Sehat / Normal": 0,
      "Mati dalam 14 Hari": 0,
      "Hilang / Kabur": 0,
      "Lainnya": 0
    };

    filteredPatients.forEach((p) => {
      const s = String(p?.statusHewanObservasi || "");
      if (s.includes("Sehat")) {
        statusMap["Sehat / Normal"] += 1;
      } else if (s.includes("Mati")) {
        statusMap["Mati dalam 14 Hari"] += 1;
      } else if (s.includes("Hilang") || s.includes("Kabur")) {
        statusMap["Hilang / Kabur"] += 1;
      } else {
        statusMap["Lainnya"] += 1;
      }
    });

    return Object.entries(statusMap)
      .map(([name, value]) => ({ name, value }))
      .filter((item) => item.value > 0);
  }, [filteredPatients]);

  // Ringkasan Kasus Terkini (Dianonimkan & Kelompok Usia/Bulan untuk Privasi Publik)
  const recentPublicCases = useMemo(() => {
    return [...filteredPatients]
      .sort((a, b) => {
        const dtA = parseDateValue(a?.tanggalKejadian || a?.waktuKejadian || "");
        const dtB = parseDateValue(b?.tanggalKejadian || b?.waktuKejadian || "");
        if (dtA && dtB) return dtB.getTime() - dtA.getTime();
        const dateA = String(a?.tanggalKejadian || a?.waktuKejadian || "");
        const dateB = String(b?.tanggalKejadian || b?.waktuKejadian || "");
        return dateB.localeCompare(dateA);
      })
      .slice(0, 5)
      .map((p) => {
        // Samarkan nama menjadi inisial (misal: "Budi Santoso" -> "B. S.")
        const parts = String(p?.namaKorban || "Pasien").trim().split(/\s+/).filter(Boolean);
        const initialName = parts.length > 0
          ? parts.map((part) => part.charAt(0).toUpperCase() + ".").join(" ")
          : "P.";
        return {
          id: p?.id_kasus,
          initialName,
          kelompokUsia: getAgeGroupLabel(p?.umurKorban),
          kelurahan: p?.kelurahan || "Sananwetan",
          hewan: p?.spesiesHPR || "Hewan",
          bulanTahun: formatMonthYearId(p?.tanggalKejadian || p?.waktuKejadian),
          status: p?.statusPemantauan
        };
      });
  }, [filteredPatients]);

  const totalSpesiesCount = useMemo(
    () => spesiesPieData.reduce((sum, item) => sum + item.value, 0),
    [spesiesPieData]
  );

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-12">
      {/* 1. HERO SECTION & PORTAL IDENTITAS RESMI */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-blue-950 via-slate-900 to-indigo-950 text-white p-6 sm:p-8 md:p-10 border border-blue-900/60 shadow-xl">
        {/* Background Decorative Glow */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 sm:text-blue-300 text-[13px] sm:text-xs font-bold tracking-wide leading-snug">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span>PORTAL INFORMASI & SITUASI EPIDEMIOLOGI RESMI</span>
            </div>

            <div className="flex items-start gap-4">
              <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-white p-1.5 shadow-lg shrink-0 flex items-center justify-center border-2 border-white/20">
                <img
                  src={PUSKESMAS_LOGO_URL}
                  alt="Logo UPTD Puskesmas Sananwetan"
                  className="h-full w-full object-contain rounded-xl"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-white leading-tight">
                  Infografis & Situasi Kasus GHPR
                </h1>
                <p className="text-[14px] sm:text-xs text-blue-100 sm:text-blue-200/80 font-medium mt-1 flex items-center gap-1.5 flex-wrap leading-snug">
                  <Clock size={14} className="text-emerald-300 shrink-0 sm:w-3 sm:h-3" />
                  <span>Data terakhir diperbarui: {lastUpdatedLabel}</span>
                </p>
                <p className="text-[15px] sm:text-base text-blue-100 sm:text-blue-200/90 font-medium mt-1.5 leading-snug">
                  Penyelidikan Epidemiologi & Pemantauan Kasus Gigitan Hewan Penular Rabies
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-2 text-[13.5px] sm:text-xs text-blue-200 sm:text-blue-300">
                  <div className="flex items-center gap-1.5 bg-blue-900/60 px-2.5 py-1 sm:py-0.5 rounded-lg border border-blue-400/20">
                    <Building2 size={14} className="text-blue-300 shrink-0 sm:w-[13px] sm:h-[13px]" />
                    <span>UPTD Puskesmas Sananwetan <b>(FKTP)</b></span>
                  </div>
                  <span className="text-blue-400 hidden sm:inline">•</span>
                  <div className="flex items-center gap-1.5 bg-indigo-900/60 px-2.5 py-1 sm:py-0.5 rounded-lg border border-indigo-400/20 text-indigo-100 sm:text-indigo-200">
                    <ShieldCheck size={14} className="text-emerald-400 shrink-0 sm:w-[13px] sm:h-[13px]" />
                    <span>Rabies Center: <b>RSUD Mardi Waluyo</b></span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-1 max-w-2xl">
              <p
                className={`text-[14.5px] sm:text-sm text-slate-200 sm:text-slate-300 leading-relaxed ${
                  heroExpanded ? "" : "line-clamp-3 md:line-clamp-none"
                }`}
              >
                Portal publikasi terpadu untuk memantau sebaran kasus gigitan, kepatuhan vaksinasi VAR (Dosis 0, 7, dan 21),
                serta alur tata laksana tanggap darurat rabies di 7 kelurahan wilayah kerja UPTD Puskesmas Sananwetan (FKTP)
                berjejaring rujukan dengan Rabies Center RSUD Mardi Waluyo Kota Blitar.
              </p>
              <button
                type="button"
                onClick={() => setHeroExpanded((prev) => !prev)}
                className="md:hidden mt-1.5 min-h-[40px] inline-flex items-center text-[14px] font-bold text-blue-300 hover:text-white underline underline-offset-2 cursor-pointer"
              >
                {heroExpanded ? "Tampilkan lebih sedikit" : "Lihat selengkapnya"}
              </button>
            </div>
          </div>

          {/* Quick Action Button Box */}
          <div className="flex flex-col sm:flex-row md:flex-col gap-3 shrink-0">
            {currentUser ? (
              <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-center sm:text-left md:text-center space-y-2">
                <div className="text-[14px] sm:text-[11px] text-blue-100 sm:text-blue-200">
                  Petugas Aktif: <b className="text-white">{String(currentUser?.nama || "Petugas").split(",")[0]}</b>
                </div>
                <button
                  id="btn-hero-go-monitoring"
                  type="button"
                  onClick={onNavigateToMonitoring}
                  className="w-full min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-[15px] sm:text-sm font-bold shadow-md transition cursor-pointer"
                >
                  <Users size={16} />
                  <span>Buka Panel Pemantauan</span>
                </button>
                {String(currentUser?.username || "").toLowerCase() === "admin" && onNavigateToForm && (
                  <button
                    id="btn-hero-go-form"
                    type="button"
                    onClick={onNavigateToForm}
                    className="w-full min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[15px] sm:text-xs font-semibold transition cursor-pointer"
                  >
                    <span>+ Input Kasus Baru</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-center space-y-2.5">
                <div className="text-[14px] sm:text-[11px] text-blue-100 sm:text-blue-200">Akses Petugas & Koordinator Wilayah</div>
                <button
                  id="btn-hero-open-login"
                  type="button"
                  onClick={onOpenLogin}
                  className="w-full min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-[15px] sm:text-sm font-bold shadow-md transition cursor-pointer"
                >
                  <LogIn size={16} />
                  <span>Masuk Petugas Faskes</span>
                </button>
                <div className="text-[13.5px] sm:text-[10px] text-slate-300 sm:text-slate-400 leading-snug">
                  Untuk mengupdate catatan harian & observasi pasien
                </div>
              </div>
            )}

            <a
              href="#section-first-aid"
              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white text-[15px] sm:text-sm font-bold border border-rose-400/50 shadow-lg shadow-rose-950/40 transition"
            >
              <ShieldAlert size={17} className="text-white shrink-0" />
              <span>Prosedur Tanggap Gigitan</span>
            </a>
          </div>
        </div>
      </section>

      {/* 2. FILTER PERIODE & WILAYAH CEPAT */}
      <section className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
              <Activity size={18} />
            </div>
            <div>
              <h2 className="text-[15px] sm:text-sm font-bold text-slate-900">Filter Situasi & Grafik Kasus</h2>
              <p className="text-[14px] sm:text-xs text-slate-600 sm:text-slate-500 leading-snug">Sesuaikan rentang tahun dan wilayah kerja untuk data spesifik</p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-2.5 md:flex-wrap w-full md:w-auto">
            {/* Filter Tahun */}
            <div className="flex flex-col md:flex-row md:items-center gap-1.5 text-xs w-full md:w-auto">
              <label htmlFor="filter-year" className="font-bold md:font-semibold text-slate-900 md:text-slate-700 text-[15px] md:text-xs flex items-center gap-1.5">
                <Calendar size={14} className="text-slate-600 md:text-slate-500" />
                <span>Tahun:</span>
              </label>
              <select
                id="filter-year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full md:w-auto min-h-[48px] md:min-h-0 bg-slate-50 border border-slate-300 rounded-[10px] md:rounded-xl px-3 py-2.5 md:py-1.5 text-[16px] md:text-xs font-bold text-slate-900 md:text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="all">Semua Tahun</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    Tahun {yr}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Kelurahan */}
            <div className="flex flex-col md:flex-row md:items-center gap-1.5 text-xs w-full md:w-auto">
              <label htmlFor="filter-kelurahan" className="font-bold md:font-semibold text-slate-900 md:text-slate-700 text-[15px] md:text-xs flex items-center gap-1.5">
                <MapPin size={14} className="text-slate-600 md:text-slate-500" />
                <span>Kelurahan:</span>
              </label>
              <select
                id="filter-kelurahan"
                value={selectedKelurahan}
                onChange={(e) => setSelectedKelurahan(e.target.value)}
                className="w-full md:w-auto min-h-[48px] md:min-h-0 bg-slate-50 border border-slate-300 rounded-[10px] md:rounded-xl px-3 py-2.5 md:py-1.5 text-[16px] md:text-xs font-bold text-slate-900 md:text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="all">Semua Kelurahan</option>
                {WILAYAH_SANANWETAN.map((kel) => (
                  <option key={kel} value={kel}>
                    Kel. {kel}
                  </option>
                ))}
                <option value="Luar Wilayah">Luar Wilayah</option>
              </select>
            </div>

            {(selectedYear !== "all" || selectedKelurahan !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedYear("all");
                  setSelectedKelurahan("all");
                }}
                className="min-h-[48px] md:min-h-0 w-full md:w-auto text-sm md:text-xs text-blue-700 md:text-blue-600 hover:text-blue-800 font-bold px-3 md:px-2 py-2 md:py-1 rounded-[10px] md:rounded-none bg-blue-50 md:bg-transparent underline cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3. KARTU INDIKATOR UTAMA (KEY METRICS) */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
        {/* Total Kasus */}
        <div className="bg-white rounded-2xl p-3 sm:p-5 border border-slate-200 shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[13px] sm:text-xs font-bold text-slate-700 sm:text-slate-600 leading-[1.2]">Total Kasus</span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg sm:rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Users size={14} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-[22px] sm:text-3xl font-black text-slate-900 tracking-tight leading-none">
              {metrics.total}
            </div>
            <p className="text-[13.5px] sm:text-[11px] text-slate-600 sm:text-slate-500 mt-1 leading-snug">Kasus gigitan terdata</p>
          </div>
        </div>

        {/* Aktif Pemantauan */}
        <div className="bg-white rounded-2xl p-3 sm:p-5 border border-amber-200 bg-linear-to-b from-amber-50/40 to-white shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[13px] sm:text-xs font-bold text-amber-900 leading-[1.2]">Aktif Observasi</span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg sm:rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Clock size={14} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-[22px] sm:text-3xl font-black text-amber-900 tracking-tight leading-none">
              {metrics.aktif}
            </div>
            <p className="text-[13.5px] sm:text-[11px] text-amber-800 mt-1 leading-snug">Masa observasi 14 hari</p>
          </div>
        </div>

        {/* Selesai Observasi */}
        <div className="bg-white rounded-2xl p-3 sm:p-5 border border-emerald-200 bg-linear-to-b from-emerald-50/40 to-white shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[13px] sm:text-xs font-bold text-emerald-900 leading-[1.2]">Observasi Tuntas</span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg sm:rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 size={14} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-[22px] sm:text-3xl font-black text-emerald-900 tracking-tight leading-none">
              {metrics.selesai}
            </div>
            <p className="text-[13.5px] sm:text-[11px] text-emerald-800 mt-1 leading-snug">Kondisi aman & sehat</p>
          </div>
        </div>

        {/* Hewan Berisiko */}
        <div className="bg-white rounded-2xl p-3 sm:p-5 border border-rose-200 bg-linear-to-b from-rose-50/40 to-white shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[13px] sm:text-xs font-bold text-rose-900 leading-[1.2]">Hewan Berisiko</span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg sm:rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <AlertTriangle size={14} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-[22px] sm:text-3xl font-black text-rose-900 tracking-tight leading-none">
              {metrics.hewanRisiko}
            </div>
            <p className="text-[13.5px] sm:text-[11px] text-rose-800 mt-1 leading-snug">Mati / hilang / kabur</p>
          </div>
        </div>

        {/* Cakupan Vaksinasi VAR (full-width di mobile grid 2 kolom) */}
        <div className="col-span-2 md:col-span-1 lg:col-span-1 bg-white rounded-2xl p-3 sm:p-5 border border-indigo-200 bg-linear-to-b from-indigo-50/40 to-white shadow-xs flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[13px] sm:text-xs font-bold text-indigo-900 leading-[1.2]">Dosis VAR Diberikan</span>
            <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg sm:rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Syringe size={14} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3">
            <div className="text-[22px] sm:text-3xl font-black text-indigo-900 tracking-tight leading-none">
              {metrics.totalDosisVar}
            </div>
            <p className="text-[13.5px] sm:text-[11px] text-indigo-800 mt-1 font-medium leading-snug">
              Regimen 0, 7, 21 ({metrics.varLengkap} pasien tuntas)
            </p>
          </div>
        </div>
      </section>

      {/* 4. VISUALISASI GRAFIK UTAMA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Grafik 1: Sebaran Kasus per Kelurahan */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">Sebaran Kasus per Kelurahan</h3>
              <p className="text-[14px] sm:text-xs text-slate-600 sm:text-slate-500">Diurutkan dari kasus terbanyak ke tersedikit</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-[13px] sm:text-[11px] font-bold shrink-0">
              Wilayah Sananwetan
            </span>
          </div>

          <div className="w-full pt-1 min-w-0" style={{ height: isMobile ? 340 : 288 }}>
            <ResponsiveContainer width="100%" height="100%">
              {isMobile ? (
                <BarChart
                  data={kelurahanBarData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "#475569" }} />
                  <YAxis
                    type="category"
                    dataKey="kelurahan"
                    width={92}
                    interval={0}
                    tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      borderRadius: "12px",
                      color: "#FFFFFF",
                      fontSize: "12px",
                      border: "none",
                      boxShadow: "0 10px 15px -3px rgba(0,0,0,0.3)"
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                  <Bar
                    dataKey="Aktif"
                    stackId="a"
                    fill="#F59E0B"
                    name="Dalam Pemantauan"
                    barSize={22}
                  >
                    <LabelList
                      dataKey="Aktif"
                      position="center"
                      fill="#FFFFFF"
                      fontSize={10}
                      fontWeight={700}
                      formatter={(val: unknown) => (Number(val) > 0 ? String(val) : "")}
                    />
                  </Bar>
                  <Bar
                    dataKey="Selesai"
                    stackId="a"
                    fill="#10B981"
                    name="Selesai Observasi"
                    radius={[0, 4, 4, 0]}
                    barSize={22}
                  >
                    <LabelList
                      dataKey="Selesai"
                      position="center"
                      fill="#FFFFFF"
                      fontSize={10}
                      fontWeight={700}
                      formatter={(val: unknown) => (Number(val) > 0 ? String(val) : "")}
                    />
                  </Bar>
                </BarChart>
              ) : (
                <BarChart data={kelurahanBarData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis
                    dataKey="kelurahan"
                    tick={{ fontSize: 11, fill: "#475569" }}
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#475569" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      borderRadius: "12px",
                      color: "#FFFFFF",
                      fontSize: "12px",
                      border: "none",
                      boxShadow: "0 10px 15px -3px rgba(0,0,0,0.3)"
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
                  <Bar dataKey="Aktif" stackId="a" fill="#F59E0B" name="Dalam Pemantauan">
                    <LabelList
                      dataKey="Aktif"
                      position="center"
                      fill="#FFFFFF"
                      fontSize={10}
                      fontWeight={700}
                      formatter={(val: unknown) => (Number(val) > 0 ? String(val) : "")}
                    />
                  </Bar>
                  <Bar dataKey="Selesai" stackId="a" fill="#10B981" name="Selesai Observasi" radius={[4, 4, 0, 0]}>
                    <LabelList
                      dataKey="Selesai"
                      position="center"
                      fill="#FFFFFF"
                      fontSize={10}
                      fontWeight={700}
                      formatter={(val: unknown) => (Number(val) > 0 ? String(val) : "")}
                    />
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Grafik 2: Spesies Hewan Penular Rabies */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">Spesies Hewan Gigitan (HPR)</h3>
              <p className="text-[14px] sm:text-xs text-slate-600 sm:text-slate-500">Proporsi jenis hewan penular rabies yang terlibat</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[13px] sm:text-[11px] font-bold shrink-0">
              Spesies HPR
            </span>
          </div>

          {spesiesPieData.length > 0 ? (
            <div className="space-y-3 min-w-0">
              <div className="h-56 sm:h-64 w-full flex items-center justify-center min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={spesiesPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius="48%"
                      outerRadius="82%"
                      paddingAngle={3}
                      dataKey="value"
                      label={renderPiePercentLabel}
                      labelLine={false}
                    >
                      {spesiesPieData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS_PIE[index % COLORS_PIE.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => {
                        const num = Number(value) || 0;
                        const pct = totalSpesiesCount > 0 ? Math.round((num / totalSpesiesCount) * 100) : 0;
                        return [`${num} kasus (${pct}%)`, String(name)];
                      }}
                      contentStyle={{
                        backgroundColor: "#0F172A",
                        borderRadius: "12px",
                        color: "#FFFFFF",
                        fontSize: "12px",
                        border: "none"
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {/* Legend bawah rapi agar tidak terpotong di lebar 320px–360px */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-1">
                {spesiesPieData.map((entry, index) => {
                  const pct = totalSpesiesCount > 0 ? Math.round((entry.value / totalSpesiesCount) * 100) : 0;
                  return (
                    <div
                      key={entry.name}
                      className="inline-flex items-center gap-1.5 text-[14px] sm:text-xs font-semibold text-slate-700"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: COLORS_PIE[index % COLORS_PIE.length] }}
                      />
                      <span>
                        {entry.name}: {entry.value} kasus ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-[14px] sm:text-xs text-slate-600 sm:text-slate-400 text-center">
              Belum ada data spesies gigitan untuk filter ini
            </div>
          )}
        </div>

        {/* Grafik 3: Tren Kasus Bulanan */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">Tren Kasus Gigitan Bulanan</h3>
              <p className="text-[14px] sm:text-xs text-slate-600 sm:text-slate-500">Distribusi kejadian gigitan per bulan berjalan</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[13px] sm:text-[11px] font-bold shrink-0">
              Kurva Epidemiologi
            </span>
          </div>

          <div className="h-64 sm:h-72 w-full pt-2 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorKasus" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="bulan" tick={{ fontSize: 10, fill: "#475569" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#475569" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0F172A",
                    borderRadius: "12px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    border: "none"
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="Kasus"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorKasus)"
                  name="Jumlah Kasus"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Grafik 4: Distribusi Kelompok Usia Korban */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">Demografi Kelompok Usia Korban</h3>
              <p className="text-[14px] sm:text-xs text-slate-600 sm:text-slate-500">Rentang usia populasi terdampak kasus gigitan</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-violet-50 text-violet-700 text-[13px] sm:text-[11px] font-bold shrink-0">
              Demografi
            </span>
          </div>

          <div className="h-72 w-full pt-2 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ageGroupData} margin={{ top: 24, right: 12, left: -18, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="kelompok"
                  interval={0}
                  angle={-30}
                  textAnchor="end"
                  height={48}
                  tick={{ fontSize: 10, fill: "#475569", fontWeight: 600 }}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#475569" }} />
                <Tooltip
                  cursor={false}
                  contentStyle={{
                    backgroundColor: "#0F172A",
                    borderRadius: "12px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    border: "none"
                  }}
                />
                <Bar
                  dataKey="Jumlah"
                  fill="#7C3AED"
                  radius={[6, 6, 0, 0]}
                  name="Korban Gigitan"
                  maxBarSize={48}
                >
                  <LabelList
                    dataKey="Jumlah"
                    position="top"
                    fill="#4C1D95"
                    fontSize={11}
                    fontWeight={800}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 5. TABEL SITUASI TERKINI (ANONIM / PRIVASI AMAN) */}
      <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Catatan Kasus Terkini (Transparansi Publik)</h3>
            <p className="text-[14px] sm:text-xs text-slate-600 sm:text-slate-500 leading-snug">
              Menampilkan 5 pelaporan terbaru (Nama pasien disamarkan sesuai protokol privasi medis)
            </p>
          </div>
          {currentUser && (
            <button
              type="button"
              onClick={onNavigateToMonitoring}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-[15px] sm:text-xs font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer"
            >
              <span>Lihat Detail Lengkap Pasien</span>
              <ChevronRight size={15} className="sm:w-3.5 sm:h-3.5" />
            </button>
          )}
        </div>

        {/* Tampilan Desktop/Tablet: Tabel dengan scroll terisolasi di dalam card */}
        <div className="hidden md:block ghpr-table-scroll overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">Inisial Korban</th>
                <th className="px-4 py-3">Kelompok Usia</th>
                <th className="px-4 py-3">Wilayah Kelurahan</th>
                <th className="px-4 py-3">Spesies HPR</th>
                <th className="px-4 py-3">Bulan Kejadian</th>
                <th className="px-4 py-3 text-right">Status Observasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentPublicCases.length > 0 ? (
                recentPublicCases.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-3 font-bold text-slate-900 flex items-center gap-2">
                      <span className="h-6 w-6 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-[10px]">
                        {item.initialName.charAt(0)}
                      </span>
                      <span>{item.initialName}</span>
                    </td>
                    <td className="px-4 py-3">{item.kelompokUsia}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-medium">
                        <MapPin size={11} className="text-slate-500" />
                        Kel. {item.kelurahan}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{item.hewan}</td>
                    <td className="px-4 py-3 text-slate-600">{item.bulanTahun}</td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          item.status === "Dalam Pemantauan (Aktif)"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-900"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    Belum ada data kasus yang tercatat untuk filter ini
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Tampilan HP: Card per baris agar mudah dibaca tanpa geser samping */}
        <div className="md:hidden space-y-3">
          {recentPublicCases.length > 0 ? (
            recentPublicCases.map((item, idx) => (
              <div
                key={item.id || idx}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-9 w-9 rounded-full bg-blue-100 text-blue-800 font-bold flex items-center justify-center text-[14px] shrink-0">
                      {item.initialName.charAt(0)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-slate-900 break-words">
                        {item.initialName}
                      </div>
                      <div className="text-[14px] text-slate-600">
                        {item.kelompokUsia}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-[13px] font-bold text-right shrink-0 whitespace-normal ${
                      item.status === "Dalam Pemantauan (Aktif)"
                        ? "bg-amber-100 text-amber-950"
                        : "bg-emerald-100 text-emerald-950"
                    }`}
                  >
                    {item.status === "Dalam Pemantauan (Aktif)" ? "Aktif" : "Selesai"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-slate-200/80 text-[15px] leading-[1.45] text-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-medium">Wilayah:</span>
                    <span className="font-semibold text-slate-900 text-right">Kel. {item.kelurahan}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-medium">Spesies HPR:</span>
                    <span className="font-semibold text-slate-900 text-right">{item.hewan}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-medium">Waktu:</span>
                    <span className="font-semibold text-slate-900 text-right">{item.bulanTahun}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-medium">Status:</span>
                    <span className="font-semibold text-slate-900 text-right">{item.status}</span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
              Belum ada data kasus yang tercatat untuk filter ini
            </div>
          )}
        </div>
      </section>

      {/* 6. PANDUAN TANGGAP DARURAT GIGITAN (EDUKASI PUBLIK KEMENKES RI) */}
      <section
        id="section-first-aid"
        className="scroll-mt-28 sm:scroll-mt-24 rounded-2xl sm:rounded-3xl border border-rose-200 bg-linear-to-br from-rose-50/70 via-white to-amber-50/50 p-4 sm:p-8 shadow-sm space-y-3 sm:space-y-6 w-full max-w-full overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 border-b border-rose-200/60 pb-3 sm:pb-4">
          <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl sm:rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-md shrink-0">
              <ShieldAlert className="w-5 h-5 sm:w-[26px] sm:h-[26px]" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-rose-700 leading-tight">
                Panduan Edukasi Masyarakat
              </span>
              <h2 className="text-[20px] sm:text-xl font-black text-slate-900 leading-[1.2] break-words mt-0.5">
                Pertolongan Pertama Kasus Gigitan Hewan Penular Rabies
              </h2>
            </div>
          </div>
          <div className="self-start sm:self-auto text-[11px] sm:text-xs font-semibold text-rose-700 bg-rose-100 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full shrink-0 leading-tight max-w-full break-words">
            SOP Kemenkes RI & Dinas Kesehatan
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Langkah 1 */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-rose-100 shadow-xs space-y-2.5 sm:space-y-2 relative overflow-hidden min-w-0">
            <div className="hidden sm:block text-3xl font-black text-rose-200 absolute top-2 right-3 pointer-events-none">01</div>
            <div className="flex sm:hidden items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-rose-600 text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                1
              </span>
              <span className="text-[13px] font-semibold text-rose-700 leading-tight">
                Langkah 1 dari 4
              </span>
            </div>
            <div className="flex items-center gap-3 sm:block sm:space-y-2 min-w-0">
              <div className="h-[44px] w-[44px] sm:h-9 sm:w-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center font-bold text-[22px] sm:text-base shrink-0">
                💧
              </div>
              <h4 className="text-[20px] sm:text-sm font-bold text-slate-900 leading-[1.25] break-words min-w-0 flex-1">
                Cuci Luka Segera
              </h4>
            </div>
            <p className="text-[17px] sm:text-xs text-slate-800 sm:text-slate-600 leading-[1.6] sm:leading-relaxed break-words">
              Cuci luka gigitan atau cakaran dengan <span className="font-normal sm:font-bold">air bersih mengalir dan sabun / deterjen selama </span><strong className="font-bold">10–15 menit</strong> sesegera mungkin setelah kejadian.
            </p>
          </div>

          {/* Langkah 2 */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-rose-100 shadow-xs space-y-2.5 sm:space-y-2 relative overflow-hidden min-w-0">
            <div className="hidden sm:block text-3xl font-black text-rose-200 absolute top-2 right-3 pointer-events-none">02</div>
            <div className="flex sm:hidden items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-rose-600 text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                2
              </span>
              <span className="text-[13px] font-semibold text-rose-700 leading-tight">
                Langkah 2 dari 4
              </span>
            </div>
            <div className="flex items-center gap-3 sm:block sm:space-y-2 min-w-0">
              <div className="h-[44px] w-[44px] sm:h-9 sm:w-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-[22px] sm:text-base shrink-0">
                🧴
              </div>
              <h4 className="text-[20px] sm:text-sm font-bold text-slate-900 leading-[1.25] break-words min-w-0 flex-1">
                Beri Antiseptik
              </h4>
            </div>
            <p className="text-[17px] sm:text-xs text-slate-800 sm:text-slate-600 leading-[1.6] sm:leading-relaxed break-words">
              Oleskan antiseptik berupa <strong className="font-bold">Povidone Iodine (Betadine)</strong> atau alkohol 70% pada area luka setelah dicuci bersih untuk membunuh virus.
            </p>
          </div>

          {/* Langkah 3 */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-rose-100 shadow-xs space-y-2.5 sm:space-y-2 relative overflow-hidden min-w-0">
            <div className="hidden sm:block text-3xl font-black text-rose-200 absolute top-2 right-3 pointer-events-none">03</div>
            <div className="flex sm:hidden items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-rose-600 text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                3
              </span>
              <span className="text-[13px] font-semibold text-rose-700 leading-tight">
                Langkah 3 dari 4
              </span>
            </div>
            <div className="flex items-center gap-3 sm:block sm:space-y-2 min-w-0">
              <div className="h-[44px] w-[44px] sm:h-9 sm:w-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-[22px] sm:text-base shrink-0">
                🏥
              </div>
              <h4 className="text-[20px] sm:text-sm font-bold text-slate-900 leading-[1.25] break-words min-w-0 flex-1">
                Periksa ke FKTP / Puskesmas
              </h4>
            </div>
            <p className="text-[17px] sm:text-xs text-slate-800 sm:text-slate-600 leading-[1.6] sm:leading-relaxed break-words">
              Segera periksakan diri ke <strong className="font-bold">UPTD Puskesmas Sananwetan (FKTP)</strong> untuk penanganan luka medis standar, atau dirujuk ke <strong className="font-bold">Rabies Center RSUD Mardi Waluyo</strong> untuk tata laksana VAR/SAR lanjutan.
            </p>
          </div>

          {/* Langkah 4 */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-rose-100 shadow-xs space-y-2.5 sm:space-y-2 relative overflow-hidden min-w-0">
            <div className="hidden sm:block text-3xl font-black text-rose-200 absolute top-2 right-3 pointer-events-none">04</div>
            <div className="flex sm:hidden items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-rose-600 text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                4
              </span>
              <span className="text-[13px] font-semibold text-rose-700 leading-tight">
                Langkah 4 dari 4
              </span>
            </div>
            <div className="flex items-center gap-3 sm:block sm:space-y-2 min-w-0">
              <div className="h-[44px] w-[44px] sm:h-9 sm:w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-[22px] sm:text-base shrink-0">
                🐕
              </div>
              <h4 className="text-[20px] sm:text-sm font-bold text-slate-900 leading-[1.25] break-words min-w-0 flex-1">
                Observasi Hewan 14 Hari
              </h4>
            </div>
            <p className="text-[17px] sm:text-xs text-slate-800 sm:text-slate-600 leading-[1.6] sm:leading-relaxed break-words">
              Kandangkan atau ikat hewan yang menggigit. <strong className="font-bold">Jangan dibunuh</strong> jika memungkinkan, amati apakah hewan tetap sehat atau mati dalam 14 hari.
            </p>
          </div>
        </div>
      </section>

      {/* 7. INFORMASI FASKES FKTP & RABIES CENTER KOTA BLITAR */}
      <section className="bg-white rounded-3xl p-5 sm:p-8 border border-slate-200 shadow-xs space-y-6 w-full max-w-full overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="min-w-0 space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] sm:text-sm font-bold leading-snug max-w-full">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span className="break-words">Jejaring Pelayanan Kasus Rabies Terpadu Kota Blitar</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight break-words">
              Fasilitas Kesehatan FKTP & Rabies Center
            </h3>
            <p className="text-base sm:text-[17px] text-slate-700 leading-relaxed break-words">
              Alur koordinasi penanganan gigitan antara Puskesmas sebagai Fasilitas Kesehatan Tingkat Pertama (FKTP) dan RSUD Mardi Waluyo sebagai Rabies Center.
            </p>
          </div>

          {/* Badge Regimen VAR */}
          <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 shrink-0">
            <div className="text-[13px] sm:text-sm font-bold text-indigo-900 flex items-center gap-2 leading-snug">
              <Syringe size={16} className="text-indigo-600 shrink-0" />
              <span>Standar Layanan Vaksin (VAR)</span>
            </div>
            <div className="text-sm font-extrabold text-indigo-700 mt-1 leading-snug">
              Regimen 3 Kunjungan: Dosis 0, 7, dan 21
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Card 1: Rabies Center (RSUD Mardi Waluyo) */}
          <div className="p-5 sm:p-6 rounded-2xl bg-linear-to-b from-blue-50/80 to-white border border-blue-200 space-y-4 shadow-2xs min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center text-[13px] sm:text-sm font-bold uppercase tracking-wide text-blue-900 bg-blue-100 px-2.5 py-1 rounded-lg leading-snug">
                Rabies Center Kota Blitar
              </span>
              <span className="inline-flex items-center text-[13px] sm:text-sm font-bold text-blue-800 bg-white border border-blue-200 px-2.5 py-1 rounded-lg leading-snug">
                Faskes Rujukan
              </span>
            </div>

            <div className="space-y-3">
              <h4 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight break-words">
                RSUD Mardi Waluyo Kota Blitar
              </h4>
              <p className="text-base sm:text-[17px] text-slate-700 leading-relaxed break-words">
                Pusat Rujukan Rabies (Rabies Center) resmi Kota Blitar untuk penanganan luka gigitan risiko tinggi, penyediaan Serum Anti Rabies (SAR), serta perawatan intensif spesifik.
              </p>
            </div>

            <div className="space-y-3 pt-3 border-t border-blue-100">
              <div className="flex items-start gap-2.5 text-base font-medium text-slate-900 leading-relaxed">
                <MapPin size={18} className="text-blue-600 shrink-0 mt-1" />
                <span className="break-words min-w-0">Jl. Kalimantan No. 113, Sananwetan, Kota Blitar</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                <Clock size={17} className="text-blue-600 shrink-0 mt-0.5" />
                <span className="break-words min-w-0">IGD 24 Jam / Layanan Rabies Center Terpadu</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                <Phone size={17} className="text-blue-600 shrink-0 mt-0.5" />
                <span className="break-words min-w-0">Telepon: (0342) 801118 / PSC 119</span>
              </div>
            </div>
          </div>

          {/* Card 2: Faskes FKTP (UPTD Puskesmas Sananwetan) */}
          <div className="p-5 sm:p-6 rounded-2xl bg-linear-to-b from-emerald-50/70 to-white border border-emerald-200 space-y-4 shadow-2xs min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center text-[13px] sm:text-sm font-bold uppercase tracking-wide text-emerald-900 bg-emerald-100 px-2.5 py-1 rounded-lg leading-snug">
                Fasilitas Kesehatan Tingkat Pertama (FKTP)
              </span>
              <span className="inline-flex items-center text-[13px] sm:text-sm font-bold text-emerald-800 bg-white border border-emerald-200 px-2.5 py-1 rounded-lg leading-snug">
                Penanganan Awal
              </span>
            </div>

            <div className="space-y-3">
              <h4 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight break-words">
                UPTD Puskesmas Sananwetan
              </h4>
              <p className="text-base sm:text-[17px] text-slate-700 leading-relaxed break-words">
                Melayani pertolongan pertama pencucian luka standar medis (15 menit air mengalir + sabun/antiseptik), Penyelidikan Epidemiologi (PE), edukasi warga, dan rujukan kasus.
              </p>
            </div>

            <div className="space-y-3 pt-3 border-t border-emerald-100">
              <div className="flex items-start gap-2.5 text-base font-medium text-slate-900 leading-relaxed">
                <MapPin size={18} className="text-emerald-600 shrink-0 mt-1" />
                <span className="break-words min-w-0">Jl. Jawa No. 7, Sananwetan, Kota Blitar</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                <Clock size={17} className="text-emerald-600 shrink-0 mt-0.5" />
                <span className="break-words min-w-0">Pelayanan Poli & UGD: Senin – Sabtu</span>
              </div>
              <div className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                <Phone size={17} className="text-emerald-600 shrink-0 mt-0.5" />
                <span className="break-words min-w-0">Telepon Informasi: (0342) 801648</span>
              </div>
            </div>
          </div>

          {/* Card 3: Regimen VAR & Wilayah Pemantauan 7 Kelurahan */}
          <div className="p-5 sm:p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 shadow-2xs flex flex-col justify-between min-w-0">
            <div className="space-y-3">
              <div className="flex items-start gap-2 text-base font-bold text-slate-900 leading-snug">
                <Syringe size={18} className="text-indigo-600 shrink-0 mt-0.5" />
                <span>Tahapan Dosis Vaksin Anti Rabies (VAR)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-2">
                <div className="p-3 sm:p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 sm:block text-left sm:text-center">
                  <div className="font-black text-indigo-700 text-base sm:text-sm">Dosis 0</div>
                  <div className="text-right sm:text-center">
                    <div className="text-sm text-slate-900 font-bold leading-snug">Hari Ke-0</div>
                    <div className="text-sm text-slate-700 leading-snug mt-0.5">Saat kunjungan</div>
                  </div>
                </div>
                <div className="p-3 sm:p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 sm:block text-left sm:text-center">
                  <div className="font-black text-indigo-700 text-base sm:text-sm">Dosis 7</div>
                  <div className="text-right sm:text-center">
                    <div className="text-sm text-slate-900 font-bold leading-snug">Hari Ke-7</div>
                    <div className="text-sm text-slate-700 leading-snug mt-0.5">Minggu ke-1</div>
                  </div>
                </div>
                <div className="p-3 sm:p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 sm:block text-left sm:text-center">
                  <div className="font-black text-indigo-700 text-base sm:text-sm">Dosis 21</div>
                  <div className="text-right sm:text-center">
                    <div className="text-sm text-slate-900 font-bold leading-snug">Hari Ke-21</div>
                    <div className="text-sm text-slate-700 leading-snug mt-0.5">Minggu ke-3</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex items-start gap-2 text-sm font-bold text-slate-900 leading-snug">
                <Info size={16} className="text-blue-600 shrink-0 mt-0.5" />
                <span>Wilayah Pemantauan PE 7 Kelurahan:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {WILAYAH_SANANWETAN.map((wil) => (
                  <span
                    key={wil}
                    className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-800 text-sm font-semibold leading-snug"
                  >
                    {wil}
                  </span>
                ))}
              </div>
              <p className="text-sm text-slate-700 italic leading-relaxed">
                Observasi hewan 14 hari dipantau bersama tenaga kesehatan PJ Kelurahan & kader posyandu.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 8. PANDUAN PENGISIAN PE GHPR SANANWETAN - CONTOH PENGISIAN LENGKAP (STATIS) */}
      <FillingGuideExampleSection defaultOpen={true} id="section-panduan-pengisian" />
    </div>
  );
};
