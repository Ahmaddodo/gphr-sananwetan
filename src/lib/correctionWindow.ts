import { PatientMonitoringItem, UserAccessProfile } from "../types";
import { ADMIN_WA } from "./config";

const MS_PER_DAY = 86_400_000;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000; // UTC+7 (WIB / Asia/Jakarta)

const SHORT_INDO_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des"
];

const INDO_MONTH_MAP: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12
};

export const STATUS_SELESAI_OBSERVASI = "Selesai Observasi (14 Hari)";
export const OBSERVATION_DAYS = 14;
export const CORRECTION_WINDOW_DAYS = 7;

export interface UnlockMetadata {
  untilYmd: string; // YYYY-MM-DD (berakhir pukul 23.59 WIB)
  by: string;
  at: string;
}

export interface LastCorrectionMetadata {
  by: string;
  role: string;
  at: string;
}

export interface CorrectionMetadata {
  unlock: UnlockMetadata | null;
  lastCorrection: LastCorrectionMetadata | null;
}

export interface CorrectionAccessResult {
  isAdmin: boolean;
  isSameDomisili: boolean;
  domisiliKelurahan: string;
  isCompleted: boolean;
  incidentYmd: string | null;
  isIncidentDateMissing: boolean;
  completionYmd: string | null;
  baseDeadlineYmd: string | null;
  effectiveDeadlineYmd: string | null;
  remainingDays: number | null; // 0 = hari terakhir koreksi, < 0 = lewat batas
  isExpired: boolean; // true jika sudah lewat batas 23.59 WIB (termasuk jika sudah di-override Admin)
  isLockedForUser: boolean; // true jika sudah selesai, ada tanggal kejadian, dan lewat effectiveDeadline
  isUnlockedByAdmin: boolean;
  unlockInfo: UnlockMetadata | null;
  lastCorrection: LastCorrectionMetadata | null;
  canEdit: boolean;
  blockReason: "none" | "wrong_domicile" | "expired";
  requiresCorrectionConfirm: boolean;
  progressDays: number; // 0..14 (hitung murni Tanggal Kejadian + 14 hari)
  statusBadgeText: string;
  statusBadgeType: "none" | "missing_date" | "window_open" | "last_day" | "locked";
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Mengambil tanggal kalender hari ini dalam zona waktu WIB (UTC+7).
 */
export function getTodayWibYmd(now: Date = new Date()): string {
  const wibDate = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = wibDate.getUTCFullYear();
  const m = wibDate.getUTCMonth() + 1;
  const d = wibDate.getUTCDate();
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/**
 * Format timestamp saat ini ke teks Indonesia zona waktu WIB, contoh: "20 Des 2026, 14.30 WIB".
 */
export function formatWibDateTime(now: Date = new Date()): string {
  const wibDate = new Date(now.getTime() + WIB_OFFSET_MS);
  const d = wibDate.getUTCDate();
  const m = SHORT_INDO_MONTHS[wibDate.getUTCMonth()];
  const y = wibDate.getUTCFullYear();
  const hh = pad2(wibDate.getUTCHours());
  const mm = pad2(wibDate.getUTCMinutes());
  return `${d} ${m} ${y}, ${hh}.${mm} WIB`;
}

/**
 * Parse string tanggal mentah (YYYY-MM-DD, DD/MM/YYYY, "1 Des 2026", GViz Date(...), ISO)
 * ke format kanonik YYYY-MM-DD tanpa mengembalikan tanggal hari ini jika kosong/invalid.
 */
export function parseRawDateToYmd(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const str = raw.trim();
  if (!str || str === "-" || str.toLowerCase() === "null" || str.toLowerCase() === "undefined") {
    return null;
  }

  // 1. YYYY-MM-DD (atau dengan jam/ISO)
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[\sT])/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // 2. DD-MM-YYYY atau DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:$|[\sT])/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // 3. Teks bulan Indonesia/Inggris: "1 Desember 2026", "15 Des 2026"
  const textMatch = str.match(/(\d{1,2})\s+([a-zA-Z]+)\.?\s+(\d{4})/);
  if (textMatch) {
    const d = Number(textMatch[1]);
    const m = INDO_MONTH_MAP[textMatch[2].toLowerCase()];
    const y = Number(textMatch[3]);
    if (m && isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // 4. Format GViz Date(yyyy, mZeroBased, d)
  const gvizMatch = str.match(/Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})/i);
  if (gvizMatch) {
    const y = Number(gvizMatch[1]);
    const m = Number(gvizMatch[2]) + 1;
    const d = Number(gvizMatch[3]);
    if (isValidCalendarDate(y, m, d)) return `${y}-${pad2(m)}-${pad2(d)}`;
  }

  // 5. Fallback Date.parse untuk ISO timezone lengkap
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const wibDate = new Date(parsed.getTime() + WIB_OFFSET_MS);
    return `${wibDate.getUTCFullYear()}-${pad2(wibDate.getUTCMonth() + 1)}-${pad2(wibDate.getUTCDate())}`;
  }

  return null;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Tambah/kurang hari pada tanggal kalender YYYY-MM-DD menggunakan UTC murni (bebas efek timezone).
 */
export function addDaysToYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + days * MS_PER_DAY);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/**
 * Selisih hari kalender integer (toYmd - fromYmd).
 */
export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [y1, m1, d1] = fromYmd.split("-").map(Number);
  const [y2, m2, d2] = toYmd.split("-").map(Number);
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((ms2 - ms1) / MS_PER_DAY);
}

/**
 * Timestamp akhir hari pada pukul 23:59:59.999 WIB (UTC+7).
 */
export function getEndOfDayWibMs(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 23, 59, 59, 999) - WIB_OFFSET_MS;
}

/**
 * Format YYYY-MM-DD menjadi "1 Des 2026".
 */
export function formatShortIndoDate(ymd?: string | null): string {
  if (!ymd) return "-";
  const parts = ymd.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return ymd;
  const [y, m, d] = parts;
  if (m < 1 || m > 12) return ymd;
  return `${d} ${SHORT_INDO_MONTHS[m - 1]} ${y}`;
}

/**
 * Mengambil Tanggal Kejadian secara ketat (tanpa fallback ke tglMulaiObservasi atau hari ini).
 */
export function getPatientIncidentDateYmd(patient?: PatientMonitoringItem | null): string | null {
  if (!patient) return null;
  const candidates = [
    patient.tanggalKejadian,
    patient.waktuKejadian,
    patient.fullData?.tanggalKejadian,
    patient.fullData?.waktuKejadian
  ];
  for (const c of candidates) {
    const ymd = parseRawDateToYmd(c);
    if (ymd) return ymd;
  }
  return null;
}

/**
 * Mengecek apakah user adalah Admin atau Koordinator (akses semua domisili & bebas batas koreksi).
 */
export function isAdminOrKoordinator(user?: UserAccessProfile | null): boolean {
  if (!user) return false;
  const u = (user.username || "").toLowerCase().trim();
  return u === "admin" || Boolean(user.isKoordinator) || user.kelurahan === "Semua";
}

// ==========================================
// METADATA DI KOLOM 'Catatan Perkembangan Harian' (TANPA KOLOM SPREADSHEET BARU)
// ==========================================

const UNLOCK_TAG_REGEX = /\[BUKA_KUNCI\|([^\]]+)\]/gi;
const CORRECTION_TAG_REGEX = /\[KOREKSI_TERAKHIR\|([^\]]+)\]/gi;

function parsePipeFields(inner: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of inner.split("|")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx > 0) {
      const k = part.slice(0, eqIdx).trim();
      const v = part.slice(eqIdx + 1).trim();
      result[k] = v;
    }
  }
  return result;
}

const sanitizeTagValue = (val: string) =>
  (val || "-").replace(/[|\[\]\r\n]/g, " ").trim() || "-";

/**
 * Membaca informasi buka kunci Admin & koreksi terakhir dari kolom Catatan Perkembangan Harian.
 */
export function extractCorrectionMetadata(rawCatatan?: string | null): CorrectionMetadata {
  if (!rawCatatan || typeof rawCatatan !== "string") {
    return { unlock: null, lastCorrection: null };
  }

  let unlock: UnlockMetadata | null = null;
  let lastCorrection: LastCorrectionMetadata | null = null;

  const unlockMatches = [...rawCatatan.matchAll(new RegExp(UNLOCK_TAG_REGEX.source, "gi"))];
  for (const m of unlockMatches) {
    const fields = parsePipeFields(m[1]);
    const untilYmd = parseRawDateToYmd(fields.until);
    if (untilYmd) {
      if (!unlock || untilYmd >= unlock.untilYmd) {
        unlock = {
          untilYmd,
          by: fields.by || "Admin",
          at: fields.at || "-"
        };
      }
    }
  }

  const corrMatches = [...rawCatatan.matchAll(new RegExp(CORRECTION_TAG_REGEX.source, "gi"))];
  if (corrMatches.length > 0) {
    const last = corrMatches[corrMatches.length - 1];
    const fields = parsePipeFields(last[1]);
    if (fields.by) {
      lastCorrection = {
        by: fields.by,
        role: fields.role || "Petugas",
        at: fields.at || "-"
      };
    }
  }

  return { unlock, lastCorrection };
}

/**
 * Menghapus baris metadata internal agar tidak ikut tampil sebagai catatan harian pasien.
 */
export function stripCorrectionMetadataTags(rawCatatan?: string | null): string {
  if (!rawCatatan || typeof rawCatatan !== "string") return "";
  return rawCatatan
    .replace(new RegExp(UNLOCK_TAG_REGEX.source, "gi"), "")
    .replace(new RegExp(CORRECTION_TAG_REGEX.source, "gi"), "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Menyimpan/memperbarui tag metadata [BUKA_KUNCI|...] dan [KOREKSI_TERAKHIR|...]
 * di dalam kolom 'Catatan Perkembangan Harian' yang sudah ada di Spreadsheet.
 */
export function applyCorrectionMetadata(
  rawCatatan: string | undefined | null,
  updates: {
    unlock?: UnlockMetadata | null;
    lastCorrection?: LastCorrectionMetadata | null;
  }
): string {
  const existingMeta = extractCorrectionMetadata(rawCatatan);
  const cleanBody = stripCorrectionMetadataTags(rawCatatan);

  const nextUnlock = updates.unlock !== undefined ? updates.unlock : existingMeta.unlock;
  const nextCorr = updates.lastCorrection !== undefined ? updates.lastCorrection : existingMeta.lastCorrection;

  const lines: string[] = [];
  if (cleanBody && cleanBody !== "-") {
    lines.push(cleanBody);
  }
  if (nextUnlock && nextUnlock.untilYmd) {
    lines.push(
      `[BUKA_KUNCI|until=${nextUnlock.untilYmd}|by=${sanitizeTagValue(nextUnlock.by)}|at=${sanitizeTagValue(nextUnlock.at)}]`
    );
  }
  if (nextCorr && nextCorr.by) {
    lines.push(
      `[KOREKSI_TERAKHIR|by=${sanitizeTagValue(nextCorr.by)}|role=${sanitizeTagValue(nextCorr.role)}|at=${sanitizeTagValue(nextCorr.at)}]`
    );
  }

  return lines.length > 0 ? lines.join("\n\n") : "-";
}

/**
 * Helper menghitung role singkat untuk pencatatan riwayat koreksi.
 */
export function getUserRoleLabel(user?: UserAccessProfile | null): string {
  if (!user) return "Petugas";
  if (isAdminOrKoordinator(user)) return "Admin/Koordinator";
  if (user.kelurahan && user.kelurahan !== "Semua") {
    return `PJ Kel. ${user.kelurahan}`;
  }
  return user.role || "Petugas";
}

/**
 * Evaluasi terpusat: rumus tanggal observasi (Tanggal Kejadian + 14 hari),
 * masa koreksi 7 hari (+21 hari pukul 23.59 WIB), hak edit domisili, dan buka kunci Admin.
 */
export function evaluatePatientCorrectionAccess(
  patient: PatientMonitoringItem | null | undefined,
  user: UserAccessProfile | null | undefined,
  now: Date = new Date()
): CorrectionAccessResult {
  const isAdmin = isAdminOrKoordinator(user);
  const domisiliKelurahan = (
    patient?.kelurahanDomisili ||
    patient?.kelurahan ||
    patient?.fullData?.kelurahanDomisili ||
    ""
  ).trim();
  const userKel = (user?.kelurahan || "").trim().toLowerCase();
  const isSameDomisili =
    isAdmin ||
    (Boolean(userKel) && domisiliKelurahan.toLowerCase() === userKel);

  const isCompleted = patient?.statusPemantauan === STATUS_SELESAI_OBSERVASI;
  const incidentYmd = getPatientIncidentDateYmd(patient);
  const isIncidentDateMissing = !incidentYmd;
  const todayYmd = getTodayWibYmd(now);

  const completionYmd = incidentYmd ? addDaysToYmd(incidentYmd, OBSERVATION_DAYS) : null;
  const baseDeadlineYmd = incidentYmd
    ? addDaysToYmd(incidentYmd, OBSERVATION_DAYS + CORRECTION_WINDOW_DAYS)
    : null;

  const rawCatatan =
    patient?.catatanPerkembanganHarian ||
    patient?.fullData?.catatanPerkembanganHarian ||
    "";
  const { unlock: unlockInfo, lastCorrection } = extractCorrectionMetadata(rawCatatan);

  // Masa buka kunci Admin memperpanjang batas jika lebih akhir dari batas dasar (atau saat tanggal dasar kosong)
  const isUnlockedByAdmin = Boolean(
    unlockInfo?.untilYmd &&
      (!baseDeadlineYmd || unlockInfo.untilYmd > baseDeadlineYmd)
  );
  const effectiveDeadlineYmd = isUnlockedByAdmin
    ? unlockInfo!.untilYmd
    : baseDeadlineYmd;

  const remainingDays = effectiveDeadlineYmd
    ? diffDaysYmd(todayYmd, effectiveDeadlineYmd)
    : null;

  const isExpired = Boolean(
    isCompleted &&
      !isIncidentDateMissing &&
      effectiveDeadlineYmd &&
      now.getTime() > getEndOfDayWibMs(effectiveDeadlineYmd)
  );

  const isLockedForUser = isExpired;

  // Hitung progress Observasi Hari ke-X / 14 dari Tanggal Kejadian
  let progressDays = 0;
  if (isCompleted) {
    progressDays = OBSERVATION_DAYS;
  } else if (incidentYmd) {
    const elapsed = diffDaysYmd(incidentYmd, todayYmd);
    progressDays = Math.min(OBSERVATION_DAYS, Math.max(0, elapsed));
  }

  let canEdit = true;
  let blockReason: "none" | "wrong_domicile" | "expired" = "none";

  if (!isAdmin) {
    if (!isSameDomisili) {
      canEdit = false;
      blockReason = "wrong_domicile";
    } else if (isLockedForUser) {
      canEdit = false;
      blockReason = "expired";
    }
  }

  const requiresCorrectionConfirm = Boolean(isCompleted && canEdit);

  let statusBadgeText = "";
  let statusBadgeType: CorrectionAccessResult["statusBadgeType"] = "none";

  if (isIncidentDateMissing) {
    statusBadgeText = "Tanggal kejadian belum diisi";
    statusBadgeType = "missing_date";
  } else if (isCompleted && incidentYmd && completionYmd && effectiveDeadlineYmd) {
    if (isExpired) {
      statusBadgeText = `Terkunci • Masa koreksi berakhir ${formatShortIndoDate(effectiveDeadlineYmd)}`;
      statusBadgeType = "locked";
    } else if (remainingDays === 0) {
      statusBadgeText = `Kejadian ${formatShortIndoDate(incidentYmd)} • Selesai ${formatShortIndoDate(completionYmd)} • Koreksi s.d. ${formatShortIndoDate(effectiveDeadlineYmd)} • Hari terakhir koreksi`;
      statusBadgeType = "last_day";
    } else {
      statusBadgeText = `Kejadian ${formatShortIndoDate(incidentYmd)} • Selesai ${formatShortIndoDate(completionYmd)} • Koreksi s.d. ${formatShortIndoDate(effectiveDeadlineYmd)} • sisa ${remainingDays} hari`;
      statusBadgeType = "window_open";
    }
  }

  return {
    isAdmin,
    isSameDomisili,
    domisiliKelurahan,
    isCompleted,
    incidentYmd,
    isIncidentDateMissing,
    completionYmd,
    baseDeadlineYmd,
    effectiveDeadlineYmd,
    remainingDays,
    isExpired,
    isLockedForUser,
    isUnlockedByAdmin,
    unlockInfo,
    lastCorrection,
    canEdit,
    blockReason,
    requiresCorrectionConfirm,
    progressDays,
    statusBadgeText,
    statusBadgeType
  };
}

/**
 * Bangun tautan WhatsApp Admin berisi data pasien & nama user yang meminta buka kunci.
 */
export function buildUnlockRequestWhatsAppUrl(
  patient: PatientMonitoringItem,
  user: UserAccessProfile,
  incidentYmd?: string | null
): string {
  const domisili = patient.kelurahanDomisili || patient.kelurahan || "-";
  const tglKejadianLabel = incidentYmd ? formatShortIndoDate(incidentYmd) : "Belum diisi";
  const namaPasien = patient.namaKorban && patient.namaKorban.trim() ? patient.namaKorban.trim() : "-";
  const message =
    `Halo Admin PE GHPR Puskesmas Sananwetan, saya ${user.nama} (${getUserRoleLabel(user)}) memohon pembukaan kunci masa koreksi 7 hari untuk data pasien berikut:\n` +
    `- Nama Pasien: ${namaPasien}\n` +
    `- Kode Pasien: ${patient.id_kasus}\n` +
    `- Kelurahan Domisili: ${domisili}\n` +
    `- Tanggal Kejadian: ${tglKejadianLabel}\n` +
    `Terima kasih.`;
  return `https://wa.me/${ADMIN_WA}?text=${encodeURIComponent(message)}`;
}
