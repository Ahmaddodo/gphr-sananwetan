import {
  PatientMonitoringItem,
  UserAccessProfile,
  KelurahanWilayah,
  MonitoringDailyLog,
  VarDoseItem,
  FormGHPRData,
  SubmissionPayload,
  StatusPemantauanPasien,
  StatusHewanObservasi
} from "../types";
import { hashPassword, verifyPassword } from "./cryptoAuth";
import {
  deleteCaseFromLocalHistory,
  deleteRecordFromAppsScript,
  sendToAppsScript,
  DEFAULT_WEB_APP_URL,
  DEFAULT_SPREADSHEET_ID,
  getLocalSubmissionHistory,
  fetchOfficerAccountsFromAppsScript,
  pushOfficerAccountsToAppsScript,
  pushAllPatientsToAppsScript,
  fetchDirectGoogleSheetRows,
  getSavedSheetConfig
} from "./googleSheets";
import { getOfflineQueue, addToOfflineQueue, isAppOnline } from "./offlineSyncService";
import { getWebAppUrl } from "./config";
import {
  addDaysToYmd,
  applyCorrectionMetadata,
  CorrectionAccessResult,
  diffDaysYmd,
  evaluatePatientCorrectionAccess,
  extractCorrectionMetadata,
  getPatientIncidentDateYmd,
  getTodayWibYmd,
  OBSERVATION_DAYS,
  parseRawDateToYmd,
  STATUS_SELESAI_OBSERVASI,
  stripCorrectionMetadataTags
} from "./correctionWindow";
import { checkPatientNotificationBadge } from "./notificationService";

export const STORAGE_KEY_PATIENTS = "ghpr_patient_monitoring_data_v2";
export const STORAGE_KEY_ACTIVE_USER = "ghpr_active_user_access_profile_v2";
export const STORAGE_KEY_DISMISSED_PATIENTS = "ghpr_dismissed_cases_v2";

export function getDismissedPatientIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DISMISSED_PATIENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((s) => String(s).trim()).filter(Boolean);
      }
    }
  } catch (e) {}
  return [];
}

export function addDismissedPatientId(id_kasus: string): void {
  try {
    const cleanId = (id_kasus || "").trim();
    if (!cleanId) return;
    const list = getDismissedPatientIds();
    if (!list.some((id) => id.toLowerCase() === cleanId.toLowerCase())) {
      list.push(cleanId);
      localStorage.setItem(STORAGE_KEY_DISMISSED_PATIENTS, JSON.stringify(list));
    }
  } catch (e) {}
}

export function restoreDismissedPatientId(id_kasus: string): void {
  try {
    const cleanId = (id_kasus || "").trim().toLowerCase();
    const list = getDismissedPatientIds();
    const filtered = list.filter((id) => id.toLowerCase() !== cleanId);
    localStorage.setItem(STORAGE_KEY_DISMISSED_PATIENTS, JSON.stringify(filtered));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ghpr_patient_data_updated", { detail: { restoredId: cleanId } }));
    }
  } catch (e) {}
}

/**
 * Mengonversi berbagai variasi format tanggal (DD/MM/YYYY, ISO, Date(Y,M,D), dsb.)
 * ke format YYYY-MM-DD yang aman dan valid tanpa melempar 'Invalid time value'
 */
/**
 * Mengekstrak bagian tanggal (YYYY-MM-DD) dan jam (HH:mm) secara terpisah dari string tanggal/waktu.
 */
export function splitDateAndTime(inputVal: any): { date: string; time: string } {
  if (!inputVal) return { date: "", time: "" };
  const str = String(inputVal).trim();
  if (!str || str === "-") return { date: "", time: "" };

  // Cek GViz Date(yyyy, m, d, H, M, S)
  const gvizTime = str.match(/Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+))?/i);
  if (gvizTime) {
    const pad = (n: number) => String(n).padStart(2, "0");
    const y = parseInt(gvizTime[1], 10);
    const m = parseInt(gvizTime[2], 10) + 1;
    const d = parseInt(gvizTime[3], 10);
    const time = gvizTime[4] !== undefined
      ? `${pad(parseInt(gvizTime[4], 10))}:${pad(parseInt(gvizTime[5] || "0", 10))}`
      : "";
    return { date: `${y}-${pad(m)}-${pad(d)}`, time };
  }

  // Ambil jam HH:mm (jika ada)
  let time = "";
  const timeMatch = str.match(/(?:T|\s+)(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?/);
  if (timeMatch) {
    const hh = parseInt(timeMatch[1], 10);
    const mm = parseInt(timeMatch[2], 10);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      time = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
  } else {
    const onlyTime = str.match(/^(\d{1,2})[:.](\d{2})$/);
    if (onlyTime) {
      const hh = parseInt(onlyTime[1], 10);
      const mm = parseInt(onlyTime[2], 10);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        return { date: "", time: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}` };
      }
    }
  }

  const datePart = str.replace(/[T\s]+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?.*$/, "").trim();
  const parsedDate = parseRawDateToYmd(datePart) || "";
  return { date: parsedDate, time };
}

/**
 * Serialisasi daftar log pemantauan harian ke format terstruktur pipe-delimited.
 * Menyimpan terpisah: tanggal, HariKe, Suhu, Kondisi, Luka, Hewan, Tindakan, Catatan, NIP, Kelurahan, Petugas.
 */
export function serializeDailyLogs(logs: MonitoringDailyLog[]): string {
  if (!Array.isArray(logs) || logs.length === 0) return "";
  return logs
    .map((log, idx) => {
      const tglStr = (log.tanggal || "").trim() || "-";
      const hariVal = log.hariKe && Number(log.hariKe) > 0 ? String(log.hariKe) : String(idx + 1);
      const suhuClean = (log.suhuTubuh || "").replace(/°C/gi, "").trim() || "-";
      const kondisiClean = (log.kondisiKorban || log.kondisiUmumKorban || "").trim() || "-";
      const lukaClean = (log.statusLuka || "").trim() || "-";
      const hewanClean = (log.kondisiHewan || "").trim() || "-";
      const tindakanClean = (log.tindakanDilakukan || "").trim() || "-";
      const catatanClean = (log.catatanKhusus || "").trim() || "-";
      const nipClean = (log.petugasNIP || "").trim() || "-";
      const kelClean = (log.kelurahan || "").trim() || "-";
      const petClean = (log.petugasNama || "").trim() || "-";
      return `[${tglStr}] HariKe: ${hariVal} | Suhu: ${suhuClean} | Kondisi: ${kondisiClean} | Luka: ${lukaClean} | Hewan: ${hewanClean} | Tindakan: ${tindakanClean} | Catatan: ${catatanClean} | NIP: ${nipClean} | Kelurahan: ${kelClean} | Petugas: ${petClean}`;
    })
    .join("\n\n");
}

/**
 * Serialisasi satu dosis VAR ke teks yang menyimpan Status, Tanggal, Lokasi, dan Keterangan.
 * Contoh: "Sudah Diberikan (2026-12-28) - Puskesmas Sananwetan | Ket: Sesuai jadwal"
 */
export function serializeVarDose(dose?: VarDoseItem | null): string {
  if (!dose) return "";
  const status = String(dose.status || "").trim();
  const tanggal = String(dose.tanggal || "").trim();
  const lokasi = String(dose.lokasiPemberian || "").trim();
  const keterangan = String(dose.keterangan || "").trim();
  if (!status && !tanggal && !lokasi && !keterangan) return "";
  let out = status || "";
  if (tanggal) out += `${out ? " " : ""}(${tanggal})`;
  if (lokasi) out += `${out ? " - " : "- "}${lokasi}`;
  if (keterangan) out += `${out ? " | Ket: " : "Ket: "}${keterangan}`;
  return out.trim();
}

export function normalizeDateToIso(inputDate: any, fallbackDaysOffset = 0, keepTime = false): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const timeSuffix = keepTime ? (() => {
    const t = splitDateAndTime(inputDate).time;
    return t ? ` ${t}` : "";
  })() : "";

  if (!inputDate) {
    const target = new Date(now.getTime() + fallbackDaysOffset * 86400000);
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
  }

  const str = String(inputDate).trim();
  if (!str || str === "-") {
    const target = new Date(now.getTime() + fallbackDaysOffset * 86400000);
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
  }

  // 1. Cek jika format serial number spreadsheet (misal 45500 - 47000)
  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const num = parseFloat(str);
    if (num > 30000 && num < 60000) {
      const epoch = new Date(1899, 11, 30).getTime();
      const ms = epoch + num * 86400000;
      const dateObj = new Date(ms);
      if (!isNaN(dateObj.getTime())) {
        const target = new Date(dateObj.getTime() + fallbackDaysOffset * 86400000);
        const fracTime = keepTime && num % 1 > 0
          ? ` ${pad(target.getHours())}:${pad(target.getMinutes())}`
          : "";
        return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}${fracTime}`;
      }
    }
  }

  // 2. Cek jika format YYYY-MM-DD
  const ymdMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    const m = parseInt(ymdMatch[2], 10);
    const d = parseInt(ymdMatch[3], 10);
    const dateObj = new Date(y, m - 1, d);
    if (!isNaN(dateObj.getTime())) {
      const target = new Date(dateObj.getTime() + fallbackDaysOffset * 86400000);
      return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}${timeSuffix}`;
    }
  }

  // 3. Cek jika format Indonesia DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    let y = parseInt(dmyMatch[3], 10);
    if (y < 100) y += 2000;
    const dateObj = new Date(y, m - 1, d);
    if (!isNaN(dateObj.getTime())) {
      const target = new Date(dateObj.getTime() + fallbackDaysOffset * 86400000);
      return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}${timeSuffix}`;
    }
  }

  // 4. Cek jika teks memuat nama bulan bahasa Indonesia
  const idMonths: Record<string, number> = {
    jan: 1, januari: 1, january: 1,
    feb: 2, februari: 2, february: 2,
    mar: 3, maret: 3, march: 3,
    apr: 4, april: 4,
    mei: 5, may: 5,
    jun: 6, juni: 6, june: 6,
    jul: 7, juli: 7, july: 7,
    agu: 8, ags: 8, agustus: 8, august: 8,
    sep: 9, september: 9,
    okt: 10, oktober: 10, october: 10,
    nov: 11, november: 11,
    des: 12, desember: 12, december: 12
  };

  const idTextMatch = str.match(/(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/);
  if (idTextMatch) {
    const d = parseInt(idTextMatch[1], 10);
    const mName = idTextMatch[2].toLowerCase();
    const y = parseInt(idTextMatch[3], 10);
    const m = idMonths[mName];
    if (m) {
      const dateObj = new Date(y, m - 1, d);
      if (!isNaN(dateObj.getTime())) {
        const target = new Date(dateObj.getTime() + fallbackDaysOffset * 86400000);
        return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}${timeSuffix}`;
      }
    }
  }

  // 5. Cek jika format GViz Date(yyyy, m, d[, H, M])
  const gvizMatch = str.match(/Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+))?/i);
  if (gvizMatch) {
    const y = parseInt(gvizMatch[1], 10);
    const m = parseInt(gvizMatch[2], 10);
    const d = parseInt(gvizMatch[3], 10);
    const dateObj = new Date(y, m, d);
    if (!isNaN(dateObj.getTime())) {
      const target = new Date(dateObj.getTime() + fallbackDaysOffset * 86400000);
      const gvTime = keepTime && gvizMatch[4] !== undefined
        ? ` ${pad(parseInt(gvizMatch[4], 10))}:${pad(parseInt(gvizMatch[5] || "0", 10))}`
        : "";
      return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}${gvTime}`;
    }
  }

  // 6. Fallback standar JS Date parse
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const target = new Date(parsed.getTime() + fallbackDaysOffset * 86400000);
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}${timeSuffix}`;
  }

  const target = new Date(now.getTime() + fallbackDaysOffset * 86400000);
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
}

/**
 * Menghitung hari observasi hewan (0-14 hari) secara konsisten dengan rumus
 * Tanggal Kejadian + 14 hari (zona waktu WIB).
 * - Jika status sudah "Selesai Observasi (14 Hari)", selalu 14.
 * - Jika Tanggal Kejadian kosong, mengembalikan 0 (tidak mengarang tanggal).
 */
export function calculateObservationDay(patient?: PatientMonitoringItem | null): number {
  if (!patient) return 0;

  if (patient.statusPemantauan === STATUS_SELESAI_OBSERVASI) {
    return OBSERVATION_DAYS;
  }

  const incidentYmd = getPatientIncidentDateYmd(patient);
  if (!incidentYmd) {
    return 0;
  }

  const todayYmd = getTodayWibYmd();
  const elapsedDays = diffDaysYmd(incidentYmd, todayYmd);
  return Math.min(OBSERVATION_DAYS, Math.max(0, elapsedDays));
}

/**
 * Membersihkan dan mendeduplikasi riwayat catatan kronologis agar tidak muncul ganda / berlipat ganda
 * Menjamin 1 entri per hari observasi / per tanggal kalender
 */
export function deduplicateAndSortLogs(logs: MonitoringDailyLog[]): MonitoringDailyLog[] {
  if (!Array.isArray(logs) || logs.length === 0) return [];

  // Peta deduplikasi cerdas berdasarkan key: tanggal observasi dan hariKe
  // Pasien rabies memiliki paling banyak 1 catatan pemantauan per hari observasi
  const mapByDay = new Map<string, MonitoringDailyLog>();
  const orderKeys: string[] = [];

  for (let i = 0; i < logs.length; i++) {
    const log = logs[i];
    if (!log) continue;

    // Abaikan log default palsu jika ada log riil lain
    if (log.id && log.id.startsWith("log-default") && logs.length > 1) {
      continue;
    }

    const cleanDate = (log.tanggal || "").trim();
    const cleanHari = Number(log.hariKe) || 0;

    // Tentukan primary key:
    // 1. Jika ada tanggal ISO valid (YYYY-MM-DD): jadikan kunci date-YYYY-MM-DD
    // 2. Jika ada hariKe: jadikan kunci hari-X
    // 3. Fallback: id atau index
    let primaryKey = "";
    if (cleanDate && /^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      primaryKey = `date-${cleanDate}`;
    } else if (cleanHari > 0) {
      primaryKey = `hari-${cleanHari}`;
    } else if (log.id) {
      primaryKey = `id-${log.id}`;
    } else {
      primaryKey = `idx-${i}`;
    }

    // Periksa apakah sudah ada entri dengan tanggal yang sama ATAU hariKe yang sama
    let matchedKey: string | null = null;
    if (mapByDay.has(primaryKey)) {
      matchedKey = primaryKey;
    } else if (cleanHari > 0 && mapByDay.has(`hari-${cleanHari}`)) {
      matchedKey = `hari-${cleanHari}`;
    } else if (cleanDate && /^\d{4}-\d{2}-\d{2}$/.test(cleanDate) && mapByDay.has(`date-${cleanDate}`)) {
      matchedKey = `date-${cleanDate}`;
    }

    // Format suhu tubuh bersih tanpa dobel °C (biarkan kosong jika memang kosong)
    let cleanSuhu = (log.suhuTubuh || "").trim();
    if (cleanSuhu && cleanSuhu !== "-") {
      const numPart = cleanSuhu.replace(/°C/gi, "").trim();
      cleanSuhu = numPart ? `${numPart} °C` : "";
    } else {
      cleanSuhu = "";
    }

    if (!matchedKey) {
      const assignedKey = primaryKey;
      mapByDay.set(assignedKey, {
        ...log,
        suhuTubuh: cleanSuhu,
        id: log.id || `log-${cleanDate || "tgl"}-${cleanHari || i + 1}`
      });
      orderKeys.push(assignedKey);
    } else {
      // DITEMUKAN DUPLIKASI HARI / TANGGAL: Lakukan merge cerdas, simpan data paling lengkap/terbaru
      const prev = mapByDay.get(matchedKey)!;
      const merged: MonitoringDailyLog = {
        ...prev,
        tanggal: (cleanDate && cleanDate !== "-") ? cleanDate : prev.tanggal,
        hariKe: cleanHari > 0 ? cleanHari : prev.hariKe,
        petugasNama: (log.petugasNama && log.petugasNama !== "-" && log.petugasNama !== "Petugas Puskesmas")
          ? log.petugasNama
          : prev.petugasNama,
        petugasNIP: (log.petugasNIP && log.petugasNIP !== "-") ? log.petugasNIP : prev.petugasNIP,
        kelurahan: (log.kelurahan && log.kelurahan !== "-") ? log.kelurahan : prev.kelurahan,
        kondisiKorban: (log.kondisiKorban && log.kondisiKorban !== "-" && log.kondisiKorban !== "Kondisi umum baik, tidak demam.")
          ? log.kondisiKorban
          : prev.kondisiKorban,
        statusLuka: (log.statusLuka && log.statusLuka !== "-" && log.statusLuka !== "Luka bersih dan mulai mengering.")
          ? log.statusLuka
          : prev.statusLuka,
        kondisiHewan: (log.kondisiHewan && log.kondisiHewan !== "-" && log.kondisiHewan !== "Sehat & aktif (dikandangkan/diikat)")
          ? log.kondisiHewan
          : prev.kondisiHewan,
        suhuTubuh: cleanSuhu !== "36.5 °C" ? cleanSuhu : prev.suhuTubuh,
        tindakanDilakukan: (log.tindakanDilakukan && log.tindakanDilakukan !== "-" && log.tindakanDilakukan !== "Pemantauan berkala & edukasi perawatan luka.")
          ? log.tindakanDilakukan
          : prev.tindakanDilakukan,
        catatanKhusus: (log.catatanKhusus && log.catatanKhusus !== "-")
          ? log.catatanKhusus
          : (prev.catatanKhusus && prev.catatanKhusus !== "-" ? prev.catatanKhusus : ""),
        id: prev.id || log.id || `log-${cleanDate || "tgl"}-${cleanHari || i + 1}`
      };
      mapByDay.set(matchedKey, merged);
    }
  }

  const result = Array.from(mapByDay.values());

  // Urutkan kronologis berdasarkan tanggal lalu hariKe
  return result.sort((a, b) => {
    if (a.tanggal && b.tanggal && a.tanggal !== b.tanggal) {
      return a.tanggal.localeCompare(b.tanggal);
    }
    return (Number(a.hariKe) || 0) - (Number(b.hariKe) || 0);
  });
}

/**
 * Mengurai string catatan gabungan dari Google Spreadsheet kolom 'Catatan Perkembangan Harian'
 */
export function parseCatatanHarianString(
  rawText: string,
  defaultKejadian: string,
  defaultPetugas: string,
  defaultKel: string,
  defaultNip: string = "-"
): MonitoringDailyLog[] {
  if (!rawText || typeof rawText !== "string") return [];
  const cleanRaw = stripCorrectionMetadataTags(rawText);
  if (cleanRaw === "" || cleanRaw === "-" || cleanRaw === "null" || cleanRaw === "undefined") return [];

  // Helper normalisasi tanggal Indonesia (DD-MM-YYYY atau DD/MM/YYYY atau YYYY-MM-DD) ke YYYY-MM-DD
  const parseToIsoDate = (dStr: string): string => {
    if (!dStr) return "";
    const clean = dStr.trim();
    // YYYY-MM-DD
    const isoM = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (isoM) {
      return `${isoM[1]}-${isoM[2].padStart(2, "0")}-${isoM[3].padStart(2, "0")}`;
    }
    // DD-MM-YYYY or DD/MM/YYYY
    const ddmmyyyyM = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (ddmmyyyyM) {
      return `${ddmmyyyyM[3]}-${ddmmyyyyM[2].padStart(2, "0")}-${ddmmyyyyM[1].padStart(2, "0")}`;
    }
    try {
      const dt = new Date(clean);
      if (!isNaN(dt.getTime())) {
        return dt.toISOString().slice(0, 10);
      }
    } catch (e) {}
    return "";
  };

  // Pisahkan entri-entri catatan:
  // 1. Double newline (\n\n)
  // 2. Baris baru yang mendahului header [YYYY-MM-DD], [Hari ke-X], (YYYY-MM-DD), dsb.
  const chunks = cleanRaw
    .split(/(?:\r?\n\s*\r?\n|\r?\n(?=\s*(?:\[\s*(?:\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|Hari\s*ke-?\s*\d+)[^\]]*\]|\(\s*(?:\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|Hari\s*ke-?\s*\d+)[^)]*\)|Hari\s*(?:ke-?|\:)\s*\d+|\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b|\b\d+[\.\)]\s*(?:Hari|Tgl|Tanggal|\[))))/i)
    .map((c) => c.trim())
    .filter(Boolean);

  // Jika setelah split terdapat chunk yang mengandung multiple line dengan "Kondisi:" atau "Suhu:", split lebih lanjut
  const finalChunks: string[] = [];
  for (const ch of chunks) {
    if (ch.includes("\n") && (ch.match(/Kondisi:/gi) || []).length > 1) {
      const lines = ch.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      finalChunks.push(...lines);
    } else {
      finalChunks.push(ch);
    }
  }

  const parsedLogs: MonitoringDailyLog[] = [];

  for (let i = 0; i < finalChunks.length; i++) {
    const chunk = finalChunks[i];
    if (!chunk || chunk === "-") continue;

    let tanggal = "";
    let hariKe = 0;
    let petugasNama = defaultPetugas;
    let petugasNIP = defaultNip === "-" ? "" : defaultNip;
    let kelurahanLog = defaultKel;
    let suhuTubuh = "";
    let kondisiKorban = "";
    let statusLuka = "";
    let kondisiHewan = "";
    let tindakanDilakukan = "";
    let catatanKhusus = "";

    // 1. Tanggal: cari [YYYY-MM-DD] atau [DD/MM/YYYY] atau bentuk tanggal dalam chunk
    const dateBrackMatch = chunk.match(/\[\s*(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})\s*\]/) || chunk.match(/\(\s*(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})\s*\)/);
    if (dateBrackMatch) {
      const parsedD = parseToIsoDate(dateBrackMatch[1]);
      if (parsedD) tanggal = parsedD;
    }
    if (!tanggal) {
      const rawDateMatch = chunk.match(/\b(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})\b/) || chunk.match(/\b(\d{1,2}[-/.]\d{1,2}[-/.]\d{4})\b/);
      if (rawDateMatch) {
        const parsedD = parseToIsoDate(rawDateMatch[1]);
        if (parsedD) tanggal = parsedD;
      }
    }
    if (!tanggal) {
      tanggal = defaultKejadian || new Date().toISOString().slice(0, 10);
    }

    // DETEKSI FORMAT BARU PIPE-DELIMITED:
    // [YYYY-MM-DD] HariKe: 3 | Suhu: 36.5 | Kondisi: Sehat | Luka: Mengering | Hewan: ... | Tindakan: ... | Catatan: ... | NIP: ... | Kelurahan: ... | Petugas: ...
    const isPipeFormat = chunk.includes("|") && /(HariKe|Luka|NIP|Kelurahan)\s*:/i.test(chunk);
    if (isPipeFormat) {
      const bodyWithoutDate = chunk.replace(/^\[\s*[^\]]+\s*\]\s*/, "").trim();
      const segments = bodyWithoutDate.split(/\s*\|\s*/);
      for (const seg of segments) {
        const sepIdx = seg.indexOf(":");
        if (sepIdx === -1) continue;
        const k = seg.slice(0, sepIdx).trim().toLowerCase();
        const vRaw = seg.slice(sepIdx + 1).trim();
        const v = vRaw === "-" ? "" : vRaw;
        if (k === "harike" || k === "hari ke" || k === "hari") {
          const parsedH = parseInt(v, 10);
          if (!isNaN(parsedH) && parsedH > 0) hariKe = parsedH;
        } else if (k === "suhu") {
          const numS = v.replace(/°C/gi, "").trim();
          suhuTubuh = numS ? `${numS} °C` : "";
        } else if (k === "kondisi" || k === "kondisi umum" || k === "kondisi korban") {
          kondisiKorban = v;
        } else if (k === "luka" || k === "status luka") {
          statusLuka = v;
        } else if (k === "hewan" || k === "kondisi hewan") {
          kondisiHewan = v;
        } else if (k === "tindakan") {
          tindakanDilakukan = v;
        } else if (k === "catatan") {
          catatanKhusus = v;
        } else if (k === "nip") {
          petugasNIP = v;
        } else if (k === "kelurahan") {
          if (v) kelurahanLog = v;
        } else if (k === "petugas") {
          if (v) petugasNama = v;
        }
      }
      if (!hariKe || hariKe < 1) {
        hariKe = i + 1;
      }
      parsedLogs.push({
        id: `log-parsed-${tanggal}-${hariKe}-${i}`,
        tanggal,
        hariKe,
        petugasNama,
        petugasNIP,
        kelurahan: kelurahanLog,
        kondisiKorban,
        statusLuka,
        kondisiHewan,
        suhuTubuh,
        tindakanDilakukan,
        catatanKhusus
      });
      continue;
    }

    // FORMAT LAMA (kompatibilitas mundur): koma-separated
    suhuTubuh = "";
    kondisiKorban = "Kondisi umum baik, tidak demam.";
    statusLuka = "Luka bersih dan mulai mengering.";
    kondisiHewan = "Sehat & aktif (dikandangkan/diikat)";
    tindakanDilakukan = "Pemantauan berkala & edukasi perawatan luka.";

    // 2. Hari ke-X: cari Hari ke-X atau Hari X atau H-X atau H+X
    const hariMatch = chunk.match(/Hari\s*ke-?\s*(\d+)/i) || chunk.match(/Hari\s*:?\s*(\d+)/i) || chunk.match(/H[-+]\s*(\d+)/i);
    if (hariMatch) {
      hariKe = parseInt(hariMatch[1], 10);
    } else if (tanggal && defaultKejadian) {
      try {
        const d1 = new Date(defaultKejadian).getTime();
        const d2 = new Date(tanggal).getTime();
        if (!isNaN(d1) && !isNaN(d2)) {
          const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
          if (diff >= 0) {
            hariKe = diff + 1;
          }
        }
      } catch (e) {}
    }
    if (!hariKe || hariKe < 1) {
      hariKe = i === 0 ? 1 : (i === 1 ? 7 : (i === 2 ? 14 : i + 1));
    }

    // 3. Petugas Nama: cari (Nama Petugas) atau Petugas: Nama
    const petInParen = chunk.match(/\(([^)]+)\)/);
    if (petInParen && petInParen[1].length > 2) {
      const inside = petInParen[1].trim();
      if (!inside.includes("°C") && !inside.toLowerCase().startsWith("hari ke") && !/^\d+$/.test(inside)) {
        petugasNama = inside;
      }
    }
    const petExplicit = chunk.match(/Petugas:?\s*(.*?)(?=,\s*(?:Kondisi|Suhu|Hewan|Tindakan|Catatan):|$)/i);
    if (petExplicit && petExplicit[1].trim() && petExplicit[1].trim() !== "-") {
      petugasNama = petExplicit[1].trim();
    }

    // 4. Suhu Tubuh: Suhu: 36.5 °C
    const suhuMatch = chunk.match(/Suhu:?\s*(.*?)(?=,\s*(?:Hewan|Tindakan|Catatan|Kondisi):|$)/i);
    if (suhuMatch && suhuMatch[1].trim() && suhuMatch[1].trim() !== "-") {
      const sVal = suhuMatch[1].trim().replace(/°C/gi, "").trim();
      suhuTubuh = sVal ? `${sVal} °C` : "";
    }

    // 5. Kondisi Korban & Status Luka: pisahkan jika ada label Luka tersendiri
    const lukaOnlyMatch = chunk.match(/(?:Status Luka|Luka):?\s*(.*?)(?=,\s*(?:Suhu|Hewan|Tindakan|Catatan|Kondisi):|$)/i);
    const kondMatch = chunk.match(/(?:Kondisi(?: Korban & Luka| Korban| Umum)?):?\s*(.*?)(?=,\s*(?:Suhu|Hewan|Tindakan|Catatan|Luka|Status Luka):|$)/i);
    if (kondMatch && kondMatch[1].trim() && kondMatch[1].trim() !== "-") {
      kondisiKorban = kondMatch[1].trim();
    }
    if (lukaOnlyMatch && lukaOnlyMatch[1].trim() && lukaOnlyMatch[1].trim() !== "-") {
      statusLuka = lukaOnlyMatch[1].trim();
    } else if (kondMatch && kondMatch[1].trim() && kondMatch[1].trim() !== "-") {
      statusLuka = kondMatch[1].trim();
    }

    // 6. Kondisi Hewan: Hewan: ... atau Kondisi Hewan: ...
    const hewMatch = chunk.match(/(?:Kondisi Hewan|Hewan(?: HPR)?):?\s*(.*?)(?=,\s*(?:Tindakan|Catatan|Suhu|Kondisi):|$)/i);
    if (hewMatch && hewMatch[1].trim() && hewMatch[1].trim() !== "-") {
      kondisiHewan = hewMatch[1].trim();
    }

    // 7. Tindakan: Tindakan: ... atau Edukasi: ...
    const tindMatch = chunk.match(/(?:Tindakan(?: \/ Edukasi)?|Edukasi):?\s*(.*?)(?=,\s*(?:Catatan|Hewan|Suhu):|$)/i);
    if (tindMatch && tindMatch[1].trim() && tindMatch[1].trim() !== "-") {
      tindakanDilakukan = tindMatch[1].trim();
    }

    // 8. Catatan Khusus: Catatan: ...
    const catMatch = chunk.match(/Catatan(?: Khusus)?:?\s*(.*?)$/i);
    if (catMatch && catMatch[1].trim() && catMatch[1].trim() !== "-") {
      catatanKhusus = catMatch[1].trim();
    } else if (!chunk.includes("Kondisi:") && !chunk.includes("Suhu:") && !chunk.includes("Tindakan:")) {
      catatanKhusus = chunk;
    }

    parsedLogs.push({
      id: `log-parsed-${tanggal}-${hariKe}-${i}`,
      tanggal,
      hariKe,
      petugasNama,
      petugasNIP,
      kelurahan: kelurahanLog,
      kondisiKorban,
      statusLuka,
      kondisiHewan,
      suhuTubuh,
      tindakanDilakukan,
      catatanKhusus: catatanKhusus && catatanKhusus !== "-" ? catatanKhusus : ""
    });
  }

  return deduplicateAndSortLogs(parsedLogs);
}

/**
 * Mengurai dan menyusun riwayat catatan kronologis pemantauan harian dalam format terstruktur
 * Menjadikan data kolom 'Catatan Perkembangan Harian' Google Spreadsheet sebagai acuan utama
 * dan mencegah duplikasi record ketika modal update dibuka.
 */
export function parseChronologicalLogs(patient: PatientMonitoringItem): MonitoringDailyLog[] {
  if (!patient) return [];

  const defaultPetugas = patient.petugasPJ || "Widodo Suprianto A.Md.Kep";
  const defaultKel = patient.kelurahan || "Sananwetan";
  const defaultKejadian = normalizeDateToIso(patient.waktuKejadian || patient.tglMulaiObservasi || new Date().toISOString().slice(0, 10));
  const defaultNip = patient.nipPJ || "197606252009011007";

  const rawSheetCatatan = (patient.catatanPerkembanganHarian || patient.fullData?.catatanPerkembanganHarian || "").trim();
  const hasSheetCatatan = Boolean(rawSheetCatatan && rawSheetCatatan !== "-" && rawSheetCatatan.length > 0);

  // 1. Jika ada Catatan Perkembangan Harian dari Google Spreadsheet (atau tersimpan di pasien):
  // Ini adalah representasi terotorisasi dari kolom Catatan Perkembangan Harian di spreadsheet!
  if (hasSheetCatatan) {
    const fromSheet = parseCatatanHarianString(
      rawSheetCatatan,
      defaultKejadian,
      defaultPetugas,
      defaultKel,
      defaultNip
    );

    // Jika ada riwayatLog lokal, lakukan enrichment tanggal yang sama tanpa menduplikasi
    if (Array.isArray(patient.riwayatLog) && patient.riwayatLog.length > 0) {
      const cleanLocal = patient.riwayatLog.filter((l) => l && !l.id?.startsWith("log-default"));
      return deduplicateAndSortLogs([...fromSheet, ...cleanLocal]);
    }

    return fromSheet;
  }

  // 2. Jika tidak ada catatan dari spreadsheet, gunakan riwayatLog lokal jika ada
  if (Array.isArray(patient.riwayatLog) && patient.riwayatLog.length > 0) {
    const cleanLocal = patient.riwayatLog.filter((l) => l && !l.id?.startsWith("log-default"));
    if (cleanLocal.length > 0) {
      return deduplicateAndSortLogs(cleanLocal);
    }
  }

  // 3. Jika benar-benar belum ada catatan pemantauan harian:
  // KEMBALIKAN ARRAY KOSONG! JANGAN MEMBUAT LOG PALSU HARI KE-1!
  return [];
}

export const KELURAHAN_LIST: KelurahanWilayah[] = [
  "Sananwetan",
  "Gedog",
  "Bendogerit",
  "Karangtengah",
  "Klampok",
  "Plosokerep",
  "Rembang"
];

// Daftar akun petugas TIDAK disimpan di frontend / repo GitHub.
// Seluruh verifikasi username, hash password, dan pembuatan token sesi dilakukan di Google Apps Script (sheet 'Data_Petugas').
export const PREDEFINED_USER_PROFILES: UserAccessProfile[] = [];

// Helper pengecekan otoritas hapus kasus pemantauan (Admin / Koordinator)
export function canUserDeleteCases(user?: UserAccessProfile | null): boolean {
  if (!user) return false;
  const u = (user.username || "").toLowerCase().trim();
  return u === "admin" || Boolean(user.isKoordinator) || user.kelurahan === "Semua";
}

// Helper filter data valid untuk kartu statistik, badge, dan infografis publik
// (Mengecualikan record tanpa nama atau dengan kode kasus diawali TEST)
export function isValidStatsRecord(patient?: PatientMonitoringItem | null): boolean {
  if (!patient || typeof patient !== "object") return false;
  const idUpper = String(patient.id_kasus || "").trim().toUpperCase();
  if (idUpper.startsWith("TEST")) return false;
  const namaTrim = String(patient.namaKorban || "").trim().toLowerCase();
  if (!namaTrim || namaTrim === "-" || namaTrim === "tanpa nama") return false;
  return true;
}

// Seed Data Pemantauan Pasien Awal (Kosong agar 100% mengikuti data riil dari Google Spreadsheet)
const INITIAL_SEED_PATIENTS: PatientMonitoringItem[] = [];

// Daftar ID Kasus Demo/Dummy lama untuk dibersihkan secara otomatis agar tidak mengotori data riil
const DUMMY_DEMO_CASE_IDS = new Set([
  "ghpr-20260814-bn1",
  "ghpr-20260812-sw2",
  "ghpr-20260810-gd1",
  "ghpr-20260728-kt1",
  "ghpr-20260813-kl1",
  "ghpr-20260811-pl1",
  "ghpr-20260809-rb1"
]);

export const STORAGE_KEY_OFFICER_PROFILES = "ghpr_officer_user_profiles_v2";
export const STORAGE_KEY_LAST_ACTIVITY = "ghpr_last_user_activity_ts_v1";
export const STORAGE_KEY_SESSION_TOKEN = "ghpr_auth_token_v1";
export const STORAGE_KEY_SESSION_EXPIRES = "ghpr_auth_expires_v1";
export const STORAGE_KEY_REMEMBER_ME = "ghpr_auth_remember_v1";
export const STORAGE_KEY_LAST_LOGOUT_REASON = "ghpr_last_logout_reason";

export type LogoutReason = "manual" | "kedaluwarsa" | "tidak-aktif-1-jam";

export interface LastLogoutInfo {
  reason: LogoutReason;
  at: number;
}

const SHORT_MONTHS_LOGOUT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
];

export function recordLastLogoutReason(reason: LogoutReason, at: number = Date.now()): void {
  try {
    if (typeof localStorage !== "undefined") {
      const payload: LastLogoutInfo = { reason, at };
      localStorage.setItem(STORAGE_KEY_LAST_LOGOUT_REASON, JSON.stringify(payload));
    }
  } catch (e) {}
}

export function getLastLogoutReason(): LastLogoutInfo | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(STORAGE_KEY_LAST_LOGOUT_REASON);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      (parsed.reason === "manual" ||
        parsed.reason === "kedaluwarsa" ||
        parsed.reason === "tidak-aktif-1-jam") &&
      typeof parsed.at === "number" &&
      parsed.at > 0
    ) {
      return { reason: parsed.reason, at: parsed.at };
    }
  } catch (e) {}
  return null;
}

export function formatLastLogoutReason(info?: LastLogoutInfo | null): string {
  const target = info === undefined ? getLastLogoutReason() : info;
  if (!target) return "";
  const label =
    target.reason === "manual"
      ? "manual"
      : target.reason === "kedaluwarsa"
      ? "kedaluwarsa"
      : "tidak aktif 1 jam";
  const d = new Date(target.at);
  const day = d.getDate();
  const mon = SHORT_MONTHS_LOGOUT[d.getMonth()] || "";
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `Sesi berakhir: ${label}, ${day} ${mon} ${year} ${hh}.${mm}`;
}

function hasStoredUserIn(store: Storage | undefined): boolean {
  if (!store) return false;
  try {
    const raw = store.getItem(STORAGE_KEY_ACTIVE_USER);
    return Boolean(raw && raw !== "null" && raw !== "guest" && raw !== "");
  } catch {
    return false;
  }
}

function getActiveSessionStore(): Storage | null {
  try {
    if (typeof sessionStorage !== "undefined" && hasStoredUserIn(sessionStorage)) {
      return sessionStorage;
    }
    if (
      typeof localStorage !== "undefined" &&
      localStorage.getItem(STORAGE_KEY_REMEMBER_ME) === "true" &&
      hasStoredUserIn(localStorage)
    ) {
      return localStorage;
    }
    if (typeof localStorage !== "undefined" && hasStoredUserIn(localStorage)) {
      return localStorage;
    }
  } catch (e) {}
  return null;
}

// Batas Waktu Tidak Aktif Sesi Tanpa "Ingat saya": 1 Jam (60 menit = 3.600.000 ms)
export const INACTIVITY_TIMEOUT_MS = 60 * 60 * 1000;
// Masa berlaku sesi dengan "Ingat saya di perangkat ini": 7 Hari
export const SESSION_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000;

// Catat waktu aktivitas pengguna terkini & geser masa berlaku sesi tab aktif (tanpa Ingat Saya)
export function recordUserActivity(): void {
  try {
    const now = Date.now();
    const nowStr = now.toString();
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(STORAGE_KEY_LAST_ACTIVITY, nowStr);
      // Untuk sesi tanpa "Ingat saya" (disimpan di sessionStorage), perpanjang sliding expiry 1 jam sejak aktivitas terakhir
      if (hasStoredUserIn(sessionStorage)) {
        sessionStorage.setItem(STORAGE_KEY_SESSION_EXPIRES, String(now + INACTIVITY_TIMEOUT_MS));
      }
    }
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY_LAST_ACTIVITY, nowStr);
    }
  } catch (e) {}
}

// Ambil timestamp aktivitas terakhir (0 jika belum tercatat)
export function getLastUserActivityTimestamp(): number {
  try {
    if (typeof sessionStorage !== "undefined") {
      const sess = sessionStorage.getItem(STORAGE_KEY_LAST_ACTIVITY);
      if (sess) {
        const parsed = Number(sess);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
    }
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(STORAGE_KEY_LAST_ACTIVITY);
      if (saved) {
        const parsed = Number(saved);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
    }
  } catch (e) {}
  return 0;
}

// Ambil token sesi aktif (token kosong sah untuk sesi aktif lokal, TIDAK pernah memicu logout)
export function getSessionToken(): string | null {
  try {
    if (typeof sessionStorage !== "undefined" && hasStoredUserIn(sessionStorage)) {
      const sToken = sessionStorage.getItem(STORAGE_KEY_SESSION_TOKEN);
      return sToken && sToken.trim() !== "" ? sToken.trim() : null;
    }
    if (typeof localStorage !== "undefined" && hasStoredUserIn(localStorage)) {
      const lToken = localStorage.getItem(STORAGE_KEY_SESSION_TOKEN);
      return lToken && lToken.trim() !== "" ? lToken.trim() : null;
    }
  } catch (e) {}
  return null;
}

export function isRememberMeSession(): boolean {
  try {
    if (typeof sessionStorage !== "undefined" && hasStoredUserIn(sessionStorage)) {
      return false;
    }
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(STORAGE_KEY_REMEMBER_ME) === "true" && hasStoredUserIn(localStorage);
    }
  } catch (e) {}
  return false;
}

// Periksa alasan berakhirnya sesi yang sedang tersimpan (null jika masih valid atau memang belum login)
export function getSessionExpiryReason(): Exclude<LogoutReason, "manual"> | null {
  try {
    const hasSess = typeof sessionStorage !== "undefined" && hasStoredUserIn(sessionStorage);

    if (hasSess) {
      const lastActive = getLastUserActivityTimestamp();
      if (lastActive > 0 && Date.now() - lastActive >= INACTIVITY_TIMEOUT_MS) {
        return "tidak-aktif-1-jam";
      }
      const expRaw =
        typeof sessionStorage !== "undefined"
          ? sessionStorage.getItem(STORAGE_KEY_SESSION_EXPIRES)
          : null;
      const exp = expRaw ? Number(expRaw) : 0;
      if (exp > 0 && Date.now() >= exp) {
        return "kedaluwarsa";
      }
      return null;
    }

    // Jika tidak ada di sessionStorage, cek sesi "Ingat saya" 7 hari di localStorage
    if (typeof localStorage !== "undefined") {
      const rem = localStorage.getItem(STORAGE_KEY_REMEMBER_ME) === "true";
      const hasLocal = hasStoredUserIn(localStorage);
      if (rem && hasLocal) {
        const expRaw = localStorage.getItem(STORAGE_KEY_SESSION_EXPIRES);
        const exp = expRaw ? Number(expRaw) : 0;
        if (exp > 0 && Date.now() >= exp) return "kedaluwarsa";
        return null;
      }
    }

    return null;
  } catch (e) {
    return null;
  }
}

// Periksa apakah sesi tersimpan benar-benar telah kedaluwarsa (tidak pernah menganggap tamu belum login sebagai kedaluwarsa)
export function isSessionExpired(): boolean {
  return getSessionExpiryReason() !== null;
}

// Helper Mengambil Daftar Akun Petugas yang Dikelola Admin
export function getOfficerProfiles(): UserAccessProfile[] {
  try {
    const saved =
      localStorage.getItem(STORAGE_KEY_OFFICER_PROFILES) ||
      localStorage.getItem("petugas");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Validasi dan perbaiki jika ada akun yang kehilangan password/hash
        const healedProfiles = parsed.map((p, idx) => {
          const cleanUser = (p.username || p.nip || `petugas_${idx + 1}`).trim().toLowerCase();
          const securedPass = typeof p.password === "string" ? p.password : "";
          return {
            id: p.id || `user-${idx + 1}`,
            nama: p.nama || "Petugas Puskesmas",
            nip: p.nip || "-",
            jabatan: p.jabatan || "Petugas Surveilans",
            kelurahan: p.kelurahan || "Sananwetan",
            role: p.role || (p.isKoordinator ? "Koordinator Surveilans Rabies Puskesmas" : `Petugas Wilayah Kel. ${p.kelurahan || "Sananwetan"}`),
            username: cleanUser,
            password: securedPass,
            email: p.email || `${cleanUser}@puskesmas.sananwetan.go.id`,
            canCreate: p.canCreate ?? true,
            canUpdate: p.canUpdate ?? true,
            canDelete: cleanUser === "admin" || cleanUser === "widodo",
            isKoordinator: cleanUser === "admin" || cleanUser === "widodo" || !!p.isKoordinator
          } as UserAccessProfile;
        });

        // Jika tidak ada akun sama sekali yang memiliki role admin/koordinator, tambahkan fallback admin
        const hasAdmin = healedProfiles.some((p) => p.isKoordinator || p.username === "admin");
        if (!hasAdmin && PREDEFINED_USER_PROFILES.length > 0) {
          healedProfiles.unshift(PREDEFINED_USER_PROFILES[0]);
        }

        return healedProfiles;
      }
    }
  } catch (e) {
    console.warn("Gagal membaca officer profiles dari localStorage:", e);
  }
  return PREDEFINED_USER_PROFILES;
}

// Simpan Perubahan Akun Petugas oleh Pengembang / Admin
export function saveOfficerProfiles(profiles: UserAccessProfile[], shouldPushToRemote: boolean = true): void {
  try {
    // Pastikan setiap password di-hash secara aman sebelum disimpan
    const securedProfiles = profiles.map((p) => {
      let securedPass = p.password || "";
      // Jika belum di-hash (panjang != 64 karakter hex sha256), lakukan hashing
      if (securedPass && (securedPass.length !== 64 || !/^[0-9a-f]{64}$/i.test(securedPass))) {
        securedPass = hashPassword(securedPass, p.username);
      }
      return {
        ...p,
        password: securedPass
      };
    });
    localStorage.setItem(STORAGE_KEY_OFFICER_PROFILES, JSON.stringify(securedProfiles));
    localStorage.setItem("petugas", JSON.stringify(securedProfiles));

    // Sinkronisasi dengan sesi user aktif (baik di sessionStorage maupun localStorage) jika ditemukan
    const activeStore = getActiveSessionStore();
    const activeRaw = activeStore ? activeStore.getItem(STORAGE_KEY_ACTIVE_USER) : null;
    if (activeStore && activeRaw && activeRaw !== "null" && activeRaw !== "guest") {
      try {
        const activeParsed = JSON.parse(activeRaw);
        if (activeParsed && (activeParsed.id || activeParsed.username)) {
          const updatedActive = securedProfiles.find(
            (p) => p.id === activeParsed.id || (p.username && p.username.toLowerCase() === activeParsed.username?.toLowerCase())
          );
          if (updatedActive) {
            const { password, ...sanitized } = updatedActive;
            activeStore.setItem(STORAGE_KEY_ACTIVE_USER, JSON.stringify(sanitized));
          }
        }
      } catch (e) {}
    }

    // Trigger update events ke seluruh aplikasi
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ghpr_officers_updated", { detail: securedProfiles }));
      window.dispatchEvent(new Event("storage"));
    }

    // Otomatis push sinkronisasi akun ke Google Spreadsheet jika diizinkan
    if (shouldPushToRemote) {
      const endpoint = getWebAppUrl();
      if (endpoint) {
        pushOfficerProfilesToGoogleSheets(securedProfiles, endpoint).catch((err) => {
          console.warn("[OfficerSync] Background push error:", err);
        });
      }
    }
  } catch (e) {
    console.warn("Gagal menyimpan officer profiles ke localStorage:", e);
  }
}

/**
 * Mengirim seluruh daftar profil petugas ke Google Spreadsheet sheet 'Data_Petugas'
 */
export async function pushOfficerProfilesToGoogleSheets(
  profiles?: UserAccessProfile[],
  webAppUrl?: string
): Promise<{ success: boolean; message: string }> {
  const currentProfiles = profiles && profiles.length > 0 ? profiles : getOfficerProfiles();
  const endpoint = (webAppUrl || getWebAppUrl()).trim();
  if (!endpoint) {
    return { success: false, message: "URL Web App belum dikonfigurasi." };
  }
  return await pushOfficerAccountsToAppsScript(currentProfiles, endpoint);
}

/**
 * Sinkronisasi Akun Petugas dari Google Spreadsheet ke LocalStorage (Untuk sinkronisasi antar HP & Device)
 */
export async function syncOfficerProfilesFromGoogleSheets(
  webAppUrl?: string
): Promise<{
  success: boolean;
  profiles: UserAccessProfile[];
  message: string;
  activeUserMissingInSync?: boolean;
  warningMessage?: string;
}> {
  const endpoint = (webAppUrl || getWebAppUrl()).trim();

  try {
    const res = await fetchOfficerAccountsFromAppsScript(endpoint);
    if (res.success && Array.isArray(res.data) && res.data.length > 0) {
      const remoteAccounts = res.data;
      const localProfiles = getOfficerProfiles();

      // Gabungkan akun cloud dengan lokal (Google Sheets sebagai Cloud Truth)
      const mergedMap = new Map<string, UserAccessProfile>();

      // Masukkan default terlebih dahulu sebagai fallback template
      for (const p of PREDEFINED_USER_PROFILES) {
        if (p.username) mergedMap.set(p.username.toLowerCase(), p);
      }
      // Masukkan akun lokal yang tersimpan
      for (const p of localProfiles) {
        if (p.username) mergedMap.set(p.username.toLowerCase(), p);
      }
      // Timpa / tambahkan dari akun Google Sheets (sebagai cloud truth utama)
      for (const r of remoteAccounts) {
        const u = String(
          r.username || r.Username || r.user || r.User || r.USERNAME || r.nip || r.NIP || ""
        ).toLowerCase().trim();

        if (u) {
          const existing = mergedMap.get(u);
          const rawIsK = r.isKoordinator !== undefined 
            ? r.isKoordinator 
            : (r.Koordinator || r.is_koordinator || r["Is Koordinator"] || r["Koordinator?"]);
          const isK = rawIsK === true || String(rawIsK).toLowerCase() === "true" || u === "admin" || u === "widodo";
          
          const rawKel = r.kelurahan || r.Kelurahan || r["Wilayah Kelurahan"] || r.wilayah || existing?.kelurahan || "Sananwetan";
          const kel = (isK ? "Semua" : rawKel) as KelurahanWilayah;
          
          const nama = String(
            r.nama || r.Nama || r.namaPetugas || r["Nama Petugas"] || r["nama_petugas"] || r["Nama Lengkap"] || existing?.nama || ""
          ).trim() || "Petugas Puskesmas";
          
          const nip = String(r.nip || r.NIP || r.Nip || r["NIP Petugas"] || existing?.nip || "-").trim() || "-";
          const jabatan = String(r.jabatan || r.Jabatan || r["Jabatan"] || existing?.jabatan || "Petugas Surveilans").trim();
          const email = String(r.email || r.Email || r["Email"] || existing?.email || `${u}@puskesmas.sananwetan.go.id`).trim();

          let password = r.password || r.Password || r["Password (SHA-256)"] || r.kata_sandi || existing?.password || "";
          if (typeof password === "string" && password.trim() !== "" && (password.length !== 64 || !/^[0-9a-f]{64}$/i.test(password))) {
            password = hashPassword(password.trim(), u);
          }

          const finalProfile: UserAccessProfile = {
            id: r.id || r.ID || existing?.id || `user-${u}`,
            nama: nama,
            nip: nip,
            jabatan: jabatan,
            kelurahan: kel,
            role: String(r.role || r.Role || existing?.role || (isK ? "Koordinator Surveilans Rabies Puskesmas" : `Petugas Wilayah Kel. ${kel}`)),
            username: u,
            password: password,
            email: email,
            canCreate: true,
            canUpdate: true,
            canDelete: isK,
            isKoordinator: isK
          };
          mergedMap.set(u, finalProfile);
        }
      }

      const finalProfiles = Array.from(mergedMap.values());
      // Simpan langsung ke storage lokal
      localStorage.setItem(STORAGE_KEY_OFFICER_PROFILES, JSON.stringify(finalProfiles));
      localStorage.setItem("petugas", JSON.stringify(finalProfiles));

      // Perbarui sesi aktif di tempat asalnya (sessionStorage ATAU localStorage).
      // Jika username petugas aktif tidak ditemukan di daftar akun terbaru, JANGAN logout — pertahankan sesi berjalan!
      let activeUserMissingInSync = false;
      let warningMessage: string | undefined;
      const activeStore = getActiveSessionStore();
      const activeRaw = activeStore ? activeStore.getItem(STORAGE_KEY_ACTIVE_USER) : null;
      if (activeStore && activeRaw && activeRaw !== "null" && activeRaw !== "guest") {
        try {
          const activeParsed = JSON.parse(activeRaw);
          if (activeParsed && (activeParsed.id || activeParsed.username)) {
            const activeUsername = String(activeParsed.username || "").trim().toLowerCase();
            const updatedActive = finalProfiles.find(
              (p) =>
                (p.id && activeParsed.id && p.id === activeParsed.id) ||
                (p.username && activeUsername && p.username.toLowerCase() === activeUsername)
            );
            if (updatedActive) {
              const { password, ...sanitized } = updatedActive;
              activeStore.setItem(STORAGE_KEY_ACTIVE_USER, JSON.stringify(sanitized));
            } else {
              activeUserMissingInSync = true;
              warningMessage = "Data akun belum tersinkron, sesi tetap berjalan.";
            }
          }
        } catch (e) {}
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("ghpr_officers_updated", { detail: finalProfiles }));
        window.dispatchEvent(new Event("storage"));
      }

      return {
        success: true,
        profiles: finalProfiles,
        activeUserMissingInSync,
        warningMessage,
        message: warningMessage
          ? warningMessage
          : `Sinkronisasi cloud berhasil: ${finalProfiles.length} akun petugas terverifikasi dari Google Sheets.`
      };
    }
    const hasActiveSession = getActiveSessionStore() !== null;
    const syncWarn = hasActiveSession ? "Data akun belum tersinkron, sesi tetap berjalan." : undefined;
    return {
      success: true,
      profiles: getOfficerProfiles(),
      activeUserMissingInSync: hasActiveSession ? true : false,
      warningMessage: syncWarn,
      message: syncWarn || "Daftar akun petugas lokal telah aktif."
    };
  } catch (err: any) {
    console.warn("Gagal sinkron akun petugas dari Google Sheets:", err);
    const hasActiveSession = getActiveSessionStore() !== null;
    const syncWarn = hasActiveSession ? "Data akun belum tersinkron, sesi tetap berjalan." : undefined;
    return {
      success: true,
      profiles: getOfficerProfiles(),
      activeUserMissingInSync: hasActiveSession ? true : false,
      warningMessage: syncWarn,
      message: syncWarn || `Profil akun petugas lokal siap (${getOfficerProfiles().length} akun).`
    };
  }
}

// Reset Akun ke Pengaturan Awal (Terenkripsi)
export function resetOfficerProfilesToDefault(): UserAccessProfile[] {
  try {
    localStorage.removeItem(STORAGE_KEY_OFFICER_PROFILES);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ghpr_officers_updated", { detail: PREDEFINED_USER_PROFILES }));
      window.dispatchEvent(new Event("storage"));
    }
  } catch (e) {}
  return PREDEFINED_USER_PROFILES;
}

// Helper Mengambil Profil Pengguna Aktif / Sesi Login (null jika belum login atau sesi benar-benar berakhir).
// Membaca dari sessionStorage terlebih dahulu, lalu localStorage (jika "Ingat saya" aktif).
export function getActiveUserProfile(): UserAccessProfile | null {
  try {
    const expiryReason = getSessionExpiryReason();
    if (expiryReason) {
      logoutPetugas(expiryReason);
      return null;
    }

    const readFrom = (store: Storage | undefined): UserAccessProfile | null => {
      if (!store) return null;
      const saved = store.getItem(STORAGE_KEY_ACTIVE_USER);
      if (!saved || saved === "null" || saved === "guest" || saved === "") return null;
      const parsed = JSON.parse(saved);
      if (parsed && (parsed.id || parsed.username)) {
        const { password, ...safeParsed } = parsed;
        return safeParsed as UserAccessProfile;
      }
      return null;
    };

    // 1. Cek sessionStorage (sesi tab aktif tanpa Ingat Saya)
    const fromSession = typeof sessionStorage !== "undefined" ? readFrom(sessionStorage) : null;
    if (fromSession) return fromSession;

    // 2. Cek localStorage (sesi "Ingat saya" 7 hari)
    if (typeof localStorage !== "undefined" && localStorage.getItem(STORAGE_KEY_REMEMBER_ME) === "true") {
      const expRaw = localStorage.getItem(STORAGE_KEY_SESSION_EXPIRES);
      const exp = expRaw ? Number(expRaw) : 0;
      if (!exp || exp > Date.now()) {
        return readFrom(localStorage);
      }
      logoutPetugas("kedaluwarsa");
    }
  } catch (e) {
    console.warn("Gagal membaca active user profile:", e);
  }
  return null;
}

// Simpan sesi autentikasi TANPA password/hash.
// - rememberMe = true  -> simpan di localStorage selama 7 hari
// - rememberMe = false -> simpan di sessionStorage saja (hilang saat tab/browser ditutup)
export function saveAuthSession(
  profile: UserAccessProfile,
  token: string,
  rememberMe: boolean,
  expiresAt?: number
): void {
  try {
    const { password, ...sanitizedRaw } = profile;
    const sanitizedProfile: UserAccessProfile = {
      id: sanitizedRaw.id || `user-${(sanitizedRaw.username || "petugas").toLowerCase()}`,
      nama: sanitizedRaw.nama || "Petugas Surveilans",
      nip: sanitizedRaw.nip || "-",
      role: sanitizedRaw.role || "Petugas Wilayah",
      kelurahan: sanitizedRaw.kelurahan || "Sananwetan",
      jabatan: sanitizedRaw.jabatan || sanitizedRaw.role || "Petugas Surveilans",
      username: (sanitizedRaw.username || "").trim().toLowerCase(),
      email: sanitizedRaw.email,
      canCreate: sanitizedRaw.canCreate ?? true,
      canUpdate: sanitizedRaw.canUpdate ?? true,
      canDelete: sanitizedRaw.canDelete ?? (sanitizedRaw.username || "").toLowerCase() === "admin",
      isKoordinator: Boolean(
        sanitizedRaw.isKoordinator ||
        sanitizedRaw.kelurahan === "Semua" ||
        (sanitizedRaw.username || "").toLowerCase() === "admin"
      )
    };

    const resolvedExpiry =
      typeof expiresAt === "number" && expiresAt > Date.now()
        ? expiresAt
        : Date.now() + (rememberMe ? SESSION_REMEMBER_MS : INACTIVITY_TIMEOUT_MS);

    // Bersihkan penyimpanan sebelumnya terlebih dahulu
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(STORAGE_KEY_ACTIVE_USER);
      sessionStorage.removeItem(STORAGE_KEY_SESSION_TOKEN);
      sessionStorage.removeItem(STORAGE_KEY_SESSION_EXPIRES);
    }
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(STORAGE_KEY_ACTIVE_USER);
      localStorage.removeItem(STORAGE_KEY_SESSION_TOKEN);
      localStorage.removeItem(STORAGE_KEY_SESSION_EXPIRES);
      localStorage.removeItem(STORAGE_KEY_REMEMBER_ME);
    }

    const targetStore = rememberMe
      ? (typeof localStorage !== "undefined" ? localStorage : null)
      : (typeof sessionStorage !== "undefined" ? sessionStorage : null);

    if (targetStore) {
      targetStore.setItem(STORAGE_KEY_ACTIVE_USER, JSON.stringify(sanitizedProfile));
      targetStore.setItem(STORAGE_KEY_SESSION_TOKEN, token);
      targetStore.setItem(STORAGE_KEY_SESSION_EXPIRES, String(resolvedExpiry));
    }

    if (rememberMe && typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY_REMEMBER_ME, "true");
    }

    recordUserActivity();
  } catch (e) {
    console.warn("Gagal menyimpan sesi login:", e);
  }
}

// Pertahankan kompatibilitas signature lama TANPA menyimpan password & TANPA menghapus rememberMe bila sesi sudah ada
export function saveActiveUserProfile(profile: UserAccessProfile | null): void {
  if (!profile) {
    logoutPetugas("manual");
    return;
  }
  const activeStore = getActiveSessionStore();
  const remember =
    activeStore === (typeof localStorage !== "undefined" ? localStorage : null)
      ? localStorage.getItem(STORAGE_KEY_REMEMBER_ME) === "true"
      : isRememberMeSession();
  const existingToken = getSessionToken() || "";
  let existingExp: number | undefined;
  try {
    const store = activeStore || (remember ? localStorage : sessionStorage);
    const rawExp = store?.getItem(STORAGE_KEY_SESSION_EXPIRES);
    if (rawExp && Number(rawExp) > Date.now()) {
      existingExp = Number(rawExp);
    }
  } catch (e) {}
  saveAuthSession(profile, existingToken, remember, existingExp);
}

// Autentikasi Login Lokal terhadap daftar akun petugas (localStorage & hasil sinkron sheet Data_Petugas)
export function authenticatePetugas(
  usernameOrNip: string,
  passwordInput: string
): { success: boolean; user?: UserAccessProfile; message?: string } {
  const cleanIdentifier = (usernameOrNip || "").trim().toLowerCase();
  const rawPassword = passwordInput || "";

  if (!cleanIdentifier) {
    return {
      success: false,
      message: "Silakan masukkan Username petugas."
    };
  }
  if (!rawPassword) {
    return {
      success: false,
      message: "Silakan masukkan kata sandi."
    };
  }

  const profiles = getOfficerProfiles();
  const matched = profiles.find((p) => {
    const u = (p.username || "").trim().toLowerCase();
    const nip = (p.nip || "").trim().toLowerCase();
    return (u && u === cleanIdentifier) || (nip && nip !== "-" && nip === cleanIdentifier);
  });

  if (!matched || !matched.password) {
    return {
      success: false,
      message: "Username atau kata sandi salah. Periksa kembali, perhatikan huruf besar/kecil pada kata sandi."
    };
  }

  const saltUsername = (matched.username || cleanIdentifier).trim().toLowerCase();
  const isValid = verifyPassword(rawPassword, matched.password, saltUsername);
  if (!isValid) {
    return {
      success: false,
      message: "Username atau kata sandi salah. Periksa kembali, perhatikan huruf besar/kecil pada kata sandi."
    };
  }

  const { password: _ignoredPassword, ...safeUser } = matched;
  return {
    success: true,
    user: safeUser as UserAccessProfile
  };
}

// Fungsi Logout total: bersihkan seluruh token & sesi dari sessionStorage dan localStorage,
// lalu catat alasan logout terakhir di localStorage (ghpr_last_logout_reason).
export function logoutPetugas(reason?: LogoutReason): void {
  try {
    const hadSession =
      (typeof sessionStorage !== "undefined" && hasStoredUserIn(sessionStorage)) ||
      (typeof localStorage !== "undefined" && hasStoredUserIn(localStorage));

    if (reason && (hadSession || reason === "manual")) {
      recordLastLogoutReason(reason);
    }

    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(STORAGE_KEY_ACTIVE_USER);
      sessionStorage.removeItem(STORAGE_KEY_SESSION_TOKEN);
      sessionStorage.removeItem(STORAGE_KEY_SESSION_EXPIRES);
      sessionStorage.removeItem(STORAGE_KEY_LAST_ACTIVITY);
    }
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(STORAGE_KEY_ACTIVE_USER);
      localStorage.removeItem(STORAGE_KEY_SESSION_TOKEN);
      localStorage.removeItem(STORAGE_KEY_SESSION_EXPIRES);
      localStorage.removeItem(STORAGE_KEY_REMEMBER_ME);
      localStorage.removeItem(STORAGE_KEY_LAST_ACTIVITY);
    }
  } catch (e) {
    console.warn("Gagal membersihkan sesi login:", e);
  }
}

// Helper cerdas membaca nilai kolom dari objek baris spreadsheet dengan toleransi variasi penamaan header
export function getFieldFromRow(row: Record<string, any>, candidateKeys: string[], fallback = ""): string {
  if (!row || typeof row !== "object") return fallback;

  // 1. Direct exact key match
  for (const k of candidateKeys) {
    if (row[k] !== undefined && row[k] !== null) {
      const val = String(row[k]).trim();
      if (val !== "") return val;
    }
  }

  const rowKeys = Object.keys(row);

  // 2. Normalized key match (case-insensitive, hapus spasi & tanda baca)
  for (const cand of candidateKeys) {
    const candNorm = cand.toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const rk of rowKeys) {
      const rkNorm = rk.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (rkNorm === candNorm && row[rk] !== undefined && row[rk] !== null) {
        const val = String(row[rk]).trim();
        if (val !== "") return val;
      }
    }
  }

  // 3. Substring / alias search cerdas & terisolasi
  for (const cand of candidateKeys) {
    const candLower = cand.toLowerCase();
    const isSearchingDate = candLower.includes("tanggal") || candLower.includes("waktu") || candLower.includes("tgl");
    const isSearchingDomisili = candLower.includes("domisili");
    const isSearchingKejadian = candLower.includes("kejadian") && !isSearchingDomisili;

    for (const rk of rowKeys) {
      const rkLower = rk.toLowerCase();
      const rawVal = row[rk] !== undefined && row[rk] !== null ? String(row[rk]).trim() : "";
      if (!rawVal) continue;

      // KHUSUS PENCARIAN TANGGAL / WAKTU:
      // Sangat krusial: hindari kolom alamat, tempat kejadian, kelurahan, kronologi, dll.
      if (isSearchingDate) {
        const isExcludedCol =
          rkLower.includes("alamat") ||
          rkLower.includes("tempat") ||
          rkLower.includes("lokasi") ||
          rkLower.includes("kelurahan") ||
          rkLower.includes("desa") ||
          rkLower.includes("kecamatan") ||
          rkLower.includes("kabupaten") ||
          rkLower.includes("kota") ||
          rkLower.includes("provinsi") ||
          rkLower.includes("kronologi") ||
          rkLower.includes("foto") ||
          rkLower.includes("luka") ||
          rkLower.includes("hewan") ||
          rkLower.includes("nama") ||
          rkLower.includes("pemilik") ||
          rkLower.includes("petugas");

        if (!isExcludedCol) {
          if (
            rkLower.includes("tanggal kejadian") ||
            rkLower.includes("tgl kejadian") ||
            rkLower.includes("waktu kejadian") ||
            rkLower.includes("tanggal gigitan") ||
            rkLower.includes("waktu gigitan") ||
            rkLower.includes("waktukejadian") ||
            rkLower.includes("tanggalkejadian")
          ) {
            // Pastikan nilai memiliki angka (tanggal)
            if (/\d/.test(rawVal)) return rawVal;
          } else if (
            (candLower.includes("tanggal") && (rkLower.includes("tanggal") || rkLower.includes("tgl"))) ||
            (candLower.includes("waktu") && (rkLower.includes("waktu") || rkLower.includes("timestamp")))
          ) {
            if (/\d/.test(rawVal)) return rawVal;
          }
        }
        continue;
      }

      // KHUSUS PENCARIAN DOMISILI KORBAN (Kelurahan/Kecamatan/KabKota Domisili):
      if (isSearchingDomisili) {
        if (candLower.includes("kelurahan") && (rkLower.includes("domisili") || rkLower.includes("korban")) && (rkLower.includes("kelurahan") || rkLower.includes("desa"))) {
          return rawVal;
        }
        if (candLower.includes("kecamatan") && (rkLower.includes("domisili") || rkLower.includes("korban")) && rkLower.includes("kecamatan")) {
          return rawVal;
        }
        if ((candLower.includes("kab") || candLower.includes("kota")) && (rkLower.includes("domisili") || rkLower.includes("korban")) && (rkLower.includes("kab") || rkLower.includes("kota"))) {
          return rawVal;
        }
        if (rkLower.includes("domisili") && rkLower.includes(candLower.replace("domisili", "").trim())) {
          return rawVal;
        }
        continue;
      }

      // KHUSUS PENCARIAN ALAMAT / TEMPAT KEJADIAN:
      if (isSearchingKejadian) {
        // Jangan ambil kolom domisili korban
        if (rkLower.includes("domisili")) continue;
        if (candLower.includes("alamat") && (rkLower.includes("kejadian") || rkLower.includes("tempat") || rkLower.includes("lokasi"))) {
          return rawVal;
        }
        if (candLower.includes("kelurahan") && (rkLower.includes("kejadian") || rkLower.includes("lokasi") || rkLower === "kelurahan")) {
          return rawVal;
        }
      }

      // Khusus pencarian nama korban/pasien (hindari nama pemilik / pelaksana / petugas / hewan)
      if (candLower.includes("nama") && candLower.includes("korban")) {
        if (
          rkLower.includes("nama") &&
          !rkLower.includes("pemilik") &&
          !rkLower.includes("petugas") &&
          !rkLower.includes("pelaksana") &&
          !rkLower.includes("hewan")
        ) {
          return rawVal;
        }
      }

      // Khusus ID kasus
      if (candLower.includes("id_kasus") && (rkLower.includes("id") || rkLower.includes("kode") || rkLower.includes("register") || rkLower === "no")) {
        return rawVal;
      }

      // Khusus Kelurahan umum (fallback)
      if (candLower.includes("kelurahan") && !isSearchingDomisili && !isSearchingKejadian) {
        if (rkLower.includes("kelurahan") || rkLower.includes("desa") || rkLower === "wilayah") {
          return rawVal;
        }
      }
    }
  }

  return fallback;
}

// Helper Mengambil Seluruh Pasien Terpantau
export function getAllPatients(): PatientMonitoringItem[] {
  let list: PatientMonitoringItem[] = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PATIENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Otomatis bersihkan data dummy demo lama agar tidak bercampur dengan data riil dari Google Sheets
        list = parsed.filter(
          (p) =>
            p &&
            typeof p === "object" &&
            !DUMMY_DEMO_CASE_IDS.has(String(p.id_kasus || "").trim().toLowerCase())
        );
      }
    }
  } catch (e) {
    console.warn("Gagal membaca data pasien monitoring:", e);
  }

  // Filter daftar pasien yang telah dibersihkan / diarsipkan dari layar oleh admin
  const dismissedSet = new Set(
    getDismissedPatientIds().map((id) => String(id || "").trim().toLowerCase())
  );
  if (dismissedSet.size > 0) {
    list = list.filter(
      (p) => p && typeof p === "object" && !dismissedSet.has(String(p.id_kasus || "").trim().toLowerCase())
    );
  }

  // Deduplikasi ketat berdasarkan ID Kasus dan sanitasi riwayatLog agar tidak duplikat
  const uniqueList: PatientMonitoringItem[] = [];
  const seenIds = new Set<string>();

  for (const p of list) {
    if (!p || typeof p !== "object") continue;
    const idClean = String(p.id_kasus || "").trim().toLowerCase();
    if (idClean) {
      if (seenIds.has(idClean)) continue;
      seenIds.add(idClean);
    }
    // Normalisasi log agar tidak menduplikasi catatan kronologis
    const cleanLogs = parseChronologicalLogs(p);
    uniqueList.push({
      ...p,
      riwayatLog: cleanLogs
    });
  }

  return uniqueList;
}

export function saveAllPatients(patients: PatientMonitoringItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_PATIENTS, JSON.stringify(patients));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ghpr_patient_data_updated", { detail: { count: patients.length } }));
    }
  } catch (e) {
    console.warn("Gagal menyimpan data pasien monitoring:", e);
  }
}

// Helper normalisasi nama kelurahan agar pencocokan toleran terhadap format penulisan
export function normalizeKelurahanName(str?: string | null): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .toLowerCase()
    .replace(/^(kelurahan|kel\.|kel|desa)\s+/i, "")
    .trim();
}

// Filter Pasien Berdasarkan Hak Akses Pengguna & Filter Kelurahan Domisili Korban
export function getFilteredPatientsByAccess(
  user?: UserAccessProfile | null,
  selectedKelurahanFilter?: string,
  statusFilter?: string,
  searchQuery?: string,
  sourcePatients?: PatientMonitoringItem[]
): PatientMonitoringItem[] {
  if (!user) return [];
  const all = Array.isArray(sourcePatients) ? sourcePatients : getAllPatients();
  if (!Array.isArray(all)) return [];

  return all.filter((item) => {
    if (!item || typeof item !== "object") return false;
    // 1. Hak Akses Kelurahan Pengguna - Mengacu pada Kelurahan Domisili Korban
    const domisiliKorban = item.kelurahanDomisili || item.kelurahan || "Sananwetan";
    const itemKelDomisili = normalizeKelurahanName(domisiliKorban);

    if (!user.isKoordinator && user.kelurahan !== "Semua") {
      // Petugas hanya memantau pasien di kelurahan domisilinya
      const userKel = normalizeKelurahanName(user.kelurahan);
      if (
        userKel &&
        itemKelDomisili !== userKel &&
        !itemKelDomisili.includes(userKel) &&
        !userKel.includes(itemKelDomisili)
      ) {
        return false;
      }
    } else {
      // Koordinator / Admin bisa filter kelurahan domisili secara bebas
      if (selectedKelurahanFilter && selectedKelurahanFilter !== "Semua") {
        const selKel = normalizeKelurahanName(selectedKelurahanFilter);
        if (
          selKel &&
          itemKelDomisili !== selKel &&
          !itemKelDomisili.includes(selKel) &&
          !selKel.includes(itemKelDomisili)
        ) {
          return false;
        }
      }
    }

    // 2. Filter Status Pemantauan
    if (statusFilter && statusFilter !== "Semua") {
      if (item.statusPemantauan !== statusFilter) {
        return false;
      }
    }

    // 3. Filter Pencarian Teks
    if (searchQuery && String(searchQuery).trim()) {
      const q = String(searchQuery).toLowerCase().trim();
      const nama = String(item.namaKorban || "").toLowerCase();
      const id = String(item.id_kasus || "").toLowerCase();
      const alamat = String(item.alamatKorban || "").toLowerCase();
      const alamatTKP = String(item.alamatKejadian || "").toLowerCase();
      const hpr = String(item.spesiesHPR || "").toLowerCase();
      const nik = String(item.nikKorban || "").toLowerCase();
      const kelDom = String(item.kelurahanDomisili || item.kelurahan || "").toLowerCase();
      const kelTKP = String(item.kelurahanKejadian || "").toLowerCase();
      const pet = String(item.petugasPJ || "").toLowerCase();

      const match =
        nama.includes(q) ||
        id.includes(q) ||
        alamat.includes(q) ||
        alamatTKP.includes(q) ||
        hpr.includes(q) ||
        nik.includes(q) ||
        kelDom.includes(q) ||
        kelTKP.includes(q) ||
        pet.includes(q);

      if (!match) return false;
    }

    return true;
  });
}

// Tambah atau Update Pasien
export function upsertPatient(patient: PatientMonitoringItem): void {
  const list = getAllPatients();
  const searchId = (patient.id_kasus || "").trim().toLowerCase();
  
  let index = list.findIndex(
    (p) => (p.id_kasus || "").trim().toLowerCase() === searchId
  );

  // Fallback pencocokan dengan nama korban dan kelurahan jika ID belum cocok
  if (index < 0 && patient.namaKorban) {
    const searchName = patient.namaKorban.trim().toLowerCase();
    const searchKel = (patient.kelurahan || "").trim().toLowerCase();
    index = list.findIndex(
      (p) =>
        (p.namaKorban || "").trim().toLowerCase() === searchName &&
        (!searchKel || !p.kelurahan || p.kelurahan.trim().toLowerCase() === searchKel)
    );
  }

  patient.lastUpdated = new Date().toLocaleString("id-ID");

  if (index >= 0) {
    list[index] = {
      ...list[index],
      ...patient,
      jadwalVAR: patient.jadwalVAR || list[index].jadwalVAR,
      riwayatLog: patient.riwayatLog && patient.riwayatLog.length > 0 ? patient.riwayatLog : list[index].riwayatLog
    };
  } else {
    list.unshift(patient);
  }

  saveAllPatients(list);
}

// Hapus / Bersihkan Pasien dari Tampilan Layar Pemantauan (Data Master di Google Spreadsheet TETAP AMAN)
export async function deletePatientById(id_kasus: string, customUrl?: string): Promise<boolean> {
  const cleanId = (id_kasus || "").trim();
  if (!cleanId) return false;

  const searchId = cleanId.toLowerCase();
  const list = getAllPatients();
  const initialLength = list.length;
  const filtered = list.filter(
    (p) => (p.id_kasus || "").trim().toLowerCase() !== searchId
  );

  // 1. Simpan ke daftar kasus yang telah dihapus / disingkirkan dari layar
  addDismissedPatientId(cleanId);

  // 2. Hapus dari daftar pasien pemantauan di layar
  saveAllPatients(filtered);

  // 3. Bersihkan riwayat editing lokal jika sedang diedit
  try {
    const currentEditing = localStorage.getItem("ghpr_editing_case_id_v2");
    if (currentEditing && currentEditing.trim().toLowerCase() === searchId) {
      localStorage.removeItem("ghpr_editing_case_id_v2");
    }
  } catch (e) {}

  // 4. Sinkronisasi penghapusan ke Google Spreadsheet secara realtime
  const targetUrl = (customUrl || getWebAppUrl() || DEFAULT_WEB_APP_URL || "").trim();
  const onlineNow = isAppOnline();

  if (onlineNow && targetUrl && targetUrl.includes("script.google.com")) {
    try {
      await sendToAppsScript(targetUrl, { id_kasus: cleanId, id: cleanId, action: "delete" }, "delete");
    } catch (err) {
      console.warn("Gagal mengirim perintah hapus ke Apps Script, masuk antrean:", err);
      addToOfflineQueue({
        type: "update_var",
        caseId: cleanId,
        patientName: cleanId,
        kelurahan: "Sananwetan",
        payload: { id_kasus: cleanId, id: cleanId, action: "delete" }
      });
    }
  } else if (!onlineNow) {
    addToOfflineQueue({
      type: "update_var",
      caseId: cleanId,
      patientName: cleanId,
      kelurahan: "Sananwetan",
      payload: { id_kasus: cleanId, id: cleanId, action: "delete" }
    });
  }

  // 5. Pancarkan event agar UI merespons secara reaktif
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("ghpr_patient_data_updated", { detail: { deletedId: cleanId } }));
  }

  return filtered.length !== initialLength || true;
}

// Tambah Log Catatan Perkembangan Harian
export function addPatientMonitoringLog(
  id_kasus: string,
  logEntry: Omit<MonitoringDailyLog, "id">
): boolean {
  const list = getAllPatients();
  const searchId = (id_kasus || "").trim().toLowerCase();
  const patient = list.find((p) => (p.id_kasus || "").trim().toLowerCase() === searchId);

  if (!patient) return false;

  const newLog: MonitoringDailyLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ...logEntry
  };

  patient.riwayatLog = patient.riwayatLog || [];
  patient.riwayatLog.push(newLog);

  // Update kondisi terbaru pasien
  if (logEntry.hariKe) patient.hariObservasiKe = logEntry.hariKe;
  if (logEntry.kondisiHewan) patient.kondisiHewan = logEntry.kondisiHewan;
  if (logEntry.statusLuka) patient.kondisiLuka = logEntry.statusLuka;
  patient.lastUpdated = new Date().toLocaleString("id-ID");

  saveAllPatients(list);
  return true;
}

// Otomatis Sinkronkan Pasien dari Form Submission PE GHPR Baru/Update
export function syncPatientFromFormSubmission(
  formData: FormGHPRData,
  id_kasus: string,
  isUpdate: boolean = false
): PatientMonitoringItem {
  const list = getAllPatients();
  const searchId = (id_kasus || "").trim().toLowerCase();
  let existing = list.find((p) => (p.id_kasus || "").trim().toLowerCase() === searchId);

  if (!existing && formData.namaKorban) {
    const searchName = formData.namaKorban.trim().toLowerCase();
    existing = list.find((p) => (p.namaKorban || "").trim().toLowerCase() === searchName);
  }

  const parsedIncidentYmd =
    parseRawDateToYmd(formData.tanggalKejadian) ||
    parseRawDateToYmd(formData.waktuKejadian);
  const tglKejadian = parsedIncidentYmd || "";
  const tglSelesai = parsedIncidentYmd ? addDaysToYmd(parsedIncidentYmd, OBSERVATION_DAYS) : "";

  const finalKel = formData.kelurahanCustom && formData.kelurahan.toLowerCase().includes("lainnya")
    ? formData.kelurahanCustom
    : formData.kelurahan || "";

  const finalKec = formData.kecamatanCustom && formData.kecamatan.toLowerCase().includes("lainnya")
    ? formData.kecamatanCustom
    : formData.kecamatan || "";

  const finalKab = formData.kabupatenKotaCustom && formData.kabupatenKota.toLowerCase().includes("lainnya")
    ? formData.kabupatenKotaCustom
    : formData.kabupatenKota || "";

  const finalKelDomisili = formData.kelurahanDomisiliCustom && formData.kelurahanDomisili?.toLowerCase().includes("lainnya")
    ? formData.kelurahanDomisiliCustom
    : (formData.kelurahanDomisili || "");

  const finalKecDomisili = formData.kecamatanDomisiliCustom && formData.kecamatanDomisili?.toLowerCase().includes("lainnya")
    ? formData.kecamatanDomisiliCustom
    : (formData.kecamatanDomisili || "");

  const finalKabDomisili = formData.kabupatenKotaDomisiliCustom && formData.kabupatenKotaDomisili?.toLowerCase().includes("lainnya")
    ? formData.kabupatenKotaDomisiliCustom
    : (formData.kabupatenKotaDomisili || "");

  const finalProvDomisili = formData.provinsiDomisili || "";

  const finalHpr = formData.spesiesLain && formData.spesiesHPR === "Lainnya"
    ? formData.spesiesLain
    : formData.spesiesHPR || "";

  const updatedPatient: PatientMonitoringItem = {
    id_kasus,
    timestamp_submit: new Date().toLocaleString("id-ID"),
    waktuKejadian: formData.waktuKejadian || "",
    tanggalKejadian: formData.tanggalKejadian || tglKejadian,
    jamKejadian: formData.jamKejadian || "",
    tanggalBerkunjungFaskes: formData.tanggalBerkunjungFaskes || "",
    namaFaskes: formData.namaFaskes || "",
    sumberInfo: formData.sumberInfo || "",
    sumberLaporan: formData.sumberLaporan || "",
    alamatKejadian: formData.alamatKejadian || "",
    kelurahanKejadian: finalKel,
    kecamatanKejadian: finalKec,
    kabupatenKotaKejadian: finalKab,
    provinsiKejadian: formData.provinsi || "",
    kelurahanDomisili: finalKelDomisili,
    kecamatanDomisili: finalKecDomisili,
    kabupatenKotaDomisili: finalKabDomisili,
    provinsiDomisili: finalProvDomisili,
    namaKorban: formData.namaKorban || "",
    nikKorban: formData.nikKorban || existing?.nikKorban || "",
    umurKorban: formData.umurKorban || "",
    jkKorban: formData.jkKorban || "",
    alamatKorban: formData.alamatKorban || "",
    kontakKorban: formData.noHpKorban || "",
    noHpKorban: formData.noHpKorban || "",
    kelurahan: finalKelDomisili || finalKel,
    kecamatan: finalKecDomisili || finalKec,
    kabupatenKota: finalKabDomisili || finalKab,
    spesiesHPR: finalHpr,
    rasHewan: formData.ras || "",
    kondisiHewan: formData.kondisiHewan || "",
    pemilikHewan: formData.pemilikHewan || "",
    alamatPemilik: formData.alamatPemilik || "",
    kontakPemilik: formData.kontakPemilik || "",
    kondisiLuka: formData.kondisiLuka || "",
    lokasiLuka: formData.lokasiLuka || "",
    pertolonganPertama: formData.pertolonganPertama || "",
    detailPertolongan: formData.detailPertolongan || "",
    tindakanKasus: formData.tindakanKasus || "",
    tindakanHPR: formData.tindakanHPR || "",
    rekomendasi: formData.rekomendasi || "",
    statusPemantauan: existing?.statusPemantauan || "Dalam Pemantauan (Aktif)",
    statusHewanObservasi: existing?.statusHewanObservasi || "Sehat / Normal (Observasi)",
    hariObservasiKe:
      existing?.statusPemantauan === STATUS_SELESAI_OBSERVASI
        ? OBSERVATION_DAYS
        : (tglKejadian ? Math.min(OBSERVATION_DAYS, Math.max(0, diffDaysYmd(tglKejadian, getTodayWibYmd()))) : 0),
    tglMulaiObservasi: tglKejadian,
    tglSelesaiObservasi: tglSelesai,
    jadwalVAR: existing?.jadwalVAR || {
      dosis0: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
      dosis3: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
      dosis7: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" },
      dosis21: { tanggal: "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" }
    },
    riwayatLog: (existing?.catatanPerkembanganHarian && existing.catatanPerkembanganHarian !== "-")
      ? parseCatatanHarianString(existing.catatanPerkembanganHarian, tglKejadian, formData.pelaksanaNama || "", finalKel, formData.pelaksanaNIP || "")
      : (Array.isArray(existing?.riwayatLog) && existing.riwayatLog.length > 0
        ? deduplicateAndSortLogs(existing.riwayatLog)
        : []),
    catatanPerkembanganHarian: (() => {
      const incomingRaw = formData.catatanPerkembanganHarian;
      const incomingMeta = extractCorrectionMetadata(incomingRaw);
      const existingMeta = extractCorrectionMetadata(existing?.catatanPerkembanganHarian);
      const mergedUnlock =
        incomingMeta.unlock && (!existingMeta.unlock || incomingMeta.unlock.untilYmd >= existingMeta.unlock.untilYmd)
          ? incomingMeta.unlock
          : existingMeta.unlock;
      const mergedCorr = incomingMeta.lastCorrection || existingMeta.lastCorrection;
      const baseText =
        stripCorrectionMetadataTags(existing?.catatanPerkembanganHarian) ||
        stripCorrectionMetadataTags(incomingRaw) ||
        (existing?.riwayatLog && existing.riwayatLog.length > 0
          ? existing.riwayatLog
              .map((log: any, idx: number) =>
                `[${log.tanggal || `Hari ke-${log.hariKe || idx + 1}`}] ${log.petugasNama ? `(${log.petugasNama})` : ""} Kondisi: ${log.statusLuka || log.kondisiKorban || "-"}, Suhu: ${log.suhuTubuh ? (log.suhuTubuh.includes("°C") ? log.suhuTubuh : `${log.suhuTubuh} °C`) : "-"}, Hewan: ${log.kondisiHewan || "-"}, Tindakan: ${log.tindakanDilakukan || "-"}, Catatan: ${log.catatanKhusus || "-"}`
              )
              .join("\n\n")
          : "-");
      return applyCorrectionMetadata(baseText, {
        unlock: mergedUnlock,
        lastCorrection: mergedCorr
      });
    })(),
    petugasPJ: formData.pelaksanaNama || existing?.petugasPJ || "",
    nipPJ: formData.pelaksanaNIP || existing?.nipPJ || "",
    lastUpdated: new Date().toLocaleString("id-ID"),
    fullData: {
      ...formData,
      kelurahanDomisili: finalKelDomisili,
      kecamatanDomisili: finalKecDomisili,
      kabupatenKotaDomisili: finalKabDomisili,
      provinsiDomisili: finalProvDomisili,
      catatanPerkembanganHarian: (() => {
        const incomingRaw = formData.catatanPerkembanganHarian;
        const incomingMeta = extractCorrectionMetadata(incomingRaw);
        const existingMeta = extractCorrectionMetadata(existing?.catatanPerkembanganHarian);
        const mergedUnlock =
          incomingMeta.unlock && (!existingMeta.unlock || incomingMeta.unlock.untilYmd >= existingMeta.unlock.untilYmd)
            ? incomingMeta.unlock
            : existingMeta.unlock;
        const mergedCorr = incomingMeta.lastCorrection || existingMeta.lastCorrection;
        const baseText =
          stripCorrectionMetadataTags(existing?.catatanPerkembanganHarian) ||
          stripCorrectionMetadataTags(incomingRaw) ||
          "";
        return applyCorrectionMetadata(baseText, {
          unlock: mergedUnlock,
          lastCorrection: mergedCorr
        });
      })()
    }
  };

  upsertPatient(updatedPatient);
  return updatedPatient;
}

/**
 * Sinkronisasi Komprehensif: Mengambil seluruh baris data dari Google Spreadsheet / Google Apps Script
 * dan menggabungkannya secara cerdas ke daftar pasien pemantauan lokal tanpa merusak log yang sudah dicatat.
 */
export async function syncPatientsFromGoogleSheets(
  webAppUrl?: string
): Promise<{ success: boolean; total: number; added: number; updated: number; message: string; networkError?: boolean }> {
  const offlineQueue = getOfflineQueue().filter((q) => q.status === "pending" || q.status === "failed");
  let localAdded = 0;

  const cleanUrl = (webAppUrl || getWebAppUrl() || "").trim();
  const sheetConfig = getSavedSheetConfig();
  const spreadsheetId = (sheetConfig?.spreadsheetId || DEFAULT_SPREADSHEET_ID).trim();

  let rows: any[] = [];
  let sourceNote = "";
  let networkError = false;

  // 1. Strategi A: Baca langsung dari Google Spreadsheet via GViz Query / CSV
  try {
    const directRes = await fetchDirectGoogleSheetRows(spreadsheetId, [
      "Data Laporan GHPR",
      "Laporan PE GHPR",
      "Sheet1",
      ""
    ]);

    if (directRes.success && directRes.rows.length > 0) {
      rows = directRes.rows;
      sourceNote = `Google Spreadsheet Tab ${directRes.sheetUsed || "Utama"}`;
    } else if (!directRes.success) {
      networkError = true;
    }
  } catch (eDirect) {
    networkError = true;
    console.warn("Direct sheet read notice:", eDirect);
  }

  // 2. Strategi B: Fallback membaca melalui GET ?action=read pada Apps Script Web App jika tersedia
  if (rows.length === 0 && cleanUrl) {
    try {
      const fetchUrl = `${cleanUrl}${cleanUrl.includes("?") ? "&" : "?"}action=read&_t=${Date.now()}`;
      const res = await fetch(fetchUrl, {
        method: "GET",
        headers: { Accept: "application/json" }
      });

      if (res.ok) {
        const data = await res.json();
        const gasRows = Array.isArray(data) ? data : (data && Array.isArray(data.data) ? data.data : []);
        networkError = false;
        if (gasRows.length > 0) {
          rows = gasRows;
          sourceNote = "Google Apps Script Web App";
        }
      } else {
        networkError = true;
      }
    } catch (eGas) {
      networkError = true;
      console.warn("Apps Script fetch notice:", eGas);
    }
  }

  try {
    let sheetAdded = 0;
    let sheetUpdated = 0;
    const dismissedSet = new Set(getDismissedPatientIds().map((id) => id.trim().toLowerCase()));
    const latestPatients = getAllPatients();

    // Jika ada baris data yang berhasil ditarik dari Google Spreadsheet / Apps Script
    if (rows.length > 0) {
      const syncedPatients: PatientMonitoringItem[] = [];
      const rowIdSet = new Set<string>();
      const rowNameSet = new Set<string>();

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const r = rows[rIdx];
        const rd = r.rowData || r;

        // Deteksi apakah baris ini mengalami pergeseran kolom (misal format legacy 12 kolom uji coba / sheet belum terformat)
        const col0Val = String(rd["id_kasus"] || rd["col_0"] || "").trim();
        const col1Val = String(rd["Waktu Submit"] || rd["timestamp_submit"] || rd["col_1"] || "").trim();
        const col2Val = String(rd["Waktu Kejadian"] || rd["waktuKejadian"] || rd["col_2"] || "").trim();

        const isCol0Date = /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/.test(col0Val) || /^\d{4}[\/\-]\d{2}[\/\-]\d{2}/.test(col0Val);
        const isCol1Id = /^(TEST|GHPR|ID|KASUS)/i.test(col1Val) || (col1Val.length > 5 && !col1Val.includes(" ") && !col1Val.includes("/"));
        const isShiftedRow = isCol0Date && isCol1Id;

        let sId = "";
        let waktuSubmit = "";
        let tglKejadian = "";
        let tglSelesai = "";
        let nama = "";
        let umur = "-";
        let jk = "Laki-laki";
        let alamat = "-";
        let noHp = "-";
        let kelurahan = "Sananwetan";
        let spesiesHPR = "Anjing";
        let kondisiLuka = "Kategori 2";
        let kondisiHewan = "Dalam Observasi";
        let statusPemantauan = "Dalam Pemantauan (Aktif)";
        let petugasPJ = "Widodo Suprianto A.Md.Kep";
        let nipPJ = "197606252009011007";
        let rekomendasi = "Observasi harian kondisi korban dan hewan.";
        let rawId = "";
        let rawJam = "";
        let alamatKejadian = "";
        let kelurahanKejadian = "Sananwetan";
        let kecamatanKejadian = "Sananwetan";
        let kabupatenKotaKejadian = "Kota Blitar";
        let provinsiKejadian = "Jawa Timur";
        let rawAlamatKorban = "";
        let kelurahanDomisili = "";
        let kecamatanDomisili = "";
        let kabupatenKotaDomisili = "";
        let provinsiDomisili = "Jawa Timur";

        if (isShiftedRow) {
          // Format shifted 12-kolom: [0: Waktu, 1: ID, 2: Nama, 3: AlamatKejadian, 4: Umur, 5: JK, 6: AlamatKorban, 7: NoHP, 8: Kelurahan, 9: Spesies, 10: Luka, 11: Status]
          rawId = col1Val;
          sId = col1Val;
          waktuSubmit = col0Val;
          tglKejadian = normalizeDateToIso(col0Val);
          tglSelesai = normalizeDateToIso(tglKejadian, 14);
          nama = col2Val || "Uji Coba Sistem";
          umur = String(rd["kelurahan"] || rd["col_4"] || "30 Tahun").trim();
          jk = String(rd["Kelurahan"] || rd["col_5"] || "Laki-laki").trim();
          alamat = String(rd["Kecamatan"] || rd["col_6"] || "Kota Blitar").trim();
          noHp = String(rd["Kabupaten/Kota"] || rd["col_7"] || "-").trim();
          kelurahan = String(rd["Provinsi"] || rd["col_8"] || "Sananwetan").trim();
          spesiesHPR = String(rd["Sumber Informasi"] || rd["col_9"] || "Anjing").trim();
          kondisiLuka = String(rd["Kronologi Kejadian"] || rd["col_10"] || "Kategori 2").trim();
          statusPemantauan = String(rd["spesiesHPR"] || rd["col_11"] || "Dalam Pemantauan (Aktif)").trim();
          alamatKejadian = alamat;
          kelurahanKejadian = kelurahan;
          kecamatanKejadian = "Sananwetan";
          kabupatenKotaKejadian = "Kota Blitar";
          provinsiKejadian = "Jawa Timur";
          rawAlamatKorban = alamat;
          kelurahanDomisili = kelurahan;
          kecamatanDomisili = "Sananwetan";
          kabupatenKotaDomisili = "Kota Blitar";
          provinsiDomisili = "Jawa Timur";
        } else {
          // Ekstraksi multi-kolom cerdas & toleran menggunakan getFieldFromRow
          rawId = getFieldFromRow(rd, [
            "id_kasus",
            "ID Kasus",
            "Id Kasus",
            "ID",
            "id",
            "No Kasus",
            "No. Kasus",
            "Kode Kasus",
            "col_0"
          ], r.id_kasus || "");

          nama = getFieldFromRow(rd, [
            "Nama Korban",
            "namaKorban",
            "Nama Pasien",
            "Nama Lengkap Korban",
            "Nama Korban/Pasien",
            "Nama Korban / Pasien",
            "Nama Penderita",
            "Nama",
            "col_21"
          ], r.namaKorban || "Tanpa Nama").trim();

          // Jika baris benar-benar kosong (tidak ada nama dan tidak ada ID), lewati
          if ((!nama || nama === "Tanpa Nama") && !rawId) continue;

          const rawWaktuKej = getFieldFromRow(rd, [
            "Waktu Kejadian",
            "waktuKejadian",
            "Waktu kejadian",
            "Waktu / Tanggal Kejadian",
            "Waktu dan Tempat Kejadian",
            "Waktu & Tempat Kejadian",
            "col_2"
          ], "");

          const rawTglCol52 = getFieldFromRow(rd, [
            "Tanggal Kejadian",
            "tanggalKejadian",
            "Tanggal kejadian",
            "tanggal kejadian",
            "Tanggal Gigitan",
            "tanggal gigitan",
            "Tgl Kejadian",
            "tgl kejadian",
            "Tgl Gigitan",
            "col_51"
          ], "");

          const rawJamCol53 = getFieldFromRow(rd, [
            "Jam Kejadian",
            "jamKejadian",
            "Jam",
            "Pukul",
            "col_52"
          ], "");

          const splitWaktu = splitDateAndTime(rawWaktuKej);
          const splitTgl52 = splitDateAndTime(rawTglCol52);
          const splitJam53 = splitDateAndTime(rawJamCol53);

          const resolvedTgl = splitTgl52.date || splitWaktu.date || "";
          rawJam = (splitJam53.time || (rawJamCol53 && rawJamCol53 !== "-" ? String(rawJamCol53).trim() : "") || splitTgl52.time || splitWaktu.time || "").trim();

          tglKejadian = resolvedTgl ? normalizeDateToIso(resolvedTgl) : "";
          tglSelesai = tglKejadian ? normalizeDateToIso(tglKejadian, 14) : "";

          // Jika ID kasus di baris spreadsheet kosong, buat ID stabil berdasarkan tanggal dan nama
          sId = rawId ? String(rawId).trim() : "";
          if (!sId) {
            const cleanNameCode = (nama && nama !== "Tanpa Nama")
              ? nama.replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase()
              : `ROW${rIdx + 1}`;
            sId = `GHPR-${(tglKejadian || "00000000").replace(/-/g, "")}-${cleanNameCode}`;
          }

          waktuSubmit = String(
            getFieldFromRow(rd, ["Waktu Submit", "timestamp_submit", "Timestamp", "col_1"], r.waktuSubmit || "")
          );

          // 1. Lokasi Tempat Kejadian (TKP)
          alamatKejadian = String(getFieldFromRow(rd, [
            "Alamat Kejadian",
            "alamatKejadian",
            "Lokasi Kejadian",
            "Tempat Kejadian",
            "Alamat Lokasi Kejadian",
            "col_3"
          ], "")).trim();

          kelurahanKejadian = String(getFieldFromRow(rd, [
            "Kelurahan Kejadian",
            "kelurahanKejadian",
            "Kelurahan TKP",
            "Kelurahan Lokasi Kejadian",
            "Kelurahan Tempat Kejadian",
            "Kelurahan",
            "col_4"
          ], "")).trim();

          kecamatanKejadian = String(getFieldFromRow(rd, [
            "Kecamatan Kejadian",
            "kecamatanKejadian",
            "Kecamatan TKP",
            "Kecamatan Lokasi Kejadian",
            "Kecamatan",
            "col_5"
          ], "")).trim();

          kabupatenKotaKejadian = String(getFieldFromRow(rd, [
            "Kabupaten/Kota Kejadian",
            "kabupatenKotaKejadian",
            "Kab/Kota Kejadian",
            "Kabupaten Kejadian",
            "Kota Kejadian",
            "Kabupaten/Kota",
            "col_6"
          ], "")).trim();

          provinsiKejadian = String(getFieldFromRow(rd, [
            "Provinsi Kejadian",
            "provinsiKejadian",
            "Provinsi",
            "col_7"
          ], "")).trim();

          // 2. Alamat & Wilayah Domisili Korban (Kolom 48-51, TIDAK BOLEH diisi kelurahan kejadian bila kosong!)
          rawAlamatKorban = String(getFieldFromRow(rd, [
            "Alamat Korban",
            "alamatKorban",
            "Alamat Domisili Korban",
            "Alamat Domisili",
            "Alamat Tempat Tinggal",
            "Alamat",
            "col_24"
          ], "")).trim();

          kelurahanDomisili = String(getFieldFromRow(rd, [
            "Kelurahan Domisili",
            "kelurahanDomisili",
            "Kelurahan domisili korban",
            "Kelurahan Domisili Korban",
            "Kelurahan Korban",
            "Kelurahan Tempat Tinggal",
            "Kelurahan domisili",
            "Desa Domisili",
            "kelurahan_domisili",
            "col_47"
          ], "")).trim();

          kecamatanDomisili = String(getFieldFromRow(rd, [
            "Kecamatan Domisili",
            "kecamatanDomisili",
            "Kecamatan domisili korban",
            "Kecamatan Domisili Korban",
            "Kecamatan Korban",
            "Kecamatan Tempat Tinggal",
            "Kecamatan domisili",
            "kecamatan_domisili",
            "col_48"
          ], "")).trim();

          kabupatenKotaDomisili = String(getFieldFromRow(rd, [
            "Kabupaten/Kota Domisili",
            "kabupatenKotaDomisili",
            "Kab kota korban",
            "Kab/Kota Korban",
            "Kab/Kota Domisili Korban",
            "Kab/Kota domisili",
            "Kabupaten/Kota Korban",
            "Kabupaten/Kota Domisili Korban",
            "Kabupaten Kota Domisili",
            "Kab kota domisili",
            "kab_kota_korban",
            "col_49"
          ], "")).trim();

          provinsiDomisili = String(getFieldFromRow(rd, [
            "Provinsi Domisili",
            "provinsiDomisili",
            "Provinsi domisili korban",
            "Provinsi Domisili Korban",
            "Provinsi Korban",
            "Provinsi domisili",
            "col_50"
          ], "")).trim();

          // Kelurahan display/filter utama: utamakan kelurahanDomisili; jika kosong tetap tampilkan kejadian untuk label tapi field kelurahanDomisili tetap ""
          kelurahan = (kelurahanDomisili || kelurahanKejadian || "").trim();
          alamat = rawAlamatKorban !== "-" && rawAlamatKorban !== "" ? rawAlamatKorban : (alamatKejadian || "");

          kondisiLuka = getFieldFromRow(rd, [
            "Kondisi Luka",
            "kondisiLuka",
            "kondisi Luka",
            "Derajat Luka",
            "Status Luka",
            "col_27"
          ], "");

          kondisiHewan = getFieldFromRow(rd, [
            "Kondisi Hewan Saat Ini",
            "kondisiHewan",
            "Kondisi Hewan",
            "Status Hewan",
            "col_15"
          ], "");

          spesiesHPR = getFieldFromRow(rd, [
            "Spesies HPR",
            "spesies_final",
            "spesiesHPR",
            "Jenis Hewan",
            "Hewan",
            "col_10"
          ], "");

          petugasPJ = getFieldFromRow(rd, [
            "Pelaksana (Petugas)",
            "pelaksanaNama",
            "Petugas PJ",
            "Petugas",
            "Pelaksana",
            "col_35"
          ], "");

          nipPJ = getFieldFromRow(rd, [
            "NIP Pelaksana",
            "pelaksanaNIP",
            "NIP",
            "nip",
            "col_36"
          ], "");

          rekomendasi = getFieldFromRow(rd, [
            "Rekomendasi",
            "rekomendasi",
            "col_31"
          ], "");

          noHp = getFieldFromRow(rd, [
            "No HP Korban",
            "noHpKorban",
            "kontakKorban",
            "Kontak",
            "No HP",
            "Telepon",
            "col_22"
          ], "");

          umur = getFieldFromRow(rd, [
            "Umur Korban",
            "umurKorban",
            "Umur",
            "Usia",
            "col_23"
          ], "");

          jk = getFieldFromRow(rd, [
            "Jenis Kelamin Korban",
            "jkKorban",
            "Jenis Kelamin",
            "JK",
            "col_25"
          ], "");

          statusPemantauan = getFieldFromRow(rd, [
            "Status Pemantauan",
            "statusPemantauan",
            "Status",
            "col_37"
          ], "Dalam Pemantauan (Aktif)");
        }

        const rawTanggalBerkunjungFaskes = String(getFieldFromRow(rd, [
          "Tanggal Berkunjung ke Faskes",
          "Tanggal Berkunjung Faskes",
          "tanggalBerkunjungFaskes",
          "Tgl berkunjung difaskes",
          "Tgl berkunjung di faskes",
          "Tgl berkunjung faskes",
          "Tgl berkunjung ke faskes",
          "Tanggal berkunjung difaskes",
          "Tanggal berkunjung di faskes",
          "Tanggal Berkunjung",
          "Tgl Berkunjung",
          "Tanggal Faskes",
          "Tgl Kunjungan Faskes",
          "Tgl Kunjung Faskes",
          "col_53"
        ], "")).trim();

        const rawNamaFaskes = String(getFieldFromRow(rd, [
          "Nama Faskes",
          "namaFaskes",
          "Faskes",
          "Fasilitas Kesehatan",
          "Nama Fasilitas Kesehatan",
          "Puskesmas/Faskes",
          "col_54"
        ], "")).trim();

        const rawSumberLaporan = String(getFieldFromRow(rd, [
          "Sumber Laporan",
          "sumberLaporan",
          "sumber_laporan",
          "Sumber laporan",
          "sumber lap",
          "col_55"
        ], "")).trim();

        // Ekstraksi data pemantauan kolom 38-47 & kolom baru 56-76
        const rawHariObsStr = getFieldFromRow(rd, [
          "Hari Observasi",
          "hariObservasi",
          "hariObservasiKe",
          "hari_observasi",
          "col_38"
        ], "");
        const rawHariObs = rawHariObsStr !== "" && rawHariObsStr !== "-" ? (Number(rawHariObsStr) || 0) : 0;
        const rawStatusHewanObs = getFieldFromRow(rd, ["Status Hewan Observasi", "statusHewanObservasi", "col_39"], "");
        const rawVar0 = getFieldFromRow(rd, ["Jadwal VAR Dosis 0", "jadwalVAR_0", "col_40"], "");
        const rawVar3 = getFieldFromRow(rd, ["Jadwal VAR Dosis 3", "jadwalVAR_3", "col_41"], "");
        const rawVar7 = getFieldFromRow(rd, ["Jadwal VAR Dosis 7", "jadwalVAR_7", "col_42"], "");
        const rawVar21 = getFieldFromRow(rd, ["Jadwal VAR Dosis 21", "jadwalVAR_21", "col_43"], "");
        const rawCatatanLog = getFieldFromRow(rd, [
          "Catatan Perkembangan Harian",
          "catatanPerkembanganHarian",
          "Catatan Harian",
          "Riwayat Pemantauan",
          "Catatan Kronologis",
          "col_44"
        ], "");
        const rawPJMonitoring = getFieldFromRow(rd, ["Petugas PJ Monitoring", "petugasPJMonitoring", "col_45"], "");
        const rawLastUpd = getFieldFromRow(rd, ["Terakhir Diperbarui", "lastUpdated", "col_46"], "");

        // Kolom baru 57 - 76
        const rawAsalHewan = getFieldFromRow(rd, ["Asal Hewan", "asalHewan", "col_56"], "");
        const rawBiosekuriti = getFieldFromRow(rd, ["Biosekuriti", "Biosekuriti Kandang", "Biosecurity", "Biosecurity Kandang", "biosekuriti", "col_57"], "");
        const rawPakan = getFieldFromRow(rd, ["Pakan", "pakan", "col_58"], "");
        const rawSumberAir = getFieldFromRow(rd, ["Sumber Air", "sumberAir", "col_59"], "");
        const rawDetailPertolongan = getFieldFromRow(rd, ["Detail Pertolongan", "detailPertolongan", "col_64"], "");
        const rawTindakanHPR = getFieldFromRow(rd, ["Tindakan terhadap HPR", "tindakanHPR", "col_65"], "");
        const rawTindakanMasyarakat = getFieldFromRow(rd, ["Tindakan Masyarakat", "tindakanMasyarakat", "col_66"], "");
        const rawFotoDokumentasi = getFieldFromRow(rd, ["Foto Dokumentasi", "fotoDokumentasi", "foto", "col_67"], "");
        const rawNikKorban = getFieldFromRow(rd, ["NIK Korban", "nikKorban", "NIK", "col_68"], "");
        const rawNipPJMonitoring = getFieldFromRow(rd, ["NIP PJ Monitoring", "nipPJMonitoring", "col_69"], "");
        const rawSuhuTubuhTerkini = getFieldFromRow(rd, ["Suhu Tubuh Terkini", "suhuTubuhTerkini", "Suhu Tubuh", "col_70"], "");
        const rawTanggalPemantauan = getFieldFromRow(rd, ["Tanggal Pemantauan", "tanggalPemantauan", "Tgl Pemantauan", "col_71"], "");
        const rawTanggalObservasi = getFieldFromRow(rd, ["Tanggal Observasi", "tanggalObservasi", "Tgl Observasi", "col_72"], "");
        const rawHariPemantauanStr = getFieldFromRow(rd, ["Hari Pemantauan", "hariPemantauan", "col_73"], "");
        const rawTandaTanganUrl = getFieldFromRow(rd, ["Tanda Tangan URL", "tandaTanganUrl", "col_74"], "");
        const rawJenisTandaTangan = getFieldFromRow(rd, ["Jenis Tanda Tangan", "jenisTandaTangan", "col_75"], "");

        const sIdLower = sId.toLowerCase();
        const sNamaLower = nama.toLowerCase();

        if (dismissedSet.has(sIdLower)) continue;

        rowIdSet.add(sIdLower);
        if (sNamaLower && sNamaLower !== "tanpa nama") {
          rowNameSet.add(sNamaLower);
        }

        // Helper fungsi parsing dosis VAR dari spreadsheet (ambil lokasi setelah "-", keterangan setelah "| Ket:")
        const parseSpreadsheetVarDose = (
          rawText: string,
          existingDose?: VarDoseItem,
          defaultDate?: string
        ): VarDoseItem => {
          const clean = (rawText || "").trim();
          if (!clean || clean === "-") {
            return existingDose || { tanggal: defaultDate || "", status: "Belum Diberikan", lokasiPemberian: "", keterangan: "" };
          }

          // Pisahkan keterangan "| Ket: ..." jika ada
          let mainPart = clean;
          let keterangan = "";
          const ketMatch = clean.match(/\s*\|\s*Ket(?:erangan)?\s*:\s*(.*)$/i);
          if (ketMatch) {
            mainPart = clean.slice(0, ketMatch.index).trim();
            keterangan = ketMatch[1].trim();
            if (keterangan === "-") keterangan = "";
          }

          const lower = mainPart.toLowerCase();
          let status: "Belum Diberikan" | "Terjadwal" | "Sudah Diberikan" | "Tidak Perlu" = "Belum Diberikan";
          let recognizedStatus = false;
          if (lower.includes("sudah") || lower.includes("diberikan")) {
            status = "Sudah Diberikan";
            recognizedStatus = true;
          } else if (lower.includes("terjadwal") || lower.includes("jadwal")) {
            status = "Terjadwal";
            recognizedStatus = true;
          } else if (lower.includes("tidak perlu") || lower.includes("batal")) {
            status = "Tidak Perlu";
            recognizedStatus = true;
          } else if (lower.includes("belum")) {
            status = "Belum Diberikan";
            recognizedStatus = true;
          } else if (existingDose?.status) {
            status = existingDose.status;
          }

          const dateMatch = mainPart.match(/\d{4}-\d{2}-\d{2}/) || mainPart.match(/\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/);
          const tanggal = dateMatch ? normalizeDateToIso(dateMatch[0]) : (existingDose?.tanggal || defaultDate || "");

          // Ambil lokasiPemberian dari teks setelah " - " (tanpa hardcoded Puskesmas Sananwetan)
          let lokasiPemberian = "";
          const locIdx = mainPart.indexOf(" - ");
          if (locIdx !== -1) {
            lokasiPemberian = mainPart.slice(locIdx + 3).trim();
            if (lokasiPemberian === "-") lokasiPemberian = "";
          } else if (existingDose?.lokasiPemberian) {
            lokasiPemberian = existingDose.lokasiPemberian;
          }

          // Jika format lama tidak dikenali, simpan teks asli ke keterangan agar tidak hilang
          if (!ketMatch && !recognizedStatus && !dateMatch && locIdx === -1) {
            keterangan = clean;
          }

          return {
            tanggal,
            status,
            lokasiPemberian,
            keterangan
          };
        };

        // Helper fungsi resolusi Pertolongan Pertama (Mendukung multi-pilihan & kolom baru 61-64)
        const resolvePertolonganPertamaFromRow = (fallback: string = ""): {
          text: string;
          cuciKurang: string;
          cuciLebih: string;
          varDosis1: string;
          sar: string;
        } => {
          const mainVal = String(getFieldFromRow(rd, ["Pertolongan Pertama", "pertolonganPertama", "col_29"], "")).trim();
          const cKurang = String(getFieldFromRow(rd, ["Cuci luka < 12 jam", "Cuci Luka < 12 Jam", "cuciLukaKurang12Jam", "< 12 jam", "col_60"], "")).trim();
          const cLebih = String(getFieldFromRow(rd, ["Cuci luka > 12 jam", "Cuci Luka > 12 Jam", "cuciLukaLebih12Jam", "> 12 jam", "col_61"], "")).trim();
          const cVar1 = String(getFieldFromRow(rd, ["VAR Dosis 1", "Var dosis 1, 1 dosis dan 1 dosis", "Var Dosis 1", "varDosis1", "col_62"], "")).trim();
          const cSar = String(getFieldFromRow(rd, ["SAR", "Serum Anti Rabies", "sar", "col_63"], "")).trim();

          const collected: string[] = [];
          if ((cKurang && cKurang !== "-" && !cKurang.toLowerCase().startsWith("tidak")) || mainVal.includes("< 12") || mainVal.includes("<12") || mainVal.toLowerCase().includes("kurang 12")) {
            collected.push("Cuci luka < 12 jam");
          }
          if ((cLebih && cLebih !== "-" && !cLebih.toLowerCase().startsWith("tidak")) || mainVal.includes("> 12") || mainVal.includes(">12") || mainVal.toLowerCase().includes("lebih 12")) {
            collected.push("Cuci luka > 12 jam");
          }
          if ((cVar1 && cVar1 !== "-" && !cVar1.toLowerCase().startsWith("tidak")) || mainVal.toLowerCase().includes("var dosis 1") || mainVal.toLowerCase().includes("1 dosis dan 1 dosis") || (mainVal.toLowerCase().includes("var") && mainVal.toLowerCase().includes("1 dosis"))) {
            collected.push("Var dosis 1, 1 dosis dan 1 dosis");
          }
          if ((cSar && cSar !== "-" && !cSar.toLowerCase().startsWith("tidak")) || /\bSAR\b/i.test(mainVal) || mainVal.toLowerCase().includes("serum anti rabies")) {
            collected.push("SAR");
          }

          let resText = mainVal;
          if (collected.length > 0) {
            resText = collected.join(", ");
          } else if (!resText || resText === "-") {
            resText = fallback || "Tidak Dilakukan";
          }

          return {
            text: resText,
            cuciKurang: collected.includes("Cuci luka < 12 jam") ? "Ya" : "-",
            cuciLebih: collected.includes("Cuci luka > 12 jam") ? "Ya" : "-",
            varDosis1: collected.includes("Var dosis 1, 1 dosis dan 1 dosis") ? "Ya" : "-",
            sar: collected.includes("SAR") ? "Ya" : "-"
          };
        };

        // Cari apakah pasien sudah pernah tercatat sebelumnya (berdasarkan ID Kasus yang pasti, atau jika ID kosong dicocokkan nama)
        const existingIdx = latestPatients.findIndex((p) => {
          const matchId = (p.id_kasus || "").trim().toLowerCase() === sIdLower;
          const matchNama = !rawId && sNamaLower && sNamaLower !== "tanpa nama" && (p.namaKorban || "").trim().toLowerCase() === sNamaLower;
          return matchId || matchNama;
        });

        // Cek apakah sudah ada di syncedPatients yang sedang disusun agar tidak ganda
        const alreadyInSyncedIdx = syncedPatients.findIndex((sp) => {
          const matchId = (sp.id_kasus || "").trim().toLowerCase() === sIdLower;
          const matchNama = !rawId && sNamaLower && sNamaLower !== "tanpa nama" && (sp.namaKorban || "").trim().toLowerCase() === sNamaLower;
          return matchId || matchNama;
        });

        if (existingIdx >= 0) {
          const ex = latestPatients[existingIdx];

          const mergedVar0 = parseSpreadsheetVarDose(rawVar0, ex.jadwalVAR?.dosis0, tglKejadian);
          const mergedVar3 = parseSpreadsheetVarDose(rawVar3, ex.jadwalVAR?.dosis3, normalizeDateToIso(tglKejadian, 3));
          const mergedVar7 = parseSpreadsheetVarDose(rawVar7, ex.jadwalVAR?.dosis7, normalizeDateToIso(tglKejadian, 7));
          const mergedVar21 = parseSpreadsheetVarDose(rawVar21, ex.jadwalVAR?.dosis21, normalizeDateToIso(tglKejadian, 21));

          const currentLocalLogs = Array.isArray(ex.riwayatLog) ? ex.riwayatLog.filter(l => l && !l.id?.startsWith("log-default")) : [];
          let parsedFromSheet: MonitoringDailyLog[] = [];
          if (rawCatatanLog && rawCatatanLog !== "-" && rawCatatanLog.trim().length > 0) {
            parsedFromSheet = parseCatatanHarianString(
              rawCatatanLog,
              tglKejadian,
              rawPJMonitoring && rawPJMonitoring !== "-" ? rawPJMonitoring : (ex.petugasPJ || "Petugas Puskesmas"),
              kelurahan && kelurahan !== "-" ? kelurahan : (ex.kelurahan || "Sananwetan"),
              nipPJ !== "-" ? nipPJ : (ex.nipPJ || "-")
            );
          }

          // Sinkronisasi catatan perkembangan harian:
          // 1. Jika spreadsheet memiliki Catatan Perkembangan Harian, jadikan data spreadsheet sebagai acuan utama
          //    dan gabungkan dengan local logs via deduplikasi cerdas (1 entri per hari)
          // 2. Jika di spreadsheet kosong / dihapus, dan tidak ada pending offline queue, jadikan kosong
          const hasPendingOffline = offlineQueue.some((q) => q.caseId === ex.id_kasus);
          let mergedLogs: MonitoringDailyLog[] = [];
          let combinedCatatanText = "-";

          if (parsedFromSheet.length > 0) {
            mergedLogs = deduplicateAndSortLogs([...parsedFromSheet, ...currentLocalLogs]);
            combinedCatatanText = rawCatatanLog;
          } else if (rawCatatanLog === "" || rawCatatanLog === "-") {
            if (hasPendingOffline && currentLocalLogs.length > 0) {
              mergedLogs = deduplicateAndSortLogs(currentLocalLogs);
              combinedCatatanText = mergedLogs.map((log: any, idx: number) => {
                const tglStr = log.tanggal || `Hari ke-${log.hariKe || idx + 1}`;
                const suhuStr = log.suhuTubuh ? (log.suhuTubuh.includes("°C") ? log.suhuTubuh : `${log.suhuTubuh} °C`) : "-";
                const petStr = log.petugasNama ? `(${log.petugasNama})` : "";
                return `[${tglStr}] ${petStr} Kondisi: ${log.kondisiKorban || log.statusLuka || "-"}, Suhu: ${suhuStr}, Hewan: ${log.kondisiHewan || "-"}, Tindakan: ${log.tindakanDilakukan || "-"}, Catatan: ${log.catatanKhusus || "-"}`;
              }).join("\n\n");
            } else {
              mergedLogs = [];
              combinedCatatanText = "-";
            }
          } else {
            mergedLogs = currentLocalLogs;
            combinedCatatanText = rawCatatanLog || "-";
          }

          // Pertahankan tag metadata [BUKA_KUNCI|...] dan [KOREKSI_TERAKHIR|...] dari Sheet maupun lokal
          const sheetMeta = extractCorrectionMetadata(rawCatatanLog);
          const localMeta = extractCorrectionMetadata(ex.catatanPerkembanganHarian);
          const finalUnlock =
            sheetMeta.unlock && (!localMeta.unlock || sheetMeta.unlock.untilYmd >= localMeta.unlock.untilYmd)
              ? sheetMeta.unlock
              : localMeta.unlock;
          const finalCorr = sheetMeta.lastCorrection || localMeta.lastCorrection;
          if (finalUnlock || finalCorr) {
            combinedCatatanText = applyCorrectionMetadata(combinedCatatanText, {
              unlock: finalUnlock,
              lastCorrection: finalCorr
            });
          }

          const resolvedHariObs = rawHariObsStr !== "" && rawHariObsStr !== "-"
            ? rawHariObs
            : (ex.hariObservasiKe || 0);
          const combinedWaktuKej = tglKejadian ? (rawJam ? `${tglKejadian} ${rawJam}` : tglKejadian) : (ex.waktuKejadian || "");

          // Susun fullData lengkap dari baris spreadsheet (kolom 1-76)
          const fullDataFromSheet: Partial<FormGHPRData> = {
            waktuKejadian: combinedWaktuKej,
            tanggalKejadian: tglKejadian || ex.tanggalKejadian || "",
            jamKejadian: rawJam || ex.jamKejadian || "",
            tanggalBerkunjungFaskes: rawTanggalBerkunjungFaskes || ex.tanggalBerkunjungFaskes || ex.fullData?.tanggalBerkunjungFaskes || "",
            namaFaskes: rawNamaFaskes || ex.namaFaskes || ex.fullData?.namaFaskes || "",
            alamatKejadian: alamatKejadian || ex.alamatKejadian || "",
            kelurahan: kelurahanKejadian || ex.kelurahanKejadian || "",
            kelurahanCustom: "",
            kecamatan: kecamatanKejadian || ex.kecamatanKejadian || "",
            kecamatanCustom: "",
            kabupatenKota: kabupatenKotaKejadian || ex.kabupatenKotaKejadian || "",
            provinsi: provinsiKejadian || ex.provinsiKejadian || "",
            sumberInfo: String(getFieldFromRow(rd, ["Sumber Informasi", "sumberInfo", "col_8"], ex.sumberInfo || "")),
            kronologi: String(getFieldFromRow(rd, ["Kronologi Kejadian", "kronologi", "Kronologi", "col_9"], ex.fullData?.kronologi || "")),
            spesiesHPR: spesiesHPR || ex.spesiesHPR || "",
            spesiesLain: String(getFieldFromRow(rd, ["Spesies Lain", "spesiesLain"], "")),
            ras: String(getFieldFromRow(rd, ["Ras Hewan", "rasHewan", "ras", "col_11"], ex.rasHewan || "")),
            jkHewan: String(getFieldFromRow(rd, ["Jenis Kelamin Hewan", "jkHewan", "col_12"], ex.fullData?.jkHewan || "")),
            umurHewan: (() => {
              const rawH = String(getFieldFromRow(rd, ["Umur Hewan", "umurHewan", "col_13"], ex.fullData?.umurHewan || "")).trim();
              if (!rawH || rawH === "-") return "";
              const mH = rawH.match(/^(\d+(?:[.,]\d+)?)/);
              return mH ? mH[1] : rawH.replace(/[^\d.,]/g, "").trim();
            })(),
            satuanUmur: (() => {
              const rawH = String(getFieldFromRow(rd, ["Umur Hewan", "umurHewan", "col_13"], "")).trim();
              if (rawH.toLowerCase().includes("bulan")) return "Bulan";
              if (rawH.toLowerCase().includes("hari")) return "Hari";
              return String(getFieldFromRow(rd, ["Satuan Umur", "satuanUmur"], ex.fullData?.satuanUmur || "Tahun"));
            })(),
            metodePelihara: String(getFieldFromRow(rd, ["Metode Pemeliharaan", "metodePelihara", "col_14"], ex.fullData?.metodePelihara || "")),
            asalHewan: rawAsalHewan || ex.asalHewan || ex.fullData?.asalHewan || "",
            pakan: rawPakan || ex.pakan || ex.fullData?.pakan || "",
            biosekuriti: rawBiosekuriti || ex.biosekuriti || ex.fullData?.biosekuriti || "",
            sumberAir: rawSumberAir || ex.sumberAir || ex.fullData?.sumberAir || "",
            kondisiHewan: kondisiHewan && kondisiHewan !== "-" ? kondisiHewan : ex.kondisiHewan,
            pemilikHewan: String(getFieldFromRow(rd, ["Nama Pemilik", "pemilikHewan", "col_18"], ex.pemilikHewan || "")),
            alamatPemilik: String(getFieldFromRow(rd, ["Alamat Pemilik", "alamatPemilik", "col_19"], ex.alamatPemilik || "")),
            kontakPemilik: String(getFieldFromRow(rd, ["Kontak Pemilik", "kontakPemilik", "col_20"], ex.kontakPemilik || "")),
            riwayatVaksin: String(getFieldFromRow(rd, ["Riwayat Vaksinasi", "riwayatVaksin", "col_16"], ex.fullData?.riwayatVaksin || "")),
            tanggalVaksin: String(getFieldFromRow(rd, ["Tanggal Vaksinasi", "tanggalVaksin", "col_17"], ex.fullData?.tanggalVaksin || "")),
            namaKorban: nama && nama !== "-" ? nama : ex.namaKorban,
            nikKorban: rawNikKorban || ex.nikKorban || ex.fullData?.nikKorban || "",
            umurKorban: (() => {
              const rawU = String(umur !== "-" ? umur : (ex.umurKorban || "")).trim();
              const numOnly = rawU.replace(/[^\d]/g, "").trim();
              return numOnly || (rawU !== "-" ? rawU : "");
            })(),
            noHpKorban: noHp && noHp !== "-" ? noHp : (ex.noHpKorban || ""),
            alamatKorban: rawAlamatKorban !== "-" && rawAlamatKorban !== "" ? rawAlamatKorban : (ex.alamatKorban || ""),
            kelurahanDomisili: kelurahanDomisili || ex.kelurahanDomisili || "",
            kelurahanDomisiliCustom: "",
            kecamatanDomisili: kecamatanDomisili || ex.kecamatanDomisili || "",
            kecamatanDomisiliCustom: "",
            kabupatenKotaDomisili: kabupatenKotaDomisili || ex.kabupatenKotaDomisili || "",
            kabupatenKotaDomisiliCustom: "",
            provinsiDomisili: provinsiDomisili || ex.provinsiDomisili || "",
            jkKorban: jk || ex.jkKorban,
            kondisiKorban: String(getFieldFromRow(rd, ["Kondisi Korban", "kondisiKorban", "Kondisi Umum Korban", "kondisiUmumKorban", "col_26"], ex.fullData?.kondisiKorban || "")),
            kondisiUmumKorban: String(getFieldFromRow(rd, ["Kondisi Umum Korban", "kondisiUmumKorban", "Kondisi Umum", "Keadaan Umum Korban", "Kondisi Korban", "kondisiKorban", "col_26"], ex.fullData?.kondisiUmumKorban || ex.fullData?.kondisiKorban || "")),
            pertolonganPertama: resolvePertolonganPertamaFromRow(ex.pertolonganPertama || "").text,
            cuciLukaKurang12Jam: resolvePertolonganPertamaFromRow(ex.pertolonganPertama).cuciKurang,
            cuciLukaLebih12Jam: resolvePertolonganPertamaFromRow(ex.pertolonganPertama).cuciLebih,
            varDosis1: resolvePertolonganPertamaFromRow(ex.pertolonganPertama).varDosis1,
            sar: resolvePertolonganPertamaFromRow(ex.pertolonganPertama).sar,
            detailPertolongan: rawDetailPertolongan || ex.detailPertolongan || ex.fullData?.detailPertolongan || "",
            kondisiLuka: kondisiLuka && kondisiLuka !== "-" ? kondisiLuka : ex.kondisiLuka,
            lokasiLuka: String(getFieldFromRow(rd, ["Lokasi Luka", "lokasiLuka", "col_28"], ex.lokasiLuka || "")),
            tindakanHPR: rawTindakanHPR || ex.tindakanHPR || "",
            tindakanKasus: String(getFieldFromRow(rd, ["Tindakan Kasus", "tindakanKasus", "col_30"], ex.tindakanKasus || "")),
            tindakanMasyarakat: rawTindakanMasyarakat || ex.tindakanMasyarakat || ex.fullData?.tindakanMasyarakat || "",
            rekomendasi: rekomendasi && rekomendasi !== "-" ? rekomendasi : ex.rekomendasi,
            sumberLaporan: rawSumberLaporan || ex.sumberLaporan || ex.fullData?.sumberLaporan || "",
            fotoDokumentasi: rawFotoDokumentasi || ex.fotoDokumentasi || ex.fullData?.fotoDokumentasi || "",
            timKetua: String(getFieldFromRow(rd, ["Ketua Tim PE", "timKetua", "col_32"], ex.fullData?.timKetua || "")),
            timAnggota: String(getFieldFromRow(rd, ["Anggota Tim PE", "timAnggota", "col_33"], ex.fullData?.timAnggota || "")),
            tanggalPelaksanaan: String(getFieldFromRow(rd, ["Tanggal Pelaksanaan", "tanggalPelaksanaan", "col_34"], ex.fullData?.tanggalPelaksanaan || "")),
            pelaksanaNama: petugasPJ && petugasPJ !== "-" ? petugasPJ : (ex.fullData?.pelaksanaNama || ex.petugasPJ || ""),
            pelaksanaNIP: nipPJ && nipPJ !== "-" ? nipPJ : (ex.fullData?.pelaksanaNIP || ex.nipPJ || ""),
            statusPemantauan: (statusPemantauan as StatusPemantauanPasien) || ex.statusPemantauan || "Dalam Pemantauan (Aktif)",
            hariObservasiKe: resolvedHariObs,
            statusHewanObservasi: (rawStatusHewanObs && rawStatusHewanObs !== "-" ? rawStatusHewanObs : ex.statusHewanObservasi) as StatusHewanObservasi,
            catatanPerkembanganHarian: combinedCatatanText,
            nipPJMonitoring: rawNipPJMonitoring || ex.nipPJMonitoring || "",
            suhuTubuhTerkini: rawSuhuTubuhTerkini || ex.suhuTubuhTerkini || "",
            tanggalPemantauan: rawTanggalPemantauan || ex.tanggalPemantauan || "",
            tanggalObservasi: rawTanggalObservasi || ex.tanggalObservasi || "",
            hariPemantauan: rawHariPemantauanStr !== "" && rawHariPemantauanStr !== "-" ? rawHariPemantauanStr : (ex.hariPemantauan ?? ""),
            tandaTanganUrl: rawTandaTanganUrl || ex.tandaTanganUrl || ex.fullData?.tandaTanganUrl || "",
            jenisTandaTangan: (rawJenisTandaTangan || ex.jenisTandaTangan || ex.fullData?.jenisTandaTangan || undefined) as any
          };

          const merged: PatientMonitoringItem = {
            ...ex,
            id_kasus: sId,
            waktuKejadian: combinedWaktuKej,
            tanggalKejadian: tglKejadian || ex.tanggalKejadian || "",
            tglMulaiObservasi: parseRawDateToYmd(tglKejadian || ex.tanggalKejadian || ex.waktuKejadian) || "",
            tglSelesaiObservasi: (() => {
              const inc = parseRawDateToYmd(tglKejadian || ex.tanggalKejadian || ex.waktuKejadian);
              return inc ? addDaysToYmd(inc, OBSERVATION_DAYS) : "";
            })(),
            jamKejadian: rawJam || ex.jamKejadian || "",
            tanggalBerkunjungFaskes: rawTanggalBerkunjungFaskes || ex.tanggalBerkunjungFaskes || ex.fullData?.tanggalBerkunjungFaskes || "",
            namaFaskes: rawNamaFaskes || ex.namaFaskes || ex.fullData?.namaFaskes || "",
            sumberInfo: String(fullDataFromSheet.sumberInfo || ex.sumberInfo || ""),
            sumberLaporan: rawSumberLaporan || ex.sumberLaporan || "",
            alamatKejadian: alamatKejadian || ex.alamatKejadian || "",
            kelurahanKejadian: kelurahanKejadian || ex.kelurahanKejadian || "",
            kecamatanKejadian: kecamatanKejadian || ex.kecamatanKejadian || "",
            kabupatenKotaKejadian: kabupatenKotaKejadian || ex.kabupatenKotaKejadian || "",
            provinsiKejadian: provinsiKejadian || ex.provinsiKejadian || "",
            kelurahanDomisili: kelurahanDomisili || ex.kelurahanDomisili || "",
            kecamatanDomisili: kecamatanDomisili || ex.kecamatanDomisili || "",
            kabupatenKotaDomisili: kabupatenKotaDomisili || ex.kabupatenKotaDomisili || "",
            provinsiDomisili: provinsiDomisili || ex.provinsiDomisili || "",
            namaKorban: nama && nama !== "-" ? nama : ex.namaKorban,
            nikKorban: rawNikKorban || ex.nikKorban || "",
            kelurahan: kelurahan && kelurahan !== "-" ? kelurahan : ex.kelurahan,
            alamatKorban: rawAlamatKorban !== "-" && rawAlamatKorban !== "" ? rawAlamatKorban : (ex.alamatKorban || ""),
            kontakKorban: noHp && noHp !== "-" ? noHp : (ex.kontakKorban || ""),
            noHpKorban: noHp && noHp !== "-" ? noHp : (ex.noHpKorban || ""),
            kondisiKorban: String(getFieldFromRow(rd, ["Kondisi Korban", "kondisiKorban", "Kondisi Umum Korban", "kondisiUmumKorban", "col_26"], ex.kondisiKorban || "")),
            kondisiUmumKorban: String(getFieldFromRow(rd, ["Kondisi Umum Korban", "kondisiUmumKorban", "Kondisi Umum", "Keadaan Umum Korban", "Kondisi Korban", "kondisiKorban", "col_26"], ex.kondisiUmumKorban || ex.kondisiKorban || "")),
            umurKorban: umur && umur !== "-" ? umur : ex.umurKorban,
            jkKorban: jk || ex.jkKorban,
            kondisiLuka: kondisiLuka && kondisiLuka !== "-" ? kondisiLuka : ex.kondisiLuka,
            kondisiHewan: kondisiHewan && kondisiHewan !== "-" ? kondisiHewan : ex.kondisiHewan,
            spesiesHPR: spesiesHPR || ex.spesiesHPR,
            rasHewan: String(fullDataFromSheet.ras || ex.rasHewan || ""),
            pemilikHewan: String(fullDataFromSheet.pemilikHewan || ex.pemilikHewan || ""),
            alamatPemilik: String(fullDataFromSheet.alamatPemilik || ex.alamatPemilik || ""),
            kontakPemilik: String(fullDataFromSheet.kontakPemilik || ex.kontakPemilik || ""),
            asalHewan: rawAsalHewan || ex.asalHewan || "",
            pakan: rawPakan || ex.pakan || "",
            biosekuriti: rawBiosekuriti || ex.biosekuriti || "",
            sumberAir: rawSumberAir || ex.sumberAir || "",
            pertolonganPertama: String(fullDataFromSheet.pertolonganPertama || ex.pertolonganPertama || ""),
            detailPertolongan: rawDetailPertolongan || ex.detailPertolongan || "",
            tindakanKasus: String(fullDataFromSheet.tindakanKasus || ex.tindakanKasus || ""),
            tindakanHPR: rawTindakanHPR || ex.tindakanHPR || "",
            tindakanMasyarakat: rawTindakanMasyarakat || ex.tindakanMasyarakat || "",
            fotoDokumentasi: rawFotoDokumentasi || ex.fotoDokumentasi || "",
            lokasiLuka: String(fullDataFromSheet.lokasiLuka || ex.lokasiLuka || ""),
            petugasPJ: rawPJMonitoring && rawPJMonitoring !== "-" ? rawPJMonitoring : (petugasPJ && petugasPJ !== "-" ? petugasPJ : ex.petugasPJ),
            nipPJ: nipPJ && nipPJ !== "-" ? nipPJ : ex.nipPJ,
            nipPJMonitoring: rawNipPJMonitoring || ex.nipPJMonitoring || "",
            suhuTubuhTerkini: rawSuhuTubuhTerkini || ex.suhuTubuhTerkini || "",
            tanggalPemantauan: rawTanggalPemantauan || ex.tanggalPemantauan || "",
            tanggalObservasi: rawTanggalObservasi || ex.tanggalObservasi || "",
            hariPemantauan: rawHariPemantauanStr !== "" && rawHariPemantauanStr !== "-" ? rawHariPemantauanStr : (ex.hariPemantauan ?? ""),
            tandaTanganUrl: rawTandaTanganUrl || ex.tandaTanganUrl || "",
            jenisTandaTangan: (rawJenisTandaTangan || ex.jenisTandaTangan || undefined) as any,
            rekomendasi: rekomendasi && rekomendasi !== "-" ? rekomendasi : ex.rekomendasi,
            statusPemantauan: (statusPemantauan as StatusPemantauanPasien) || ex.statusPemantauan || "Dalam Pemantauan (Aktif)",
            hariObservasiKe: resolvedHariObs,
            statusHewanObservasi: (rawStatusHewanObs && rawStatusHewanObs !== "-" ? rawStatusHewanObs : ex.statusHewanObservasi) as StatusHewanObservasi,
            jadwalVAR: {
              dosis0: mergedVar0,
              dosis3: mergedVar3,
              dosis7: mergedVar7,
              dosis21: mergedVar21
            },
            riwayatLog: mergedLogs,
            catatanPerkembanganHarian: combinedCatatanText,
            fullData: {
              ...(ex.fullData || {}),
              ...fullDataFromSheet,
              namaKorban: nama && nama !== "-" ? nama : ex.namaKorban,
              umurKorban: umur && umur !== "-" ? umur : ex.umurKorban,
              jkKorban: jk || ex.jkKorban,
              alamatKorban: rawAlamatKorban !== "-" && rawAlamatKorban !== "" ? rawAlamatKorban : (ex.alamatKorban || ""),
              noHpKorban: noHp && noHp !== "-" ? noHp : (ex.noHpKorban || ""),
              kelurahan: kelurahanKejadian || ex.kelurahanKejadian || "",
              kondisiLuka: kondisiLuka && kondisiLuka !== "-" ? kondisiLuka : ex.kondisiLuka,
              kondisiHewan: kondisiHewan && kondisiHewan !== "-" ? kondisiHewan : ex.kondisiHewan,
              rekomendasi: rekomendasi && rekomendasi !== "-" ? rekomendasi : ex.rekomendasi,
              catatanPerkembanganHarian: combinedCatatanText
            } as any,
            lastUpdated: rawLastUpd && rawLastUpd !== "-" ? rawLastUpd : (ex.lastUpdated || "")
          };

          if (alreadyInSyncedIdx >= 0) {
            syncedPatients[alreadyInSyncedIdx] = merged;
          } else {
            syncedPatients.push(merged);
            sheetUpdated++;
          }
        } else {
          let initialLogs: MonitoringDailyLog[] = [];
          if (rawCatatanLog && rawCatatanLog !== "-" && rawCatatanLog.trim().length > 0) {
            initialLogs = parseCatatanHarianString(
              rawCatatanLog,
              tglKejadian,
              rawPJMonitoring && rawPJMonitoring !== "-" ? rawPJMonitoring : petugasPJ,
              kelurahan,
              rawNipPJMonitoring || nipPJ
            );
          }

          const combinedWaktuKejNew = tglKejadian ? (rawJam ? `${tglKejadian} ${rawJam}` : tglKejadian) : "";

          // Susun fullData lengkap untuk kasus baru dari Google Sheets (kolom 1-76)
          const fullDataNewSheet: Partial<FormGHPRData> = {
            waktuKejadian: combinedWaktuKejNew,
            tanggalKejadian: tglKejadian,
            jamKejadian: rawJam || "",
            tanggalBerkunjungFaskes: rawTanggalBerkunjungFaskes,
            namaFaskes: rawNamaFaskes,
            alamatKejadian: alamatKejadian || "",
            kelurahan: kelurahanKejadian || "",
            kelurahanCustom: "",
            kecamatan: kecamatanKejadian || "",
            kecamatanCustom: "",
            kabupatenKota: kabupatenKotaKejadian || "",
            provinsi: provinsiKejadian || "",
            sumberInfo: String(getFieldFromRow(rd, ["Sumber Informasi", "sumberInfo", "col_8"], "")),
            kronologi: String(getFieldFromRow(rd, ["Kronologi Kejadian", "kronologi", "Kronologi", "col_9"], "")),
            spesiesHPR: spesiesHPR,
            spesiesLain: String(getFieldFromRow(rd, ["Spesies Lain", "spesiesLain"], "")),
            ras: String(getFieldFromRow(rd, ["Ras Hewan", "rasHewan", "ras", "col_11"], "")),
            jkHewan: String(getFieldFromRow(rd, ["Jenis Kelamin Hewan", "jkHewan", "col_12"], "")),
            umurHewan: (() => {
              const rawH = String(getFieldFromRow(rd, ["Umur Hewan", "umurHewan", "col_13"], "")).trim();
              if (!rawH || rawH === "-") return "";
              const mH = rawH.match(/^(\d+(?:[.,]\d+)?)/);
              return mH ? mH[1] : rawH.replace(/[^\d.,]/g, "").trim();
            })(),
            satuanUmur: (() => {
              const rawH = String(getFieldFromRow(rd, ["Umur Hewan", "umurHewan", "col_13"], "")).trim();
              if (rawH.toLowerCase().includes("bulan")) return "Bulan";
              if (rawH.toLowerCase().includes("hari")) return "Hari";
              return String(getFieldFromRow(rd, ["Satuan Umur", "satuanUmur"], "Tahun"));
            })(),
            metodePelihara: String(getFieldFromRow(rd, ["Metode Pemeliharaan", "metodePelihara", "col_14"], "")),
            asalHewan: rawAsalHewan,
            pakan: rawPakan,
            biosekuriti: rawBiosekuriti,
            sumberAir: rawSumberAir,
            kondisiHewan: kondisiHewan,
            pemilikHewan: String(getFieldFromRow(rd, ["Nama Pemilik", "pemilikHewan", "col_18"], "")),
            alamatPemilik: String(getFieldFromRow(rd, ["Alamat Pemilik", "alamatPemilik", "col_19"], "")),
            kontakPemilik: String(getFieldFromRow(rd, ["Kontak Pemilik", "kontakPemilik", "col_20"], "")),
            riwayatVaksin: String(getFieldFromRow(rd, ["Riwayat Vaksinasi", "riwayatVaksin", "col_16"], "")),
            tanggalVaksin: String(getFieldFromRow(rd, ["Tanggal Vaksinasi", "tanggalVaksin", "col_17"], "")),
            namaKorban: nama,
            nikKorban: rawNikKorban,
            umurKorban: (() => {
              const rawU = String(umur !== "-" ? umur : "").trim();
              const numOnly = rawU.replace(/[^\d]/g, "").trim();
              return numOnly || (rawU !== "-" ? rawU : "");
            })(),
            noHpKorban: noHp !== "-" ? noHp : "",
            alamatKorban: rawAlamatKorban !== "-" && rawAlamatKorban !== "" ? rawAlamatKorban : "",
            kelurahanDomisili: kelurahanDomisili || "",
            kelurahanDomisiliCustom: "",
            kecamatanDomisili: kecamatanDomisili || "",
            kecamatanDomisiliCustom: "",
            kabupatenKotaDomisili: kabupatenKotaDomisili || "",
            kabupatenKotaDomisiliCustom: "",
            provinsiDomisili: provinsiDomisili || "",
            jkKorban: jk,
            kondisiKorban: String(getFieldFromRow(rd, ["Kondisi Korban", "kondisiKorban", "Kondisi Umum Korban", "kondisiUmumKorban", "col_26"], "")),
            kondisiUmumKorban: String(getFieldFromRow(rd, ["Kondisi Umum Korban", "kondisiUmumKorban", "Kondisi Umum", "Keadaan Umum Korban", "Kondisi Korban", "kondisiKorban", "col_26"], "")),
            pertolonganPertama: resolvePertolonganPertamaFromRow("").text,
            cuciLukaKurang12Jam: resolvePertolonganPertamaFromRow().cuciKurang,
            cuciLukaLebih12Jam: resolvePertolonganPertamaFromRow().cuciLebih,
            varDosis1: resolvePertolonganPertamaFromRow().varDosis1,
            sar: resolvePertolonganPertamaFromRow().sar,
            detailPertolongan: rawDetailPertolongan,
            kondisiLuka: kondisiLuka,
            lokasiLuka: String(getFieldFromRow(rd, ["Lokasi Luka", "lokasiLuka", "col_28"], "")),
            tindakanHPR: rawTindakanHPR,
            tindakanKasus: String(getFieldFromRow(rd, ["Tindakan Kasus", "tindakanKasus", "col_30"], "")),
            tindakanMasyarakat: rawTindakanMasyarakat,
            rekomendasi: rekomendasi,
            sumberLaporan: rawSumberLaporan,
            fotoDokumentasi: rawFotoDokumentasi,
            timKetua: String(getFieldFromRow(rd, ["Ketua Tim PE", "timKetua", "col_32"], "")),
            timAnggota: String(getFieldFromRow(rd, ["Anggota Tim PE", "timAnggota", "col_33"], "")),
            tanggalPelaksanaan: String(getFieldFromRow(rd, ["Tanggal Pelaksanaan", "tanggalPelaksanaan", "col_34"], "")),
            pelaksanaNama: petugasPJ,
            pelaksanaNIP: nipPJ,
            statusPemantauan: (statusPemantauan as StatusPemantauanPasien) || "Dalam Pemantauan (Aktif)",
            hariObservasiKe: rawHariObs,
            statusHewanObservasi: (rawStatusHewanObs && rawStatusHewanObs !== "-" ? rawStatusHewanObs : "Sehat / Normal (Observasi)") as StatusHewanObservasi,
            catatanPerkembanganHarian: rawCatatanLog,
            nipPJMonitoring: rawNipPJMonitoring,
            suhuTubuhTerkini: rawSuhuTubuhTerkini,
            tanggalPemantauan: rawTanggalPemantauan,
            tanggalObservasi: rawTanggalObservasi,
            hariPemantauan: rawHariPemantauanStr !== "" && rawHariPemantauanStr !== "-" ? rawHariPemantauanStr : "",
            tandaTanganUrl: rawTandaTanganUrl,
            jenisTandaTangan: (rawJenisTandaTangan || undefined) as any
          };

          const newPatient: PatientMonitoringItem = {
            id_kasus: sId,
            timestamp_submit: waktuSubmit || "",
            waktuKejadian: combinedWaktuKejNew,
            tanggalKejadian: tglKejadian,
            jamKejadian: rawJam || "",
            tanggalBerkunjungFaskes: rawTanggalBerkunjungFaskes,
            namaFaskes: rawNamaFaskes,
            sumberInfo: String(fullDataNewSheet.sumberInfo || ""),
            sumberLaporan: rawSumberLaporan,
            alamatKejadian: alamatKejadian || "",
            kelurahanKejadian: kelurahanKejadian || "",
            kecamatanKejadian: kecamatanKejadian || "",
            kabupatenKotaKejadian: kabupatenKotaKejadian || "",
            provinsiKejadian: provinsiKejadian || "",
            kelurahanDomisili: kelurahanDomisili || "",
            kecamatanDomisili: kecamatanDomisili || "",
            kabupatenKotaDomisili: kabupatenKotaDomisili || "",
            provinsiDomisili: provinsiDomisili || "",
            namaKorban: nama,
            nikKorban: rawNikKorban,
            umurKorban: umur,
            jkKorban: jk,
            alamatKorban: rawAlamatKorban !== "-" && rawAlamatKorban !== "" ? rawAlamatKorban : "",
            kontakKorban: noHp,
            noHpKorban: noHp,
            kelurahan: kelurahan,
            kecamatan: kecamatanDomisili || kecamatanKejadian || "",
            kabupatenKota: kabupatenKotaDomisili || kabupatenKotaKejadian || "",
            spesiesHPR: spesiesHPR,
            rasHewan: String(getFieldFromRow(rd, ["Ras Hewan", "rasHewan", "col_11"], "")),
            kondisiHewan: kondisiHewan,
            pemilikHewan: String(getFieldFromRow(rd, ["Nama Pemilik", "pemilikHewan", "col_18"], "")),
            alamatPemilik: String(getFieldFromRow(rd, ["Alamat Pemilik", "alamatPemilik", "col_19"], "")),
            kontakPemilik: String(getFieldFromRow(rd, ["Kontak Pemilik", "kontakPemilik", "col_20"], "")),
            asalHewan: rawAsalHewan,
            pakan: rawPakan,
            biosekuriti: rawBiosekuriti,
            sumberAir: rawSumberAir,
            kondisiKorban: String(getFieldFromRow(rd, ["Kondisi Korban", "kondisiKorban", "Kondisi Umum Korban", "kondisiUmumKorban", "col_26"], "")),
            kondisiUmumKorban: String(getFieldFromRow(rd, ["Kondisi Umum Korban", "kondisiUmumKorban", "Kondisi Umum", "Keadaan Umum Korban", "Kondisi Korban", "kondisiKorban", "col_26"], "")),
            kondisiLuka: kondisiLuka,
            lokasiLuka: String(getFieldFromRow(rd, ["Lokasi Luka", "lokasiLuka", "col_28"], "")),
            pertolonganPertama: String(fullDataNewSheet.pertolonganPertama || ""),
            detailPertolongan: rawDetailPertolongan,
            tindakanKasus: String(getFieldFromRow(rd, ["Tindakan Kasus", "tindakanKasus", "col_30"], "")),
            tindakanHPR: rawTindakanHPR,
            tindakanMasyarakat: rawTindakanMasyarakat,
            fotoDokumentasi: rawFotoDokumentasi,
            rekomendasi: rekomendasi,
            statusPemantauan: (statusPemantauan as StatusPemantauanPasien) || "Dalam Pemantauan (Aktif)",
            statusHewanObservasi: (rawStatusHewanObs && rawStatusHewanObs !== "-" ? rawStatusHewanObs : "Sehat / Normal (Observasi)") as StatusHewanObservasi,
            hariObservasiKe: rawHariObs,
            tglMulaiObservasi: tglKejadian,
            tglSelesaiObservasi: tglSelesai,
            jadwalVAR: {
              dosis0: parseSpreadsheetVarDose(rawVar0, undefined, tglKejadian),
              dosis3: parseSpreadsheetVarDose(rawVar3, undefined, tglKejadian ? normalizeDateToIso(tglKejadian, 3) : ""),
              dosis7: parseSpreadsheetVarDose(rawVar7, undefined, tglKejadian ? normalizeDateToIso(tglKejadian, 7) : ""),
              dosis21: parseSpreadsheetVarDose(rawVar21, undefined, tglKejadian ? normalizeDateToIso(tglKejadian, 21) : "")
            },
            riwayatLog: initialLogs,
            catatanPerkembanganHarian: rawCatatanLog,
            petugasPJ: rawPJMonitoring && rawPJMonitoring !== "-" ? rawPJMonitoring : petugasPJ,
            nipPJ: nipPJ,
            nipPJMonitoring: rawNipPJMonitoring,
            suhuTubuhTerkini: rawSuhuTubuhTerkini,
            tanggalPemantauan: rawTanggalPemantauan,
            tanggalObservasi: rawTanggalObservasi,
            hariPemantauan: rawHariPemantauanStr !== "" && rawHariPemantauanStr !== "-" ? rawHariPemantauanStr : "",
            tandaTanganUrl: rawTandaTanganUrl,
            jenisTandaTangan: (rawJenisTandaTangan || undefined) as any,
            fullData: {
              ...fullDataNewSheet,
              namaKorban: nama,
              umurKorban: umur,
              jkKorban: jk,
              alamatKorban: rawAlamatKorban !== "-" && rawAlamatKorban !== "" ? rawAlamatKorban : "",
              noHpKorban: noHp,
              kelurahan: kelurahanKejadian || "",
              kondisiLuka: kondisiLuka,
              kondisiHewan: kondisiHewan,
              rekomendasi: rekomendasi,
              catatanPerkembanganHarian: rawCatatanLog
            } as any,
            lastUpdated: rawLastUpd && rawLastUpd !== "-" ? rawLastUpd : (waktuSubmit || "")
          };

          if (alreadyInSyncedIdx >= 0) {
            syncedPatients[alreadyInSyncedIdx] = newPatient;
          } else {
            syncedPatients.push(newPatient);
            sheetAdded++;
          }
        }
      }

      // Pertahankan HANYA formulir yang benar-benar pending dalam antrean offline (belum terkirim ke spreadsheet)
      for (const item of offlineQueue) {
        if (item.type === "new_case" && item.payload) {
          const payloadId = (item.payload.id_kasus || item.caseId || "").trim().toLowerCase();
          const payloadNama = (item.payload.namaKorban || item.patientName || "").trim().toLowerCase();
          const isAlreadyInSheet = (payloadId && rowIdSet.has(payloadId)) || (payloadNama && rowNameSet.has(payloadNama));
          const isAlreadyInSynced = syncedPatients.some((sp) => {
            const spId = (sp.id_kasus || "").trim().toLowerCase();
            const spNama = (sp.namaKorban || "").trim().toLowerCase();
            return (payloadId && spId === payloadId) || (payloadNama && spNama === payloadNama);
          });

          if (!isAlreadyInSheet && !isAlreadyInSynced) {
            const offlinePatient = syncPatientFromFormSubmission(item.payload as FormGHPRData, item.payload.id_kasus || item.caseId, false);
            syncedPatients.push(offlinePatient);
            localAdded++;
          }
        }
      }

      saveAllPatients(syncedPatients);

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("ghpr_patient_data_updated", { detail: { synced: true } }));
      }

      return {
        success: true,
        total: syncedPatients.length,
        added: sheetAdded + localAdded,
        updated: sheetUpdated,
        message: `Sinkronisasi selesai: ${syncedPatients.length} pasien pemantauan selaras dengan ${sourceNote || "Google Sheets"} (${sheetAdded} baru, ${sheetUpdated} diperbarui).`
      };
    } else {
      // Jika spreadsheet masih kosong atau tidak ada data yang terbaca
      const validPatients = latestPatients.filter(
        (p) => !DUMMY_DEMO_CASE_IDS.has((p.id_kasus || "").trim().toLowerCase()) && !dismissedSet.has((p.id_kasus || "").trim().toLowerCase())
      );
      saveAllPatients(validPatients);
      return {
        success: true,
        total: validPatients.length,
        added: localAdded,
        updated: 0,
        networkError,
        message: networkError
          ? "Tidak dapat terhubung ke server. Periksa internet lalu coba lagi."
          : `Daftar pemantauan lokal siap (${validPatients.length} kasus).`
      };
    }
  } catch (err: any) {
    console.warn("Sinkronisasi Google Sheets notice:", err);
    return {
      success: true,
      total: getAllPatients().length,
      added: localAdded,
      updated: 0,
      networkError: true,
      message: "Tidak dapat terhubung ke server. Periksa internet lalu coba lagi."
    };
  }
}

/**
 * Mengirim seluruh data pasien ke Google Spreadsheet (Push Data Pasien)
 */
export async function pushAllPatientsToGoogleSheets(
  patients?: PatientMonitoringItem[],
  webAppUrl?: string
): Promise<{ success: boolean; message: string; count?: number }> {
  const currentUrl = (webAppUrl || getWebAppUrl() || "").trim();
  if (!currentUrl) {
    return { success: false, message: "URL Web App Google Sheets belum dikonfigurasi." };
  }

  const patientList = patients && patients.length > 0 ? patients : getAllPatients();
  return await pushAllPatientsToAppsScript(patientList, currentUrl);
}

/**
 * Mengirim SELURUH data (Akun Petugas + Pasien) ke Google Spreadsheet sekaligus
 */
export async function pushAllCloudData(webAppUrl?: string): Promise<{
  success: boolean;
  message: string;
  officersCount: number;
  patientsCount: number;
}> {
  const currentUrl = (webAppUrl || getWebAppUrl() || "").trim();
  if (!currentUrl) {
    return {
      success: false,
      message: "URL Web App Google Sheets belum dikonfigurasi.",
      officersCount: 0,
      patientsCount: 0
    };
  }

  const officers = getOfficerProfiles();
  const patients = getAllPatients();

  // 1. Push Akun Petugas
  const officerRes = await pushOfficerProfilesToGoogleSheets(officers, currentUrl);
  // 2. Push Pasien
  const patientRes = await pushAllPatientsToGoogleSheets(patients, currentUrl);

  const success = officerRes.success && patientRes.success;
  return {
    success,
    message: success
      ? `Berhasil mengirim ${officers.length} akun petugas & ${patients.length} data pasien ke Google Spreadsheet.`
      : `Peringatan saat sinkronisasi: ${officerRes.message || ""} ${patientRes.message || ""}`,
    officersCount: officers.length,
    patientsCount: patients.length
  };
}

/**
 * Menarik & menyelaraskan SELURUH data (Akun Petugas + Pasien) dari Google Spreadsheet sekaligus
 */
export async function pullAllCloudData(webAppUrl?: string): Promise<{
  success: boolean;
  message: string;
  officersCount: number;
  patientsCount: number;
  activeUserMissingInSync?: boolean;
  sessionSyncWarning?: string;
}> {
  const currentUrl = (webAppUrl || getWebAppUrl() || "").trim();

  // 1. Pull Akun Petugas
  const officerRes = await syncOfficerProfilesFromGoogleSheets(currentUrl);
  // 2. Pull Pasien
  const patientRes = await syncPatientsFromGoogleSheets(currentUrl);

  const totalOfficers = getOfficerProfiles().length;
  const totalPatients = getAllPatients().length;

  return {
    success: officerRes.success || patientRes.success,
    message: officerRes.warningMessage
      ? `Sinkronisasi pasien selesai (${totalPatients} kasus). ${officerRes.warningMessage}`
      : `Sinkronisasi cloud berhasil: ${totalOfficers} akun petugas & ${totalPatients} data pasien tersinkronisasi.`,
    officersCount: totalOfficers,
    patientsCount: totalPatients,
    activeUserMissingInSync: officerRes.activeUserMissingInSync,
    sessionSyncWarning: officerRes.warningMessage
  };
}

// ==========================================
// SINGLE SOURCE OF TRUTH: KLASIFIKASI & STATISTIK PEMANTAUAN PASIEN
// ==========================================

export type AnimalConditionKind = "positif" | "mati" | "hilang" | "sakit" | "sehat";

export interface AnimalConditionInfo {
  kind: AnimalConditionKind;
  label: string;
  isAbnormal: boolean;
}

/**
 * Klasifikasi kondisi hewan secara terpusat (tanpa styling UI).
 * Hewan mati/positif/sakit/hilang tetap ditandai abnormal agar badge tetap tampil
 * walaupun status pemantauan pasien sudah Selesai Observasi (14 Hari).
 */
export function getPatientAnimalCondition(
  patient?: PatientMonitoringItem | null
): AnimalConditionInfo {
  const combined = `${patient?.statusHewanObservasi || ""} ${patient?.kondisiHewan || ""}`.toLowerCase();
  if (combined.includes("positif") || /\bfat\b/.test(combined)) {
    return { kind: "positif", label: "Positif Rabies", isAbnormal: true };
  }
  if (combined.includes("mati") || combined.includes("meninggal")) {
    return { kind: "mati", label: "Hewan Mati dalam Observasi", isAbnormal: true };
  }
  if (
    combined.includes("hilang") ||
    combined.includes("kabur") ||
    combined.includes("tidak ditemukan") ||
    combined.includes("lari")
  ) {
    return { kind: "hilang", label: "Hewan Hilang", isAbnormal: true };
  }
  if (
    combined.includes("sakit") ||
    combined.includes("gejala") ||
    combined.includes("agresif") ||
    combined.includes("buas")
  ) {
    return { kind: "sakit", label: "Hewan Sakit", isAbnormal: true };
  }
  return { kind: "sehat", label: "", isAbnormal: false };
}

/**
 * Mengecek apakah Status Pemantauan pasien sudah berstatus final / selesai.
 * Mengikuti nilai Status Pemantauan di spreadsheet (termasuk "Selesai Observasi (14 Hari)"
 * walaupun hewan hilang/mati).
 */
export function isPatientFinalMonitoringStatus(patient?: PatientMonitoringItem | null): boolean {
  const status = String(patient?.statusPemantauan || "").trim();
  return status === STATUS_SELESAI_OBSERVASI || status === "Meninggal Dunia (Kasus Rabies)";
}

/**
 * Mengecek pengingat VAR Tempo secara terpusat:
 * - Pasien belum selesai: dosis belum diberikan & bukan "Tidak Perlu" dengan tanggal <= hari ini (jatuh tempo/terlambat).
 * - Pasien sudah Selesai: HANYA jika masih ada jadwal dosis berikutnya yang belum diberikan dengan tanggal >= hari ini.
 */
function getPendingVarDoseInfo(
  patient: PatientMonitoringItem | null | undefined,
  isSelesai: boolean,
  todayYmd: string
): { isVarTempo: boolean; dueLabel: string } {
  const jadwal = patient?.jadwalVAR;
  if (!jadwal) return { isVarTempo: false, dueLabel: "" };

  const doses = [
    { key: "Dosis 0", data: jadwal.dosis0 },
    { key: "Dosis 3", data: jadwal.dosis3 },
    { key: "Dosis 7", data: jadwal.dosis7 },
    { key: "Dosis 21", data: jadwal.dosis21 }
  ];

  for (const d of doses) {
    const status = String(d.data?.status || "").trim();
    if (status === "Sudah Diberikan" || status === "Tidak Perlu") continue;
    const doseYmd = parseRawDateToYmd(d.data?.tanggal ? String(d.data.tanggal) : null);
    if (!doseYmd) continue;

    // diff = doseYmd - todayYmd (negatif = terlambat, 0 = hari ini, positif = akan datang)
    const diff = diffDaysYmd(todayYmd, doseYmd);

    if (!isSelesai) {
      if (diff <= 0) {
        return {
          isVarTempo: true,
          dueLabel:
            diff === 0
              ? `Jatuh Tempo Hari Ini (${d.key})`
              : `Terlambat ${Math.abs(diff)} hari (${d.key})`
        };
      }
    } else if (diff >= 0) {
      return {
        isVarTempo: true,
        dueLabel:
          diff === 0
            ? `Jatuh Tempo Hari Ini (${d.key})`
            : `Jadwal VAR Berikutnya (${d.key})`
      };
    }
  }

  return { isVarTempo: false, dueLabel: "" };
}

export interface PatientMonitoringClassification {
  primaryCategory: "Observasi" | "Selesai" | "Lainnya";
  isObservasi: boolean;
  isSelesai: boolean;
  isVarTempo: boolean;
  isTerkunci: boolean;
  elapsedDays: number | null;
  progressDays: number;
  varDueLabel: string;
  animalCondition: AnimalConditionInfo;
  access: CorrectionAccessResult;
}

/**
 * Klasifikasi tunggal (single source of truth) untuk setiap pasien:
 * - Observasi: Status Pemantauan belum selesai, masih dalam masa 14 hari, belum ada kesimpulan akhir.
 *   Hewan hilang/mati yang masih dalam 14 hari tetap Observasi.
 * - Selesai: Status Pemantauan "Selesai Observasi (14 Hari)" (atau kesimpulan akhir lainnya),
 *   termasuk bila hewan hilang/mati.
 * - VAR Tempo: Pengingat jadwal VAR (boleh tumpang tindih dengan Observasi).
 *   Pasien Selesai tidak dihitung VAR Tempo kecuali masih ada jadwal VAR berikutnya (>= hari ini).
 * - Terkunci: Status hak edit dari correctionWindow.ts (bukan status klinis; boleh tumpang tindih).
 */
export function classifyPatientMonitoring(
  patient: PatientMonitoringItem | null | undefined,
  currentUser: UserAccessProfile | null | undefined,
  now: Date = new Date()
): PatientMonitoringClassification {
  const todayYmd = getTodayWibYmd(now);
  const access = evaluatePatientCorrectionAccess(patient, currentUser, now);
  const animalCondition = getPatientAnimalCondition(patient);
  const isSelesai = isPatientFinalMonitoringStatus(patient);
  const elapsedDays = access.incidentYmd ? diffDaysYmd(access.incidentYmd, todayYmd) : null;
  const isWithinObservationWindow = elapsedDays !== null && elapsedDays <= OBSERVATION_DAYS;
  const isObservasi = !isSelesai && isWithinObservationWindow;
  const isTerkunci = !access.canEdit || (access.isExpired && !access.isUnlockedByAdmin);
  const { isVarTempo, dueLabel } = getPendingVarDoseInfo(patient, isSelesai, todayYmd);

  const primaryCategory: PatientMonitoringClassification["primaryCategory"] = isSelesai
    ? "Selesai"
    : isObservasi
    ? "Observasi"
    : "Lainnya";

  return {
    primaryCategory,
    isObservasi,
    isSelesai,
    isVarTempo,
    isTerkunci,
    elapsedDays,
    progressDays: access.progressDays,
    varDueLabel: dueLabel,
    animalCondition,
    access
  };
}

export interface PatientMonitoringStats {
  total: number;
  observasi: number;
  selesai: number;
  varTempo: number;
  terkunci: number;
  lainnya: number;
  lainnyaNames: string[];
  // Alias agar Dashboard Desktop, Bar HP, dan Chip Filter memakai angka tunggal yang identik
  aktif: number;
  perluVar: number;
  dueCount: number;
  newCount: number;
  incomplete: number;
}

/**
 * Menghitung statistik ringkasan pasien lengkap dari satu fungsi terpusat.
 * Total = observasi + selesai + lainnya.
 * varTempo dan terkunci dapat tumpang tindih dengan observasi / selesai.
 */
export function computePatientMonitoringStats(
  completePatients: PatientMonitoringItem[] | null | undefined,
  incompleteCount: number,
  currentUser: UserAccessProfile | null | undefined,
  now: Date = new Date()
): PatientMonitoringStats {
  const safeList = Array.isArray(completePatients) ? completePatients.filter(Boolean) : [];
  let observasi = 0;
  let selesai = 0;
  let varTempo = 0;
  let terkunci = 0;
  let newCount = 0;
  const lainnyaNames: string[] = [];

  for (const p of safeList) {
    const cls = classifyPatientMonitoring(p, currentUser, now);
    if (cls.isObservasi) {
      observasi += 1;
    } else if (cls.isSelesai) {
      selesai += 1;
    } else {
      lainnyaNames.push(p.namaKorban || p.id_kasus || "Tanpa Nama");
    }

    if (cls.isVarTempo) {
      varTempo += 1;
    }
    if (cls.isTerkunci) {
      terkunci += 1;
    }
    if (checkPatientNotificationBadge(p).isNew) {
      newCount += 1;
    }
  }

  return {
    total: safeList.length,
    observasi,
    selesai,
    varTempo,
    terkunci,
    lainnya: lainnyaNames.length,
    lainnyaNames,
    aktif: observasi,
    perluVar: varTempo,
    dueCount: varTempo,
    newCount,
    incomplete: Math.max(0, Number(incompleteCount) || 0)
  };
}
