import { FormGHPRData } from "../types";

export const DRAFT_STORAGE_KEY = "draft_ghpr_sananwetan";
export const DRAFT_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
export const DRAFT_DEBOUNCE_MS = 500;

export interface GHPRDraftPayload {
  version: 1;
  formData: FormGHPRData;
  activeSection: number;
  savedAt: number;
  editingCaseId?: string | null;
}

const LEGACY_DRAFT_KEYS = [
  "ghpr_form_draft_data_v1",
  "ghpr_form_draft_step_v1",
  "ghpr_form_draft_time_v1",
];

// Field bawaan sistem yang tidak dianggap sebagai isian petugas
const IGNORED_DEFAULT_KEYS = new Set<keyof FormGHPRData>([
  "pelaksanaNama",
  "pelaksanaNIP",
  "tandaTanganUrl",
  "tandaTanganOtomatis",
  "jenisTandaTangan",
  "id_kasus",
]);

const SHORT_MONTHS_ID = [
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
  "Des",
];

export function formatDraftTimeOnly(timestamp: number): string {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}.${mm}`;
}

export function formatDraftDateTime(timestamp: number): string {
  const d = new Date(timestamp);
  const day = d.getDate();
  const month = SHORT_MONTHS_ID[d.getMonth()] || "";
  const year = d.getFullYear();
  const time = formatDraftTimeOnly(timestamp);
  return `${day} ${month} ${year}, ${time}`;
}

export function hasMeaningfulDraftContent(
  formData: Partial<FormGHPRData> | null | undefined,
  initialState: FormGHPRData
): boolean {
  if (!formData || typeof formData !== "object") return false;

  const keys = Object.keys(formData) as Array<keyof FormGHPRData>;
  for (const key of keys) {
    if (IGNORED_DEFAULT_KEYS.has(key)) continue;

    const rawVal = formData[key];
    if (rawVal === null || rawVal === undefined) continue;

    if (typeof rawVal === "boolean") {
      if (rawVal !== Boolean(initialState[key])) return true;
      continue;
    }

    const strVal = String(rawVal).trim();
    if (strVal.length === 0) continue;

    // Abaikan tanggal pelaksanaan default jika masih sama persis dengan default hari ini
    if (key === "tanggalPelaksanaan" && strVal === String(initialState.tanggalPelaksanaan || "").trim()) {
      continue;
    }

    const initialVal = String(initialState[key] ?? "").trim();
    if (strVal !== initialVal) {
      return true;
    }
  }

  return false;
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    for (const key of LEGACY_DRAFT_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Abaikan jika akses storage diblokir browser
  }
}

export function loadDraft(initialState: FormGHPRData): GHPRDraftPayload | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<GHPRDraftPayload>;
    if (!parsed || typeof parsed !== "object" || !parsed.formData) {
      clearDraft();
      return null;
    }

    const savedAt = typeof parsed.savedAt === "number" ? parsed.savedAt : 0;
    if (!savedAt || Date.now() - savedAt > DRAFT_EXPIRY_MS) {
      // Hapus otomatis draft yang sudah kedaluwarsa (> 7 hari)
      clearDraft();
      return null;
    }

    if (!hasMeaningfulDraftContent(parsed.formData, initialState)) {
      return null;
    }

    const rawSection = Number(parsed.activeSection);
    const activeSection =
      Number.isFinite(rawSection) && rawSection >= 1 && rawSection <= 7
        ? Math.round(rawSection)
        : 1;

    return {
      version: 1,
      formData: {
        ...initialState,
        ...parsed.formData,
      },
      activeSection,
      savedAt,
      editingCaseId: parsed.editingCaseId || null,
    };
  } catch {
    // Jika JSON rusak / gagal baca, bersihkan key tanpa menampilkan isi draft di console
    clearDraft();
    return null;
  }
}

export function saveDraft(payload: GHPRDraftPayload): boolean {
  const sanitizedFormData: FormGHPRData = { ...payload.formData };
  if (
    typeof sanitizedFormData.tandaTanganUrl === "string" &&
    (sanitizedFormData.tandaTanganUrl.startsWith("data:") ||
      sanitizedFormData.tandaTanganUrl.length > 2000)
  ) {
    // Stamp resmi dipulihkan otomatis lewat getOfficialSignatureUrl() saat load
    sanitizedFormData.tandaTanganUrl = "";
  }

  const sanitizedPayload: GHPRDraftPayload = {
    ...payload,
    formData: sanitizedFormData,
  };

  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(sanitizedPayload));
    return true;
  } catch {
    // Jika quota penuh (misal karena foto base64 besar di HP), coba simpan ulang tanpa foto besar agar isian teks tetap aman
    const hasHeavyPhoto =
      typeof sanitizedFormData.fotoDokumentasi === "string" &&
      (sanitizedFormData.fotoDokumentasi.startsWith("data:") ||
        sanitizedFormData.fotoDokumentasi.length > 50000);
    if (hasHeavyPhoto) {
      try {
        const lightPayload: GHPRDraftPayload = {
          ...sanitizedPayload,
          formData: {
            ...sanitizedFormData,
            fotoDokumentasi: "",
          },
        };
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(lightPayload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}
