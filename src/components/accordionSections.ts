import { FormGHPRData, FormErrors } from "../types";

export type SectionStatus = "empty" | "partial" | "complete";

export interface AccordionSectionMeta {
  id: number;
  title: string;
  shortTitle: string;
  hasRequiredFields: boolean;
}

export const ACCORDION_SECTIONS: AccordionSectionMeta[] = [
  { id: 1, title: "Identitas Penderita", shortTitle: "Identitas", hasRequiredFields: true },
  { id: 2, title: "Riwayat Gigitan / Paparan", shortTitle: "Riwayat Gigitan", hasRequiredFields: true },
  { id: 3, title: "Data Hewan Penular", shortTitle: "Hewan Penular", hasRequiredFields: true },
  { id: 4, title: "Penanganan Luka dan Tindakan", shortTitle: "Luka & Tindakan", hasRequiredFields: true },
  { id: 5, title: "Vaksinasi VAR / SAR", shortTitle: "VAR / SAR", hasRequiredFields: false },
  { id: 6, title: "Kontak Erat / Orang Lain yang Terpapar", shortTitle: "Kontak Erat", hasRequiredFields: false },
  { id: 7, title: "Kesimpulan dan Petugas", shortTitle: "Kesimpulan", hasRequiredFields: true },
];

export const SECTION_ERROR_FIELDS: Record<number, Array<keyof FormGHPRData>> = {
  1: [
    "namaKorban",
    "umurKorban",
    "alamatKorban",
    "noHpKorban",
    "jkKorban",
    "kelurahanDomisili",
    "kelurahanDomisiliCustom",
    "kecamatanDomisili",
    "kabupatenKotaDomisili",
    "kondisiKorban",
  ],
  2: [
    "tanggalKejadian",
    "waktuKejadian",
    "jamKejadian",
    "tanggalBerkunjungFaskes",
    "namaFaskes",
    "sumberInfo",
    "alamatKejadian",
    "kelurahan",
    "kelurahanCustom",
    "kecamatan",
    "kecamatanCustom",
    "kabupatenKota",
    "kabupatenKotaCustom",
    "provinsi",
    "kronologi",
  ],
  3: [
    "spesiesHPR",
    "spesiesLain",
    "ras",
    "jkHewan",
    "umurHewan",
    "satuanUmur",
    "metodePelihara",
    "kondisiHewan",
    "asalHewan",
    "pakan",
    "biosekuriti",
    "sumberAir",
    "pemilikHewan",
    "alamatPemilik",
    "kontakPemilik",
    "riwayatVaksin",
    "tanggalVaksin",
  ],
  4: [
    "kondisiLuka",
    "lokasiLuka",
    "detailPertolongan",
    "tindakanHPR",
    "tindakanKasus",
  ],
  5: [
    "pertolonganPertama",
    "cuciLukaKurang12Jam",
    "cuciLukaLebih12Jam",
    "varDosis1",
    "sar",
  ],
  6: [
    "tindakanMasyarakat",
  ],
  7: [
    "rekomendasi",
    "sumberLaporan",
    "fotoDokumentasi",
    "timKetua",
    "tanggalPelaksanaan",
    "timAnggota",
    "pelaksanaNama",
    "pelaksanaNIP",
  ],
};

const isFilled = (val: unknown): boolean => {
  if (val === null || val === undefined) return false;
  return String(val).trim().length > 0;
};

const evaluateRequiredChecks = (checks: boolean[]): SectionStatus => {
  const filledCount = checks.filter(Boolean).length;
  if (filledCount === 0) return "empty";
  if (filledCount === checks.length) return "complete";
  return "partial";
};

export const getSectionStatus = (
  sectionId: number,
  formData: FormGHPRData,
  isOther: (val?: string) => boolean
): SectionStatus => {
  switch (sectionId) {
    case 1:
      return evaluateRequiredChecks([
        isFilled(formData.namaKorban),
        isFilled(formData.umurKorban),
        isFilled(formData.alamatKorban),
        isFilled(formData.jkKorban),
      ]);

    case 2: {
      const hasWaktu = isFilled(formData.waktuKejadian) || isFilled(formData.tanggalKejadian);
      const hasKel = isOther(formData.kelurahan)
        ? isFilled(formData.kelurahanCustom)
        : isFilled(formData.kelurahan);
      const hasKec = isOther(formData.kecamatan)
        ? isFilled(formData.kecamatanCustom)
        : isFilled(formData.kecamatan);
      const hasKab = isOther(formData.kabupatenKota)
        ? isFilled(formData.kabupatenKotaCustom)
        : isFilled(formData.kabupatenKota);

      return evaluateRequiredChecks([
        hasWaktu,
        isFilled(formData.sumberInfo),
        isFilled(formData.alamatKejadian),
        hasKel,
        hasKec,
        hasKab,
        isFilled(formData.provinsi),
        isFilled(formData.kronologi),
      ]);
    }

    case 3: {
      const checks = [
        formData.spesiesHPR === "Lainnya"
          ? isFilled(formData.spesiesLain)
          : isFilled(formData.spesiesHPR),
        isFilled(formData.jkHewan),
        isFilled(formData.metodePelihara),
        isFilled(formData.kondisiHewan),
        isFilled(formData.riwayatVaksin),
      ];
      if (formData.riwayatVaksin === "Ya") {
        checks.push(isFilled(formData.tanggalVaksin));
      }
      return evaluateRequiredChecks(checks);
    }

    case 4:
      return evaluateRequiredChecks([
        isFilled(formData.kondisiLuka),
        isFilled(formData.tindakanHPR),
        isFilled(formData.tindakanKasus),
      ]);

    case 5: {
      const raw = String(formData.pertolonganPertama || "").trim().toLowerCase();
      const hasSelection =
        (raw !== "" && raw !== "-" && raw !== "tidak" && raw !== "tidak dilakukan") ||
        formData.varDosis1 === "Ya" ||
        formData.sar === "Ya" ||
        formData.cuciLukaKurang12Jam === "Ya" ||
        formData.cuciLukaLebih12Jam === "Ya";
      return hasSelection ? "complete" : "empty";
    }

    case 6:
      return isFilled(formData.tindakanMasyarakat) ? "complete" : "empty";

    case 7:
      return evaluateRequiredChecks([
        isFilled(formData.rekomendasi),
        isFilled(formData.timKetua),
        isFilled(formData.tanggalPelaksanaan),
        isFilled(formData.pelaksanaNama),
        isFilled(formData.pelaksanaNIP),
      ]);

    default:
      return "empty";
  }
};

export const getAllSectionStatuses = (
  formData: FormGHPRData,
  isOther: (val?: string) => boolean
): Record<number, SectionStatus> => {
  const result: Record<number, SectionStatus> = {};
  ACCORDION_SECTIONS.forEach((sec) => {
    result[sec.id] = getSectionStatus(sec.id, formData, isOther);
  });
  return result;
};

export const getSectionErrorCount = (sectionId: number, errors: FormErrors): number => {
  const fields = SECTION_ERROR_FIELDS[sectionId] || [];
  return fields.reduce((count, field) => (errors[field] ? count + 1 : count), 0);
};

export const getFirstErrorSection = (errors: FormErrors): number | null => {
  for (const sec of ACCORDION_SECTIONS) {
    if (getSectionErrorCount(sec.id, errors) > 0) {
      return sec.id;
    }
  }
  return null;
};
