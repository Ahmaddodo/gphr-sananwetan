import { PatientMonitoringItem } from "../types";
import {
  diffDaysYmd,
  formatShortIndoDate,
  getTodayWibYmd,
  parseRawDateToYmd,
  STATUS_SELESAI_OBSERVASI
} from "./correctionWindow";

export interface DataQualityCheckResult {
  needsCheck: boolean;
  reasons: string[];
}

type AnimalTextCategory = "sehat" | "positif" | "mati" | "hilang" | "sakit" | "observasi" | "other";

function classifyAnimalText(raw?: string | null): AnimalTextCategory {
  const text = String(raw || "").trim().toLowerCase();
  if (!text || text === "-") return "other";
  if (text.includes("positif") || /\bfat\b/.test(text)) return "positif";
  if (text.includes("mati") || text.includes("meninggal")) return "mati";
  if (
    text.includes("hilang") ||
    text.includes("kabur") ||
    text.includes("tidak ditemukan") ||
    text.includes("lari")
  ) {
    return "hilang";
  }
  if (
    text.includes("sakit") ||
    text.includes("gejala") ||
    text.includes("agresif") ||
    text.includes("buas")
  ) {
    return "sakit";
  }
  if (text.includes("sehat") || text.includes("normal")) return "sehat";
  if (text.includes("dalam observasi")) return "observasi";
  return "other";
}

function isAbnormalCategory(cat: AnimalTextCategory): boolean {
  return cat === "positif" || cat === "mati" || cat === "hilang" || cat === "sakit";
}

/**
 * Deteksi ketidakcocokan data ringan untuk badge "Perlu Cek Data".
 * Bersifat murni informasional (tidak mengubah kategori statistik, VAR Tempo, maupun hak edit).
 */
export function getPatientDataQualityIssues(
  patient: PatientMonitoringItem | null | undefined,
  now: Date = new Date()
): DataQualityCheckResult {
  if (!patient || typeof patient !== "object") {
    return { needsCheck: false, reasons: [] };
  }

  const reasons: string[] = [];
  const todayYmd = getTodayWibYmd(now);
  const statusPemantauan = String(patient.statusPemantauan || "").trim();
  const isSelesai =
    statusPemantauan === STATUS_SELESAI_OBSERVASI ||
    statusPemantauan === "Meninggal Dunia (Kasus Rabies)";

  // 1. Status Selesai, tetapi ada dosis VAR "Belum Diberikan" / "Terjadwal" yang tanggalnya sudah lewat
  if (isSelesai && patient.jadwalVAR) {
    const doses = [
      { key: "D0", data: patient.jadwalVAR.dosis0 },
      { key: "D3", data: patient.jadwalVAR.dosis3 },
      { key: "D7", data: patient.jadwalVAR.dosis7 },
      { key: "D21", data: patient.jadwalVAR.dosis21 }
    ];

    const overdueDoses: { key: string; status: string; ymd: string }[] = [];
    for (const d of doses) {
      const st = String(d.data?.status || "").trim();
      if (st !== "Belum Diberikan" && st !== "Terjadwal") continue;
      const doseYmd = parseRawDateToYmd(d.data?.tanggal ? String(d.data.tanggal) : null);
      if (!doseYmd) continue;
      if (diffDaysYmd(todayYmd, doseYmd) < 0) {
        overdueDoses.push({ key: d.key, status: st, ymd: doseYmd });
      }
    }

    if (overdueDoses.length === 1) {
      const one = overdueDoses[0];
      reasons.push(
        `Status Selesai, tetapi VAR ${one.key} masih ${one.status} (${formatShortIndoDate(one.ymd)})`
      );
    } else if (overdueDoses.length > 1) {
      const labels = overdueDoses.map((d) => d.key).join(", ");
      const uniqueStatuses = Array.from(new Set(overdueDoses.map((d) => d.status))).join("/");
      reasons.push(
        `Status Selesai, tetapi VAR ${labels} masih ${uniqueStatuses} (tanggal sudah lewat)`
      );
    }
  }

  // 2. Status Selesai, tetapi kondisi hewan masih tertulis "Dalam Observasi"
  const rawKondisi = String(patient.kondisiHewan || "").trim();
  if (isSelesai && rawKondisi.toLowerCase().includes("dalam observasi")) {
    reasons.push("Status Selesai, tetapi kondisi hewan masih tertulis Dalam Observasi");
  }

  // 3. Status hewan awal dan kondisi hewan terakhir bertentangan
  const rawStatusHewan = String(patient.statusHewanObservasi || "").trim();
  const catAwal = classifyAnimalText(rawStatusHewan);
  const catAkhir = classifyAnimalText(rawKondisi);
  const hasConflict =
    (catAwal === "sehat" && isAbnormalCategory(catAkhir)) ||
    (isAbnormalCategory(catAwal) && catAkhir === "sehat") ||
    (isAbnormalCategory(catAwal) && isAbnormalCategory(catAkhir) && catAwal !== catAkhir);

  if (hasConflict) {
    reasons.push(
      `Status hewan awal "${rawStatusHewan}" bertentangan dengan kondisi terakhir "${rawKondisi}"`
    );
  }

  return {
    needsCheck: reasons.length > 0,
    reasons
  };
}
