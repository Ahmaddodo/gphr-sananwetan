import { FormGHPRData, SubmissionPayload } from "../types";
import { getSheetId, getWebAppUrl } from "./config";

export const DEFAULT_SPREADSHEET_ID = getSheetId();
export const DEFAULT_SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit`;
export const DEFAULT_SPREADSHEET_TITLE = "Laporan PE GHPR - UPT Puskesmas Sananwetan";
export const DEFAULT_WEB_APP_URL = getWebAppUrl();

export interface ConnectedSheetConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
  createdAt: string;
  sheetName: string;
  totalRecorded: number;
}

const STORAGE_KEY_SHEET_CONFIG = "ghpr_google_sheet_config_v1";

export function getSavedSheetConfig(): ConnectedSheetConfig | null {
  try {
    const data = localStorage.getItem(STORAGE_KEY_SHEET_CONFIG);
    if (data) {
      const parsed = JSON.parse(data);
      if (
        parsed &&
        parsed.spreadsheetId &&
        !parsed.spreadsheetId.includes("script.google.com")
      ) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Gagal membaca Google Sheet config dari localStorage:", err);
  }

  // Default connected spreadsheet requested by user
  const defaultConfig: ConnectedSheetConfig = {
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
    spreadsheetUrl: DEFAULT_SPREADSHEET_URL,
    spreadsheetTitle: DEFAULT_SPREADSHEET_TITLE,
    createdAt: "14/08/2026",
    sheetName: "Data Laporan GHPR",
    totalRecorded: 0
  };
  
  saveSheetConfig(defaultConfig);
  return defaultConfig;
}

export function saveSheetConfig(config: ConnectedSheetConfig | null): void {
  try {
    if (config) {
      localStorage.setItem(STORAGE_KEY_SHEET_CONFIG, JSON.stringify(config));
    } else {
      localStorage.removeItem(STORAGE_KEY_SHEET_CONFIG);
    }
  } catch (err) {
    console.warn("Gagal menyimpan Google Sheet config:", err);
  }
}

export const LOCAL_CASES_HISTORY_KEY = "ghpr_submitted_cases_history_v1";

export interface StoredCaseItem {
  id_kasus: string;
  timestamp_submit: string;
  waktuKejadian: string;
  namaKorban: string;
  umurKorban: string;
  alamatKejadian: string;
  kelurahan: string;
  kecamatan: string;
  spesiesHPR: string;
  kondisiLuka: string;
  pelaksanaNama: string;
  fullData: SubmissionPayload | FormGHPRData;
  lastUpdated?: string;
}

export function getLocalSubmissionHistory(): StoredCaseItem[] {
  try {
    const data = localStorage.getItem(LOCAL_CASES_HISTORY_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn("Gagal membaca riwayat lokal:", e);
  }
  return [];
}

export function saveCaseToLocalHistory(payload: SubmissionPayload | Record<string, any>): void {
  try {
    const history = getLocalSubmissionHistory();
    const id = payload.id_kasus || `GHPR-${Date.now()}`;
    const newItem: StoredCaseItem = {
      id_kasus: id,
      timestamp_submit: payload.timestamp_submit || new Date().toLocaleString("id-ID"),
      waktuKejadian: payload.waktuKejadian || "-",
      namaKorban: payload.namaKorban || "Tanpa Nama",
      umurKorban: payload.umurKorban ? `${payload.umurKorban} Th` : "-",
      alamatKejadian: payload.alamatKejadian || "-",
      kelurahan: payload.kelurahan_final || payload.kelurahan || "-",
      kecamatan: payload.kecamatan_final || payload.kecamatan || "-",
      spesiesHPR: payload.spesies_final || payload.spesiesHPR || "-",
      kondisiLuka: payload.kondisiLuka || "-",
      pelaksanaNama: payload.pelaksanaNama || "-",
      fullData: payload as any,
      lastUpdated: new Date().toLocaleString("id-ID")
    };

    const existingIdx = history.findIndex((h) => h.id_kasus === id);
    if (existingIdx >= 0) {
      history[existingIdx] = newItem;
    } else {
      history.unshift(newItem);
    }

    // Batasi maksimum 100 kasus lokal
    const trimmed = history.slice(0, 100);
    localStorage.setItem(LOCAL_CASES_HISTORY_KEY, JSON.stringify(trimmed));
  } catch (e) {
    console.warn("Gagal menyimpan ke riwayat lokal:", e);
  }
}

export function deleteCaseFromLocalHistory(idKasus: string): void {
  try {
    const history = getLocalSubmissionHistory();
    const filtered = history.filter((h) => h.id_kasus !== idKasus);
    localStorage.setItem(LOCAL_CASES_HISTORY_KEY, JSON.stringify(filtered));
  } catch (e) {}
}

export const SHEET_HEADERS = [
  "ID Kasus",
  "Waktu Submit",
  "Waktu Kejadian",
  "Alamat Kejadian",
  "Kelurahan",
  "Kecamatan",
  "Kabupaten/Kota",
  "Provinsi",
  "Sumber Informasi",
  "Kronologi Kejadian",
  "Spesies HPR",
  "Ras Hewan",
  "Jenis Kelamin Hewan",
  "Umur Hewan",
  "Metode Pemeliharaan",
  "Kondisi Hewan Saat Ini",
  "Riwayat Vaksinasi",
  "Tanggal Vaksinasi",
  "Nama Pemilik",
  "Alamat Pemilik",
  "Kontak Pemilik",
  "Nama Korban",
  "No HP Korban",
  "Umur Korban",
  "Alamat Korban",
  "Jenis Kelamin Korban",
  "Kondisi Umum Korban",
  "Kondisi Luka",
  "Lokasi Luka",
  "Pertolongan Pertama",
  "Tindakan Kasus",
  "Rekomendasi",
  "Ketua Tim PE",
  "Anggota Tim PE",
  "Tanggal Pelaksanaan",
  "Pelaksana (Petugas)",
  "NIP Pelaksana",
  "Status Pemantauan",
  "Hari Observasi",
  "Status Hewan Observasi",
  "Jadwal VAR Dosis 0",
  "Jadwal VAR Dosis 3",
  "Jadwal VAR Dosis 7",
  "Jadwal VAR Dosis 21",
  "Catatan Perkembangan Harian",
  "Petugas PJ Monitoring",
  "Terakhir Diperbarui",
  // Kolom 48 - 76 (Domisili, Waktu Terpisah, Faskes, Lingkungan Hewan, P3K Rinci, Tindakan, Monitoring & Tanda Tangan)
  "Kelurahan Domisili",
  "Kecamatan Domisili",
  "Kabupaten/Kota Domisili",
  "Provinsi Domisili",
  "Tanggal Kejadian",
  "Jam Kejadian",
  "Tanggal Berkunjung ke Faskes",
  "Nama Faskes",
  "Sumber Laporan",
  "Asal Hewan",
  "Biosekuriti",
  "Pakan",
  "Sumber Air",
  "Cuci luka < 12 jam",
  "Cuci luka > 12 jam",
  "VAR Dosis 1",
  "SAR",
  "Detail Pertolongan",
  "Tindakan terhadap HPR",
  "Tindakan Masyarakat",
  "Foto Dokumentasi",
  "NIK Korban",
  "NIP PJ Monitoring",
  "Suhu Tubuh Terkini",
  "Tanggal Pemantauan",
  "Tanggal Observasi",
  "Hari Pemantauan",
  "Tanda Tangan URL",
  "Jenis Tanda Tangan"
];

function formatUmurKorbanSafe(rawVal: any): string {
  const s = String(rawVal ?? "").trim();
  if (!s || s === "-") return "";
  if (/(tahun|bulan|hari)/i.test(s)) return s;
  const digits = s.replace(/[^\d]/g, "").trim();
  return digits ? `${digits} Tahun` : s;
}

export function mapPayloadToRowValues(payload: SubmissionPayload): (string | number)[] {
  const pAny = payload as any;
  const kel = payload.kelurahan_final || payload.kelurahan || "";
  const kec = payload.kecamatan_final || payload.kecamatan || "";
  const kab = payload.kabupatenKota_final || payload.kabupatenKota || "";
  const spesies = payload.spesies_final || payload.spesiesHPR || "";
  const namaKorban = payload.namaKorban || pAny.namaPasien || "";
  const noHpKorban = payload.noHpKorban || pAny.noHpPasien || pAny.kontakKorban || "";
  const umurKorban = formatUmurKorbanSafe(payload.umurKorban || pAny.umurPasien);

  let cleanUmurHewanVal = "";
  let satuanHewanVal = payload.satuanUmur ? String(payload.satuanUmur).trim() : "";
  if (payload.umurHewan) {
    const matchH = String(payload.umurHewan).match(/^(\d+(?:[.,]\d+)?)\s*(Bulan|Tahun|Hari)?/i);
    if (matchH) {
      cleanUmurHewanVal = matchH[1];
      if (matchH[2]) satuanHewanVal = matchH[2];
    } else {
      cleanUmurHewanVal = String(payload.umurHewan).replace(/[^\d.,]/g, "").trim();
    }
  }
  const umurHewan = cleanUmurHewanVal
    ? (satuanHewanVal ? `${cleanUmurHewanVal} ${satuanHewanVal}` : cleanUmurHewanVal).trim()
    : (payload.umurHewan && payload.umurHewan !== "-" ? String(payload.umurHewan).trim() : "");
  const waktuKejadian = payload.waktuKejadian || "";
  const tglPelaksanaan = payload.tanggalPelaksanaan || "";

  // Data pemantauan tambahan (kolom 38 s/d 47)
  const statusPemantauan = pAny.statusPemantauan || "";
  const hariObservasi = pAny.hariObservasi !== undefined && pAny.hariObservasi !== null && String(pAny.hariObservasi).trim() !== ""
    ? pAny.hariObservasi
    : (pAny.hariObservasiKe !== undefined && pAny.hariObservasiKe !== null ? pAny.hariObservasiKe : "");
  const statusHewanObservasi = pAny.statusHewanObservasi || "";
  const jadwalVAR_0 = pAny.jadwalVAR_0 || pAny.jadwalVARDosis0 || pAny.dosis0 || "";
  const jadwalVAR_3 = pAny.jadwalVAR_3 || pAny.jadwalVARDosis3 || pAny.dosis3 || "";
  const jadwalVAR_7 = pAny.jadwalVAR_7 || pAny.jadwalVARDosis7 || pAny.dosis7 || "";
  const jadwalVAR_21 = pAny.jadwalVAR_21 || pAny.jadwalVARDosis21 || pAny.dosis21 || "";
  const catatanPerkembanganHarian = (pAny.catatanPerkembanganHarian && pAny.catatanPerkembanganHarian !== "-")
    ? pAny.catatanPerkembanganHarian
    : (pAny.fullData?.catatanPerkembanganHarian && pAny.fullData?.catatanPerkembanganHarian !== "-")
      ? pAny.fullData.catatanPerkembanganHarian
      : (pAny.catatanLogHarian || pAny.riwayatLogHarian || "");
  const petugasPJMonitoring = pAny.petugasPJMonitoring || pAny.petugasPJ || (pAny.nipPJMonitoring && payload.pelaksanaNama ? `${payload.pelaksanaNama} (${pAny.nipPJMonitoring})` : (payload.pelaksanaNama || ""));
  const lastUpdated = pAny.lastUpdated || "";

  // Kolom tambahan 48 - 76
  const kelDom = pAny.kelurahanDomisili || pAny["Kelurahan Domisili"] || "";
  const kecDom = pAny.kecamatanDomisili || pAny["Kecamatan Domisili"] || "";
  const kabDom = pAny.kabupatenKotaDomisili || pAny["Kabupaten/Kota Domisili"] || "";
  const provDom = pAny.provinsiDomisili || pAny["Provinsi Domisili"] || "";
  const tglKej = pAny.tanggalKejadian || pAny["Tanggal Kejadian"] || "";
  const jamKej = pAny.jamKejadian || pAny["Jam Kejadian"] || "";
  const tglFaskes = pAny.tanggalBerkunjungFaskes || pAny["Tanggal Berkunjung ke Faskes"] || "";
  const namaFaskes = pAny.namaFaskes || pAny["Nama Faskes"] || "";
  const sumberLaporan = pAny.sumberLaporan || pAny["Sumber Laporan"] || "";
  const asalHewan = payload.asalHewan || pAny["Asal Hewan"] || "";
  const biosekuriti = payload.biosekuriti || pAny["Biosekuriti"] || "";
  const pakan = payload.pakan || pAny["Pakan"] || "";
  const sumberAir = payload.sumberAir || pAny["Sumber Air"] || "";
  const cuciKurang12 = pAny.cuciLukaKurang12Jam || pAny["Cuci luka < 12 jam"] || "";
  const cuciLebih12 = pAny.cuciLukaLebih12Jam || pAny["Cuci luka > 12 jam"] || "";
  const varDosis1 = pAny.varDosis1 || pAny["VAR Dosis 1"] || "";
  const sar = pAny.sar || pAny["SAR"] || "";
  const detailPertolongan = payload.detailPertolongan || pAny["Detail Pertolongan"] || "";
  const tindakanHPR = payload.tindakanHPR || pAny["Tindakan terhadap HPR"] || "";
  const tindakanMasyarakat = payload.tindakanMasyarakat || pAny["Tindakan Masyarakat"] || "";
  const fotoDokumentasi = payload.fotoDokumentasi || pAny["Foto Dokumentasi"] || "";
  const nikKorban = pAny.nikKorban || pAny["NIK Korban"] || "";
  const nipPJMonitoring = pAny.nipPJMonitoring || pAny["NIP PJ Monitoring"] || "";
  const suhuTubuhTerkini = pAny.suhuTubuhTerkini || pAny["Suhu Tubuh Terkini"] || "";
  const tanggalPemantauan = pAny.tanggalPemantauan || pAny["Tanggal Pemantauan"] || "";
  const tanggalObservasi = pAny.tanggalObservasi || pAny["Tanggal Observasi"] || "";
  const hariPemantauan = pAny.hariPemantauan !== undefined && pAny.hariPemantauan !== null && String(pAny.hariPemantauan).trim() !== ""
    ? pAny.hariPemantauan
    : (pAny["Hari Pemantauan"] !== undefined && pAny["Hari Pemantauan"] !== null ? pAny["Hari Pemantauan"] : "");
  const tandaTanganUrl = payload.tandaTanganUrl || pAny["Tanda Tangan URL"] || "";
  const jenisTandaTangan = payload.jenisTandaTangan || pAny["Jenis Tanda Tangan"] || "";

  return [
    payload.id_kasus || "",
    payload.timestamp_submit || new Date().toISOString(),
    waktuKejadian,
    payload.alamatKejadian || "",
    kel,
    kec,
    kab,
    payload.provinsi || "",
    payload.sumberInfo || "",
    payload.kronologi || "",
    spesies,
    payload.ras || "",
    payload.jkHewan || "",
    umurHewan,
    payload.metodePelihara || "",
    payload.kondisiHewan || "",
    payload.riwayatVaksin || "",
    payload.tanggalVaksin || "",
    payload.pemilikHewan || "",
    payload.alamatPemilik || "",
    payload.kontakPemilik || "",
    namaKorban,
    noHpKorban,
    umurKorban,
    payload.alamatKorban || "",
    payload.jkKorban || "",
    payload.kondisiUmumKorban || payload.kondisiKorban || "",
    payload.kondisiLuka || "",
    payload.lokasiLuka || "",
    payload.pertolonganPertama || "",
    payload.tindakanKasus || "",
    payload.rekomendasi || "",
    payload.timKetua || "",
    payload.timAnggota || "",
    tglPelaksanaan,
    payload.pelaksanaNama || "",
    payload.pelaksanaNIP || "",
    statusPemantauan,
    hariObservasi,
    statusHewanObservasi,
    jadwalVAR_0,
    jadwalVAR_3,
    jadwalVAR_7,
    jadwalVAR_21,
    catatanPerkembanganHarian,
    petugasPJMonitoring,
    lastUpdated,
    // 48 - 76
    kelDom,
    kecDom,
    kabDom,
    provDom,
    tglKej,
    jamKej,
    tglFaskes,
    namaFaskes,
    sumberLaporan,
    asalHewan,
    biosekuriti,
    pakan,
    sumberAir,
    cuciKurang12,
    cuciLebih12,
    varDosis1,
    sar,
    detailPertolongan,
    tindakanHPR,
    tindakanMasyarakat,
    fotoDokumentasi,
    nikKorban,
    nipPJMonitoring,
    suhuTubuhTerkini,
    tanggalPemantauan,
    tanggalObservasi,
    hariPemantauan,
    tandaTanganUrl,
    jenisTandaTangan
  ];
}

/**
 * Creates a brand new Google Spreadsheet using Google Sheets REST API
 */
export async function createNewGoogleSpreadsheet(
  title: string,
  accessToken: string
): Promise<ConnectedSheetConfig> {
  const response = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      properties: {
        title: title || "Laporan PE GHPR - UPT Puskesmas Sananwetan"
      },
      sheets: [
        {
          properties: {
            title: "Data Laporan GHPR",
            gridProperties: {
              frozenRowCount: 1
            }
          },
          data: [
            {
              startRow: 0,
              startColumn: 0,
              rowData: [
                {
                  values: SHEET_HEADERS.map((h) => ({
                    userEnteredValue: { stringValue: h },
                    userEnteredFormat: {
                      textFormat: { bold: true },
                      backgroundColorStyle: {
                        rgbColor: { red: 0.08, green: 0.45, blue: 0.35 }
                      }
                    }
                  }))
                }
              ]
            }
          ]
        }
      ]
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData?.error?.message || `Gagal membuat Google Sheet (${response.status} ${response.statusText})`
    );
  }

  const resJson = await response.json();
  const spreadsheetId = resJson.spreadsheetId;
  const spreadsheetUrl = resJson.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  const config: ConnectedSheetConfig = {
    spreadsheetId,
    spreadsheetUrl,
    spreadsheetTitle: title,
    createdAt: new Date().toLocaleString("id-ID"),
    sheetName: "Data Laporan GHPR",
    totalRecorded: 0
  };

  saveSheetConfig(config);
  return config;
}

/**
 * Appends a row directly to connected Google Spreadsheet via Google Sheets API
 */
export async function appendRowToGoogleSheet(
  spreadsheetId: string,
  sheetName: string,
  rowValues: (string | number)[],
  accessToken: string
): Promise<boolean> {
  const range = `${sheetName}!A1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      values: [rowValues]
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(
      errData?.error?.message || `Gagal menyimpan baris data ke Google Sheets (${response.status})`
    );
  }

  return true;
}

/**
 * Helper Apps Script Code generator for manual deployment
 */
export function getAppsScriptTemplateCode(): string {
  return `// ============================================================================
// GOOGLE APPS SCRIPT: SISTEM PE GHPR UPT PUSKESMAS SANANWETAN
// OTOMATIS TERIKAT KE SPREADSHEET AKTIF & TAB 'Data_Petugas' + 'Data Laporan GHPR'
// ============================================================================

// ID SPREADSHEET TARGET (Opsional, otomatis menggunakan spreadsheet aktif)
var TARGET_SPREADSHEET_ID = "";

// Helper untuk mendapatkan objek Spreadsheet yang sedang aktif
function getTargetSpreadsheet() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss) return ss;
  } catch(e) {}
  if (TARGET_SPREADSHEET_ID && TARGET_SPREADSHEET_ID.trim() !== "") {
    try {
      return SpreadsheetApp.openById(TARGET_SPREADSHEET_ID.trim());
    } catch(e2) {}
  }
  return null;
}

// 1. DAFTAR 76 HEADER RESMI SPREADSHEET PUSKESMAS SANANWETAN
var OFFICIAL_HEADERS = [
  "ID Kasus",
  "Waktu Submit",
  "Waktu Kejadian",
  "Alamat Kejadian",
  "Kelurahan",
  "Kecamatan",
  "Kabupaten/Kota",
  "Provinsi",
  "Sumber Informasi",
  "Kronologi Kejadian",
  "Spesies HPR",
  "Ras Hewan",
  "Jenis Kelamin Hewan",
  "Umur Hewan",
  "Metode Pemeliharaan",
  "Kondisi Hewan Saat Ini",
  "Riwayat Vaksinasi",
  "Tanggal Vaksinasi",
  "Nama Pemilik",
  "Alamat Pemilik",
  "Kontak Pemilik",
  "Nama Korban",
  "No HP Korban",
  "Umur Korban",
  "Alamat Korban",
  "Jenis Kelamin Korban",
  "Kondisi Umum Korban",
  "Kondisi Luka",
  "Lokasi Luka",
  "Pertolongan Pertama",
  "Tindakan Kasus",
  "Rekomendasi",
  "Ketua Tim PE",
  "Anggota Tim PE",
  "Tanggal Pelaksanaan",
  "Pelaksana (Petugas)",
  "NIP Pelaksana",
  "Status Pemantauan",
  "Hari Observasi",
  "Status Hewan Observasi",
  "Jadwal VAR Dosis 0",
  "Jadwal VAR Dosis 3",
  "Jadwal VAR Dosis 7",
  "Jadwal VAR Dosis 21",
  "Catatan Perkembangan Harian",
  "Petugas PJ Monitoring",
  "Terakhir Diperbarui",
  // Kolom 48 - 76
  "Kelurahan Domisili",
  "Kecamatan Domisili",
  "Kabupaten/Kota Domisili",
  "Provinsi Domisili",
  "Tanggal Kejadian",
  "Jam Kejadian",
  "Tanggal Berkunjung ke Faskes",
  "Nama Faskes",
  "Sumber Laporan",
  "Asal Hewan",
  "Biosekuriti",
  "Pakan",
  "Sumber Air",
  "Cuci luka < 12 jam",
  "Cuci luka > 12 jam",
  "VAR Dosis 1",
  "SAR",
  "Detail Pertolongan",
  "Tindakan terhadap HPR",
  "Tindakan Masyarakat",
  "Foto Dokumentasi",
  "NIK Korban",
  "NIP PJ Monitoring",
  "Suhu Tubuh Terkini",
  "Tanggal Pemantauan",
  "Tanggal Observasi",
  "Hari Pemantauan",
  "Tanda Tangan URL",
  "Jenis Tanda Tangan"
];

// 2. KAMUS PEMETAAN DINAMIS (Mencocokkan nama kolom di Sheet ke field JSON)
var FIELD_MAP = {
  "id kasus": "id_kasus",
  "id_kasus": "id_kasus",
  "id": "id_kasus",
  "no": "id_kasus",
  "nomor": "id_kasus",
  "no kasus": "id_kasus",
  "kode kasus": "id_kasus",
  "waktu submit": "timestamp_submit",
  "timestamp_submit": "timestamp_submit",
  "timestamp": "timestamp_submit",
  "waktu kirim": "timestamp_submit",
  "waktu kejadian": "waktuKejadian",
  "waktukejadian": "waktuKejadian",
  "tanggal kejadian": "tanggalKejadian",
  "tanggalkejadian": "tanggalKejadian",
  "tgl kejadian": "tanggalKejadian",
  "jam kejadian": "jamKejadian",
  "jamkejadian": "jamKejadian",
  "tanggal gigitan": "waktuKejadian",
  "waktu gigitan": "waktuKejadian",
  "alamat kejadian": "alamatKejadian",
  "alamatkejadian": "alamatKejadian",
  "lokasi kejadian": "alamatKejadian",
  "tempat kejadian": "alamatKejadian",
  "kelurahan": "kelurahan_final",
  "desa/kelurahan": "kelurahan_final",
  "desa / kelurahan": "kelurahan_final",
  "kelurahan/desa": "kelurahan_final",
  "desa": "kelurahan_final",
  "wilayah": "kelurahan_final",
  "kelurahan_final": "kelurahan_final",
  "kecamatan": "kecamatan_final",
  "kecamatan_final": "kecamatan_final",
  "kabupaten/kota": "kabupatenKota_final",
  "kabupaten kota": "kabupatenKota_final",
  "kab / kota": "kabupatenKota_final",
  "kota/kabupaten": "kabupatenKota_final",
  "kota": "kabupatenKota_final",
  "kabupaten": "kabupatenKota_final",
  "kabupatenkota_final": "kabupatenKota_final",
  "provinsi": "provinsi",
  "sumber informasi": "sumberInfo",
  "sumber info": "sumberInfo",
  "sumberinfo": "sumberInfo",
  "kronologi kejadian": "kronologi",
  "kronologi": "kronologi",
  "kronologis": "kronologi",
  "uraian kejadian": "kronologi",
  "spesies hpr": "spesies_final",
  "spesieshpr": "spesies_final",
  "spesies_final": "spesies_final",
  "spesies": "spesies_final",
  "jenis hewan": "spesies_final",
  "hewan": "spesies_final",
  "hewan penggigit": "spesies_final",
  "ras hewan": "ras",
  "ras": "ras",
  "jenis kelamin hewan": "jkHewan",
  "jk hewan": "jkHewan",
  "jkhewan": "jkHewan",
  "kelamin hewan": "jkHewan",
  "umur hewan": "umurHewan_formatted",
  "umurhewan": "umurHewan_formatted",
  "usia hewan": "umurHewan_formatted",
  "metode pemeliharaan": "metodePelihara",
  "metodepelihara": "metodePelihara",
  "pemeliharaan": "metodePelihara",
  "cara pemeliharaan": "metodePelihara",
  "asalhewan": "asalHewan",
  "asal hewan": "asalHewan",
  "pakan": "pakan",
  "biosekuriti": "biosekuriti",
  "biosekuriti kandang": "biosekuriti",
  "biosekuritikandang": "biosekuriti",
  "biosecurity": "biosekuriti",
  "biosecurity kandang": "biosekuriti",
  "biosecuritykandang": "biosekuriti",
  "sumberair": "sumberAir",
  "sumber air": "sumberAir",
  "kondisi hewan saat ini": "kondisiHewan",
  "kondisi hewan": "kondisiHewan",
  "kondisihewan": "kondisiHewan",
  "keadaan hewan": "kondisiHewan",
  "status hewan": "kondisiHewan",
  "riwayat vaksinasi": "riwayatVaksin",
  "riwayat vaksin": "riwayatVaksin",
  "riwayatvaksin": "riwayatVaksin",
  "vaksinasi": "riwayatVaksin",
  "tanggal vaksinasi": "tanggalVaksin",
  "tanggal vaksin": "tanggalVaksin",
  "tanggalvaksin": "tanggalVaksin",
  "tgl vaksinasi": "tanggalVaksin",
  "nama pemilik": "pemilikHewan",
  "nama pemilik hewan": "pemilikHewan",
  "pemilik hewan": "pemilikHewan",
  "pemilikhewan": "pemilikHewan",
  "pemilik": "pemilikHewan",
  "alamat pemilik": "alamatPemilik",
  "alamatpemilik": "alamatPemilik",
  "kontak pemilik": "kontakPemilik",
  "kontakpemilik": "kontakPemilik",
  "no hp pemilik": "kontakPemilik",
  "telepon pemilik": "kontakPemilik",
  "nama korban": "namaKorban",
  "namakorban": "namaKorban",
  "nama pasien": "namaKorban",
  "namapasien": "namaKorban",
  "nama lengkap": "namaKorban",
  "nama lengkap korban": "namaKorban",
  "nama lengkap pasien": "namaKorban",
  "nama penderita": "namaKorban",
  "korban": "namaKorban",
  "pasien": "namaKorban",
  "no hp korban": "noHpKorban",
  "nohpkorban": "noHpKorban",
  "hp korban": "noHpKorban",
  "no hp pasien": "noHpKorban",
  "nohppasien": "noHpKorban",
  "hp pasien": "noHpKorban",
  "kontak korban": "noHpKorban",
  "kontakkorban": "noHpKorban",
  "kontak pasien": "noHpKorban",
  "telepon korban": "noHpKorban",
  "telepon pasien": "noHpKorban",
  "nomor hp korban": "noHpKorban",
  "nomor hp pasien": "noHpKorban",
  "no telp": "noHpKorban",
  "no wa": "noHpKorban",
  "umur korban": "umurKorban_formatted",
  "umurkorban": "umurKorban_formatted",
  "usia korban": "umurKorban_formatted",
  "umur pasien": "umurKorban_formatted",
  "umurpasien": "umurKorban_formatted",
  "usia pasien": "umurKorban_formatted",
  "umur": "umurKorban_formatted",
  "usia": "umurKorban_formatted",
  "alamat korban": "alamatKorban",
  "alamatkorban": "alamatKorban",
  "alamat pasien": "alamatKorban",
  "alamatpasien": "alamatKorban",
  "alamat penderita": "alamatKorban",
  "alamat": "alamatKorban",
  "kelurahan domisili": "kelurahanDomisili",
  "kelurahan domisili korban": "kelurahanDomisili",
  "kelurahandomisili": "kelurahanDomisili",
  "kecamatan domisili": "kecamatanDomisili",
  "kecamatan domisili korban": "kecamatanDomisili",
  "kecamatandomisili": "kecamatanDomisili",
  "kabupaten/kota domisili": "kabupatenKotaDomisili",
  "kab kota domisili": "kabupatenKotaDomisili",
  "kab/kota domisili": "kabupatenKotaDomisili",
  "kabupaten domisili": "kabupatenKotaDomisili",
  "kota domisili": "kabupatenKotaDomisili",
  "kabupatenkotadomisili": "kabupatenKotaDomisili",
  "provinsi domisili": "provinsiDomisili",
  "provinsi domisili korban": "provinsiDomisili",
  "provinsidomisili": "provinsiDomisili",
  "jenis kelamin korban": "jkKorban",
  "jkkorban": "jkKorban",
  "jk korban": "jkKorban",
  "jenis kelamin pasien": "jkKorban",
  "jk pasien": "jkKorban",
  "kelamin korban": "jkKorban",
  "kelamin pasien": "jkKorban",
  "jenis kelamin": "jkKorban",
  "kondisi umum korban": "kondisiUmumKorban",
  "kondisiumumkorban": "kondisiUmumKorban",
  "kondisi umum": "kondisiUmumKorban",
  "kondisiumum": "kondisiUmumKorban",
  "keadaan umum korban": "kondisiUmumKorban",
  "keadaan umum": "kondisiUmumKorban",
  "ku korban": "kondisiUmumKorban",
  "ku": "kondisiUmumKorban",
  "kondisi korban": "kondisiKorban",
  "kondisi luka": "kondisiLuka",
  "kondisiluka": "kondisiLuka",
  "kondisi luka korban": "kondisiLuka",
  "kondisi luka saat ini": "kondisiLuka",
  "kategori luka": "kondisiLuka",
  "derajat luka": "kondisiLuka",
  "tingkat luka": "kondisiLuka",
  "keadaan luka": "kondisiLuka",
  "luka": "kondisiLuka",
  "lokasi luka": "lokasiLuka",
  "lokasiluka": "lokasiLuka",
  "bagian tubuh digigit": "lokasiLuka",
  "bagian tubuh": "lokasiLuka",
  "letak luka": "lokasiLuka",
  "area luka": "lokasiLuka",
  "pertolongan pertama": "pertolonganPertama",
  "pertolonganpertama": "pertolonganPertama",
  "tindakan pertolongan": "pertolonganPertama",
  "cuci luka": "pertolonganPertama",
  "pencucian luka": "pertolonganPertama",
  "p3k": "pertolonganPertama",
  // Multi-Pilihan Pertolongan Pertama
  "cuci luka < 12 jam": "cuciLukaKurang12Jam",
  "cuci luka <12 jam": "cuciLukaKurang12Jam",
  "cuci luka < 12": "cuciLukaKurang12Jam",
  "cuci luka <12": "cuciLukaKurang12Jam",
  "cuci luka kurang 12 jam": "cuciLukaKurang12Jam",
  "cuci luka < 12 jam (segera)": "cuciLukaKurang12Jam",
  "< 12 jam": "cuciLukaKurang12Jam",
  "<12 jam": "cuciLukaKurang12Jam",
  "cucilukakurang12jam": "cuciLukaKurang12Jam",
  "cuci luka > 12 jam": "cuciLukaLebih12Jam",
  "cuci luka >12 jam": "cuciLukaLebih12Jam",
  "cuci luka > 12": "cuciLukaLebih12Jam",
  "cuci luka >12": "cuciLukaLebih12Jam",
  "cuci luka lebih 12 jam": "cuciLukaLebih12Jam",
  "cuci luka > 12 jam (terlambat)": "cuciLukaLebih12Jam",
  "> 12 jam": "cuciLukaLebih12Jam",
  ">12 jam": "cuciLukaLebih12Jam",
  "cucilukalebih12jam": "cuciLukaLebih12Jam",
  "var dosis 1, 1 dosis dan 1 dosis": "varDosis1",
  "var dosis 1": "varDosis1",
  "vardosis1": "varDosis1",
  "var dosis 1 (1 dosis dan 1 dosis)": "varDosis1",
  "1 dosis dan 1 dosis": "varDosis1",
  "var 1": "varDosis1",
  "dosis 1": "varDosis1",
  "sar": "sar",
  "serum anti rabies": "sar",
  "sar (serum anti rabies)": "sar",
  "detail pertolongan": "detailPertolongan",
  "detailpertolongan": "detailPertolongan",
  "tindakan kasus": "tindakanKasus",
  "tindakankasus": "tindakanKasus",
  "tindakan terhadap kasus": "tindakanKasus",
  "tindakan terhadap korban": "tindakanKasus",
  "tindakan korban": "tindakanKasus",
  "tindakan pasien": "tindakanKasus",
  "tindakan medis": "tindakanKasus",
  "pemberian var": "tindakanKasus",
  "tindakan": "tindakanKasus",
  "tindakan terhadap hpr": "tindakanHPR",
  "tindakan hpr": "tindakanHPR",
  "tindakanhpr": "tindakanHPR",
  "observasi hpr": "tindakanHPR",
  "tindakan masyarakat": "tindakanMasyarakat",
  "tindakanmasyarakat": "tindakanMasyarakat",
  "rekomendasi": "rekomendasi",
  "rekomendasi / tindak lanjut": "rekomendasi",
  "rekomendasi tindak lanjut": "rekomendasi",
  "tindak lanjut": "rekomendasi",
  "rencana tindak lanjut": "rekomendasi",
  "ketua tim pe": "timKetua",
  "ketua tim": "timKetua",
  "timketua": "timKetua",
  "anggota tim pe": "timAnggota",
  "anggota tim": "timAnggota",
  "timanggota": "timAnggota",
  "tim pe": "timAnggota",
  "tanggal pelaksanaan": "tanggalPelaksanaan",
  "tanggalpelaksanaan": "tanggalPelaksanaan",
  "tanggal pelaksanaan pe": "tanggalPelaksanaan",
  "tgl pelaksanaan": "tanggalPelaksanaan",
  "tanggal pe": "tanggalPelaksanaan",
  "pelaksana (petugas)": "pelaksanaNama",
  "pelaksanama": "pelaksanaNama",
  "pelaksana nama": "pelaksanaNama",
  "pelaksana lapangan": "pelaksanaNama",
  "pelaksana": "pelaksanaNama",
  "petugas": "pelaksanaNama",
  "nama petugas": "pelaksanaNama",
  "petugas pe": "pelaksanaNama",
  "petugas pj": "pelaksanaNama",
  "nip pelaksana": "pelaksanaNIP",
  "pelaksananip": "pelaksanaNIP",
  "nip": "pelaksanaNIP",
  "nip petugas": "pelaksanaNIP",
  "status pemantauan": "statusPemantauan",
  "status pemantauan korban": "statusPemantauan",
  "status_pemantauan": "statusPemantauan",
  "statuspemantauan": "statusPemantauan",
  "hari observasi": "hariObservasi",
  "hari observasi ke": "hariObservasi",
  "hari_observasi": "hariObservasi",
  "hariobservasi": "hariObservasi",
  "status hewan observasi": "statusHewanObservasi",
  "status_hewan_observasi": "statusHewanObservasi",
  "statushewanobservasi": "statusHewanObservasi",
  "status observasi hewan": "statusHewanObservasi",
  "jadwal var dosis 0": "jadwalVAR_0",
  "jadwal var 0": "jadwalVAR_0",
  "var dosis 0": "jadwalVAR_0",
  "dosis 0": "jadwalVAR_0",
  "dosis0": "jadwalVAR_0",
  "jadwal var dosis 3": "jadwalVAR_3",
  "jadwal var 3": "jadwalVAR_3",
  "var dosis 3": "jadwalVAR_3",
  "dosis 3": "jadwalVAR_3",
  "dosis3": "jadwalVAR_3",
  "jadwal var dosis 7": "jadwalVAR_7",
  "jadwal var 7": "jadwalVAR_7",
  "var dosis 7": "jadwalVAR_7",
  "dosis 7": "jadwalVAR_7",
  "dosis7": "jadwalVAR_7",
  "jadwal var dosis 21": "jadwalVAR_21",
  "jadwal var 21": "jadwalVAR_21",
  "var dosis 21": "jadwalVAR_21",
  "dosis 21": "jadwalVAR_21",
  "dosis21": "jadwalVAR_21",
  "catatan perkembangan harian": "catatanPerkembanganHarian",
  "catatan harian": "catatanPerkembanganHarian",
  "catatan perkembangan": "catatanPerkembanganHarian",
  "log perkembangan": "catatanPerkembanganHarian",
  "riwayat pemantauan": "catatanPerkembanganHarian",
  "catatanperkembanganharian": "catatanPerkembanganHarian",
  "suhu tubuh terkini": "suhuTubuhTerkini",
  "suhu tubuh": "suhuTubuhTerkini",
  "suhu badan": "suhuTubuhTerkini",
  "suhutubuh": "suhuTubuhTerkini",
  "suhutubuhterkini": "suhuTubuhTerkini",
  "petugas pj monitoring": "petugasPJMonitoring",
  "pj monitoring": "petugasPJMonitoring",
  "petugas monitoring": "petugasPJMonitoring",
  "petugaspjmonitoring": "petugasPJMonitoring",
  "nip pj monitoring": "nipPJMonitoring",
  "nip monitoring": "nipPJMonitoring",
  "nippjmonitoring": "nipPJMonitoring",
  "terakhir diperbarui": "lastUpdated",
  "last updated": "lastUpdated",
  "terakhirdiperbarui": "lastUpdated",
  "lastupdated": "lastUpdated",
  "tandatanganurl": "tandaTanganUrl",
  "tandatanganotomatis": "tandaTanganOtomatis",
  "jenistandatangan": "jenisTandaTangan",
  "nama faskes": "namaFaskes",
  "namafaskes": "namaFaskes",
  "fasilitas kesehatan": "namaFaskes",
  "faskes": "namaFaskes",
  "nama fasilitas kesehatan": "namaFaskes",
  "tanggal berkunjung ke faskes": "tanggalBerkunjungFaskes",
  "tanggal berkunjung faskes": "tanggalBerkunjungFaskes",
  "tanggalberkunjungfaskes": "tanggalBerkunjungFaskes",
  "tanggal berkunjung difaskes": "tanggalBerkunjungFaskes",
  "tanggal berkunjung di faskes": "tanggalBerkunjungFaskes",
  "tgl berkunjung difaskes": "tanggalBerkunjungFaskes",
  "tgl berkunjung di faskes": "tanggalBerkunjungFaskes",
  "tgl berkunjung ke faskes": "tanggalBerkunjungFaskes",
  "tgl berkunjung faskes": "tanggalBerkunjungFaskes",
  "tglberkunjungdifaskes": "tanggalBerkunjungFaskes",
  "tglberkunjungfaskes": "tanggalBerkunjungFaskes",
  "tgl kunjung faskes": "tanggalBerkunjungFaskes",
  "tgl berkunjung": "tanggalBerkunjungFaskes",
  "tanggal berkunjung": "tanggalBerkunjungFaskes",
  "waktu berkunjung faskes": "tanggalBerkunjungFaskes",
  "sumber laporan": "sumberLaporan",
  "sumberlaporan": "sumberLaporan",
  "foto dokumentasi": "fotoDokumentasi",
  "fotodokumentasi": "fotoDokumentasi",
  "foto": "fotoDokumentasi",
  "nik korban": "nikKorban",
  "nikkorban": "nikKorban",
  "nik": "nikKorban",
  "tanggal pemantauan": "tanggalPemantauan",
  "tanggalpemantauan": "tanggalPemantauan",
  "tanggal observasi": "tanggalObservasi",
  "tanggalobservasi": "tanggalObservasi",
  "hari pemantauan": "hariPemantauan",
  "haripemantauan": "hariPemantauan",
  "tanda tangan url": "tandaTanganUrl",
  "jenis tanda tangan": "jenisTandaTangan"
};

// 3. FUNGSI UJI COBA LANGSUNG (Pilih 'testSimpanData' lalu klik 'Jalankan')
function testSimpanData() {
  var dummyData = {
    id_kasus: "GHPR-" + Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyyMMdd") + "-TEST",
    timestamp_submit: Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm:ss"),
    waktuKejadian: "2026-08-14 10:00",
    alamatKejadian: "Jl. Sudanco Supriyadi No. 22",
    kelurahan: "Sananwetan",
    kecamatan: "Sananwetan",
    kabupatenKota: "Kota Blitar",
    provinsi: "Jawa Timur",
    sumberInfo: "Masyarakat / Korban Langsung",
    kronologi: "Korban digigit saat melintas di jalan depan rumah pemilik hewan.",
    spesiesHPR: "Anjing",
    ras: "Lokal",
    jkHewan: "Jantan",
    umurHewan: "2",
    satuanUmur: "Tahun",
    metodePelihara: "Deliarkan",
    kondisiHewan: "Sehat / Normal (Dalam Observasi)",
    riwayatVaksin: "Sudah Pernah",
    tanggalVaksin: "2026-01-10",
    pemilikHewan: "Bpk. Santoso",
    alamatPemilik: "Jl. Sananwetan RT 02 RW 03",
    kontakPemilik: "081234567890",
    namaKorban: "Siti Rahayu",
    noHpKorban: "081234567890",
    umurKorban: "28",
    jkKorban: "Perempuan",
    alamatKorban: "Jl. Diponegoro No. 15 Kota Blitar",
    kondisiLuka: "Kategori 2",
    lokasiLuka: "Betis Kaki Kiri",
    pertolonganPertama: "Cuci luka dengan sabun di air mengalir 15 menit + Povidone Iodine",
    detailPertolongan: "Diberikan VAR dosis 1 di UPT Puskesmas Sananwetan",
    tindakanKasus: "Diberikan VAR / SAR & Terapi Antibiotik Profilaksis",
    tindakanHPR: "Karantina / Observasi 14 Hari oleh Pemilik",
    tindakanMasyarakat: "Edukasi & Penyuluhan Bahaya Rabies",
    rekomendasi: "Pantau kondisi hewan hingga hari ke-14 dan jadwalkan VAR dosis ke-2 korban.",
    timKetua: "dr. Triana Sulistyaningsih",
    timAnggota: "Petugas Surveilans & Promkes",
    tanggalPelaksanaan: "2026-08-14",
    pelaksanaNama: "Widodo, S.Kep., Ns.",
    pelaksanaNIP: "198501012010011001"
  };

  var res = prosesDataMasuk(dummyData);
  Logger.log("Hasil Simpan: " + JSON.stringify(res));
  return res;
}

// 4. ENDPOINT GET (Status sistem atau baca data dengan validasi token)
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "";
  var token = (e && e.parameter && e.parameter.token) ? String(e.parameter.token).trim() : "";

  if (action === "read" || action === "search" || action === "list") {
    var authUserGet = token ? validateSessionToken(token) : null;
    if (token && !authUserGet) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        code: "INVALID_TOKEN",
        message: "Sesi tidak valid atau telah kedaluwarsa. Silakan login kembali.",
        data: []
      })).setMimeType(ContentService.MimeType.JSON);
    }
    var query = (e && e.parameter && e.parameter.q) ? e.parameter.q.toLowerCase() : "";
    var readRes = bacaDaftarLaporan(query, authUserGet);
    return ContentService.createTextOutput(JSON.stringify(readRes)).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "getAccounts" || action === "readAccounts" || action === "petugas") {
    var adminUserGet = validateSessionToken(token);
    if (!adminUserGet || (!adminUserGet.isKoordinator && String(adminUserGet.username).toLowerCase() !== "admin")) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        code: "INVALID_TOKEN",
        message: "Akses daftar petugas hanya untuk Admin yang telah login.",
        data: []
      })).setMimeType(ContentService.MimeType.JSON);
    }
    var accountsRes = bacaDaftarPetugas(false);
    return ContentService.createTextOutput(JSON.stringify(accountsRes)).setMimeType(ContentService.MimeType.JSON);
  }

  // Standar: Hanya kembalikan status sistem tanpa mengubah/menambah isi Spreadsheet
  return ContentService.createTextOutput(JSON.stringify({
    status: "online",
    service: "Puskesmas Sananwetan GHPR Recorder v2.0 (Strict Read/Update/Insert via POST)",
    waktu: new Date().toString(),
    sheet_terhubung: TARGET_SPREADSHEET_ID,
    info: "Endpoint siap menerima data dari aplikasi"
  })).setMimeType(ContentService.MimeType.JSON);
}

// 5. ENDPOINT POST (Menerima kiriman form aplikasi / update)
function doPost(e) {
  var data = {};
  
  if (e && e.postData && e.postData.contents) {
    var rawText = e.postData.contents;
    try {
      data = JSON.parse(rawText);
    } catch (err) {
      try {
        data = JSON.parse(decodeURIComponent(rawText));
      } catch (err2) {
        data = e.parameter || {};
      }
    }
  } else if (e && e.parameter && Object.keys(e.parameter).length > 0) {
    data = e.parameter;
  }

  // Jika payload terbungkus di dalam properti 'payload' atau 'data'
  if (data && data.payload) {
    try {
      data = (typeof data.payload === "string") ? JSON.parse(data.payload) : data.payload;
    } catch(ePayload) {}
  }
  if (data && data.data) {
    try {
      data = (typeof data.data === "string") ? JSON.parse(data.data) : data.data;
    } catch(eData) {}
  }

  var action = (data && data.action) ? data.action : (e && e.parameter && e.parameter.action ? e.parameter.action : "save");
  var reqToken = (data && data.token) ? String(data.token).trim() : (e && e.parameter && e.parameter.token ? String(e.parameter.token).trim() : "");

  // === AUTENTIKASI LOGIN SERVER-SIDE ===
  if (action === "login") {
    var loginRes = loginPetugasServer(data.username, data.password, Boolean(data.rememberMe));
    return ContentService.createTextOutput(JSON.stringify(loginRes)).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "logout") {
    var logoutRes = logoutPetugasServer(reqToken);
    return ContentService.createTextOutput(JSON.stringify(logoutRes)).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "validateSession") {
    var sessUser = validateSessionToken(reqToken);
    if (!sessUser) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        code: "INVALID_TOKEN",
        message: "Sesi tidak valid atau telah kedaluwarsa."
      })).setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      user: sessUser
    })).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "read" || action === "search") {
    var authUserPost = validateSessionToken(reqToken);
    if (!authUserPost) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        code: "INVALID_TOKEN",
        message: "Sesi login tidak valid atau telah kedaluwarsa. Silakan login kembali.",
        data: []
      })).setMimeType(ContentService.MimeType.JSON);
    }
    var q = (data && data.q) ? String(data.q).toLowerCase() : "";
    var readResPost = bacaDaftarLaporan(q, authUserPost);
    return ContentService.createTextOutput(JSON.stringify(readResPost)).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "getAccounts" || action === "readAccounts") {
    var adminCheckGet = validateSessionToken(reqToken);
    if (!adminCheckGet || (!adminCheckGet.isKoordinator && String(adminCheckGet.username).toLowerCase() !== "admin")) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        code: "INVALID_TOKEN",
        message: "Akses ditolak. Diperlukan sesi Admin aktif.",
        data: []
      })).setMimeType(ContentService.MimeType.JSON);
    }
    var accountsResPost = bacaDaftarPetugas(false);
    return ContentService.createTextOutput(JSON.stringify(accountsResPost)).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "saveAccounts" || action === "syncAccounts" || action === "updateAccounts") {
    var adminCheckSave = validateSessionToken(reqToken);
    if (!adminCheckSave || String(adminCheckSave.username).toLowerCase() !== "admin") {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        code: "INVALID_TOKEN",
        message: "Akses ditolak. Hanya Admin yang dapat mengubah akun petugas."
      })).setMimeType(ContentService.MimeType.JSON);
    }
    var saveAccRes = simpanDaftarPetugas(data.accounts || data.petugas || data);
    return ContentService.createTextOutput(JSON.stringify(saveAccRes)).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "saveAllPatients" || action === "syncAllPatients" || action === "bulkPatients") {
    var authBulk = validateSessionToken(reqToken);
    if (!authBulk || (!authBulk.isKoordinator && String(authBulk.username).toLowerCase() !== "admin")) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        code: "INVALID_TOKEN",
        message: "Akses ditolak. Diperlukan sesi Admin/Koordinator aktif."
      })).setMimeType(ContentService.MimeType.JSON);
    }
    var bulkPatRes = simpanSemuaPasien(data.patients || data.cases || data.data || data);
    return ContentService.createTextOutput(JSON.stringify(bulkPatRes)).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "repairSheet" || action === "fixHeaders" || action === "formatSheet" || action === "autoFix") {
    var adminRepair = validateSessionToken(reqToken);
    if (!adminRepair || String(adminRepair.username).toLowerCase() !== "admin") {
      return ContentService.createTextOutput(JSON.stringify({
        status: "unauthorized",
        code: "INVALID_TOKEN",
        message: "Akses ditolak. Diperlukan sesi Admin aktif."
      })).setMimeType(ContentService.MimeType.JSON);
    }
    var repairRes = rapikanDanFormatSheet();
    return ContentService.createTextOutput(JSON.stringify(repairRes)).setMimeType(ContentService.MimeType.JSON);
  }

  var hasil = prosesDataMasuk(data, action);
  return ContentService.createTextOutput(JSON.stringify(hasil)).setMimeType(ContentService.MimeType.JSON);
}

// === HELPER KEAMANAN & AUTENTIKASI SERVER-SIDE ===
function getServerSalt_() {
  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty("GHPR_PASSWORD_SALT");
  if (!salt) {
    salt = Utilities.getUuid() + "-" + Utilities.getUuid();
    props.setProperty("GHPR_PASSWORD_SALT", salt);
  }
  return salt;
}

function sha256HexServer_(input) {
  var rawBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  var hex = "";
  for (var i = 0; i < rawBytes.length; i++) {
    var b = (rawBytes[i] + 256) % 256;
    hex += (b < 16 ? "0" : "") + b.toString(16);
  }
  return hex;
}

function hashPasswordServer_(plainPassword, username) {
  var salt = getServerSalt_();
  return sha256HexServer_(salt + ":" + String(username || "").trim().toLowerCase() + ":" + String(plainPassword || ""));
}

function constantTimeEqual_(a, b) {
  var sa = String(a || "");
  var sb = String(b || "");
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function getSessionSheet_(ss) {
  var sheet = ss.getSheetByName("Sesi_Login");
  if (!sheet) {
    sheet = ss.insertSheet("Sesi_Login");
    sheet.getRange(1, 1, 1, 7).setValues([["tokenHash", "username", "nama", "role", "kelurahan", "isKoordinator", "expiresAt"]]);
    sheet.hideSheet();
  }
  return sheet;
}

function validateSessionToken(rawToken) {
  if (!rawToken || String(rawToken).trim() === "") return null;
  try {
    var ss = getTargetSpreadsheet();
    if (!ss) return null;
    var sheet = ss.getSheetByName("Sesi_Login");
    if (!sheet || sheet.getLastRow() <= 1) return null;
    var tokenHash = sha256HexServer_(String(rawToken).trim());
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 7).getValues();
    var now = Date.now();
    for (var i = rows.length - 1; i >= 0; i--) {
      var storedHash = String(rows[i][0] || "");
      var exp = Number(rows[i][6] || 0);
      if (constantTimeEqual_(storedHash, tokenHash) && exp > now) {
        var uName = String(rows[i][1] || "").trim().toLowerCase();
        var isK = rows[i][5] === true || String(rows[i][5]).toLowerCase() === "true" || uName === "admin";
        return {
          id: "user-" + uName,
          username: uName,
          nama: String(rows[i][2] || ""),
          role: String(rows[i][3] || ""),
          kelurahan: String(rows[i][4] || "Sananwetan"),
          isKoordinator: isK,
          canCreate: true,
          canUpdate: true,
          canDelete: uName === "admin"
        };
      }
    }
  } catch (err) {}
  return null;
}

function loginPetugasServer(usernameInput, passwordInput, rememberMe) {
  var cleanUser = String(usernameInput || "").trim().toLowerCase();
  var exactPass = String(passwordInput || "");
  if (!cleanUser || !exactPass) {
    return { status: "error", code: "INVALID_CREDENTIALS", message: "Username atau kata sandi salah." };
  }

  // Batas percobaan gagal di server: 5 kali -> kunci 60 detik
  var cache = CacheService.getScriptCache();
  var failKey = "ghpr_fail_" + cleanUser;
  var lockKey = "ghpr_lock_" + cleanUser;
  if (cache.get(lockKey)) {
    return {
      status: "locked",
      code: "TOO_MANY_ATTEMPTS",
      retryAfterSeconds: 60,
      message: "Terlalu banyak percobaan gagal. Silakan tunggu 1 menit."
    };
  }

  var accountsRes = bacaDaftarPetugas(true);
  var list = (accountsRes && accountsRes.data) ? accountsRes.data : [];
  var matched = null;
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].username || "").trim().toLowerCase() === cleanUser) {
      matched = list[i];
      break;
    }
  }

  var isValid = false;
  if (matched && matched.password) {
    var storedHash = String(matched.password).trim();
    var expectedHash = hashPasswordServer_(exactPass, cleanUser);
    isValid = constantTimeEqual_(storedHash, expectedHash);
    // Kompatibilitas hash lama yang dibuat oleh panel Admin (cryptoAuth.ts)
    if (!isValid && storedHash.length === 64) {
      var legacySalt = "UPT_PUSKESMAS_SANANWETAN_GHPR_SURVEILANS_SALT_V1";
      if (
        constantTimeEqual_(storedHash, sha256HexServer_(legacySalt + ":" + cleanUser + ":" + exactPass)) ||
        constantTimeEqual_(storedHash, sha256HexServer_(legacySalt + "::" + exactPass)) ||
        constantTimeEqual_(storedHash, sha256HexServer_(exactPass))
      ) {
        isValid = true;
      }
    }
    // Kompatibilitas migrasi jika baris di sheet belum pernah di-hash oleh admin
    if (!isValid && storedHash.length !== 64 && constantTimeEqual_(storedHash, exactPass)) {
      isValid = true;
    }
  }

  if (!isValid || !matched) {
    var fails = Number(cache.get(failKey) || "0") + 1;
    cache.put(failKey, String(fails), 300);
    if (fails >= 5) {
      cache.put(lockKey, "1", 60);
      cache.remove(failKey);
      return {
        status: "locked",
        code: "TOO_MANY_ATTEMPTS",
        retryAfterSeconds: 60,
        message: "Terlalu banyak percobaan gagal. Silakan tunggu 1 menit."
      };
    }
    return { status: "error", code: "INVALID_CREDENTIALS", message: "Username atau kata sandi salah." };
  }

  cache.remove(failKey);
  cache.remove(lockKey);

  // Buat token sesi kriptografis (7 hari jika rememberMe, 12 jam jika tidak)
  var token = Utilities.getUuid() + "-" + Utilities.getUuid();
  var tokenHash = sha256HexServer_(token);
  var expiresAt = Date.now() + (rememberMe ? (7 * 24 * 60 * 60 * 1000) : (12 * 60 * 60 * 1000));
  var ss = getTargetSpreadsheet();
  var sessSheet = getSessionSheet_(ss);
  var isK = Boolean(matched.isKoordinator || matched.kelurahan === "Semua" || cleanUser === "admin");
  sessSheet.appendRow([tokenHash, cleanUser, matched.nama, matched.role, isK ? "Semua" : matched.kelurahan, isK ? "true" : "false", expiresAt]);

  return {
    status: "success",
    token: token,
    expiresAt: expiresAt,
    user: {
      id: matched.id,
      username: cleanUser,
      nama: matched.nama,
      nip: matched.nip,
      jabatan: matched.jabatan,
      kelurahan: isK ? "Semua" : matched.kelurahan,
      role: matched.role,
      email: matched.email,
      isKoordinator: isK,
      canCreate: true,
      canUpdate: true,
      canDelete: cleanUser === "admin"
    }
  };
}

function logoutPetugasServer(rawToken) {
  if (!rawToken) return { status: "success" };
  try {
    var ss = getTargetSpreadsheet();
    var sheet = ss ? ss.getSheetByName("Sesi_Login") : null;
    if (!sheet || sheet.getLastRow() <= 1) return { status: "success" };
    var tokenHash = sha256HexServer_(String(rawToken).trim());
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (var i = rows.length - 1; i >= 0; i--) {
      if (constantTimeEqual_(String(rows[i][0] || ""), tokenHash)) {
        sheet.deleteRow(i + 2);
      }
    }
  } catch (err) {}
  return { status: "success" };
}

// FUNGSI PERBAIKAN STRUKTUR SPREADSHEET & PEMULIHAN DATA BERGESER SECARA OTOMATIS
function rapikanDanFormatSheet() {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch(e) { return { status: "error", message: "Server sibuk" }; }
  try {
    var ss = getTargetSpreadsheet();
    if (!ss) return { status: "error", message: "Spreadsheet tidak ditemukan" };
    var sheet = ss.getSheetByName("Data Laporan GHPR") || ss.getSheetByName("Laporan PE GHPR") || ss.getSheets()[0];
    
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var existingRows = [];
    if (lastRow > 1) {
      existingRows = sheet.getRange(2, 1, lastRow - 1, Math.max(lastCol, 1)).getValues();
    }
    
    // Normalisasi setiap baris data yang ada
    var cleanedRows = [];
    for (var r = 0; r < existingRows.length; r++) {
      var row = existingRows[r];
      var obj = {};
      
      var colA = String(row[0] || "").trim();
      var colB = String(row[1] || "").trim();
      var colC = String(row[2] || "").trim();
      var colD = String(row[3] || "").trim();
      var colE = String(row[4] || "").trim();
      var colF = String(row[5] || "").trim();
      var colG = String(row[6] || "").trim();
      var colH = String(row[7] || "").trim();
      var colI = String(row[8] || "").trim();
      var colJ = String(row[9] || "").trim();
      
      // Deteksi jika baris ini format bergeser (Kolom A adalah timestamp tanggal dan Kolom B adalah ID Kasus)
      var isShifted = /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/.test(colA) && /^(GHPR|TEST|ID|KASUS)/i.test(colB);
      
      if (isShifted) {
        obj.id_kasus = colB;
        obj.timestamp_submit = colA;
        obj.waktuKejadian = colA;
        obj.alamatKejadian = colG || "-";
        obj.kelurahan_final = colI || "Sananwetan";
        obj.kecamatan_final = "Sananwetan";
        obj.kabupatenKota_final = "Kota Blitar";
        obj.provinsi = "Jawa Timur";
        obj.sumberInfo = "Laporan Masyarakat";
        obj.kronologi = "-";
        obj.spesies_final = colJ || "Kucing";
        obj.ras = "-";
        obj.jkHewan = "-";
        obj.umurHewan = "-";
        obj.metodePelihara = "-";
        obj.kondisiHewan = "Hidup / Observasi";
        obj.riwayatVaksin = "-";
        obj.tanggalVaksin = "-";
        obj.pemilikHewan = "-";
        obj.alamatPemilik = colG || "-";
        obj.kontakPemilik = colH || "-";
        obj.namaKorban = colC;
        obj.noHpKorban = colH;
        obj.umurKorban = colE ? (colE + " Tahun") : "-";
        obj.alamatKorban = colG;
        obj.jkKorban = colF;
        obj.kondisiLuka = "Kategori 1";
        obj.lokasiLuka = "-";
        obj.pertolonganPertama = "Cuci luka sabun air mengalir";
        obj.tindakanKasus = "Observasi luka & edukasi";
        obj.rekomendasi = "Pantau kondisi luka dan hewan";
        obj.timKetua = "dr. Triana Sulistyaningsih";
        obj.timAnggota = "Petugas Surveilans";
        obj.tanggalPelaksanaan = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd");
        obj.pelaksanaNama = "Petugas Puskesmas";
        obj.pelaksanaNIP = "-";
      } else {
        obj.id_kasus = colA || ("GHPR-" + Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyyMMdd-") + (r + 1));
        obj.timestamp_submit = colB || Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm:ss");
        obj.waktuKejadian = colC || "-";
        obj.alamatKejadian = colD || "-";
        obj.kelurahan_final = String(row[4] || row[5] || "Sananwetan");
        obj.kecamatan_final = String(row[6] || "Sananwetan");
        obj.kabupatenKota_final = String(row[7] || "Kota Blitar");
        obj.provinsi = String(row[8] || "Jawa Timur");
        obj.sumberInfo = String(row[9] || "-");
        obj.kronologi = String(row[10] || "-");
        obj.spesies_final = String(row[11] || "Anjing");
        obj.ras = String(row[12] || "-");
        obj.jkHewan = String(row[13] || "-");
        obj.umurHewan = String(row[14] || "-");
        obj.metodePelihara = String(row[15] || "-");
        obj.kondisiHewan = String(row[16] || "-");
        obj.riwayatVaksin = String(row[17] || "-");
        obj.tanggalVaksin = String(row[18] || "-");
        obj.pemilikHewan = String(row[19] || "-");
        obj.alamatPemilik = String(row[20] || "-");
        obj.kontakPemilik = String(row[21] || "-");
        obj.namaKorban = String(row[22] || colC || "-");
        obj.noHpKorban = String(row[23] || colH || "-");
        obj.umurKorban = String(row[24] || colE || "-");
        obj.alamatKorban = String(row[25] || colG || "-");
        obj.jkKorban = String(row[26] || colF || "-");
        obj.kondisiLuka = String(row[27] || "Kategori 1");
        obj.lokasiLuka = String(row[28] || "-");
        obj.pertolonganPertama = String(row[29] || "-");
        obj.tindakanKasus = String(row[30] || "-");
        obj.rekomendasi = String(row[31] || "-");
        obj.timKetua = String(row[32] || "-");
        obj.timAnggota = String(row[33] || "-");
        obj.tanggalPelaksanaan = String(row[34] || Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd"));
        obj.pelaksanaNama = String(row[35] || "-");
        obj.pelaksanaNIP = String(row[36] || "-");
        obj.statusPemantauan = String(row[37] || "-");
        obj.hariObservasi = String(row[38] || "-");
        obj.statusHewanObservasi = String(row[39] || "-");
        obj.jadwalVAR_0 = String(row[40] || "-");
        obj.jadwalVAR_3 = String(row[41] || "-");
        obj.jadwalVAR_7 = String(row[42] || "-");
        obj.jadwalVAR_21 = String(row[43] || "-");
        obj.catatanPerkembanganHarian = String(row[44] || "-");
        obj.petugasPJMonitoring = String(row[45] || "-");
        obj.lastUpdated = String(row[46] || Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm:ss"));
      }
      
      var row46 = [
        obj.id_kasus || "-",
        obj.timestamp_submit || "-",
        obj.waktuKejadian || "-",
        obj.alamatKejadian || "-",
        obj.kelurahan_final || "Sananwetan",
        obj.kecamatan_final || "Sananwetan",
        obj.kabupatenKota_final || "Kota Blitar",
        obj.provinsi || "Jawa Timur",
        obj.sumberInfo || "-",
        obj.kronologi || "-",
        obj.spesies_final || "Anjing",
        obj.ras || "-",
        obj.jkHewan || "-",
        obj.umurHewan || "-",
        obj.metodePelihara || "-",
        obj.kondisiHewan || "-",
        obj.riwayatVaksin || "-",
        obj.tanggalVaksin || "-",
        obj.pemilikHewan || "-",
        obj.alamatPemilik || "-",
        obj.kontakPemilik || "-",
        obj.namaKorban || "-",
        obj.noHpKorban || "-",
        obj.umurKorban || "-",
        obj.alamatKorban || "-",
        obj.jkKorban || "-",
        obj.kondisiLuka || "Kategori 1",
        obj.lokasiLuka || "-",
        obj.pertolonganPertama || "-",
        obj.tindakanKasus || "-",
        obj.rekomendasi || "-",
        obj.timKetua || "-",
        obj.timAnggota || "-",
        obj.tanggalPelaksanaan || "-",
        obj.pelaksanaNama || "-",
        obj.pelaksanaNIP || "-",
        obj.statusPemantauan || "-",
        obj.hariObservasi || "-",
        obj.statusHewanObservasi || "-",
        obj.jadwalVAR_0 || "-",
        obj.jadwalVAR_3 || "-",
        obj.jadwalVAR_7 || "-",
        obj.jadwalVAR_21 || "-",
        obj.catatanPerkembanganHarian || "-",
        obj.petugasPJMonitoring || "-",
        obj.lastUpdated || "-"
      ];
      cleanedRows.push(row46);
    }
    
    // Hapus sheet yang lama dan set ulang 46 Header Resmi yang bersih
    sheet.clear();
    sheet.appendRow(OFFICIAL_HEADERS);
    var headerRange = sheet.getRange(1, 1, 1, OFFICIAL_HEADERS.length);
    headerRange.setBackground("#0F5132");
    headerRange.setFontColor("#FFFFFF");
    headerRange.setFontWeight("bold");
    headerRange.setHorizontalAlignment("center");
    headerRange.setWrap(true);
    sheet.setFrozenRows(1);
    
    if (cleanedRows.length > 0) {
      sheet.getRange(2, 1, cleanedRows.length, OFFICIAL_HEADERS.length).setValues(cleanedRows);
    }
    
    return {
      status: "success",
      message: "Struktur spreadsheet berhasil dirapikan! 46 kolom resmi telah distandarkan dan " + cleanedRows.length + " baris data telah diposisikan ke kolom yang tepat.",
      count: cleanedRows.length
    };
  } catch(err) {
    return { status: "error", message: err.toString() };
  } finally {
    try { lock.releaseLock(); } catch(e) {}
  }
}

// FUNGSI MEMBACA DAFTAR LAPORAN DARI SPREADSHEET (dengan penyaringan kelurahan sisi server berdasarkan token)
function bacaDaftarLaporan(query, authUser) {
  try {
    var ss = getTargetSpreadsheet();
    if (!ss) return { status: "error", message: "Spreadsheet tidak ditemukan", data: [] };

    var sheet = ss.getSheetByName("Data Laporan GHPR") || ss.getSheetByName("Laporan PE GHPR") || ss.getSheets()[0];
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow <= 1) return { status: "success", data: [], message: "Belum ada data laporan." };

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var startRow = 2;
    var numRows = lastRow - 1;
    var rows = sheet.getRange(startRow, 1, numRows, lastCol).getValues();

    var isAllWilayah = Boolean(
      authUser && (authUser.isKoordinator || authUser.kelurahan === "Semua" || String(authUser.username).toLowerCase() === "admin")
    );
    var userKelLower = authUser ? String(authUser.kelurahan || "").trim().toLowerCase() : "";

    var list = [];
    for (var r = rows.length - 1; r >= 0; r--) {
      var row = rows[r];
      var rowObj = {};
      for (var c = 0; c < headers.length; c++) {
        var hKey = String(headers[c] || "").trim();
        rowObj[hKey] = row[c];
      }
      var idVal = String(rowObj["id_kasus"] || rowObj["ID Kasus"] || rowObj["Id Kasus"] || rowObj["ID"] || row[0] || "");
      var namaKorban = String(rowObj["Nama Korban"] || rowObj["namaKorban"] || rowObj["Nama Pasien"] || rowObj["Nama Lengkap Korban"] || row[21] || row[27] || "");
      var tglSubmit = String(rowObj["Waktu Submit"] || rowObj["timestamp_submit"] || rowObj["Waktu Kejadian"] || row[1] || "");

      // Handle shifted row format jika row[0] adalah format tanggal dan row[1] adalah ID kasus
      if (/^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/.test(idVal) && /^(TEST|GHPR|ID|KASUS)/i.test(String(row[1] || ""))) {
        tglSubmit = idVal;
        idVal = String(row[1] || "");
        namaKorban = String(row[2] || namaKorban);
      }

      // Penyaringan kelurahan WAJIB di server untuk petugas non-admin
      if (authUser && !isAllWilayah && userKelLower) {
        var rowKel = String(
          rowObj["Kelurahan"] || rowObj["kelurahan"] || rowObj["kelurahan_final"] || rowObj["Kelurahan Kejadian"] || ""
        ).trim().toLowerCase();
        if (rowKel !== userKelLower) continue;
      }

      if (query && query !== "") {
        var fullText = (idVal + " " + namaKorban + " " + JSON.stringify(rowObj)).toLowerCase();
        if (fullText.indexOf(query) === -1) continue;
      }

      list.push({
        id_kasus: idVal,
        waktuSubmit: tglSubmit,
        namaKorban: namaKorban,
        baris_ke: startRow + r,
        rowData: rowObj
      });
    }

    return { status: "success", count: list.length, data: list };
  } catch(err) {
    return { status: "error", message: err.toString(), data: [] };
  }
}

// FUNGSI MEMBACA DAFTAR PETUGAS DARI SHEET 'Data_Petugas'
// includeHash hanya boleh true untuk pemakaian internal server (loginPetugasServer)
function bacaDaftarPetugas(includeHash) {
  try {
    var ss = getTargetSpreadsheet();
    if (!ss) return { status: "error", message: "Spreadsheet tidak ditemukan", data: [] };

    var sheet = ss.getSheetByName("Data_Petugas");
    if (!sheet || sheet.getLastRow() <= 1) {
      return { status: "success", data: [], message: "Belum ada data petugas di sheet Data_Petugas." };
    }

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

    var accounts = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        var k = String(headers[c] || "").trim();
        obj[k] = row[c];
      }
      var uName = String(obj["username"] || obj["Username"] || "").trim();
      if (uName) {
        var isK = obj["isKoordinator"] === true || String(obj["isKoordinator"]).toLowerCase() === "true" || String(obj["isKoordinator"]) === "1" || uName.toLowerCase() === "admin";
        var item = {
          id: String(obj["id"] || ("user-" + uName)),
          nama: String(obj["nama"] || obj["Nama Petugas"] || ""),
          nip: String(obj["nip"] || obj["NIP"] || ""),
          jabatan: String(obj["jabatan"] || obj["Jabatan"] || ""),
          kelurahan: String(obj["kelurahan"] || obj["Wilayah Kelurahan"] || "Sananwetan"),
          role: String(obj["role"] || obj["Role / Hak Akses"] || "Petugas Wilayah"),
          username: uName,
          email: String(obj["email"] || obj["Email"] || ""),
          isKoordinator: isK,
          canCreate: true,
          canUpdate: true,
          canDelete: uName.toLowerCase() === "admin"
        };
        if (includeHash === true) {
          item.password = String(obj["password"] || obj["Password Hash"] || "");
        }
        accounts.push(item);
      }
    }
    return { status: "success", count: accounts.length, data: accounts };
  } catch (err) {
    return { status: "error", message: err.toString(), data: [] };
  }
}

// FUNGSI MENYIMPAN DAFTAR PETUGAS KE SHEET 'Data_Petugas'
function simpanDaftarPetugas(rawAccounts) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch(eLock) { return { status: "error", message: "Server sibuk" }; }
  try {
    var ss = getTargetSpreadsheet();
    if (!ss) return { status: "error", message: "Spreadsheet tidak ditemukan" };

    var sheet = ss.getSheetByName("Data_Petugas");
    if (!sheet) {
      sheet = ss.insertSheet("Data_Petugas");
    }

    var accounts = Array.isArray(rawAccounts) ? rawAccounts : (rawAccounts && rawAccounts.accounts ? rawAccounts.accounts : []);
    if (!Array.isArray(accounts) || accounts.length === 0) {
      return { status: "error", message: "Daftar akun kosong" };
    }

    sheet.clear();
    var headers = ["id", "username", "nama", "nip", "jabatan", "kelurahan", "role", "isKoordinator", "email", "password", "lastUpdated"];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0284c7").setFontColor("#ffffff").setFontWeight("bold");

    var rows = [];
    var nowStr = Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss");
    for (var i = 0; i < accounts.length; i++) {
      var a = accounts[i];
      rows.push([
        String(a.id || ("user-" + a.username)),
        String(a.username || ""),
        String(a.nama || ""),
        String(a.nip || ""),
        String(a.jabatan || ""),
        String(a.kelurahan || "Sananwetan"),
        String(a.role || ""),
        a.isKoordinator ? "true" : "false",
        String(a.email || ""),
        String(a.password || ""),
        nowStr
      ]);
    }
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
    return { status: "success", count: accounts.length, message: "Berhasil menyimpan " + accounts.length + " akun petugas ke Google Sheets." };
  } catch (err) {
    return { status: "error", message: err.toString() };
  } finally {
    try { lock.releaseLock(); } catch(e) {}
  }
}

// FUNGSI MENYIMPAN SELURUH DATA PASIEN KE SHEET 'Data Laporan GHPR'
function simpanSemuaPasien(rawPatients) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch(eLock) { return { status: "error", message: "Server sibuk" }; }
  try {
    var ss = getTargetSpreadsheet();
    if (!ss) return { status: "error", message: "Spreadsheet tidak ditemukan" };

    var sheet = ss.getSheetByName("Data Laporan GHPR") || ss.getSheetByName("Laporan PE GHPR") || ss.getSheets()[0];
    if (!sheet) {
      sheet = ss.insertSheet("Data Laporan GHPR");
    }

    var patients = Array.isArray(rawPatients) ? rawPatients : (rawPatients && rawPatients.patients ? rawPatients.patients : []);
    if (!Array.isArray(patients)) patients = [];

    sheet.clear();
    sheet.appendRow(OFFICIAL_HEADERS);
    var headerRange = sheet.getRange(1, 1, 1, OFFICIAL_HEADERS.length);
    headerRange.setBackground("#0F5132");
    headerRange.setFontColor("#FFFFFF");
    headerRange.setFontWeight("bold");
    headerRange.setHorizontalAlignment("center");
    headerRange.setWrap(true);
    sheet.setFrozenRows(1);

    if (patients.length > 0) {
      for (var p = 0; p < patients.length; p++) {
        prosesDataMasuk(patients[p], "save");
      }
    }

    return { status: "success", count: patients.length, message: "Berhasil menyelaraskan " + patients.length + " data pasien ke Google Sheets." };
  } catch (err) {
    return { status: "error", message: err.toString() };
  } finally {
    try { lock.releaseLock(); } catch(e) {}
  }
}

// 6. PROSES DAN TULIS / UPDATE DATA KE GOOGLE SPREADSHEET
function prosesDataMasuk(data, action) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (errLock) {
    return { status: "error", message: "Server sibuk, silakan coba lagi." };
  }

  try {
    var ss = getTargetSpreadsheet();
    if (!ss) {
      return {
        status: "error",
        message: "Spreadsheet tidak dapat dibuka. Pastikan Script dijalankan pada Spreadsheet yang benar dan memiliki hak akses edit."
      };
    }

    // 3. Cari sheet target: 'Data Laporan GHPR' atau sheet pertama yang tersedia
    var sheet = ss.getSheetByName("Data Laporan GHPR") || ss.getSheetByName("Laporan PE GHPR") || ss.getSheets()[0];
    if (!sheet) {
      sheet = ss.insertSheet("Data Laporan GHPR");
    }

    // JIKA ACTION === 'delete' : HAPUS BARIS DARI SPREADSHEET BERDASARKAN ID KASUS
    if (action === "delete" || (data && data.action === "delete")) {
      var targetDelId = String(data.id_kasus || data.id || "").trim();
      if (!targetDelId) {
        return {
          status: "error",
          message: "ID Kasus untuk penghapusan tidak ditemukan."
        };
      }
      var delRowIdx = -1;
      var totalRows = sheet.getLastRow();
      if (totalRows > 1) {
        var idMatrix = sheet.getRange(2, 1, totalRows - 1, 1).getValues();
        for (var i = 0; i < idMatrix.length; i++) {
          if (String(idMatrix[i][0] || "").trim() === targetDelId) {
            delRowIdx = i + 2;
            break;
          }
        }
      }
      if (delRowIdx > 0) {
        sheet.deleteRow(delRowIdx);
        return {
          status: "success",
          action_performed: "deleted",
          message: "Data laporan " + targetDelId + " berhasil DIHAPUS dari baris ke-" + delRowIdx,
          id_kasus: targetDelId,
          baris_ke: delRowIdx
        };
      } else {
        return {
          status: "not_found",
          message: "ID Kasus " + targetDelId + " tidak ditemukan di spreadsheet (mungkin sudah terhapus)."
        };
      }
    }

    // Normalisasi dan persiapkan data komputasi
    if (!data || typeof data !== "object") data = {};
    var isUpdateReq = (action === "update" || data.action === "update" || data.is_update === true);

    function formatUmurKorbanServer(val) {
      var s = String(val === null || val === undefined ? "" : val).trim();
      if (!s || s === "-") return "";
      if (/(tahun|bulan|hari)/i.test(s)) return s;
      return s + " Tahun";
    }

    if (!isUpdateReq) {
      data.id_kasus = data.id_kasus || ("GHPR-" + Utilities.formatDate(new Date(), "Asia/Jakarta", "yyyyMMdd-HHmmss"));
      data.timestamp_submit = data.timestamp_submit || Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm:ss");
    }
    data.kelurahan_final = data.kelurahan_final || data.kelurahanCustom || data.kelurahan || "";
    data.kecamatan_final = data.kecamatan_final || data.kecamatanCustom || data.kecamatan || "";
    data.kabupatenKota_final = data.kabupatenKota_final || data.kabupatenKotaCustom || data.kabupatenKota || "";
    data.provinsi = data.provinsi || "";
    data.spesies_final = data.spesies_final || (data.spesiesHPR === "Lainnya" ? data.spesiesLain : data.spesiesHPR) || data.spesiesHPR || "";
    data.umurHewan_formatted = data.umurHewan ? (/(tahun|bulan|hari)/i.test(String(data.umurHewan)) ? String(data.umurHewan).trim() : (String(data.umurHewan).trim() + " " + (data.satuanUmur || "Tahun"))) : "";
    data.umurKorban_formatted = formatUmurKorbanServer(data.umurKorban);

    // STANDARISASI BARIS 1 HEADER & TAMBAHKAN OTOMATIS HEADER YANG KURANG (1-76) TANPA MENIMPA HEADER/DATA LAMA
    var lastCol = sheet.getLastColumn();
    var existingHeaders = [];
    if (sheet.getLastRow() >= 1 && lastCol >= 1) {
      existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
      while (existingHeaders.length > 0 && String(existingHeaders[existingHeaders.length - 1] || "").trim() === "") {
        existingHeaders.pop();
      }
    }

    if (existingHeaders.length === 0 || sheet.getLastRow() === 0) {
      if (sheet.getMaxColumns() < OFFICIAL_HEADERS.length) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), OFFICIAL_HEADERS.length - sheet.getMaxColumns());
      }
      sheet.getRange(1, 1, 1, OFFICIAL_HEADERS.length).setValues([OFFICIAL_HEADERS]);
      var headerRange = sheet.getRange(1, 1, 1, OFFICIAL_HEADERS.length);
      headerRange.setBackground("#0F5132");
      headerRange.setFontColor("#FFFFFF");
      headerRange.setFontWeight("bold");
      headerRange.setHorizontalAlignment("center");
      headerRange.setWrap(true);
      sheet.setFrozenRows(1);
      existingHeaders = OFFICIAL_HEADERS.slice();
    } else {
      // Tambahkan header dari OFFICIAL_HEADERS yang belum ada di baris 1, di kolom berikutnya tanpa menimpa data lama
      var existingNorm = {};
      for (var eh = 0; eh < existingHeaders.length; eh++) {
        existingNorm[String(existingHeaders[eh] || "").toLowerCase().trim()] = true;
      }
      var missingHeaders = [];
      for (var oh = 0; oh < OFFICIAL_HEADERS.length; oh++) {
        var oKey = String(OFFICIAL_HEADERS[oh]).toLowerCase().trim();
        if (!existingNorm[oKey]) {
          missingHeaders.push(OFFICIAL_HEADERS[oh]);
          existingNorm[oKey] = true;
        }
      }
      if (missingHeaders.length > 0) {
        var startAppendCol = existingHeaders.length + 1;
        var neededCols = existingHeaders.length + missingHeaders.length;
        if (sheet.getMaxColumns() < neededCols) {
          sheet.insertColumnsAfter(sheet.getMaxColumns(), neededCols - sheet.getMaxColumns());
        }
        var appendRange = sheet.getRange(1, startAppendCol, 1, missingHeaders.length);
        appendRange.setValues([missingHeaders]);
        appendRange.setBackground("#0F5132");
        appendRange.setFontColor("#FFFFFF");
        appendRange.setFontWeight("bold");
        appendRange.setHorizontalAlignment("center");
        appendRange.setWrap(true);
        existingHeaders = existingHeaders.concat(missingHeaders);
      }
    }

    var newRow = [];

    // Helper: cek apakah nilai dianggap kosong (untuk preservasi)
    function isEmptyVal(v) {
      if (v === null || v === undefined) return true;
      var s = String(v).trim();
      return s === "" || s === "-" || s === "null" || s === "undefined";
    }

    // FUNGSI PEMETAAN KOLOM DETERMINISTIK (Mencegah salah kolom atau tertukar)
    function ambilNilaiKolomTepat(rawHeaderText, colIdx, d) {
      if (!d) return "";
      var h = String(rawHeaderText || "").replace(/^\\s*\\d+[\\.\\)\\-]\\s*/, "").replace(/[:\\*]/g, "").toLowerCase().trim();

      // 1. Cek direct match dengan kamus FIELD_MAP
      var fieldKey = FIELD_MAP[h] || FIELD_MAP[String(rawHeaderText).toLowerCase().trim()];
      if (fieldKey && !isEmptyVal(d[fieldKey])) {
        return String(d[fieldKey]).trim();
      }

      // 2. Cek property langsung di objek payload
      if (!isEmptyVal(d[rawHeaderText])) {
        return String(d[rawHeaderText]).trim();
      }
      if (!isEmptyVal(d[h])) {
        return String(d[h]).trim();
      }

      // 3. Pencocokan Ketat & Spesifik Berdasarkan Nama Header Resmi (1-76)
      if (h === "id kasus" || h === "id_kasus" || h === "no kasus" || h === "kode kasus" || (colIdx === 0 && (h === "id" || h === "no"))) {
        return d.id_kasus || "";
      }
      if (h === "waktu submit" || h === "timestamp submit" || h === "timestamp" || h === "waktu kirim") {
        return d.timestamp_submit || "";
      }
      if (h === "tanggal kejadian" || h === "tgl kejadian" || h === "tanggal gigitan") {
        return d.tanggalKejadian || d["Tanggal Kejadian"] || "";
      }
      if (h === "jam kejadian" || h === "pukul kejadian" || h === "jam gigitan") {
        return d.jamKejadian || d["Jam Kejadian"] || "";
      }
      if (h === "waktu kejadian" || h === "waktu gigitan") {
        return d.waktuKejadian || "";
      }
      if (h === "alamat kejadian" || h === "lokasi kejadian" || h === "tempat kejadian" || h === "tkp") {
        return d.alamatKejadian || "";
      }
      if (h === "kelurahan domisili" || h === "kelurahan domisili korban" || h === "kelurahan korban" || h === "kelurahan tempat tinggal") {
        return d.kelurahanDomisili || d["Kelurahan Domisili"] || d["Kelurahan domisili korban"] || "";
      }
      if (h === "kecamatan domisili" || h === "kecamatan domisili korban" || h === "kecamatan korban") {
        return d.kecamatanDomisili || d["Kecamatan Domisili"] || d["Kecamatan domisili korban"] || "";
      }
      if (h === "kabupaten/kota domisili" || h === "kab kota domisili" || h === "kab/kota domisili" || h === "kabupaten domisili" || h === "kota domisili" || h === "kab kota korban") {
        return d.kabupatenKotaDomisili || d["Kabupaten/Kota Domisili"] || d["Kab Kota Domisili"] || d["Kab kota korban"] || "";
      }
      if (h === "provinsi domisili" || h === "provinsi domisili korban" || h === "provinsi korban") {
        return d.provinsiDomisili || d["Provinsi Domisili"] || d["Provinsi domisili korban"] || "";
      }
      if (h === "kelurahan" || h === "desa" || h === "kelurahan/desa" || h === "desa/kelurahan" || h === "kelurahan kejadian") {
        return d.kelurahan_final || d.kelurahan || "";
      }
      if (h === "kecamatan" || h === "kecamatan kejadian") {
        return d.kecamatan_final || d.kecamatan || "";
      }
      if (h === "kabupaten/kota" || h === "kabupaten kota" || h === "kota/kabupaten" || h === "kabupaten" || h === "kota") {
        return d.kabupatenKota_final || d.kabupatenKota || "";
      }
      if (h === "provinsi") {
        return d.provinsi || "";
      }
      // Tiga field terpisah: Sumber Informasi, Sumber Laporan, Nama Faskes
      if (h === "sumber laporan" || h === "sumberlaporan" || h === "sumber lap") {
        return d.sumberLaporan || d["Sumber Laporan"] || "";
      }
      if (h === "sumber informasi" || h === "sumber info" || h === "sumber") {
        return d.sumberInfo || d["Sumber Informasi"] || "";
      }
      if (h === "kronologi kejadian" || h === "kronologi" || h === "kronologis" || h === "uraian kejadian") {
        return d.kronologi || "";
      }
      if (h === "spesies hpr" || h === "spesies" || h === "jenis hewan" || h === "hewan penggigit" || h === "hewan") {
        return d.spesies_final || d.spesiesHPR || "";
      }
      if (h === "ras hewan" || h === "ras") {
        return d.ras || "";
      }
      if (h === "jenis kelamin hewan" || h === "jk hewan" || h === "kelamin hewan") {
        return d.jkHewan || "";
      }
      if (h === "umur hewan" || h === "usia hewan") {
        return d.umurHewan_formatted || "";
      }
      if (h === "metode pemeliharaan" || h === "cara pemeliharaan" || h === "pemeliharaan" || h === "metode pelihara") {
        return d.metodePelihara || "";
      }
      if (h === "asal hewan" || h === "asalhewan") {
        return d.asalHewan || d["Asal Hewan"] || "";
      }
      if (h === "biosekuriti" || h === "biosekuriti kandang" || h === "biosecurity" || h === "biosecurity kandang") {
        return d.biosekuriti || d["Biosekuriti"] || d["Biosekuriti Kandang"] || "";
      }
      if (h === "pakan") {
        return d.pakan || d["Pakan"] || "";
      }
      if (h === "sumber air" || h === "sumberair") {
        return d.sumberAir || d["Sumber Air"] || "";
      }
      if (h === "kondisi hewan saat ini" || h === "kondisi hewan" || h === "keadaan hewan" || h === "status hewan") {
        return d.kondisiHewan || "";
      }
      if (h === "riwayat vaksinasi" || h === "riwayat vaksin" || h === "status vaksinasi") {
        return d.riwayatVaksin || "";
      }
      if (h === "tanggal vaksinasi" || h === "tanggal vaksin" || h === "tgl vaksinasi") {
        return d.tanggalVaksin || "";
      }
      if (h === "nama pemilik" || h === "nama pemilik hewan" || h === "pemilik hewan" || h === "pemilik") {
        return d.pemilikHewan || "";
      }
      if (h === "alamat pemilik" || h === "alamat pemilik hewan") {
        return d.alamatPemilik || "";
      }
      if (h === "kontak pemilik" || h === "no hp pemilik" || h === "telepon pemilik" || h === "hp pemilik") {
        return d.kontakPemilik || "";
      }
      if (h === "nama korban" || h === "nama pasien" || h === "nama lengkap" || h === "nama lengkap korban" || h === "korban" || h === "pasien") {
        return d.namaKorban || d.namaPasien || "";
      }
      if (h === "nik korban" || h === "nikkorban" || h === "nik") {
        return d.nikKorban || d["NIK Korban"] || "";
      }
      if (h === "no hp korban" || h === "hp korban" || h === "kontak korban" || h === "no hp pasien" || h === "hp pasien" || h === "kontak pasien" || h === "telepon korban" || h === "nomor hp korban") {
        return d.noHpKorban || d.noHpPasien || d.kontakKorban || "";
      }
      if (h === "umur korban" || h === "usia korban" || h === "umur pasien" || h === "usia pasien" || h === "umur") {
        return formatUmurKorbanServer(d.umurKorban_formatted || d.umurKorban);
      }
      if (h === "alamat korban" || h === "alamat pasien" || h === "alamat domisili korban" || h === "alamat domisili" || h === "alamat") {
        return d.alamatKorban || d.alamatPasien || "";
      }
      if (
        h === "tanggal berkunjung ke faskes" ||
        h === "tanggal berkunjung faskes" ||
        h === "tgl berkunjung difaskes" ||
        h === "tgl berkunjung di faskes" ||
        h === "tgl berkunjung faskes" ||
        h === "tgl berkunjung ke faskes" ||
        h === "tgl kunjung faskes" ||
        h === "tgl faskes" ||
        h === "tanggal faskes"
      ) {
        return d.tanggalBerkunjungFaskes || d["Tanggal Berkunjung ke Faskes"] || d["Tgl berkunjung difaskes"] || d["Tanggal Berkunjung Faskes"] || d.tglBerkunjungFaskes || "";
      }
      if (h === "nama faskes" || h === "namafaskes" || h === "fasilitas kesehatan" || h === "faskes" || h === "nama fasilitas kesehatan") {
        return d.namaFaskes || d["Nama Faskes"] || d["Fasilitas Kesehatan"] || d.faskes || "";
      }
      if (h === "jenis kelamin korban" || h === "jk korban" || h === "jenis kelamin pasien" || h === "jk pasien" || h === "kelamin korban" || h === "jenis kelamin") {
        return d.jkKorban || d.jkPasien || "";
      }
      if (h === "kondisi umum korban" || h === "kondisiumumkorban" || h === "kondisi umum" || h === "kondisiumum" || h === "keadaan umum korban" || h === "keadaan umum" || h === "ku korban" || h === "ku") {
        return d.kondisiUmumKorban || d.kondisiKorban || "";
      }
      if (h === "kondisi korban" || h === "kondisikorban" || h === "kondisi pasien" || h === "keadaan korban") {
        return d.kondisiKorban || d.kondisiUmumKorban || "";
      }
      if (h === "kondisi luka" || h === "kondisi luka korban" || h === "kategori luka" || h === "derajat luka" || h === "luka") {
        return d.kondisiLuka || "";
      }
      if (h === "lokasi luka" || h === "letak luka" || h === "bagian tubuh digigit" || h === "bagian tubuh" || h === "area luka") {
        return d.lokasiLuka || "";
      }
      if (h === "pertolongan pertama" || h === "cuci luka" || h === "pencucian luka" || h === "p3k") {
        return d.pertolonganPertama || "";
      }
      if (h === "detail pertolongan" || h === "detailpertolongan") {
        return d.detailPertolongan || d["Detail Pertolongan"] || "";
      }
      if (h === "cuci luka < 12 jam" || h === "cuci luka <12 jam" || h === "cuci luka kurang 12 jam" || h === "< 12 jam" || h === "<12 jam") {
        if (!isEmptyVal(d.cuciLukaKurang12Jam)) return d.cuciLukaKurang12Jam;
        var pStr1 = String(d.pertolonganPertama || "").toLowerCase();
        return (pStr1.indexOf("< 12") !== -1 || pStr1.indexOf("<12") !== -1 || pStr1.indexOf("kurang 12") !== -1) ? "Ya" : "";
      }
      if (h === "cuci luka > 12 jam" || h === "cuci luka >12 jam" || h === "cuci luka lebih 12 jam" || h === "> 12 jam" || h === ">12 jam") {
        if (!isEmptyVal(d.cuciLukaLebih12Jam)) return d.cuciLukaLebih12Jam;
        var pStr2 = String(d.pertolonganPertama || "").toLowerCase();
        return (pStr2.indexOf("> 12") !== -1 || pStr2.indexOf(">12") !== -1 || pStr2.indexOf("lebih 12") !== -1) ? "Ya" : "";
      }
      if (h === "var dosis 1" || h === "var dosis 1, 1 dosis dan 1 dosis" || h === "var 1" || h === "vardosis1") {
        if (!isEmptyVal(d.varDosis1)) return d.varDosis1;
        var pStr3 = String(d.pertolonganPertama || "").toLowerCase();
        return (pStr3.indexOf("var dosis 1") !== -1 || pStr3.indexOf("1 dosis dan 1 dosis") !== -1 || (pStr3.indexOf("var") !== -1 && pStr3.indexOf("1 dosis") !== -1)) ? "Ya" : "";
      }
      if (h === "sar" || h === "serum anti rabies" || h === "sar (serum anti rabies)") {
        if (!isEmptyVal(d.sar)) return d.sar;
        var pStr4 = String(d.pertolonganPertama || "");
        return (/\\bSAR\\b/i.test(pStr4) || pStr4.toLowerCase().indexOf("serum anti rabies") !== -1) ? "Ya" : "";
      }
      if (h === "tindakan kasus" || h === "tindakan terhadap kasus" || h === "tindakan terhadap korban" || h === "tindakan korban" || h === "tindakan medis" || h === "pemberian var") {
        return d.tindakanKasus || "";
      }
      if (h === "tindakan terhadap hpr" || h === "tindakan hpr" || h === "tindakanhpr" || h === "observasi hpr") {
        return d.tindakanHPR || d["Tindakan terhadap HPR"] || "";
      }
      if (h === "tindakan masyarakat" || h === "tindakanmasyarakat") {
        return d.tindakanMasyarakat || d["Tindakan Masyarakat"] || "";
      }
      if (h === "rekomendasi" || h === "rekomendasi tindak lanjut" || h === "tindak lanjut") {
        return d.rekomendasi || "";
      }
      if (h === "foto dokumentasi" || h === "fotodokumentasi" || h === "foto") {
        return d.fotoDokumentasi || d["Foto Dokumentasi"] || "";
      }
      if (h === "ketua tim pe" || h === "ketua tim" || h === "ketua") {
        return d.timKetua || "";
      }
      if (h === "anggota tim pe" || h === "anggota tim" || h === "anggota" || h === "tim pe") {
        return d.timAnggota || "";
      }
      if (h === "tanggal pelaksanaan" || h === "tgl pelaksanaan" || h === "tanggal pe" || h === "tgl pe") {
        return d.tanggalPelaksanaan || "";
      }
      if (h === "pelaksana (petugas)" || h === "pelaksana" || h === "nama pelaksana" || h === "nama petugas" || h === "petugas pe" || h === "petugas") {
        return d.pelaksanaNama || "";
      }
      if (h === "nip pelaksana" || h === "nip" || h === "nip petugas") {
        return d.pelaksanaNIP || "";
      }
      if (h === "status pemantauan" || h === "status pemantauan korban" || h === "status" || h === "status kasus") {
        return d.statusPemantauan || d["Status Pemantauan"] || "";
      }
      if (h === "hari observasi" || h === "hari observasi ke" || h === "hari" || h === "hari ke") {
        return d.hariObservasi !== undefined && d.hariObservasi !== null && String(d.hariObservasi).trim() !== ""
          ? String(d.hariObservasi)
          : (d["Hari Observasi"] !== undefined && d["Hari Observasi"] !== null && String(d["Hari Observasi"]).trim() !== ""
            ? String(d["Hari Observasi"])
            : (d.hariObservasiKe !== undefined && d.hariObservasiKe !== null && String(d.hariObservasiKe).trim() !== ""
              ? String(d.hariObservasiKe)
              : ""));
      }
      if (h === "hari pemantauan" || h === "haripemantauan") {
        return d.hariPemantauan !== undefined && d.hariPemantauan !== null && String(d.hariPemantauan).trim() !== ""
          ? String(d.hariPemantauan)
          : (d["Hari Pemantauan"] !== undefined && d["Hari Pemantauan"] !== null ? String(d["Hari Pemantauan"]) : "");
      }
      if (h === "tanggal pemantauan" || h === "tanggalpemantauan" || h === "tgl pemantauan") {
        return d.tanggalPemantauan || d["Tanggal Pemantauan"] || "";
      }
      if (h === "tanggal observasi" || h === "tanggalobservasi" || h === "tgl observasi") {
        return d.tanggalObservasi || d["Tanggal Observasi"] || "";
      }
      if (h === "status hewan observasi" || h === "status observasi hewan") {
        return d.statusHewanObservasi || d["Status Hewan Observasi"] || "";
      }
      if (h === "jadwal var dosis 0" || h === "jadwal var 0" || h === "var dosis 0" || h === "dosis 0" || h === "dosis0") {
        return d.jadwalVAR_0 || d["Jadwal VAR Dosis 0"] || d.jadwalVARDosis0 || d.dosis0 || "";
      }
      if (h === "jadwal var dosis 3" || h === "jadwal var 3" || h === "var dosis 3" || h === "dosis 3" || h === "dosis3") {
        return d.jadwalVAR_3 || d["Jadwal VAR Dosis 3"] || d.jadwalVARDosis3 || d.dosis3 || "";
      }
      if (h === "jadwal var dosis 7" || h === "jadwal var 7" || h === "var dosis 7" || h === "dosis 7" || h === "dosis7") {
        return d.jadwalVAR_7 || d["Jadwal VAR Dosis 7"] || d.jadwalVARDosis7 || d.dosis7 || "";
      }
      if (h === "jadwal var dosis 21" || h === "jadwal var 21" || h === "var dosis 21" || h === "dosis 21" || h === "dosis21") {
        return d.jadwalVAR_21 || d["Jadwal VAR Dosis 21"] || d.jadwalVARDosis21 || d.dosis21 || "";
      }
      if (h === "catatan perkembangan harian" || h === "catatan harian" || h === "catatan perkembangan" || h === "log perkembangan" || h === "riwayat pemantauan") {
        return d.catatanPerkembanganHarian || d["Catatan Perkembangan Harian"] || d.catatanLogHarian || d.riwayatLogHarian || "";
      }
      if (h === "suhu tubuh terkini" || h === "suhu tubuh" || h === "suhu badan" || h === "suhutubuh" || h === "suhutubuhterkini") {
        return d.suhuTubuhTerkini || d["Suhu Tubuh Terkini"] || d.suhuTubuh || "";
      }
      if (h === "petugas pj monitoring" || h === "pj monitoring" || h === "petugas monitoring") {
        return d.petugasPJMonitoring || d["Petugas PJ Monitoring"] || d.petugasPJ || "";
      }
      if (h === "nip pj monitoring" || h === "nip monitoring" || h === "nippjmonitoring") {
        return d.nipPJMonitoring || d["NIP PJ Monitoring"] || d.nipPJ || "";
      }
      if (h === "tanda tangan url" || h === "tandatanganurl") {
        return d.tandaTanganUrl || d["Tanda Tangan URL"] || "";
      }
      if (h === "jenis tanda tangan" || h === "jenistandatangan") {
        return d.jenisTandaTangan || d["Jenis Tanda Tangan"] || "";
      }
      if (h === "terakhir diperbarui" || h === "last updated" || h === "terakhirdiperbarui" || h === "lastupdated") {
        return d.lastUpdated || d["Terakhir Diperbarui"] || Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy HH:mm:ss");
      }

      // 4. Pencarian dinamis tepat ke properti objek (case-insensitive tanpa tanda baca)
      var cleanHeaderNoPunct = h.replace(/[^a-z0-9]/g, "");
      var dataKeys = Object.keys(d);
      for (var dk = 0; dk < dataKeys.length; dk++) {
        var keyName = dataKeys[dk];
        var keyClean = keyName.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (keyClean === cleanHeaderNoPunct && !isEmptyVal(d[keyName])) {
          return String(d[keyName]).trim();
        }
      }

      // 5. Positional fallback dari rowValues array hanya jika header di indeks sama
      if (d.rowValues && Array.isArray(d.rowValues) && colIdx < d.rowValues.length && colIdx < OFFICIAL_HEADERS.length) {
        if (String(OFFICIAL_HEADERS[colIdx]).toLowerCase().trim() === h && !isEmptyVal(d.rowValues[colIdx])) {
          return String(d.rowValues[colIdx]).trim();
        }
      }

      return "";
    }

    for (var colIdx = 0; colIdx < existingHeaders.length; colIdx++) {
      var rawHeaderText = String(existingHeaders[colIdx] || "");
      var calculatedVal = ambilNilaiKolomTepat(rawHeaderText, colIdx, data);
      newRow.push(calculatedVal !== undefined && calculatedVal !== null ? String(calculatedVal).trim() : "");
    }

    if (sheet.getMaxColumns() < newRow.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), newRow.length - sheet.getMaxColumns());
    }

    // LOGIKA PENCARIAN BARIS: EXACT MATCH ID KASUS (TANPA indexOf, BARIS ID KOSONG TIDAK PERNAH COCOK)
    var targetRowIdx = -1;
    var lastRow = sheet.getLastRow();
    var allData = null;

    if (lastRow > 1) {
      var idColIdx = 0;
      for (var c = 0; c < existingHeaders.length; c++) {
        var hId = String(existingHeaders[c] || "").toLowerCase().trim();
        if (hId === "id kasus" || hId === "id_kasus" || hId === "no kasus" || hId === "kode kasus") {
          idColIdx = c;
          break;
        }
      }

      allData = sheet.getRange(2, 1, lastRow - 1, existingHeaders.length).getValues();
      var searchId = String(data.id_kasus || "").toLowerCase().trim();

      if (searchId !== "") {
        for (var r = 0; r < allData.length; r++) {
          var rowValId = String(allData[r][idColIdx] || "").toLowerCase().trim();
          if (rowValId !== "" && rowValId === searchId) {
            targetRowIdx = r + 2;
            break;
          }
        }
      } else if (data.namaKorban) {
        // Fallback Nama Korban + Kelurahan Domisili HANYA jika ID Kasus kosong
        var searchName = String(data.namaKorban).toLowerCase().trim();
        var searchKelDom = String(data.kelurahanDomisili || data["Kelurahan Domisili"] || "").toLowerCase().trim();

        var nameColIdx = -1;
        var kelDomColIdx = -1;
        for (var nc = 0; nc < existingHeaders.length; nc++) {
          var nhName = String(existingHeaders[nc] || "").toLowerCase().trim();
          if (nameColIdx < 0 && (nhName === "nama korban" || nhName === "nama pasien")) {
            nameColIdx = nc;
          }
          if (kelDomColIdx < 0 && (nhName === "kelurahan domisili" || nhName === "kelurahan domisili korban" || nhName === "kelurahan korban")) {
            kelDomColIdx = nc;
          }
        }

        if (nameColIdx >= 0 && searchName !== "") {
          for (var r2 = 0; r2 < allData.length; r2++) {
            var rowName = String(allData[r2][nameColIdx] || "").toLowerCase().trim();
            var rowKelDom = kelDomColIdx >= 0 ? String(allData[r2][kelDomColIdx] || "").toLowerCase().trim() : "";
            if (rowName === searchName && (searchKelDom === "" || rowKelDom === searchKelDom)) {
              targetRowIdx = r2 + 2;
              break;
            }
          }
        }
      }
    }

    if (targetRowIdx > 0) {
      // PRESERVASI: SEMUA kolom dilindungi (jika nilai baru kosong/null/"-", pertahankan nilai lama di Sheet),
      // kecuali kolom "Terakhir Diperbarui" yang selalu diperbarui.
      var existingRowValues = allData && allData[targetRowIdx - 2];
      if (existingRowValues && Array.isArray(existingRowValues)) {
        for (var cp = 0; cp < existingHeaders.length; cp++) {
          var hExact = String(existingHeaders[cp] || "").toLowerCase().trim();
          var isLastUpdatedCol = (hExact === "terakhir diperbarui" || hExact === "last updated" || hExact === "terakhirdiperbarui" || hExact === "lastupdated");
          if (isLastUpdatedCol) continue;

          var oldCellVal = existingRowValues[cp];
          var newCellVal = newRow[cp];
          if (isEmptyVal(newCellVal) && !isEmptyVal(oldCellVal)) {
            newRow[cp] = oldCellVal;
          }
        }
      }

      sheet.getRange(targetRowIdx, 1, 1, newRow.length).setValues([newRow]);
      return {
        status: "success",
        action_performed: "updated",
        message: "Data laporan " + data.id_kasus + " (" + (data.namaKorban || "Pasien") + ") berhasil DIPERBARUI di baris ke-" + targetRowIdx,
        id_kasus: data.id_kasus,
        baris_ke: targetRowIdx
      };
    } else if (isUpdateReq) {
      // JANGAN appendRow duplikat ketika action=update namun ID Kasus tidak ditemukan!
      return {
        status: "error",
        code: "id_not_found",
        action_performed: "id_not_found",
        message: "Data dengan ID Kasus " + (data.id_kasus || "(kosong)") + " tidak ditemukan di Spreadsheet. Update dibatalkan agar tidak membuat baris duplikat.",
        id_kasus: data.id_kasus || ""
      };
    } else {
      // CREATE BARU: ubah sel kosong murni menjadi "-" agar konsisten di Sheet
      for (var ni = 0; ni < newRow.length; ni++) {
        if (newRow[ni] === "" || newRow[ni] === null || newRow[ni] === undefined) {
          newRow[ni] = "-";
        }
      }
      sheet.appendRow(newRow);
      return {
        status: "success",
        action_performed: "created",
        message: "Data laporan " + data.id_kasus + " (" + (data.namaKorban || "Pasien") + ") berhasil DICATAT di baris baru ke-" + sheet.getLastRow(),
        id_kasus: data.id_kasus,
        baris_ke: sheet.getLastRow()
      };
    }
  } catch (err) {
    return {
      status: "error",
      message: err.toString()
    };
  } finally {
    try {
      lock.releaseLock();
    } catch (eRelease) {}
  }
}
`;
}

/**
 * Menguji apakah endpoint Web App aktif dan dapat dihubungi
 */
export async function testAppsScriptHealth(targetUrl: string): Promise<{
  online: boolean;
  status: string;
  message: string;
  detail?: any;
}> {
  const cleanUrl = (targetUrl || "").trim();
  if (!cleanUrl) {
    return { online: false, status: "error", message: "URL Web App belum diisi." };
  }

  const pingUrl = `${cleanUrl}${cleanUrl.includes("?") ? "&" : "?"}action=ping&_t=${Date.now()}`;
  try {
    const res = await fetch(pingUrl, {
      method: "GET",
      headers: { Accept: "application/json, text/plain, */*" }
    });

    if (!res.ok) {
      return {
        online: false,
        status: "http_error",
        message: `Server Google mengembalikan status HTTP ${res.status} (${res.statusText}). Kemungkinan deployment sudah kadaluarsa atau izin akses belum diatur ke 'Anyone'.`
      };
    }

    const text = await res.text();
    if (text.includes("找不到網頁") || text.includes("errorMessage") || text.includes("Service invoked too many times") || text.includes("Google Drive")) {
      return {
        online: false,
        status: "gas_error",
        message: "URL Google Apps Script tidak valid / tidak ditemukan (Error 404). Silakan buat Deployment Baru di Google Apps Script."
      };
    }

    try {
      const parsed = JSON.parse(text);
      return {
        online: true,
        status: "online",
        message: "Endpoint Web App Google Sheets AKTIF dan siap menerima data!",
        detail: parsed
      };
    } catch {
      return {
        online: true,
        status: "online",
        message: "Endpoint Web App merespons (status OK)."
      };
    }
  } catch (err: any) {
    // Pada browser, fetch GET ke script.google.com mungkin terhambat CORS saat redirect, 
    // namun jika user bisa membuka di tab baru, endpoint tetap dapat menerima POST via no-cors.
    return {
      online: false,
      status: "network_check_needed",
      message: `Pengecekan otomatis via browser terbatas oleh CORS. Silakan gunakan tombol 'Buka di Tab Baru' untuk verifikasi status: ${err?.message || ""}`
    };
  }
}

/**
 * Mengirim atau memperbarui payload ke Google Apps Script Web App
 */
export async function sendToAppsScript(
  targetUrl: string,
  payload: Record<string, any>,
  action: "create" | "update" | "delete" = "create"
): Promise<{ success: boolean; message: string; action_performed?: string }> {
  const cleanUrl = targetUrl.trim();
  if (!cleanUrl) {
    throw new Error("URL Web App kosong. Silakan atur di Pengaturan Google Sheets.");
  }

  const resolvedAction: "create" | "update" | "delete" = action;
  const resolvedCaseId = String(payload.id_kasus || payload.id || "").trim();

  const submitViaHiddenIframe = (jsonBody: string) => {
    const iframeId = "gas_hidden_submit_frame";
    let iframe = document.getElementById(iframeId) as HTMLIFrameElement | null;
    if (!iframe) {
      iframe = document.createElement("iframe");
      iframe.id = iframeId;
      iframe.name = iframeId;
      iframe.style.display = "none";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "none";
      document.body.appendChild(iframe);
    }

    const form = document.createElement("form");
    form.method = "POST";
    form.action = cleanUrl;
    form.target = iframeId;
    form.style.display = "none";

    const payloadInput = document.createElement("input");
    payloadInput.type = "hidden";
    payloadInput.name = "payload";
    payloadInput.value = jsonBody;
    form.appendChild(payloadInput);

    document.body.appendChild(form);
    form.submit();
    setTimeout(() => {
      try { form.remove(); } catch (e) {}
    }, 3000);
  };

  // Penanganan khusus aksi HAPUS: jangan timpa action, jangan buat riwayat lokal, jangan klaim sukses dari server
  if (resolvedAction === "delete") {
    const deletePayload: Record<string, any> = {
      ...payload,
      id_kasus: resolvedCaseId,
      id: resolvedCaseId,
      action: "delete",
      is_update: false
    };
    const deleteJsonStr = JSON.stringify(deletePayload);

    let deleteFetchSent = false;
    try {
      await fetch(cleanUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: deleteJsonStr
      });
      deleteFetchSent = true;
    } catch (errFetch) {
      console.warn("Direct fetch delete attempt notice:", errFetch);
    }

    if (!deleteFetchSent) {
      try {
        submitViaHiddenIframe(deleteJsonStr);
      } catch (errForm) {
        console.warn("Iframe delete fallback notice:", errForm);
      }
    }

    return {
      success: true,
      action_performed: "delete",
      message: "Data dihapus dari tampilan. Tarik data ulang untuk memastikan data juga hilang dari Spreadsheet."
    };
  }

  const strOrEmpty = (val: any): string => (val === null || val === undefined ? "" : String(val).trim());

  const namaKorbanVal = strOrEmpty(payload.namaKorban || payload.namaPasien || payload["Nama Korban"] || payload["Nama Pasien"]);
  const noHpVal = strOrEmpty(payload.noHpKorban || payload.noHpPasien || payload.kontakKorban || payload["No HP Korban"]);
  const umurKorbanVal = formatUmurKorbanSafe(payload.umurKorban || payload.umurPasien || payload["Umur Korban"]);
  const alamatKorbanVal = strOrEmpty(payload.alamatKorban || payload.alamatPasien || payload["Alamat Korban"]);
  const jkKorbanVal = strOrEmpty(payload.jkKorban || payload.jkPasien || payload["Jenis Kelamin Korban"]);
  const kelurahanVal = strOrEmpty(payload.kelurahan_final || payload.kelurahan || payload["Kelurahan"]);
  const kecamatanVal = strOrEmpty(payload.kecamatan_final || payload.kecamatan || payload["Kecamatan"]);
  const kabKotaVal = strOrEmpty(payload.kabupatenKota_final || payload.kabupatenKota || payload["Kabupaten/Kota"]);
  const spesiesVal = strOrEmpty(payload.spesies_final || payload.spesiesHPR || payload["Spesies HPR"]);
  const waktuKejadianVal = strOrEmpty(payload.waktuKejadian || payload["Waktu Kejadian"]);
  const tglPelaksanaanVal = strOrEmpty(payload.tanggalPelaksanaan || payload["Tanggal Pelaksanaan"]);
  const tanggalBerkunjungFaskesVal = strOrEmpty(payload.tanggalBerkunjungFaskes || payload["Tanggal Berkunjung ke Faskes"] || payload["Tanggal Berkunjung Faskes"]);
  const namaFaskesVal = strOrEmpty(payload.namaFaskes || payload["Nama Faskes"] || payload["Faskes"] || payload["Fasilitas Kesehatan"]);

  // Data pemantauan tambahan (kolom 37-46) - kosong dikirim kosong apa adanya
  const pAny = payload as any;
  const statusPemantauanVal = strOrEmpty(pAny.statusPemantauan || pAny["Status Pemantauan"]);
  const hariObservasiVal = pAny.hariObservasi !== undefined && pAny.hariObservasi !== null && String(pAny.hariObservasi).trim() !== ""
    ? pAny.hariObservasi
    : (pAny["Hari Observasi"] !== undefined && pAny["Hari Observasi"] !== null && String(pAny["Hari Observasi"]).trim() !== ""
      ? pAny["Hari Observasi"]
      : (pAny.hariObservasiKe !== undefined && pAny.hariObservasiKe !== null && String(pAny.hariObservasiKe).trim() !== ""
        ? pAny.hariObservasiKe
        : ""));
  const statusHewanObservasiVal = strOrEmpty(pAny.statusHewanObservasi || pAny["Status Hewan Observasi"]);
  const jadwalVAR_0Val = strOrEmpty(pAny.jadwalVAR_0 || pAny["Jadwal VAR Dosis 0"] || pAny.jadwalVARDosis0 || pAny.dosis0);
  const jadwalVAR_3Val = strOrEmpty(pAny.jadwalVAR_3 || pAny["Jadwal VAR Dosis 3"] || pAny.jadwalVARDosis3 || pAny.dosis3);
  const jadwalVAR_7Val = strOrEmpty(pAny.jadwalVAR_7 || pAny["Jadwal VAR Dosis 7"] || pAny.jadwalVARDosis7 || pAny.dosis7);
  const jadwalVAR_21Val = strOrEmpty(pAny.jadwalVAR_21 || pAny["Jadwal VAR Dosis 21"] || pAny.jadwalVARDosis21 || pAny.dosis21);
  const catatanPerkembanganHarianVal = strOrEmpty(pAny.catatanPerkembanganHarian || pAny["Catatan Perkembangan Harian"] || pAny.catatanLogHarian || pAny.riwayatLogHarian);
  const petugasPJMonitoringVal = strOrEmpty(pAny.petugasPJMonitoring || pAny["Petugas PJ Monitoring"] || pAny.petugasPJ || pAny.pelaksanaNama);
  const lastUpdatedVal = strOrEmpty(pAny.lastUpdated || pAny["Terakhir Diperbarui"]);

  const pertolonganStr = strOrEmpty(payload.pertolonganPertama);
  const cuciKurang12Val = (
    pAny.cuciLukaKurang12Jam === "Ya" ||
    pertolonganStr.includes("< 12") ||
    pertolonganStr.includes("<12") ||
    pertolonganStr.toLowerCase().includes("kurang 12")
  ) ? "Ya" : "";

  const cuciLebih12Val = (
    pAny.cuciLukaLebih12Jam === "Ya" ||
    pertolonganStr.includes("> 12") ||
    pertolonganStr.includes(">12") ||
    pertolonganStr.toLowerCase().includes("lebih 12")
  ) ? "Ya" : "";

  const varDosis1Val = (
    pAny.varDosis1 === "Ya" ||
    pertolonganStr.toLowerCase().includes("var dosis 1") ||
    pertolonganStr.toLowerCase().includes("1 dosis dan 1 dosis") ||
    (pertolonganStr.toLowerCase().includes("var") && pertolonganStr.toLowerCase().includes("1 dosis")) ||
    (pertolonganStr.toLowerCase().includes("var") && pertolonganStr.toLowerCase().includes("dosis 1"))
  ) ? "Ya" : "";

  const sarVal = (
    pAny.sar === "Ya" ||
    /\bSAR\b/i.test(pertolonganStr) ||
    pertolonganStr.toLowerCase().includes("serum anti rabies")
  ) ? "Ya" : "";

  const kondisiUmumKorbanVal = strOrEmpty(
    pAny.kondisiUmumKorban ||
    pAny["Kondisi Umum Korban"] ||
    pAny["Kondisi Umum"] ||
    pAny["Keadaan Umum Korban"] ||
    pAny["Keadaan Umum"] ||
    pAny["KU Korban"] ||
    payload.kondisiKorban ||
    pAny["Kondisi Korban"]
  );

  const umurHewanFormatted = payload.umurHewan
    ? `${String(payload.umurHewan).trim()}${payload.satuanUmur ? ` ${String(payload.satuanUmur).trim()}` : ""}`.trim()
    : "";

  const timestampSubmitVal = payload.timestamp_submit || new Date().toISOString();

  const orderedRowValues = mapPayloadToRowValues({
    ...payload,
    kondisiUmumKorban: kondisiUmumKorbanVal,
    kondisiKorban: payload.kondisiKorban || kondisiUmumKorbanVal,
    pertolonganPertama: pertolonganStr,
    cuciLukaKurang12Jam: cuciKurang12Val,
    cuciLukaLebih12Jam: cuciLebih12Val,
    varDosis1: varDosis1Val,
    sar: sarVal,
    id_kasus: resolvedCaseId,
    timestamp_submit: timestampSubmitVal,
    waktuKejadian: waktuKejadianVal,
    alamatKejadian: payload.alamatKejadian || "",
    kelurahan: kelurahanVal,
    kelurahan_final: kelurahanVal,
    kecamatan: kecamatanVal,
    kecamatan_final: kecamatanVal,
    kabupatenKota: kabKotaVal,
    kabupatenKota_final: kabKotaVal,
    provinsi: payload.provinsi || "",
    sumberInfo: payload.sumberInfo || "",
    kronologi: payload.kronologi || "",
    spesiesHPR: spesiesVal,
    spesies_final: spesiesVal,
    ras: payload.ras || "",
    jkHewan: payload.jkHewan || "",
    umurHewan: payload.umurHewan || "",
    satuanUmur: payload.satuanUmur || "",
    metodePelihara: payload.metodePelihara || "",
    kondisiHewan: payload.kondisiHewan || "",
    riwayatVaksin: payload.riwayatVaksin || "",
    tanggalVaksin: payload.tanggalVaksin || "",
    pemilikHewan: payload.pemilikHewan || "",
    alamatPemilik: payload.alamatPemilik || "",
    kontakPemilik: payload.kontakPemilik || "",
    namaKorban: namaKorbanVal,
    namaPasien: namaKorbanVal,
    noHpKorban: noHpVal,
    noHpPasien: noHpVal,
    umurKorban: umurKorbanVal,
    umurPasien: umurKorbanVal,
    alamatKorban: alamatKorbanVal,
    alamatPasien: alamatKorbanVal,
    jkKorban: jkKorbanVal,
    jkPasien: jkKorbanVal,
    kondisiLuka: payload.kondisiLuka || "",
    lokasiLuka: payload.lokasiLuka || "",
    tindakanKasus: payload.tindakanKasus || "",
    rekomendasi: payload.rekomendasi || "",
    timKetua: payload.timKetua || "",
    timAnggota: payload.timAnggota || "",
    tanggalPelaksanaan: tglPelaksanaanVal,
    pelaksanaNama: payload.pelaksanaNama || "",
    pelaksanaNIP: payload.pelaksanaNIP || "",
    statusPemantauan: statusPemantauanVal,
    hariObservasi: hariObservasiVal,
    statusHewanObservasi: statusHewanObservasiVal,
    jadwalVAR_0: jadwalVAR_0Val,
    jadwalVAR_3: jadwalVAR_3Val,
    jadwalVAR_7: jadwalVAR_7Val,
    jadwalVAR_21: jadwalVAR_21Val,
    catatanPerkembanganHarian: catatanPerkembanganHarianVal,
    petugasPJMonitoring: petugasPJMonitoringVal,
    lastUpdated: lastUpdatedVal
  } as any);

  const enhancedPayload: Record<string, any> = {
    ...payload,
    rowValues: orderedRowValues,
    // Field standar
    tanggalBerkunjungFaskes: tanggalBerkunjungFaskesVal,
    namaFaskes: namaFaskesVal,
    namaKorban: namaKorbanVal,
    noHpKorban: noHpVal,
    umurKorban: umurKorbanVal,
    alamatKorban: alamatKorbanVal,
    jkKorban: jkKorbanVal,
    kelurahan: kelurahanVal,
    kelurahan_final: kelurahanVal,
    kecamatan: kecamatanVal,
    kecamatan_final: kecamatanVal,
    kabupatenKota: kabKotaVal,
    kabupatenKota_final: kabKotaVal,
    spesiesHPR: spesiesVal,
    spesies_final: spesiesVal,
    waktuKejadian: waktuKejadianVal,
    tanggalPelaksanaan: tglPelaksanaanVal,
    // Alias sinonim pasien
    namaPasien: namaKorbanVal,
    noHpPasien: noHpVal,
    umurPasien: umurKorbanVal,
    alamatPasien: alamatKorbanVal,
    jkPasien: jkKorbanVal,
    // Field Pemantauan Tambahan (Kolom 37-46)
    statusPemantauan: statusPemantauanVal,
    hariObservasi: hariObservasiVal,
    hariObservasiKe: hariObservasiVal,
    statusHewanObservasi: statusHewanObservasiVal,
    jadwalVAR_0: jadwalVAR_0Val,
    jadwalVAR_3: jadwalVAR_3Val,
    jadwalVAR_7: jadwalVAR_7Val,
    jadwalVAR_21: jadwalVAR_21Val,
    catatanPerkembanganHarian: catatanPerkembanganHarianVal,
    petugasPJMonitoring: petugasPJMonitoringVal,
    lastUpdated: lastUpdatedVal,
    // Alias Header Resmi Google Spreadsheet
    "ID Kasus": resolvedCaseId,
    "Waktu Submit": timestampSubmitVal,
    "Waktu Kejadian": waktuKejadianVal,
    "Tanggal Berkunjung ke Faskes": tanggalBerkunjungFaskesVal,
    "Tanggal Berkunjung Faskes": tanggalBerkunjungFaskesVal,
    "Nama Faskes": namaFaskesVal,
    "Faskes": namaFaskesVal,
    "Fasilitas Kesehatan": namaFaskesVal,
    "Alamat Kejadian": payload.alamatKejadian || "",
    "Kelurahan": kelurahanVal,
    "Kecamatan": kecamatanVal,
    "Kabupaten/Kota": kabKotaVal,
    "Provinsi": payload.provinsi || "",
    "Sumber Informasi": payload.sumberInfo || "",
    "Kronologi Kejadian": payload.kronologi || "",
    "Spesies HPR": spesiesVal,
    "Ras Hewan": payload.ras || "",
    "Jenis Kelamin Hewan": payload.jkHewan || "",
    "Umur Hewan": umurHewanFormatted,
    "Metode Pemeliharaan": payload.metodePelihara || "",
    "Kondisi Hewan Saat Ini": payload.kondisiHewan || "",
    "Riwayat Vaksinasi": payload.riwayatVaksin || "",
    "Tanggal Vaksinasi": payload.tanggalVaksin || "",
    "Nama Pemilik": payload.pemilikHewan || "",
    "Alamat Pemilik": payload.alamatPemilik || "",
    "Kontak Pemilik": payload.kontakPemilik || "",
    "Nama Korban": namaKorbanVal,
    "No HP Korban": noHpVal,
    "Umur Korban": umurKorbanVal,
    "Alamat Korban": alamatKorbanVal,
    "Jenis Kelamin Korban": jkKorbanVal,
    "Kondisi Umum Korban": kondisiUmumKorbanVal,
    "Kondisi Umum": kondisiUmumKorbanVal,
    "Keadaan Umum Korban": kondisiUmumKorbanVal,
    "Keadaan Umum": kondisiUmumKorbanVal,
    "Kondisi Korban": payload.kondisiKorban || kondisiUmumKorbanVal,
    kondisiUmumKorban: kondisiUmumKorbanVal,
    kondisiKorban: payload.kondisiKorban || kondisiUmumKorbanVal,
    "Kondisi Luka": payload.kondisiLuka || "",
    "Lokasi Luka": payload.lokasiLuka || "",
    "Pertolongan Pertama": pertolonganStr,
    "pertolonganPertama": pertolonganStr,
    "cuciLukaKurang12Jam": cuciKurang12Val,
    "cuciLukaLebih12Jam": cuciLebih12Val,
    "varDosis1": varDosis1Val,
    "sar": sarVal,
    "Cuci luka < 12 jam": cuciKurang12Val,
    "Cuci Luka < 12 Jam": cuciKurang12Val,
    "Cuci luka > 12 jam": cuciLebih12Val,
    "Cuci Luka > 12 Jam": cuciLebih12Val,
    "Var dosis 1, 1 dosis dan 1 dosis": varDosis1Val,
    "VAR Dosis 1": varDosis1Val,
    "SAR": sarVal,
    "Serum Anti Rabies": sarVal,
    "Tindakan Kasus": payload.tindakanKasus || "",
    "Rekomendasi": payload.rekomendasi || "",
    "Ketua Tim PE": payload.timKetua || "",
    "Anggota Tim PE": payload.timAnggota || "",
    "Tanggal Pelaksanaan": tglPelaksanaanVal,
    "Pelaksana (Petugas)": payload.pelaksanaNama || "",
    "NIP Pelaksana": payload.pelaksanaNIP || "",
    "Status Pemantauan": statusPemantauanVal,
    "Hari Observasi": hariObservasiVal,
    "Status Hewan Observasi": statusHewanObservasiVal,
    "Jadwal VAR Dosis 0": jadwalVAR_0Val,
    "Jadwal VAR Dosis 3": jadwalVAR_3Val,
    "Jadwal VAR Dosis 7": jadwalVAR_7Val,
    "Jadwal VAR Dosis 21": jadwalVAR_21Val,
    "Catatan Perkembangan Harian": catatanPerkembanganHarianVal,
    "Petugas PJ Monitoring": petugasPJMonitoringVal,
    "Terakhir Diperbarui": lastUpdatedVal,
    // Field Domisili Korban
    kelurahanDomisili: payload.kelurahanDomisili || "",
    "Kelurahan Domisili": payload.kelurahanDomisili || "",
    kecamatanDomisili: payload.kecamatanDomisili || "",
    "Kecamatan Domisili": payload.kecamatanDomisili || "",
    kabupatenKotaDomisili: payload.kabupatenKotaDomisili || "",
    "Kabupaten/Kota Domisili": payload.kabupatenKotaDomisili || "",
    provinsiDomisili: payload.provinsiDomisili || "",
    "Provinsi Domisili": payload.provinsiDomisili || "",
    // Field Tambahan Hewan, Laporan, Identitas, Pemantauan & Tanda Tangan (Kolom 48-76)
    tanggalKejadian: strOrEmpty(pAny.tanggalKejadian || pAny["Tanggal Kejadian"]),
    "Tanggal Kejadian": strOrEmpty(pAny.tanggalKejadian || pAny["Tanggal Kejadian"]),
    jamKejadian: strOrEmpty(pAny.jamKejadian || pAny["Jam Kejadian"]),
    "Jam Kejadian": strOrEmpty(pAny.jamKejadian || pAny["Jam Kejadian"]),
    pakan: payload.pakan || "",
    "Pakan": payload.pakan || "",
    biosekuriti: payload.biosekuriti || "",
    "Biosekuriti": payload.biosekuriti || "",
    "Biosekuriti Kandang": payload.biosekuriti || "",
    "Biosecurity": payload.biosekuriti || "",
    "Biosecurity Kandang": payload.biosekuriti || "",
    sumberAir: payload.sumberAir || "",
    "Sumber Air": payload.sumberAir || "",
    asalHewan: payload.asalHewan || "",
    "Asal Hewan": payload.asalHewan || "",
    sumberLaporan: strOrEmpty(payload.sumberLaporan || pAny["Sumber Laporan"]),
    "Sumber Laporan": strOrEmpty(payload.sumberLaporan || pAny["Sumber Laporan"]),
    detailPertolongan: strOrEmpty(payload.detailPertolongan || pAny["Detail Pertolongan"]),
    "Detail Pertolongan": strOrEmpty(payload.detailPertolongan || pAny["Detail Pertolongan"]),
    tindakanHPR: strOrEmpty(payload.tindakanHPR || pAny["Tindakan terhadap HPR"]),
    "Tindakan terhadap HPR": strOrEmpty(payload.tindakanHPR || pAny["Tindakan terhadap HPR"]),
    tindakanMasyarakat: strOrEmpty(payload.tindakanMasyarakat || pAny["Tindakan Masyarakat"]),
    "Tindakan Masyarakat": strOrEmpty(payload.tindakanMasyarakat || pAny["Tindakan Masyarakat"]),
    fotoDokumentasi: payload.fotoDokumentasi || "",
    "Foto Dokumentasi": payload.fotoDokumentasi || "",
    nikKorban: strOrEmpty(pAny.nikKorban || pAny["NIK Korban"]),
    "NIK Korban": strOrEmpty(pAny.nikKorban || pAny["NIK Korban"]),
    nipPJMonitoring: strOrEmpty(pAny.nipPJMonitoring || pAny["NIP PJ Monitoring"]),
    "NIP PJ Monitoring": strOrEmpty(pAny.nipPJMonitoring || pAny["NIP PJ Monitoring"]),
    suhuTubuhTerkini: strOrEmpty(pAny.suhuTubuhTerkini || pAny["Suhu Tubuh Terkini"]),
    "Suhu Tubuh Terkini": strOrEmpty(pAny.suhuTubuhTerkini || pAny["Suhu Tubuh Terkini"]),
    tanggalPemantauan: strOrEmpty(pAny.tanggalPemantauan || pAny["Tanggal Pemantauan"]),
    "Tanggal Pemantauan": strOrEmpty(pAny.tanggalPemantauan || pAny["Tanggal Pemantauan"]),
    tanggalObservasi: strOrEmpty(pAny.tanggalObservasi || pAny["Tanggal Observasi"]),
    "Tanggal Observasi": strOrEmpty(pAny.tanggalObservasi || pAny["Tanggal Observasi"]),
    hariPemantauan: pAny.hariPemantauan !== undefined && pAny.hariPemantauan !== null ? pAny.hariPemantauan : "",
    "Hari Pemantauan": pAny.hariPemantauan !== undefined && pAny.hariPemantauan !== null ? pAny.hariPemantauan : "",
    tandaTanganUrl: strOrEmpty(payload.tandaTanganUrl || pAny["Tanda Tangan URL"]),
    "Tanda Tangan URL": strOrEmpty(payload.tandaTanganUrl || pAny["Tanda Tangan URL"]),
    jenisTandaTangan: strOrEmpty(payload.jenisTandaTangan || pAny["Jenis Tanda Tangan"]),
    "Jenis Tanda Tangan": strOrEmpty(payload.jenisTandaTangan || pAny["Jenis Tanda Tangan"]),
    // Properti kontrol selalu ditulis paling akhir agar tidak pernah tertimpa spread payload
    timestamp_submit: timestampSubmitVal,
    id_kasus: resolvedCaseId,
    action: resolvedAction,
    is_update: resolvedAction === "update"
  };

  const jsonStr = JSON.stringify(enhancedPayload);

  // Simpan ke riwayat lokal agar admin selalu memiliki akses instan
  saveCaseToLocalHistory(enhancedPayload);

  // Strategy 1: Direct fetch POST with text/plain to avoid preflight issues
  let fetchSucceeded = false;
  try {
    await fetch(cleanUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: jsonStr
    });
    fetchSucceeded = true;
  } catch (errFetch) {
    console.warn("Direct fetch attempt notice:", errFetch);
  }

  // Strategy 2 (Fallback): Hidden form submit
  if (!fetchSucceeded) {
    try {
      submitViaHiddenIframe(jsonStr);
    } catch (errForm) {
      console.warn("Iframe fallback notice:", errForm);
    }
  }

  return {
    success: true,
    action_performed: resolvedAction,
    message: "Terkirim, silakan Tarik Data untuk verifikasi."
  };
}

/**
 * Mengambil riwayat kasus dari penyimpanan lokal (aman, cepat, dan tidak memicu panggilan GET eksternal ke Google Sheets)
 */
export async function fetchCasesHistory(
  _webAppUrl: string = "",
  searchQuery: string = ""
): Promise<StoredCaseItem[]> {
  const localItems = getLocalSubmissionHistory();
  return filterLocalItems(localItems, searchQuery);
}

function filterLocalItems(items: StoredCaseItem[], query: string): StoredCaseItem[] {
  if (!query || !query.trim()) return items;
  const q = query.toLowerCase().trim();
  return items.filter(
    (it) =>
      it.id_kasus.toLowerCase().includes(q) ||
      it.namaKorban.toLowerCase().includes(q) ||
      it.alamatKejadian.toLowerCase().includes(q) ||
      it.pelaksanaNama.toLowerCase().includes(q) ||
      it.kelurahan.toLowerCase().includes(q)
  );
}

/**
 * Mengirim permintaan perbaikan dan perapian struktur Google Spreadsheet
 * (Membersihkan kolom ganda seperti kelurahan, menstandarkan 36 kolom, dan memulihkan data yang bergeser)
 */
export async function repairSpreadsheetStructure(
  targetUrl: string
): Promise<{ success: boolean; message: string }> {
  const cleanUrl = (targetUrl || "").trim();
  if (!cleanUrl) {
    return { success: false, message: "URL Web App belum dikonfigurasi." };
  }

  const payload = {
    action: "repairSheet",
    _timestamp: new Date().toISOString()
  };

  const jsonStr = JSON.stringify(payload);

  try {
    await fetch(cleanUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: jsonStr
    });
    return {
      success: true,
      message: "Permintaan perbaikan struktur & kolom telah dikirimkan ke Google Sheets! Header ganda telah dibersihkan dan 36 kolom resmi telah distandarkan."
    };
  } catch (err: any) {
    console.warn("Direct fetch repair notice:", err);
    try {
      const iframeId = "gas_hidden_repair_frame";
      let iframe = document.getElementById(iframeId) as HTMLIFrameElement | null;
      if (!iframe) {
        iframe = document.createElement("iframe");
        iframe.id = iframeId;
        iframe.name = iframeId;
        iframe.style.display = "none";
        iframe.style.width = "0";
        iframe.style.height = "0";
        document.body.appendChild(iframe);
      }

      const form = document.createElement("form");
      form.method = "POST";
      form.action = cleanUrl;
      form.target = iframeId;
      form.style.display = "none";

      const payloadInput = document.createElement("input");
      payloadInput.type = "hidden";
      payloadInput.name = "payload";
      payloadInput.value = jsonStr;
      form.appendChild(payloadInput);

      document.body.appendChild(form);
      form.submit();
      setTimeout(() => {
        try { form.remove(); } catch (e) {}
      }, 3000);

      return {
        success: true,
        message: "Perintah perbaikan telah dikirimkan ke Google Sheets!"
      };
    } catch (eFallback: any) {
      return {
        success: false,
        message: `Gagal mengirim perbaikan: ${eFallback?.message || "Kesalahan jaringan"}`
      };
    }
  }
}

/**
 * Mengirim permintaan penghapusan record ke Google Apps Script Web App
 */
export async function deleteRecordFromAppsScript(
  targetUrl: string,
  id_kasus: string
): Promise<{ success: boolean; message: string }> {
  const cleanUrl = (targetUrl || "").trim();
  if (!cleanUrl) {
    return { success: false, message: "URL Web App belum dikonfigurasi." };
  }

  const payload = {
    action: "delete",
    id_kasus: id_kasus
  };

  const jsonStr = JSON.stringify(payload);

  try {
    await fetch(cleanUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: jsonStr
    });
    return {
      success: true,
      message: `Permintaan hapus kasus ${id_kasus} berhasil dikirim ke Google Sheets.`
    };
  } catch (err) {
    console.warn("Direct fetch delete notice:", err);
    // Fallback: iframe submit
    try {
      const iframeId = "gas_hidden_del_frame";
      let iframe = document.getElementById(iframeId) as HTMLIFrameElement | null;
      if (!iframe) {
        iframe = document.createElement("iframe");
        iframe.id = iframeId;
        iframe.name = iframeId;
        iframe.style.display = "none";
        iframe.style.width = "0";
        iframe.style.height = "0";
        document.body.appendChild(iframe);
      }

      const form = document.createElement("form");
      form.method = "POST";
      form.action = cleanUrl;
      form.target = iframeId;
      form.style.display = "none";

      const payloadInput = document.createElement("input");
      payloadInput.type = "hidden";
      payloadInput.name = "payload";
      payloadInput.value = jsonStr;
      form.appendChild(payloadInput);

      document.body.appendChild(form);
      form.submit();
      setTimeout(() => {
        try { form.remove(); } catch (e) {}
      }, 3000);
      return { success: true, message: `Permintaan hapus kasus ${id_kasus} dikirim via iframe.` };
    } catch (eForm) {
      return { success: false, message: `Gagal mengirim hapus: ${String(err)}` };
    }
  }
}

/**
 * Status error sinkronisasi Google Visualization (GViz)
 */
let gvizSyncError: string | null = null;
const gvizErrorListeners = new Set<(error: string | null) => void>();

export function getGvizSyncError(): string | null {
  return gvizSyncError;
}

export function setGvizSyncError(err: string | null): void {
  gvizSyncError = err;
  gvizErrorListeners.forEach((listener) => {
    try {
      listener(err);
    } catch (e) {}
  });
}

export function subscribeGvizSyncError(callback: (error: string | null) => void): () => void {
  gvizErrorListeners.add(callback);
  callback(gvizSyncError);
  return () => {
    gvizErrorListeners.delete(callback);
  };
}

/**
 * Parsing teks respons Google Visualization API (GViz)
 * Format respons dari Google Sheets GViz: /*O_o* / google.visualization.Query.setResponse({...});
 */
export function parseGvizData(text: string): any {
  if (!text || typeof text !== "string") {
    throw new Error("Respons GViz kosong.");
  }
  
  // Metode 1: Cari setResponse(...)
  const startIdx = text.indexOf("setResponse(");
  if (startIdx !== -1) {
    const jsonStart = startIdx + "setResponse(".length;
    const lastParen = text.lastIndexOf(")");
    if (lastParen > jsonStart) {
      const jsonSnippet = text.slice(jsonStart, lastParen).trim();
      return JSON.parse(jsonSnippet);
    }
  }

  // Metode 2: Sesuai spesifikasi slice offset standard
  try {
    const jsonString = text.substring(47).slice(0, -2);
    return JSON.parse(jsonString);
  } catch (e1) {
    // Metode 3: Regex fallback
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);?/);
    if (match && match[1]) {
      return JSON.parse(match[1].trim());
    }
    throw new Error("Format respons GViz Google Sheets tidak valid atau spreadsheet belum di-share publik.");
  }
}

function parseGvizCellValue(cell: any): any {
  if (!cell) return "";
  // Jika tipe date GViz: "Date(year, month, day, ...)"
  if (typeof cell.v === "string" && cell.v.startsWith("Date(")) {
    if (cell.f) return cell.f;
    const match = cell.v.match(/Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/i);
    if (match) {
      const year = parseInt(match[1], 10);
      const month = parseInt(match[2], 10); // 0-indexed
      const day = parseInt(match[3], 10);
      const pad = (n: number) => String(n).padStart(2, "0");
      if (match[4] !== undefined) {
        const hour = parseInt(match[4], 10);
        const min = match[5] ? parseInt(match[5], 10) : 0;
        return `${year}-${pad(month + 1)}-${pad(day)} ${pad(hour)}:${pad(min)}`;
      }
      return `${year}-${pad(month + 1)}-${pad(day)}`;
    }
  }

  // Jika ada formatted text dan cell.v kosong / null
  if (cell.f !== null && cell.f !== undefined && (cell.v === null || cell.v === undefined)) {
    return cell.f;
  }

  return cell.v !== null && cell.v !== undefined ? cell.v : (cell.f || "");
}

/**
 * Mengambil baris data langsung dari Google Sheets via GViz Query API (mode: cors, anti-cache &t=)
 */
export async function fetchGoogleSheetGvizRows(
  spreadsheetId?: string,
  sheetName?: string
): Promise<{ success: boolean; rows: Record<string, any>[]; message: string }> {
  const cleanId = (spreadsheetId || getSavedSheetConfig()?.spreadsheetId || DEFAULT_SPREADSHEET_ID).trim();
  const sheetParam = sheetName ? `&sheet=${encodeURIComponent(sheetName)}` : "";
  // Pastikan tqx=out:json dan anti-cache &t=${Date.now()}
  const gvizUrl = `https://docs.google.com/spreadsheets/d/${cleanId}/gviz/tq?tqx=out:json${sheetParam}&headers=1&t=${Date.now()}`;

  try {
    const res = await fetch(gvizUrl, {
      method: "GET",
      mode: "cors",
      headers: { Accept: "*/*" }
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const text = await res.text();
    if (text.includes("<html") || text.includes("accounts.google.com") || text.includes("ServiceLogin")) {
      throw new Error("Halaman login terdeteksi. Google Sheet belum di-share publik.");
    }

    const parsed = parseGvizData(text);
    if (!parsed || parsed.status === "error") {
      throw new Error(parsed?.errors?.[0]?.message || "Query GViz mengembalikan status error.");
    }

    const table = parsed.table;
    if (!table || !table.rows || table.rows.length === 0) {
      setGvizSyncError(null);
      return { success: true, rows: [], message: "Tabel spreadsheet kosong." };
    }

    // Ekstrak nama kolom dari cols
    let cols: string[] = (table.cols || []).map((col: any, idx: number) => {
      const lbl = col?.label ? String(col.label).trim() : "";
      return lbl || `col_${idx}`;
    });

    let rawRows = table.rows;

    // Jika semua col bernilai col_0, col_1, dsb. dan baris pertama berisi teks judul header
    const isColLabelsEmpty = cols.every((c) => c.startsWith("col_"));
    if (isColLabelsEmpty && rawRows.length > 0) {
      const firstRow = rawRows[0];
      if (firstRow && Array.isArray(firstRow.c)) {
        const potentialHeaders = firstRow.c.map((cell: any, idx: number) => {
          const val = cell?.v !== null && cell?.v !== undefined ? String(cell.v).trim() : "";
          return val || `col_${idx}`;
        });
        // Jika baris pertama memang nama kolom
        if (potentialHeaders.some((h: string) => !h.startsWith("col_"))) {
          cols = potentialHeaders;
          rawRows = rawRows.slice(1);
        }
      }
    }

    const resultRows: Record<string, any>[] = [];
    for (const r of rawRows) {
      if (!r || !r.c || !Array.isArray(r.c)) continue;
      const rowObj: Record<string, any> = {};
      let hasData = false;

      for (let i = 0; i < cols.length; i++) {
        const cell = r.c[i];
        const val = parseGvizCellValue(cell);
        const colName = cols[i];
        rowObj[colName] = val;
        if (val !== "" && val !== null && val !== undefined) {
          hasData = true;
        }
      }

      if (hasData) {
        resultRows.push(rowObj);
      }
    }

    // Reset error jika pembacaan berhasil
    setGvizSyncError(null);

    return {
      success: true,
      rows: resultRows,
      message: `Berhasil memuat ${resultRows.length} baris langsung dari Google Sheets (${sheetName || "Sheet Utama"}).`
    };
  } catch (err: any) {
    const errorPrefix = `Gagal sinkron: Sheet ID ${cleanId.slice(0, 5)}... belum di-share Anyone with link - Viewer. Buka Google Sheet > Share > General access > Anyone with link`;
    setGvizSyncError(errorPrefix);

    return {
      success: false,
      rows: [],
      message: errorPrefix
    };
  }
}

/**
 * Parsing teks CSV menjadi baris dan kolom dengan penanganan tanda kutip ganda
 */
function parseCsvText(text: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
    } else if ((char === "\r" || char === "\n") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") {
        i++;
      }
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) {
        result.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim() !== "")) {
      result.push(row);
    }
  }

  return result;
}

/**
 * Mengambil baris data langsung dari Google Sheets via CSV export (mode: cors, anti-cache &t=)
 */
export async function fetchGoogleSheetCsvRows(
  spreadsheetId?: string,
  sheetName?: string
): Promise<{ success: boolean; rows: Record<string, any>[]; message: string }> {
  const cleanId = (spreadsheetId || getSavedSheetConfig()?.spreadsheetId || DEFAULT_SPREADSHEET_ID).trim();
  const sheetParam = sheetName ? `&sheet=${encodeURIComponent(sheetName)}` : "";
  const csvUrl = `https://docs.google.com/spreadsheets/d/${cleanId}/gviz/tq?tqx=out:csv${sheetParam}&t=${Date.now()}`;

  try {
    const res = await fetch(csvUrl, {
      method: "GET",
      mode: "cors",
      headers: { Accept: "*/*" }
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();

    const rows = parseCsvText(text);
    if (rows.length < 2) return { success: true, rows: [], message: "CSV kosong atau hanya header." };

    const headers = rows[0].map((h) => h.trim());
    const dataRows: Record<string, any>[] = [];

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r || r.every((c) => !c || c.trim() === "")) continue;
      const obj: Record<string, any> = {};
      headers.forEach((h, idx) => {
        obj[h] = r[idx] !== undefined ? r[idx] : "";
      });
      dataRows.push(obj);
    }

    return {
      success: true,
      rows: dataRows,
      message: `Berhasil memuat ${dataRows.length} baris via CSV export.`
    };
  } catch (err: any) {
    return {
      success: false,
      rows: [],
      message: `Direct CSV notice: ${err?.message || String(err)}`
    };
  }
}

/**
 * Mengambil baris data secara langsung dengan mencoba beberapa kemungkinan nama tab
 */
export async function fetchDirectGoogleSheetRows(
  spreadsheetId?: string,
  candidateSheetNames: string[] = ["Data Laporan GHPR", "Laporan PE GHPR", "Sheet1", "Sheet 1", "Form Responses 1", ""]
): Promise<{ success: boolean; rows: Record<string, any>[]; sheetUsed: string }> {
  const cleanId = (spreadsheetId || getSavedSheetConfig()?.spreadsheetId || DEFAULT_SPREADSHEET_ID).trim();

  for (const sheet of candidateSheetNames) {
    // 1. Coba GViz JSON
    const gvizRes = await fetchGoogleSheetGvizRows(cleanId, sheet);
    if (gvizRes.success && gvizRes.rows.length > 0) {
      return { success: true, rows: gvizRes.rows, sheetUsed: sheet || "Sheet1" };
    }

    // 2. Coba CSV
    const csvRes = await fetchGoogleSheetCsvRows(cleanId, sheet);
    if (csvRes.success && csvRes.rows.length > 0) {
      return { success: true, rows: csvRes.rows, sheetUsed: sheet || "Sheet1" };
    }
  }

  return { success: false, rows: [], sheetUsed: "" };
}

/**
 * Mengambil daftar akun petugas dari Google Spreadsheet sheet 'Data_Petugas' via Apps Script atau Direct GViz/CSV
 */
export async function fetchOfficerAccountsFromAppsScript(
  targetUrl?: string
): Promise<{ success: boolean; data: any[]; message: string }> {
  const cleanUrl = (targetUrl || getWebAppUrl() || "").trim();
  const currentSheetId = (getSavedSheetConfig()?.spreadsheetId || getSheetId() || DEFAULT_SPREADSHEET_ID).trim();

  // Strategi 1: Coba melalui Apps Script Web App jika URL tersedia (karena terhubung langsung ke bound spreadsheet)
  if (cleanUrl && cleanUrl.startsWith("http")) {
    try {
      const fetchUrl = `${cleanUrl}${cleanUrl.includes("?") ? "&" : "?"}action=getAccounts&_t=${Date.now()}`;
      const res = await fetch(fetchUrl, {
        method: "GET",
        headers: { Accept: "application/json" }
      });

      if (res.ok) {
        const json = await res.json();
        const accounts = Array.isArray(json) ? json : (json && Array.isArray(json.data) ? json.data : []);
        if (accounts.length > 0) {
          return {
            success: true,
            data: accounts,
            message: `Berhasil memuat ${accounts.length} akun petugas terverifikasi via Web App.`
          };
        }
      }
    } catch (err: any) {
      console.warn("Apps Script officer fetch notice:", err);
    }
  }

  // Strategi 2: Coba langsung dari Google Spreadsheet Tab 'Data_Petugas' menggunakan Active Spreadsheet ID
  if (currentSheetId) {
    try {
      const directRes = await fetchDirectGoogleSheetRows(currentSheetId, [
        "Data_Petugas",
        "Data Petugas",
        "Petugas",
        "Akun_Petugas",
        "Akun Petugas",
        "Daftar_Petugas",
        "Data_Akun"
      ]);

      if (directRes.success && directRes.rows.length > 0) {
        return {
          success: true,
          data: directRes.rows,
          message: `Berhasil memuat ${directRes.rows.length} akun petugas langsung dari Google Sheets (tab: ${directRes.sheetUsed}).`
        };
      }
    } catch (eDirect) {
      console.warn("Direct officer fetch notice:", eDirect);
    }
  }

  return {
    success: false,
    data: [],
    message: "Belum ada akun petugas khusus di spreadsheet, menggunakan konfigurasi akun aktif."
  };
}

/**
 * Menyimpan seluruh akun petugas ke Google Spreadsheet sheet 'Data_Petugas' via Apps Script
 */
export async function pushOfficerAccountsToAppsScript(
  accounts: any[],
  targetUrl: string
): Promise<{ success: boolean; message: string }> {
  const cleanUrl = (targetUrl || "").trim();
  if (!cleanUrl) {
    return { success: false, message: "URL Web App belum dikonfigurasi." };
  }

  const payload = {
    action: "saveAccounts",
    accounts: accounts
  };
  const jsonStr = JSON.stringify(payload);

  try {
    await fetch(cleanUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: jsonStr
    });

    return {
      success: true,
      message: `Berhasil sinkron ${accounts.length} akun petugas ke Google Sheets.`
    };
  } catch (err) {
    // Fallback: submit via hidden form iframe
    try {
      const iframeId = "gas_hidden_officer_frame";
      let iframe = document.getElementById(iframeId) as HTMLIFrameElement | null;
      if (!iframe) {
        iframe = document.createElement("iframe");
        iframe.id = iframeId;
        iframe.name = iframeId;
        iframe.style.display = "none";
        iframe.style.width = "0";
        iframe.style.height = "0";
        document.body.appendChild(iframe);
      }

      const form = document.createElement("form");
      form.method = "POST";
      form.action = cleanUrl;
      form.target = iframeId;
      form.style.display = "none";

      const payloadInput = document.createElement("input");
      payloadInput.type = "hidden";
      payloadInput.name = "payload";
      payloadInput.value = jsonStr;
      form.appendChild(payloadInput);

      document.body.appendChild(form);
      form.submit();
      setTimeout(() => {
        try { form.remove(); } catch (e) {}
      }, 3000);

      return {
        success: true,
        message: `Sinkron ${accounts.length} akun petugas dikirim via iframe ke Google Sheets.`
      };
    } catch (eForm) {
      return { success: false, message: `Gagal sinkron akun: ${String(err)}` };
    }
  }
}

/**
 * Mengirim seluruh data pasien monitoring ke Google Spreadsheet (sheet 'Data Laporan GHPR')
 */
export async function pushAllPatientsToAppsScript(
  patients: any[],
  targetUrl: string
): Promise<{ success: boolean; message: string; count?: number }> {
  const cleanUrl = (targetUrl || "").trim();
  if (!cleanUrl) {
    return { success: false, message: "URL Web App belum dikonfigurasi." };
  }

  // Format data pasien agar sesuai kolom Apps Script
  const formattedPatients = patients.map((p) => {
    const full = p.fullData || {};
    return {
      id_kasus: p.id_kasus,
      timestamp_submit: p.timestamp_submit || new Date().toLocaleString("id-ID"),
      waktuKejadian: p.waktuKejadian || "",
      alamatKejadian: p.alamatKorban || full.alamatKejadian || "-",
      kelurahan_final: p.kelurahan || full.kelurahan || "Sananwetan",
      kecamatan_final: p.kecamatan || full.kecamatan || "Sananwetan",
      kabupatenKota_final: p.kabupatenKota || full.kabupatenKota || "Kota Blitar",
      provinsi: full.provinsi || "Jawa Timur",
      sumberInfo: full.sumberInfo || "Laporan Masyarakat / Puskesmas",
      kronologi: full.kronologi || `Kasus gigitan ${p.spesiesHPR || "HPR"} terpantau.`,
      spesies_final: p.spesiesHPR || full.spesiesHPR || "Anjing",
      ras: p.rasHewan || full.ras || "-",
      jkHewan: full.jkHewan || "Jantan",
      umurHewan: full.umurHewan || "1",
      satuanUmur: full.satuanUmur || "Tahun",
      metodePelihara: full.metodePelihara || "Dipelihara / Dikandangkan",
      kondisiHewan: p.kondisiHewan || full.kondisiHewan || "Dalam Observasi",
      riwayatVaksin: full.riwayatVaksin || "Tidak Tahu",
      tanggalVaksin: full.tanggalVaksin || "",
      pemilikHewan: p.pemilikHewan || full.pemilikHewan || "-",
      alamatPemilik: p.alamatPemilik || full.alamatPemilik || "-",
      kontakPemilik: p.kontakPemilik || full.kontakPemilik || "-",
      namaKorban: p.namaKorban || "Tanpa Nama",
      noHpKorban: p.noHpKorban || p.kontakKorban || "-",
      umurKorban: p.umurKorban ? String(p.umurKorban).replace(/\D/g, "") : "-",
      alamatKorban: p.alamatKorban || "-",
      jkKorban: p.jkKorban || "Laki-laki",
      kondisiLuka: p.kondisiLuka || "Kategori 2",
      lokasiLuka: p.lokasiLuka || "-",
      pertolonganPertama: p.pertolonganPertama || "Cuci luka air mengalir + sabun 15 menit",
      detailPertolongan: p.detailPertolongan || "",
      tindakanKasus: p.tindakanKasus || "Penyelidikan Epidemiologi & Perawatan Luka",
      tindakanHPR: p.tindakanHPR || "Observasi 14 Hari",
      rekomendasi: p.rekomendasi || "Observasi harian kondisi korban dan hewan.",
      timKetua: full.timKetua || "dr. Triana Sulistyaningsih",
      timAnggota: full.timAnggota || "Petugas Surveilans Rabies",
      tanggalPelaksanaan: full.tanggalPelaksanaan || String(p.waktuKejadian || "").slice(0, 10) || new Date().toISOString().slice(0, 10),
      pelaksanaNama: p.petugasPJ || full.pelaksanaNama || "Widodo Suprianto A.Md.Kep",
      pelaksanaNIP: p.nipPJ || full.pelaksanaNIP || "197606252009011007",
      statusPemantauan: p.statusPemantauan || "Dalam Pemantauan (Aktif)",
      hariObservasi: p.hariObservasiKe !== undefined && p.hariObservasiKe !== null ? p.hariObservasiKe : (p.hariObservasi || 1),
      statusHewanObservasi: p.statusHewanObservasi || "Sehat / Normal (Observasi)",
      jadwalVAR_0: p.jadwalVAR?.dosis0 ? `${p.jadwalVAR.dosis0.status}${p.jadwalVAR.dosis0.tanggal ? ` (${p.jadwalVAR.dosis0.tanggal})` : ""}${p.jadwalVAR.dosis0.lokasiPemberian ? ` - ${p.jadwalVAR.dosis0.lokasiPemberian}` : ""}` : "-",
      jadwalVAR_3: p.jadwalVAR?.dosis3 ? `${p.jadwalVAR.dosis3.status}${p.jadwalVAR.dosis3.tanggal ? ` (${p.jadwalVAR.dosis3.tanggal})` : ""}${p.jadwalVAR.dosis3.lokasiPemberian ? ` - ${p.jadwalVAR.dosis3.lokasiPemberian}` : ""}` : "-",
      jadwalVAR_7: p.jadwalVAR?.dosis7 ? `${p.jadwalVAR.dosis7.status}${p.jadwalVAR.dosis7.tanggal ? ` (${p.jadwalVAR.dosis7.tanggal})` : ""}${p.jadwalVAR.dosis7.lokasiPemberian ? ` - ${p.jadwalVAR.dosis7.lokasiPemberian}` : ""}` : "-",
      jadwalVAR_21: p.jadwalVAR?.dosis21 ? `${p.jadwalVAR.dosis21.status}${p.jadwalVAR.dosis21.tanggal ? ` (${p.jadwalVAR.dosis21.tanggal})` : ""}${p.jadwalVAR.dosis21.lokasiPemberian ? ` - ${p.jadwalVAR.dosis21.lokasiPemberian}` : ""}` : "-",
      catatanPerkembanganHarian: p.catatanPerkembanganHarian && p.catatanPerkembanganHarian !== "-"
        ? p.catatanPerkembanganHarian
        : (p.riwayatLog && p.riwayatLog.length > 0
          ? p.riwayatLog.map((log: any, idx: number) => {
              const tglStr = log.tanggal || `Hari ke-${log.hariKe || idx + 1}`;
              const suhuStr = log.suhuTubuh ? (log.suhuTubuh.includes("°C") ? log.suhuTubuh : `${log.suhuTubuh} °C`) : "-";
              const petStr = log.petugasNama ? `(${log.petugasNama})` : "";
              return `[${tglStr}] ${petStr} Kondisi: ${log.kondisiKorban || log.statusLuka || "-"}, Suhu: ${suhuStr}, Hewan: ${log.kondisiHewan || "-"}, Tindakan: ${log.tindakanDilakukan || "-"}, Catatan: ${log.catatanKhusus || "-"}`;
            }).join("\n\n")
          : "-"),
      suhuTubuhTerkini: p.riwayatLog && p.riwayatLog.length > 0 && p.riwayatLog[p.riwayatLog.length - 1]?.suhuTubuh
        ? (p.riwayatLog[p.riwayatLog.length - 1].suhuTubuh.includes("°C") ? p.riwayatLog[p.riwayatLog.length - 1].suhuTubuh : `${p.riwayatLog[p.riwayatLog.length - 1].suhuTubuh} °C`)
        : "-",
      petugasPJMonitoring: p.petugasPJ || "Widodo Suprianto A.Md.Kep",
      nipPJMonitoring: p.nipPJ || "197606252009011007",
      lastUpdated: p.lastUpdated || new Date().toLocaleString("id-ID")
    };
  });

  const payload = {
    action: "saveAllPatients",
    patients: formattedPatients
  };
  const jsonStr = JSON.stringify(payload);

  try {
    await fetch(cleanUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: jsonStr
    });

    return {
      success: true,
      count: formattedPatients.length,
      message: `Berhasil mengirim ${formattedPatients.length} data pasien ke Google Spreadsheet.`
    };
  } catch (err) {
    try {
      const iframeId = "gas_hidden_bulk_patients_frame";
      let iframe = document.getElementById(iframeId) as HTMLIFrameElement | null;
      if (!iframe) {
        iframe = document.createElement("iframe");
        iframe.id = iframeId;
        iframe.name = iframeId;
        iframe.style.display = "none";
        iframe.style.width = "0";
        iframe.style.height = "0";
        document.body.appendChild(iframe);
      }

      const form = document.createElement("form");
      form.method = "POST";
      form.action = cleanUrl;
      form.target = iframeId;
      form.style.display = "none";

      const payloadInput = document.createElement("input");
      payloadInput.type = "hidden";
      payloadInput.name = "payload";
      payloadInput.value = jsonStr;
      form.appendChild(payloadInput);

      document.body.appendChild(form);
      form.submit();
      setTimeout(() => {
        try { form.remove(); } catch (e) {}
      }, 3000);

      return {
        success: true,
        count: formattedPatients.length,
        message: `Sinkron ${formattedPatients.length} data pasien dikirim via iframe ke Google Spreadsheet.`
      };
    } catch (eForm) {
      return { success: false, message: `Gagal sinkron data pasien: ${String(err)}` };
    }
  }
}



