import React, { useState, useEffect } from "react";
import {
  Clock,
  Users,
  User,
  FileText,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  TriangleAlert,
  Camera,
  Trash2,
  Upload,
  Lock,
  FileSpreadsheet,
  ExternalLink,
  Database,
  UserCheck,
  MapPin,
  Building2,
  Calendar,
  CheckCircle2,
  Send,
  Syringe,
} from "lucide-react";
import { FormGHPRData, FormErrors, UserAccessProfile } from "../types";
import { FormInput } from "./FormInput";
import { PertolonganPertamaSelector } from "./PertolonganPertamaSelector";
import { SignaturePad } from "./SignaturePad";
import { DEFAULT_PELAKSANA_NAMA, DEFAULT_PELAKSANA_NIP } from "./SignatureData";
import { getActiveUserProfile } from "../lib/patientMonitoring";
import {
  ACCORDION_SECTIONS,
  SectionStatus,
  getAllSectionStatuses,
  getSectionErrorCount,
} from "./accordionSections";

interface FormStepsProps {
  step: number;
  formData: FormGHPRData;
  errors: FormErrors;
  updateField: (field: keyof FormGHPRData, value: string) => void;
  listKelurahan: string[];
  listKecamatan: string[];
  listKabKota: string[];
  OTHER_VAL: string;
  OTHER_DATALIST: string;
  isOther: (val?: string) => boolean;
  isExactOther: (val?: string) => boolean;
  getFinalKelurahan: () => string;
  getFinalKecamatan: () => string;
  getFinalKabKota: () => string;
  isAdminMode?: boolean;
  isEditing?: boolean;
  editingCaseId?: string | null;
  showAsterisk?: boolean;
  activeSection?: number | null;
  onToggleSection?: (sectionId: number) => void;
  onGoToSection?: (sectionId: number) => void;
  onReviewAndSubmit?: () => void;
  sectionStatuses?: Record<number, SectionStatus>;
  scrollMarginTop?: number;
}

export const FormSteps: React.FC<FormStepsProps> = ({
  step,
  formData,
  errors,
  updateField,
  listKelurahan,
  listKecamatan,
  listKabKota,
  OTHER_DATALIST,
  isOther,
  getFinalKelurahan,
  getFinalKecamatan,
  getFinalKabKota,
  isAdminMode = false,
  showAsterisk = true,
  activeSection,
  onToggleSection,
  onGoToSection,
  onReviewAndSubmit,
  sectionStatuses,
  scrollMarginTop = 140,
}) => {
  const [internalOpenSection, setInternalOpenSection] = useState<number | null>(1);
  const [activeUser, setActiveUser] = useState<UserAccessProfile | null>(() =>
    getActiveUserProfile()
  );

  useEffect(() => {
    const handleOfficerSync = () => {
      setActiveUser(getActiveUserProfile());
    };
    window.addEventListener("ghpr_officers_updated", handleOfficerSync);
    window.addEventListener("storage", handleOfficerSync);
    return () => {
      window.removeEventListener("ghpr_officers_updated", handleOfficerSync);
      window.removeEventListener("storage", handleOfficerSync);
    };
  }, []);

  useEffect(() => {
    if (formData.pelaksanaNama !== DEFAULT_PELAKSANA_NAMA) {
      updateField("pelaksanaNama", DEFAULT_PELAKSANA_NAMA);
    }
    if (formData.pelaksanaNIP !== DEFAULT_PELAKSANA_NIP) {
      updateField("pelaksanaNIP", DEFAULT_PELAKSANA_NIP);
    }
  }, [formData.pelaksanaNama, formData.pelaksanaNIP, updateField]);

  const openSection = activeSection !== undefined ? activeSection : internalOpenSection;
  const statuses = sectionStatuses || getAllSectionStatuses(formData, isOther);

  const handleToggle = (sectionId: number) => {
    if (onToggleSection) {
      onToggleSection(sectionId);
    } else {
      setInternalOpenSection((prev) => (prev === sectionId ? null : sectionId));
    }
  };

  const handleGoTo = (sectionId: number) => {
    if (onGoToSection) {
      onGoToSection(sectionId);
    } else {
      setInternalOpenSection(sectionId);
    }
  };

  const handleReviewClick = () => {
    if (onReviewAndSubmit) {
      onReviewAndSubmit();
    } else {
      const submitBtn = document.getElementById("btn-submit-form");
      if (submitBtn) {
        submitBtn.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  };

  const renderStatusBadge = (
    status: SectionStatus,
    errorCount: number,
    isOpen: boolean
  ) => {
    if (errorCount > 0) {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] md:text-[11px] font-bold shrink-0 ${
            isOpen
              ? "bg-red-100 text-red-800 border border-red-300"
              : "bg-red-100 text-red-700 border border-red-300"
          }`}
        >
          <TriangleAlert size={13} className="shrink-0 md:w-3 md:h-3" />
          <span>{errorCount} wajib</span>
        </span>
      );
    }

    if (status === "complete") {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] md:text-[11px] font-bold shrink-0 ${
            isOpen
              ? "bg-emerald-100 text-emerald-900 border border-emerald-200"
              : "bg-emerald-50 text-emerald-800 border border-emerald-300"
          }`}
        >
          <CheckCircle2 size={13} className="shrink-0 md:w-3 md:h-3" />
          <span>Lengkap</span>
        </span>
      );
    }

    if (status === "partial") {
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] md:text-[11px] font-bold shrink-0 ${
            isOpen
              ? "bg-amber-100 text-amber-950 border border-amber-200"
              : "bg-amber-50 text-amber-800 border border-amber-300"
          }`}
        >
          <span>Sebagian</span>
        </span>
      );
    }

    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] md:text-[11px] font-semibold shrink-0 ${
          isOpen
            ? "bg-white/20 text-white border border-white/30"
            : "bg-slate-100 text-slate-600 border border-slate-200"
        }`}
      >
        <span>Belum diisi</span>
      </span>
    );
  };

  const renderSectionNav = (sectionId: number) => {
    const isFirst = sectionId === 1;
    const isLast = sectionId === ACCORDION_SECTIONS.length;

    return (
      <div className="mt-6 pt-4 border-t border-slate-200 grid grid-cols-2 gap-2.5 md:flex md:items-center md:justify-between">
        <button
          type="button"
          disabled={isFirst}
          onClick={() => handleGoTo(sectionId - 1)}
          className={`min-h-[48px] w-full md:w-auto px-4 md:px-5 py-2.5 rounded-[10px] border text-[15px] md:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
            isFirst
              ? "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-60"
              : "bg-white border-slate-300 text-slate-900 hover:bg-slate-50 active:scale-[0.98] cursor-pointer"
          }`}
        >
          <ChevronLeft size={16} className="shrink-0" />
          <span>Sebelumnya</span>
        </button>

        {isLast ? (
          <button
            type="button"
            onClick={handleReviewClick}
            className="min-h-[48px] w-full md:w-auto px-4 md:px-6 py-2.5 rounded-[10px] bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-[15px] md:text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Send size={15} className="shrink-0" />
            <span>Periksa & Kirim</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleGoTo(sectionId + 1)}
            className="min-h-[48px] w-full md:w-auto px-4 md:px-6 py-2.5 rounded-[10px] bg-blue-700 hover:bg-blue-800 active:scale-[0.98] text-white text-[15px] md:text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <span>Berikutnya</span>
            <ChevronRight size={16} className="shrink-0" />
          </button>
        )}
      </div>
    );
  };

  const renderSectionContent = (sectionId: number) => {
    switch (sectionId) {
      /* ==============================================================
       * BAGIAN 1: IDENTITAS PENDERITA
       * ============================================================== */
      case 1:
        return (
          <div className="space-y-4 md:space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <h4 className="ghpr-section-title text-[17px] md:text-xs font-bold md:uppercase md:tracking-widest text-slate-900 md:text-slate-800 flex items-center gap-2">
                <User size={16} className="text-blue-700 shrink-0" /> Identitas Korban Gigitan
              </h4>
              <label
                className={`inline-flex items-center gap-2.5 cursor-pointer px-3.5 md:px-3 py-2.5 md:py-1.5 min-h-[48px] md:min-h-0 w-full md:w-auto rounded-[10px] md:rounded-lg border-2 md:border transition select-none shadow-2xs ${
                  Boolean(
                    formData.namaKorban &&
                      formData.pemilikHewan &&
                      formData.namaKorban.trim() === formData.pemilikHewan.trim() &&
                      (formData.alamatPemilik
                        ? formData.alamatKorban.trim() === formData.alamatPemilik.trim()
                        : true)
                  )
                    ? "bg-blue-50 border-blue-600 md:border-blue-400"
                    : "bg-white border-blue-200 hover:border-blue-300 hover:bg-blue-50/50"
                }`}
              >
                <input
                  type="checkbox"
                  id="checkbox-korban-sama-pemilik"
                  checked={Boolean(
                    formData.namaKorban &&
                      formData.pemilikHewan &&
                      formData.namaKorban.trim() === formData.pemilikHewan.trim() &&
                      (formData.alamatPemilik
                        ? formData.alamatKorban.trim() === formData.alamatPemilik.trim()
                        : true)
                  )}
                  onChange={(e) => {
                    const isChecked = e.target.checked;
                    if (isChecked) {
                      updateField("namaKorban", formData.pemilikHewan || "");
                      updateField(
                        "alamatKorban",
                        formData.alamatPemilik || formData.alamatKejadian || ""
                      );
                      updateField("noHpKorban", formData.kontakPemilik || "");
                    }
                  }}
                  className="rounded border-slate-400 md:border-slate-300 text-blue-600 accent-blue-600 focus:ring-blue-500 w-[22px] h-[22px] md:w-4 md:h-4 shrink-0 cursor-pointer"
                />
                <span className="text-[15px] md:text-xs font-semibold text-blue-950 md:text-blue-900 leading-snug">
                  Data Korban sama dengan Data Pemilik HPR
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
              <div className="md:col-span-2">
                <FormInput
                  label="Nama Korban"
                  k="namaKorban"
                  placeholder="Nama lengkap korban"
                  required
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
              </div>
              <FormInput
                label="Umur Korban"
                k="umurKorban"
                type="tel"
                inputMode="numeric"
                placeholder="Tahun"
                required
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 md:gap-5">
              <div className="md:col-span-2">
                <FormInput
                  label="Alamat Korban"
                  k="alamatKorban"
                  placeholder="Dusun, RT/RW, Jalan tempat tinggal korban"
                  required
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
              </div>
              <FormInput
                label="No. HP / WhatsApp Korban"
                k="noHpKorban"
                type="tel"
                inputMode="numeric"
                placeholder="081234567890"
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
              <FormInput
                label="Jenis Kelamin Korban"
                k="jkKorban"
                required
                options={["Laki-laki", "Perempuan"]}
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            {/* Bagian Domisili Korban - Acuan Filter & Hak Akses Petugas */}
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 md:p-5">
              <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                <div className="flex items-center gap-2 text-[14px] md:text-xs font-bold uppercase tracking-wider text-blue-950 md:text-blue-900">
                  <MapPin size={15} className="text-blue-700 shrink-0" />
                  <span>Wilayah Domisili Korban (Acuan Hak Akses & Filter Kelurahan)</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const kel = formData.kelurahan || "Sananwetan";
                    const kec = formData.kecamatan || "Sananwetan";
                    const kab = formData.kabupatenKota || "Kota Blitar";
                    const prov = formData.provinsi || "Jawa Timur";
                    updateField("kelurahanDomisili", kel);
                    if (formData.kelurahanCustom)
                      updateField("kelurahanDomisiliCustom", formData.kelurahanCustom);
                    updateField("kecamatanDomisili", kec);
                    updateField("kabupatenKotaDomisili", kab);
                    updateField("provinsiDomisili", prov);
                  }}
                  className="min-h-[48px] md:min-h-0 w-full md:w-auto px-4 md:px-3 py-2.5 md:py-1 text-[14px] md:text-[11px] font-semibold rounded-[10px] md:rounded-lg bg-blue-700 hover:bg-blue-800 text-white shadow-2xs transition cursor-pointer"
                >
                  Salin dari Lokasi Kejadian (Kel. {formData.kelurahan || "Sananwetan"})
                </button>
              </div>
              <p className="text-[14px] md:text-[11px] text-blue-900 md:text-blue-700 mb-4 leading-relaxed">
                Penting: Petugas surveilans kelurahan akan memantau pasien berdasarkan{" "}
                <b>Kelurahan Domisili Korban</b> ini (bukan dari lokasi kejadian).
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Kelurahan Domisili */}
                <div
                  className="flex flex-col gap-1.5 min-w-0"
                  data-field="kelurahanDomisili"
                  data-error={errors.kelurahanDomisili ? "true" : undefined}
                >
                  <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                    <span>Kelurahan Domisili</span>
                    {showAsterisk && (
                      <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                        *
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      list="kelurahan-domisili-datalist"
                      value={formData.kelurahanDomisili || ""}
                      onChange={(e) => updateField("kelurahanDomisili", e.target.value)}
                      placeholder="Pilih kelurahan domisili korban..."
                      className={`w-full rounded-[10px] md:rounded-lg border bg-white px-3 md:px-3.5 py-3 md:py-2.5 pr-9 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${
                        errors.kelurahanDomisili
                          ? "border-red-500 md:border-rose-300 bg-rose-50/40"
                          : "border-slate-300 md:border-slate-200"
                      }`}
                    />
                    <datalist id="kelurahan-domisili-datalist">
                      {listKelurahan.map((kName) => (
                        <option key={kName} value={kName} />
                      ))}
                      <option value="Lainnya" />
                    </datalist>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 md:text-slate-400">
                      <ChevronRight className="rotate-90" size={16} />
                    </div>
                  </div>
                  {errors.kelurahanDomisili && (
                    <span className="ghpr-field-error text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1 mt-0.5">
                      <TriangleAlert size={14} className="shrink-0" />
                      {errors.kelurahanDomisili}
                    </span>
                  )}
                  {formData.kelurahanDomisili === "Lainnya" && (
                    <input
                      value={formData.kelurahanDomisiliCustom || ""}
                      onChange={(e) => updateField("kelurahanDomisiliCustom", e.target.value)}
                      placeholder="Ketik kelurahan/desa domisili luar..."
                      className="mt-2 w-full rounded-[10px] md:rounded-lg border border-blue-300 bg-white px-3 py-3 md:py-2 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  )}
                </div>

                {/* Kecamatan Domisili */}
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                    <span>Kecamatan Domisili</span>
                  </label>
                  <input
                    list="kecamatan-domisili-datalist"
                    value={formData.kecamatanDomisili || ""}
                    onChange={(e) => updateField("kecamatanDomisili", e.target.value)}
                    placeholder="Kecamatan domisili korban..."
                    className="w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <datalist id="kecamatan-domisili-datalist">
                    <option value="Sananwetan" />
                    <option value="Kepanjenkidul" />
                    <option value="Sukorejo" />
                    <option value="Kanigoro" />
                    <option value="Nglegok" />
                    <option value="Garum" />
                    <option value="Lainnya" />
                  </datalist>
                </div>

                {/* Kab/Kota Domisili */}
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                    <span>Kab / Kota Domisili</span>
                  </label>
                  <input
                    value={formData.kabupatenKotaDomisili || ""}
                    onChange={(e) => updateField("kabupatenKotaDomisili", e.target.value)}
                    placeholder="Kota Blitar / Kab. Blitar..."
                    className="w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
              <FormInput
                label="Kondisi Umum Korban"
                k="kondisiKorban"
                placeholder="Sehat, demam, lemah..."
                options={["Sehat", "Demam", "Lemas", "Gelisah", "Takut Air/Cahaya", "Lainnya"]}
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>
          </div>
        );

      /* ==============================================================
       * BAGIAN 2: RIWAYAT GIGITAN / PAPARAN
       * ============================================================== */
      case 2:
        return (
          <div className="space-y-4 md:space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div
                className="flex flex-col gap-1.5 min-w-0"
                data-field="tanggalKejadian"
                data-error={errors.tanggalKejadian || errors.waktuKejadian ? "true" : undefined}
              >
                <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                  <span>Tanggal Kejadian</span>
                  {showAsterisk && (
                    <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                      *
                    </span>
                  )}
                </label>
                <input
                  type="date"
                  value={
                    formData.tanggalKejadian ||
                    (formData.waktuKejadian
                      ? formData.waktuKejadian.split("T")[0].split(" ")[0]
                      : "")
                  }
                  onChange={(e) => {
                    const newDate = e.target.value;
                    updateField("tanggalKejadian", newDate);
                    const currentJam =
                      formData.jamKejadian ||
                      (formData.waktuKejadian?.includes("T")
                        ? formData.waktuKejadian.split("T")[1]?.slice(0, 5)
                        : formData.waktuKejadian?.includes(" ")
                        ? formData.waktuKejadian.split(" ")[1]?.slice(0, 5)
                        : "10:00");
                    if (newDate) {
                      updateField("waktuKejadian", `${newDate} ${currentJam || "10:00"}`);
                    }
                  }}
                  className={`w-full rounded-[10px] md:rounded-lg border bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${
                    errors.tanggalKejadian || errors.waktuKejadian
                      ? "border-red-500 md:border-rose-300 bg-rose-50/40"
                      : "border-slate-300 md:border-slate-200"
                  }`}
                />
                <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500">
                  Tanggal gigitan atau kontak HPR.
                </p>
                {(errors.tanggalKejadian || errors.waktuKejadian) && (
                  <span className="ghpr-field-error text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1 mt-0.5">
                    <TriangleAlert size={14} className="shrink-0" />
                    {errors.tanggalKejadian || errors.waktuKejadian}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1.5 min-w-0">
                <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                  <span>Jam Kejadian</span>
                </label>
                <input
                  type="time"
                  value={
                    formData.jamKejadian ||
                    (formData.waktuKejadian?.includes("T")
                      ? formData.waktuKejadian.split("T")[1]?.slice(0, 5)
                      : formData.waktuKejadian?.includes(" ")
                      ? formData.waktuKejadian.split(" ")[1]?.slice(0, 5)
                      : "10:00")
                  }
                  onChange={(e) => {
                    const newTime = e.target.value;
                    updateField("jamKejadian", newTime);
                    const curDate =
                      formData.tanggalKejadian ||
                      (formData.waktuKejadian
                        ? formData.waktuKejadian.split("T")[0].split(" ")[0]
                        : new Date().toISOString().split("T")[0]);
                    updateField("waktuKejadian", `${curDate} ${newTime || "10:00"}`);
                  }}
                  className="w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
                <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500">
                  Pukul / perkiraan waktu kontak.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 min-w-0">
                <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                  <Calendar size={14} className="text-blue-600 shrink-0" />
                  <span>Tgl Berkunjung ke Faskes</span>
                </label>
                <input
                  type="date"
                  value={formData.tanggalBerkunjungFaskes || ""}
                  onChange={(e) => updateField("tanggalBerkunjungFaskes", e.target.value)}
                  className="w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
                <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500">
                  Tanggal pertama kali berobat ke Faskes.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 min-w-0">
                <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                  <Building2 size={14} className="text-blue-600 shrink-0" />
                  <span>Fasilitas Kesehatan (Faskes)</span>
                </label>
                <div className="relative">
                  <select
                    value={
                      [
                        "RSUD Mardi Waluyo",
                        "RSUD Ngudi Waluyo Wlingi",
                        "Puskesmas Sananwetan",
                        "Puskesmas",
                        "Perangkat Desa",
                        "RSUD",
                        "Warga",
                        "Bhabinsa/Bhabinkamtibmas",
                      ].includes(formData.namaFaskes || formData.sumberLaporan || "")
                        ? formData.namaFaskes || formData.sumberLaporan || ""
                        : formData.namaFaskes || formData.sumberLaporan
                        ? "Lainnya"
                        : ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "Lainnya") {
                        updateField("namaFaskes", "");
                        updateField("sumberLaporan", "");
                      } else {
                        updateField("namaFaskes", val);
                        updateField("sumberLaporan", val);
                      }
                    }}
                    className="w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  >
                    <option value="">-- Pilih Fasilitas Kesehatan --</option>
                    <option value="RSUD Mardi Waluyo">RSUD Mardi Waluyo (Rabies Center)</option>
                    <option value="Puskesmas Sananwetan">Puskesmas Sananwetan (FKTP)</option>
                    <option value="RSUD Ngudi Waluyo Wlingi">RSUD Ngudi Waluyo Wlingi</option>
                    <option value="Puskesmas">Puskesmas Lainnya</option>
                    <option value="Perangkat Desa">Perangkat Desa</option>
                    <option value="RSUD">RSUD Lainnya</option>
                    <option value="Warga">Warga</option>
                    <option value="Bhabinsa/Bhabinkamtibmas">Bhabinsa/Bhabinkamtibmas</option>
                    <option value="Lainnya">Lainnya (Ketik Manual)</option>
                  </select>
                </div>
                {![
                  "",
                  "RSUD Mardi Waluyo",
                  "RSUD Ngudi Waluyo Wlingi",
                  "Puskesmas Sananwetan",
                  "Puskesmas",
                  "Perangkat Desa",
                  "RSUD",
                  "Warga",
                  "Bhabinsa/Bhabinkamtibmas",
                ].includes(formData.namaFaskes || formData.sumberLaporan || "") && (
                  <input
                    type="text"
                    value={formData.namaFaskes || formData.sumberLaporan || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateField("namaFaskes", val);
                      updateField("sumberLaporan", val);
                    }}
                    placeholder="Ketik nama fasilitas kesehatan / sumber laporan..."
                    className="mt-1 w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                )}
                <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500">
                  Disinkronkan dengan Sumber Laporan (Kesimpulan dan Petugas).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:gap-5">
              <div
                className="flex flex-col gap-1.5 min-w-0"
                data-error={errors.sumberInfo ? "true" : undefined}
              >
                <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                  <span>Sumber Informasi</span>
                  {showAsterisk && (
                    <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                      *
                    </span>
                  )}
                </label>
                <div className="relative">
                  <select
                    value={
                      ["Orang tua", "Warga", "Penderita", "Keluarga"].includes(
                        formData.sumberInfo || ""
                      )
                        ? formData.sumberInfo || ""
                        : formData.sumberInfo
                        ? "Lainnya"
                        : ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "Lainnya") {
                        updateField("sumberInfo", "Lainnya");
                      } else {
                        updateField("sumberInfo", val);
                      }
                    }}
                    className={`w-full rounded-[10px] md:rounded-lg border bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${
                      errors.sumberInfo
                        ? "border-red-500 md:border-rose-300 bg-rose-50/40"
                        : "border-slate-300 md:border-slate-200"
                    }`}
                  >
                    <option value="">-- Pilih Sumber Informasi --</option>
                    <option value="Orang tua">Orang tua</option>
                    <option value="Warga">Warga</option>
                    <option value="Penderita">Penderita</option>
                    <option value="Keluarga">Keluarga</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
                {((formData.sumberInfo &&
                  !["Orang tua", "Warga", "Penderita", "Keluarga"].includes(
                    formData.sumberInfo
                  )) ||
                  formData.sumberInfo === "Lainnya") && (
                  <input
                    type="text"
                    value={formData.sumberInfo === "Lainnya" ? "" : formData.sumberInfo}
                    onChange={(e) => updateField("sumberInfo", e.target.value)}
                    placeholder="Ketik sumber informasi lainnya..."
                    className="mt-1 w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                )}
                <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500">
                  Pilihan: Orang tua, Warga, Penderita, Keluarga, atau Lainnya.
                </p>
                {errors.sumberInfo && (
                  <span className="ghpr-field-error text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1 mt-0.5">
                    <TriangleAlert size={14} className="shrink-0" />
                    {errors.sumberInfo}
                  </span>
                )}
              </div>
            </div>

            <FormInput
              label="Alamat Lengkap Kejadian"
              k="alamatKejadian"
              placeholder="Dusun, RT/RW, Jalan..."
              required
              formData={formData}
              errors={errors}
              updateField={updateField}
              showAsterisk={showAsterisk}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
              {/* Kelurahan/Desa */}
              <div
                className="flex flex-col gap-1.5 min-w-0"
                data-field="kelurahan"
                data-error={errors.kelurahan || errors.kelurahanCustom ? "true" : undefined}
              >
                <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                  <span>Kelurahan/Desa</span>
                  {showAsterisk && (
                    <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                      *
                    </span>
                  )}
                </label>
                <div className="relative">
                  <input
                    list="kelurahan-datalist"
                    value={formData.kelurahan}
                    onChange={(e) => updateField("kelurahan", e.target.value)}
                    placeholder="Ketik atau pilih kelurahan..."
                    className={`w-full rounded-[10px] md:rounded-lg border bg-white px-3 md:px-3.5 py-3 md:py-2.5 pr-9 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${
                      errors.kelurahan
                        ? "border-red-500 md:border-rose-300 bg-rose-50/40"
                        : "border-slate-300 md:border-slate-200"
                    }`}
                  />
                  <datalist id="kelurahan-datalist">
                    {listKelurahan.map((kName) => (
                      <option key={kName} value={kName} />
                    ))}
                    <option value={OTHER_DATALIST} />
                  </datalist>
                  <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 md:text-slate-400">
                    <ChevronRight className="rotate-90" size={16} />
                  </div>
                </div>
                <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500">
                  Pilihan: {listKelurahan.join(", ")}. Bisa ketik manual.
                </p>
                {errors.kelurahan && (
                  <span className="ghpr-field-error text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1 mt-0.5">
                    <TriangleAlert size={14} className="shrink-0" />
                    {errors.kelurahan}
                  </span>
                )}

                {isOther(formData.kelurahan) && (
                  <div className="mt-2 p-3 bg-amber-50/80 border border-amber-300 md:border-amber-200 rounded-[10px] md:rounded-lg">
                    <label className="text-[14px] md:text-[11px] font-bold uppercase tracking-wider text-amber-900 md:text-amber-800 flex items-center gap-1">
                      <span>Ketik Kelurahan/Desa Manual</span>
                      {showAsterisk && (
                        <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                          *
                        </span>
                      )}
                    </label>
                    <input
                      value={formData.kelurahanCustom}
                      onChange={(e) => updateField("kelurahanCustom", e.target.value)}
                      placeholder="Contoh: Karangsari, Tanggung..."
                      className={`mt-1.5 w-full rounded-[10px] md:rounded-lg border bg-white px-3 py-3 md:py-2 text-[16px] md:text-sm text-slate-900 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 ${
                        errors.kelurahanCustom
                          ? "border-red-500 md:border-rose-400"
                          : "border-amber-300 md:border-amber-200"
                      }`}
                    />
                    {errors.kelurahanCustom && (
                      <span className="ghpr-field-error mt-1 text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1">
                        <TriangleAlert size={14} className="shrink-0" />
                        {errors.kelurahanCustom}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Kecamatan */}
              <div
                className="flex flex-col gap-1.5 min-w-0"
                data-error={errors.kecamatan || errors.kecamatanCustom ? "true" : undefined}
              >
                <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                  <span>Kecamatan</span>
                  {showAsterisk && (
                    <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                      *
                    </span>
                  )}
                </label>

                <div className="grid grid-cols-1 md:flex md:flex-wrap gap-2 md:gap-1.5">
                  {[...listKecamatan, "Lainnya"].map((opt) => {
                    const isSel =
                      opt === "Lainnya"
                        ? isOther(formData.kecamatan)
                        : formData.kecamatan === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          if (opt === "Lainnya") {
                            updateField("kecamatan", "Lainnya");
                          } else {
                            updateField("kecamatan", opt);
                            updateField("kecamatanCustom", "");
                          }
                        }}
                        className={`min-h-[48px] md:min-h-0 px-4 md:px-3 py-2.5 md:py-1.5 text-[15px] md:text-xs font-semibold rounded-[10px] md:rounded-md border-2 md:border text-left md:text-center transition cursor-pointer ${
                          isSel
                            ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                            : "bg-slate-50 text-slate-900 md:text-slate-700 border-slate-300 md:border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                <div className="relative mt-1">
                  <input
                    list="kecamatan-datalist"
                    value={formData.kecamatan}
                    onChange={(e) => updateField("kecamatan", e.target.value)}
                    placeholder="Atau ketik Kecamatan secara langsung..."
                    className={`w-full rounded-[10px] md:rounded-lg border bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${
                      errors.kecamatan
                        ? "border-red-500 md:border-rose-300 bg-rose-50/40"
                        : "border-slate-300 md:border-slate-200"
                    }`}
                  />
                  <datalist id="kecamatan-datalist">
                    {listKecamatan.map((kName) => (
                      <option key={kName} value={kName} />
                    ))}
                    <option value={OTHER_DATALIST} />
                  </datalist>
                </div>

                {errors.kecamatan && !isOther(formData.kecamatan) && (
                  <span className="ghpr-field-error text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1 mt-0.5">
                    <TriangleAlert size={14} className="shrink-0" />
                    {errors.kecamatan}
                  </span>
                )}

                {isOther(formData.kecamatan) && (
                  <div className="mt-1 p-3 bg-amber-50/80 border border-amber-300 md:border-amber-200 rounded-[10px] md:rounded-lg">
                    <label className="text-[14px] md:text-[11px] font-bold uppercase tracking-wider text-amber-900 md:text-amber-800 flex items-center gap-1">
                      <span>Ketik Kecamatan Manual</span>
                      {showAsterisk && (
                        <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                          *
                        </span>
                      )}
                    </label>
                    <input
                      value={formData.kecamatanCustom}
                      onChange={(e) => updateField("kecamatanCustom", e.target.value)}
                      placeholder="Contoh: Sanankulon, Nglegok..."
                      className={`mt-1.5 w-full rounded-[10px] md:rounded-lg border bg-white px-3 py-3 md:py-2 text-[16px] md:text-sm text-slate-900 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 ${
                        errors.kecamatanCustom
                          ? "border-red-500 md:border-rose-400"
                          : "border-amber-300 md:border-amber-200"
                      }`}
                    />
                    {errors.kecamatanCustom && (
                      <span className="ghpr-field-error mt-1 text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1">
                        <TriangleAlert size={14} className="shrink-0" />
                        {errors.kecamatanCustom}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
              {/* Kab/Kota */}
              <div
                className="flex flex-col gap-1.5 min-w-0"
                data-error={
                  errors.kabupatenKota || errors.kabupatenKotaCustom ? "true" : undefined
                }
              >
                <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                  <span>Kab/Kota</span>
                  {showAsterisk && (
                    <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                      *
                    </span>
                  )}
                </label>

                <div className="grid grid-cols-1 md:flex md:flex-wrap gap-2 md:gap-1.5">
                  {["Kota Blitar", "Kab Blitar", "Lainnya"].map((opt) => {
                    const isSel =
                      opt === "Lainnya"
                        ? isOther(formData.kabupatenKota)
                        : formData.kabupatenKota === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          if (opt === "Lainnya") {
                            updateField("kabupatenKota", "Lainnya");
                          } else {
                            updateField("kabupatenKota", opt);
                            updateField("kabupatenKotaCustom", "");
                          }
                        }}
                        className={`min-h-[48px] md:min-h-0 px-4 md:px-3 py-2.5 md:py-1.5 text-[15px] md:text-xs font-semibold rounded-[10px] md:rounded-md border-2 md:border text-left md:text-center transition cursor-pointer ${
                          isSel
                            ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                            : "bg-slate-50 text-slate-900 md:text-slate-700 border-slate-300 md:border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                <div className="relative mt-1">
                  <input
                    list="kabkota-datalist"
                    value={formData.kabupatenKota}
                    onChange={(e) => updateField("kabupatenKota", e.target.value)}
                    placeholder="Atau ketik Kab/Kota secara langsung..."
                    className={`w-full rounded-[10px] md:rounded-lg border bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 ${
                      errors.kabupatenKota
                        ? "border-red-500 md:border-rose-300 bg-rose-50/40"
                        : "border-slate-300 md:border-slate-200"
                    }`}
                  />
                  <datalist id="kabkota-datalist">
                    {listKabKota.map((kab) => (
                      <option key={kab} value={kab} />
                    ))}
                    <option value={OTHER_DATALIST} />
                  </datalist>
                </div>

                {errors.kabupatenKota && !isOther(formData.kabupatenKota) && (
                  <span className="ghpr-field-error text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1 mt-0.5">
                    <TriangleAlert size={14} className="shrink-0" />
                    {errors.kabupatenKota}
                  </span>
                )}

                {isOther(formData.kabupatenKota) && (
                  <div className="mt-1 p-3 bg-amber-50/80 border border-amber-300 md:border-amber-200 rounded-[10px] md:rounded-lg">
                    <label className="text-[14px] md:text-[11px] font-bold uppercase tracking-wider text-amber-900 md:text-amber-800 flex items-center gap-1">
                      <span>Ketik Kab/Kota Manual</span>
                      {showAsterisk && (
                        <span className="text-red-600 md:text-rose-500 font-bold ml-0.5 text-base md:text-sm leading-none">
                          *
                        </span>
                      )}
                    </label>
                    <input
                      value={formData.kabupatenKotaCustom}
                      onChange={(e) => updateField("kabupatenKotaCustom", e.target.value)}
                      placeholder="Contoh: Kabupaten Tulungagung..."
                      className={`mt-1.5 w-full rounded-[10px] md:rounded-lg border bg-white px-3 py-3 md:py-2 text-[16px] md:text-sm text-slate-900 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 ${
                        errors.kabupatenKotaCustom
                          ? "border-red-500 md:border-rose-400"
                          : "border-amber-300 md:border-amber-200"
                      }`}
                    />
                    {errors.kabupatenKotaCustom && (
                      <span className="ghpr-field-error mt-1 text-[14px] md:text-[11px] text-red-600 md:text-rose-600 font-semibold flex items-center gap-1">
                        <TriangleAlert size={14} className="shrink-0" />
                        {errors.kabupatenKotaCustom}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <FormInput
                label="Provinsi"
                k="provinsi"
                required
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            <div className="rounded-[10px] md:rounded-lg bg-slate-100 border border-slate-200 p-3.5 flex flex-col md:flex-row md:flex-wrap gap-2.5 md:gap-3 text-[14px] md:text-xs max-w-full overflow-hidden">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-slate-700 md:text-slate-500 uppercase font-bold tracking-wider text-[13px] md:text-[10px]">
                  Final Kelurahan:
                </span>
                <span className="font-mono font-bold text-slate-900 bg-white border border-slate-200 rounded px-2 py-0.5 break-words">
                  {getFinalKelurahan() || "-"}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-slate-700 md:text-slate-500 uppercase font-bold tracking-wider text-[13px] md:text-[10px]">
                  Kecamatan:
                </span>
                <span className="font-mono font-bold text-slate-900 bg-white border border-slate-200 rounded px-2 py-0.5 break-words">
                  {getFinalKecamatan() || "-"}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-slate-700 md:text-slate-500 uppercase font-bold tracking-wider text-[13px] md:text-[10px]">
                  Kab/Kota:
                </span>
                <span className="font-mono font-bold text-slate-900 bg-white border border-slate-200 rounded px-2 py-0.5 break-words">
                  {getFinalKabKota() || "-"}
                </span>
              </div>
            </div>

            <FormInput
              label="Kronologi Kejadian"
              k="kronologi"
              type="textarea"
              placeholder="Jelaskan urutan kejadian gigitan, perilaku hewan sebelum menggigit, kontak korban..."
              required
              formData={formData}
              errors={errors}
              updateField={updateField}
              showAsterisk={showAsterisk}
            />

            <div className="rounded-lg bg-blue-50/50 border border-blue-200 p-4 flex gap-3">
              <div className="h-8 w-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
                <Clock size={16} />
              </div>
              <p className="text-[14px] md:text-xs leading-relaxed text-slate-700 md:text-slate-600">
                <b className="text-blue-800 md:text-blue-700 font-bold">Catatan Surveilans:</b>{" "}
                Waktu kejadian gunakan waktu perkiraan jika tidak pasti. Kronologi yang detail
                membantu penilaian risiko rabies secara objektif.
              </p>
            </div>
          </div>
        );

      /* ==============================================================
       * BAGIAN 3: DATA HEWAN PENULAR
       * ============================================================== */
      case 3:
        return (
          <div className="space-y-4 md:space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
              <div className="md:col-span-1">
                <FormInput
                  label="Spesies HPR"
                  k="spesiesHPR"
                  required
                  options={[
                    "Anjing",
                    "Kucing",
                    "Kera/Monyet",
                    "Musang",
                    "Kelelawar",
                    "Sapi",
                    "Kambing",
                    "Lainnya",
                  ]}
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
                {formData.spesiesHPR === "Lainnya" && (
                  <div className="mt-3">
                    <FormInput
                      label="Sebutkan Spesies"
                      k="spesiesLain"
                      placeholder="Contoh: Berang-berang"
                      required
                      formData={formData}
                      errors={errors}
                      updateField={updateField}
                      showAsterisk={showAsterisk}
                    />
                  </div>
                )}
              </div>
              <FormInput
                label="Ras / Jenis"
                k="ras"
                placeholder="Kampung / Persia / ..."
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
              <FormInput
                label="Jenis Kelamin Hewan"
                k="jkHewan"
                required
                options={["Jantan", "Betina", "Tidak Diketahui"]}
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
              <div className="flex flex-col md:flex-row gap-4 md:gap-2">
                <div className="flex-1">
                  <FormInput
                    label="Umur"
                    k="umurHewan"
                    type="tel"
                    inputMode="numeric"
                    placeholder="3"
                    formData={formData}
                    errors={errors}
                    updateField={updateField}
                    showAsterisk={showAsterisk}
                  />
                </div>
                <div className="w-full md:w-[110px]">
                  <FormInput
                    label="Satuan"
                    k="satuanUmur"
                    options={["Bulan", "Tahun"]}
                    formData={formData}
                    errors={errors}
                    updateField={updateField}
                    showAsterisk={showAsterisk}
                  />
                </div>
              </div>
              <FormInput
                label="Metode Pemeliharaan"
                k="metodePelihara"
                required
                options={[
                  "Liar",
                  "Dilepas Liarkan",
                  "Dikandang",
                  "Semi Liar / Terikat",
                  "Dipondokkan",
                ]}
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
              <FormInput
                label="Kondisi Hewan Saat Ini"
                k="kondisiHewan"
                required
                options={[
                  "Sehat",
                  "Sakit (Gelisah, Takut Air)",
                  "Mati",
                  "Hilang",
                  "Dibunuh Warga",
                  "Diamankan",
                ]}
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
              <FormInput
                label="Asal Hewan"
                k="asalHewan"
                placeholder="Milik sendiri / tetangga / liar / pasar hewan"
                options={[
                  "Milik Sendiri",
                  "Milik Tetangga",
                  "Liar",
                  "Pasar Hewan",
                  "Hibah / Adopsi",
                  "Tidak Diketahui",
                ]}
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
              <FormInput
                label="Pakan"
                k="pakan"
                placeholder="Nasi sisa, daging, pelet..."
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
              <FormInput
                label="Biosekuriti Kandang"
                k="biosekuriti"
                options={["Baik", "Cukup", "Buruk", "Tidak Ada Kandang"]}
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
              <FormInput
                label="Sumber Air"
                k="sumberAir"
                placeholder="Sumur, PDAM, sungai..."
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            <div className="rounded-xl border border-slate-200 p-4 md:p-5 bg-slate-50/80">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
                <h4 className="ghpr-section-title text-[17px] md:text-xs font-bold md:uppercase md:tracking-widest text-slate-900 md:text-slate-800 flex items-center gap-2">
                  <Users size={16} className="text-blue-700 shrink-0" /> Data Pemilik HPR
                </h4>
                <label
                  className={`inline-flex items-center gap-2.5 cursor-pointer px-3.5 md:px-3 py-2.5 md:py-1.5 min-h-[48px] md:min-h-0 w-full md:w-auto rounded-[10px] md:rounded-lg border-2 md:border transition select-none shadow-2xs ${
                    Boolean(
                      formData.pemilikHewan &&
                        formData.namaKorban &&
                        formData.pemilikHewan.trim() === formData.namaKorban.trim() &&
                        (formData.alamatKorban
                          ? formData.alamatPemilik.trim() === formData.alamatKorban.trim()
                          : true)
                    )
                      ? "bg-blue-50 border-blue-600 md:border-blue-400"
                      : "bg-white border-blue-200 hover:border-blue-300 hover:bg-blue-50/50"
                  }`}
                >
                  <input
                    type="checkbox"
                    id="checkbox-pemilik-sama-korban"
                    checked={Boolean(
                      formData.pemilikHewan &&
                        formData.namaKorban &&
                        formData.pemilikHewan.trim() === formData.namaKorban.trim() &&
                        (formData.alamatKorban
                          ? formData.alamatPemilik.trim() === formData.alamatKorban.trim()
                          : true)
                    )}
                    onChange={(e) => {
                      const isChecked = e.target.checked;
                      if (isChecked) {
                        updateField("pemilikHewan", formData.namaKorban || "");
                        updateField(
                          "alamatPemilik",
                          formData.alamatKorban || formData.alamatKejadian || ""
                        );
                        updateField("kontakPemilik", formData.noHpKorban || "");
                      } else {
                        updateField("pemilikHewan", "");
                        updateField("alamatPemilik", "");
                        updateField("kontakPemilik", "");
                      }
                    }}
                    className="rounded border-slate-400 md:border-slate-300 text-blue-600 accent-blue-600 focus:ring-blue-500 w-[22px] h-[22px] md:w-4 md:h-4 shrink-0 cursor-pointer"
                  />
                  <span className="text-[15px] md:text-xs font-semibold text-blue-950 md:text-blue-900 leading-snug">
                    Data Pemilik HPR sama dengan Data Korban
                  </span>
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
                <FormInput
                  label="Nama Pemilik"
                  k="pemilikHewan"
                  placeholder="Jika ada pemilik"
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
                <FormInput
                  label="Alamat Pemilik"
                  k="alamatPemilik"
                  placeholder="Desa/Kec"
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
                <FormInput
                  label="Kontak Pemilik"
                  k="kontakPemilik"
                  type="tel"
                  inputMode="numeric"
                  placeholder="HP/WA"
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 mt-4 md:mt-5">
                <FormInput
                  label="Riwayat Vaksinasi Rabies"
                  k="riwayatVaksin"
                  required
                  options={["Ya", "Tidak", "Tidak Tahu"]}
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
                {formData.riwayatVaksin === "Ya" && (
                  <FormInput
                    label="Tanggal Vaksin Terakhir"
                    k="tanggalVaksin"
                    type="date"
                    required
                    formData={formData}
                    errors={errors}
                    updateField={updateField}
                    showAsterisk={showAsterisk}
                  />
                )}
              </div>
            </div>
          </div>
        );

      /* ==============================================================
       * BAGIAN 4: PENANGANAN LUKA DAN TINDAKAN
       * ============================================================== */
      case 4:
        return (
          <div className="space-y-4 md:space-y-6">
            {/* Kunjungan Fasilitas Kesehatan (Faskes) */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 md:p-5 shadow-2xs">
              <h4 className="ghpr-section-title text-[17px] md:text-xs font-bold text-blue-950 md:uppercase md:tracking-wider mb-3 flex items-center gap-1.5">
                <Building2 size={16} className="text-blue-700 shrink-0" />
                <span>Kunjungan Fasilitas Kesehatan (Faskes)</span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                    <Calendar size={14} className="text-blue-600 shrink-0" />
                    <span>Tanggal Berkunjung ke Faskes</span>
                  </label>
                  <input
                    type="date"
                    value={formData.tanggalBerkunjungFaskes || ""}
                    onChange={(e) => updateField("tanggalBerkunjungFaskes", e.target.value)}
                    className="w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500">
                    Tanggal korban pertama kali datang berobat ke faskes.
                  </p>
                </div>

                <div className="flex flex-col gap-1.5 min-w-0">
                  <label className="ghpr-field-label text-[15px] md:text-xs font-bold tracking-normal md:tracking-wider text-slate-900 md:text-slate-700 normal-case md:uppercase flex items-center gap-1">
                    <Building2 size={14} className="text-blue-600 shrink-0" />
                    <span>Nama Fasilitas Kesehatan (Faskes)</span>
                  </label>
                  <div className="relative">
                    <select
                      value={
                        [
                          "RSUD Mardi Waluyo",
                          "RSUD Ngudi Waluyo Wlingi",
                          "Puskesmas Sananwetan",
                          "Puskesmas",
                          "Perangkat Desa",
                          "RSUD",
                          "Warga",
                          "Bhabinsa/Bhabinkamtibmas",
                        ].includes(formData.namaFaskes || formData.sumberLaporan || "")
                          ? formData.namaFaskes || formData.sumberLaporan || ""
                          : formData.namaFaskes || formData.sumberLaporan
                          ? "Lainnya"
                          : ""
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "Lainnya") {
                          updateField("namaFaskes", "");
                          updateField("sumberLaporan", "");
                        } else {
                          updateField("namaFaskes", val);
                          updateField("sumberLaporan", val);
                        }
                      }}
                      className="w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2.5 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    >
                      <option value="">-- Pilih Fasilitas Kesehatan --</option>
                      <option value="RSUD Mardi Waluyo">RSUD Mardi Waluyo (Rabies Center)</option>
                      <option value="Puskesmas Sananwetan">Puskesmas Sananwetan (FKTP)</option>
                      <option value="RSUD Ngudi Waluyo Wlingi">RSUD Ngudi Waluyo Wlingi</option>
                      <option value="Puskesmas">Puskesmas Lainnya</option>
                      <option value="Perangkat Desa">Perangkat Desa</option>
                      <option value="RSUD">RSUD Lainnya</option>
                      <option value="Warga">Warga</option>
                      <option value="Bhabinsa/Bhabinkamtibmas">Bhabinsa/Bhabinkamtibmas</option>
                      <option value="Lainnya">Lainnya (Ketik Manual)</option>
                    </select>
                  </div>
                  {![
                    "",
                    "RSUD Mardi Waluyo",
                    "RSUD Ngudi Waluyo Wlingi",
                    "Puskesmas Sananwetan",
                    "Puskesmas",
                    "Perangkat Desa",
                    "RSUD",
                    "Warga",
                    "Bhabinsa/Bhabinkamtibmas",
                  ].includes(formData.namaFaskes || formData.sumberLaporan || "") && (
                    <input
                      type="text"
                      value={formData.namaFaskes || formData.sumberLaporan || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateField("namaFaskes", val);
                        updateField("sumberLaporan", val);
                      }}
                      placeholder="Ketik nama fasilitas kesehatan / sumber laporan..."
                      className="mt-1 w-full rounded-[10px] md:rounded-lg border border-slate-300 md:border-slate-200 bg-white px-3 md:px-3.5 py-3 md:py-2 text-[16px] md:text-sm text-slate-900 md:text-slate-800 min-h-[48px] md:min-h-0 outline-none transition focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  )}
                  <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500">
                    Puskesmas, RS, atau Klinik tempat korban berobat (sinkron dengan Sumber
                    Laporan).
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
              <FormInput
                label="Kondisi Luka"
                k="kondisiLuka"
                required
                options={["Kategori 1", "Kategori 2", "Kategori 3", "Kategori 4"]}
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
              <FormInput
                label="Lokasi Luka"
                k="lokasiLuka"
                placeholder="Tangan kanan, kaki kiri, wajah..."
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:gap-5">
              <FormInput
                label="Detail Pertolongan Pertama (Catatan Tambahan)"
                k="detailPertolongan"
                placeholder="Misal: Diberikan povidone iodine, perban steril, antibiotik topikal..."
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:gap-5">
              <FormInput
                label="Tindakan terhadap HPR"
                k="tindakanHPR"
                type="textarea"
                required
                placeholder="Observasi 14 hari, dikarantina, euthanasia, pengambilan sampel otak untuk lab..."
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
              <FormInput
                label="Tindakan terhadap Kasus (Korban)"
                k="tindakanKasus"
                type="textarea"
                required
                placeholder="Rujuk ke RS, pemberian VAR/SAR, cuci luka, edukasi..."
                formData={formData}
                errors={errors}
                updateField={updateField}
                showAsterisk={showAsterisk}
              />
            </div>
          </div>
        );

      /* ==============================================================
       * BAGIAN 5: VAKSINASI VAR / SAR
       * ============================================================== */
      case 5:
        return (
          <div className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 flex gap-3 items-start">
              <Syringe size={18} className="text-blue-700 shrink-0 mt-0.5" />
              <p className="text-[14px] md:text-xs text-slate-800 leading-relaxed">
                Catat tindakan pertolongan pertama, <b>VAR dosis 1</b> (hari ke-0), dan{" "}
                <b>SAR</b> (Serum Anti Rabies) sesuai kondisi korban.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 md:p-5 shadow-2xs">
              <PertolonganPertamaSelector
                value={formData.pertolonganPertama}
                updateField={updateField}
                error={errors.pertolonganPertama}
                showAsterisk={showAsterisk}
              />
            </div>
          </div>
        );

      /* ==============================================================
       * BAGIAN 6: KONTAK ERAT / ORANG LAIN YANG TERPAPAR
       * ============================================================== */
      case 6:
        return (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="text-[14px] md:text-xs text-slate-700 leading-relaxed">
                Gunakan isian di bawah untuk mencatat penanganan serta pemantauan pada
                masyarakat sekitar atau orang lain yang berada di sekitar lokasi paparan.
              </p>
            </div>

            <FormInput
              label="Tindakan terhadap Masyarakat Sekitar"
              k="tindakanMasyarakat"
              type="textarea"
              placeholder="Sosialisasi, vaksinasi massal, sweeping HPR liar..."
              formData={formData}
              errors={errors}
              updateField={updateField}
              showAsterisk={showAsterisk}
            />
          </div>
        );

      /* ==============================================================
       * BAGIAN 7: KESIMPULAN DAN PETUGAS
       * ============================================================== */
      case 7:
        return (
          <div className="space-y-4 md:space-y-6">
            {/* BANNER STATUS GOOGLE SHEETS & ENDPOINT (KHUSUS MODE ADMIN) */}
            {isAdminMode && (
              <div className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50/90 to-teal-50/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-[14px] md:text-xs font-bold uppercase tracking-wider text-emerald-900">
                    <Database size={15} className="text-emerald-600 shrink-0" />
                    Target Spreadsheet Google Sheets (Surveilans PE GHPR)
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[13px] md:text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Siap Rekam Baris Baru
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 flex-wrap pt-1 text-[14px] md:text-xs">
                  <div className="text-slate-700 min-w-0 max-w-full">
                    ID Dokumen:{" "}
                    <b className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200 text-emerald-800 break-all inline-block max-w-full">
                      1jRDFTZWEFTlNSVSP73LI_JGRrRlWyWsXeKrgEiAsBrg
                    </b>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href="https://docs.google.com/spreadsheets/d/1jRDFTZWEFTlNSVSP73LI_JGRrRlWyWsXeKrgEiAsBrg/edit"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[48px] md:min-h-0 px-3.5 md:px-3 py-2 md:py-1.5 rounded-[10px] md:rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[15px] md:text-xs shadow-xs transition"
                    >
                      <FileSpreadsheet size={14} /> Buka Google Sheets <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </div>
            )}

            <FormInput
              label="Rekomendasi / Tindak Lanjut"
              k="rekomendasi"
              type="textarea"
              required
              placeholder="Rekomendasi vaksinasi massal, KIE, pemantauan, koordinasi lintas sektor..."
              formData={formData}
              errors={errors}
              updateField={updateField}
              showAsterisk={showAsterisk}
            />

            <FormInput
              label="Sumber Laporan"
              k="sumberLaporan"
              placeholder="Nama pelapor, instansi, RSUD Mardi Waluyo, kontak"
              options={[
                "RSUD Mardi Waluyo",
                "RSUD Ngudi Waluyo Wlingi",
                "Puskesmas Sananwetan",
                "Puskesmas",
                "Perangkat Desa",
                "RSUD",
                "Warga",
                "Bhabinsa/Bhabinkamtibmas",
                "Lainnya",
              ]}
              formData={formData}
              errors={errors}
              updateField={updateField}
              showAsterisk={showAsterisk}
            />

            {/* Foto Dokumentasi Lapangan (Opsional / Tidak Wajib) */}
            <div className="rounded-xl border border-slate-200 p-4 md:p-5 bg-white space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h4 className="ghpr-section-title text-[16px] md:text-xs font-bold md:uppercase md:tracking-widest text-slate-900 md:text-slate-800 flex items-center gap-2">
                    <Camera size={16} className="text-blue-700 shrink-0" /> Foto Dokumentasi
                    (Opsional / Tidak Wajib)
                  </h4>
                  <p className="text-[14px] md:text-[11px] text-slate-600 md:text-slate-500 mt-0.5">
                    Lampirkan foto lokasi kejadian, hewan penular rabies, atau luka gigitan jika
                    ada.
                  </p>
                </div>
                <span className="text-[13px] md:text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 md:text-slate-600 border border-slate-200">
                  Tidak Wajib
                </span>
              </div>

              {formData.fotoDokumentasi ? (
                <div className="relative inline-block border border-slate-200 rounded-lg overflow-hidden bg-slate-50 p-2 max-w-full">
                  <img
                    src={formData.fotoDokumentasi}
                    alt="Foto Dokumentasi Lapangan"
                    className="max-h-48 max-w-full rounded object-contain border border-slate-200 bg-white"
                  />
                  <div className="mt-2 flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => updateField("fotoDokumentasi", "")}
                      className="inline-flex items-center gap-1.5 min-h-[48px] md:min-h-0 px-4 md:px-3 py-2 md:py-1.5 rounded-[10px] md:rounded-md bg-rose-50 border border-rose-200 text-rose-700 md:text-rose-600 text-[15px] md:text-xs font-bold hover:bg-rose-100 transition cursor-pointer"
                    >
                      <Trash2 size={15} /> Hapus Foto
                    </button>
                    <span className="text-[14px] md:text-[11px] text-emerald-700 md:text-emerald-600 font-medium">
                      ✓ Foto terlampir
                    </span>
                  </div>
                </div>
              ) : (
                <div className="border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-4 text-center transition bg-slate-50/50">
                  <input
                    type="file"
                    accept="image/*"
                    id="foto-dokumentasi-input"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (evt) => {
                          if (evt.target?.result) {
                            updateField("fotoDokumentasi", evt.target.result as string);
                          }
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                  />
                  <label
                    htmlFor="foto-dokumentasi-input"
                    className="inline-flex items-center justify-center gap-2 min-h-[48px] md:min-h-0 w-full md:w-auto px-4 py-2.5 md:py-2 rounded-[10px] md:rounded-lg bg-white border border-slate-300 text-slate-900 md:text-slate-700 hover:bg-slate-50 text-[15px] md:text-xs font-bold shadow-sm cursor-pointer transition"
                  >
                    <Upload size={16} className="text-blue-700" /> Pilih / Ambil Foto Dokumentasi
                  </label>
                  <p className="text-[14px] md:text-[10.5px] text-slate-600 md:text-slate-400 mt-2">
                    Format gambar PNG, JPG, JPEG (Opsional, tidak wajib diisi)
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-4 md:p-5 bg-white">
              <h4 className="ghpr-section-title text-[17px] md:text-xs font-bold md:uppercase md:tracking-widest text-slate-900 md:text-slate-800 mb-4">
                Tim Penyelidik
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
                <FormInput
                  label="Ketua Tim"
                  k="timKetua"
                  required
                  placeholder="Drh. Nama Ketua"
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
                <FormInput
                  label="Tanggal Pelaksanaan Penyelidikan"
                  k="tanggalPelaksanaan"
                  type="date"
                  required
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
              </div>
              <div className="mt-4 md:mt-5">
                <FormInput
                  label="Anggota Tim (pisahkan dengan koma atau baris baru)"
                  k="timAnggota"
                  type="textarea"
                  placeholder="Drh. A - Petugas Paramedik, S. Farm - Puskesmas, Perangkat Desa..."
                  formData={formData}
                  errors={errors}
                  updateField={updateField}
                  showAsterisk={showAsterisk}
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#0F172A] text-white p-4 md:p-5 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 mb-4">
                <h4 className="ghpr-section-title text-[17px] md:text-xs font-bold md:uppercase md:tracking-widest text-white md:text-slate-300 flex items-center gap-2">
                  <FileText size={16} className="text-blue-400 shrink-0" /> Pelaksana / Penanggung
                  Jawab Form
                </h4>
                {activeUser && (
                  <span className="text-[13px] md:text-[11px] font-medium text-emerald-300 bg-emerald-950/60 border border-emerald-800/40 px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 self-start md:self-auto">
                    <UserCheck size={13} className="text-emerald-400 shrink-0 md:w-3 md:h-3" /> Petugas Aktif:{" "}
                    {activeUser.nama}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 mb-5">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-[15px] md:text-[11px] font-bold uppercase tracking-wider text-slate-200 md:text-slate-400 flex items-center gap-1">
                      <span>Nama Pelaksana</span>
                    </label>
                    <span className="text-[13px] md:text-[10px] font-semibold text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded border border-emerald-400/20 flex items-center gap-1">
                      <Lock size={11} /> Terkunci (Paten)
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      value={DEFAULT_PELAKSANA_NAMA}
                      readOnly
                      className="w-full rounded-[10px] md:rounded-lg border border-slate-700 bg-slate-900/90 px-3 md:px-3.5 py-3 md:py-2.5 pr-9 text-[16px] md:text-sm text-emerald-300 font-semibold min-h-[48px] md:min-h-0 cursor-not-allowed outline-none shadow-inner"
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 md:text-slate-500">
                      <Lock size={14} />
                    </div>
                  </div>
                  <p className="text-[14px] md:text-[10.5px] text-slate-300 md:text-slate-400">
                    Penanggung Jawab Form: {DEFAULT_PELAKSANA_NAMA}
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-[15px] md:text-[11px] font-bold uppercase tracking-wider text-slate-200 md:text-slate-400 flex items-center gap-1">
                      <span>NIP / NIK Pelaksana</span>
                    </label>
                    <span className="text-[13px] md:text-[10px] font-semibold text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded border border-emerald-400/20 flex items-center gap-1">
                      <Lock size={11} /> Terverifikasi
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      value={DEFAULT_PELAKSANA_NIP}
                      readOnly
                      className="w-full rounded-[10px] md:rounded-lg border border-slate-700 bg-slate-900/90 px-3 md:px-3.5 py-3 md:py-2.5 pr-9 text-[16px] md:text-sm text-emerald-300 font-semibold min-h-[48px] md:min-h-0 cursor-not-allowed outline-none shadow-inner"
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 md:text-slate-500">
                      <Lock size={14} />
                    </div>
                  </div>
                  <p className="text-[14px] md:text-[10.5px] text-slate-300 md:text-slate-400">
                    NIP Resmi: {DEFAULT_PELAKSANA_NIP}
                  </p>
                </div>
              </div>

              <SignaturePad formData={formData} updateField={updateField} />
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-3" data-current-step={step}>
      {ACCORDION_SECTIONS.map((sec) => {
        const isOpen = openSection === sec.id;
        const status = statuses[sec.id] || "empty";
        const errorCount = getSectionErrorCount(sec.id, errors);
        const hasError = errorCount > 0;

        return (
          <section
            key={sec.id}
            id={`ghpr-accordion-section-${sec.id}`}
            data-section-id={sec.id}
            data-section-error={hasError ? "true" : undefined}
            style={{ scrollMarginTop: `${scrollMarginTop}px` }}
            className={`rounded-[12px] bg-white border shadow-xs overflow-hidden transition-colors duration-200 ${
              isOpen
                ? hasError
                  ? "border-red-500 ring-2 ring-red-200"
                  : "border-blue-700 shadow-sm"
                : hasError
                ? "border-red-400"
                : "border-slate-200"
            }`}
          >
            {/* Header / Judul Accordion */}
            <button
              id={`ghpr-accordion-trigger-${sec.id}`}
              type="button"
              aria-expanded={isOpen}
              aria-controls={`ghpr-accordion-panel-${sec.id}`}
              onClick={() => handleToggle(sec.id)}
              className={`w-full min-h-[56px] px-4 py-3.5 md:px-5 md:py-4 flex items-center justify-between gap-3 text-left transition-colors duration-200 cursor-pointer ${
                isOpen
                  ? "bg-blue-700 text-white hover:bg-blue-800"
                  : hasError
                  ? "bg-red-50/70 text-slate-900 hover:bg-red-50"
                  : "bg-white text-slate-900 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-start md:items-center gap-3 min-w-0 flex-1">
                <span
                  className={`h-7 w-7 rounded-full flex items-center justify-center text-sm font-black shrink-0 mt-0.5 md:mt-0 ${
                    isOpen
                      ? "bg-white text-blue-700"
                      : hasError
                      ? "bg-red-600 text-white"
                      : status === "complete"
                      ? "bg-emerald-600 text-white"
                      : status === "partial"
                      ? "bg-amber-500 text-white"
                      : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {sec.id}
                </span>

                <div className="min-w-0 flex-1 flex flex-col md:flex-row md:items-center md:justify-between gap-1.5 md:gap-3">
                  <span className="text-[16px] md:text-[17px] font-bold leading-snug break-words">
                    {sec.title}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {renderStatusBadge(status, errorCount, isOpen)}
                  </div>
                </div>
              </div>

              <ChevronDown
                size={22}
                className={`shrink-0 transition-transform duration-250 ease-out ${
                  isOpen ? "rotate-180 text-white" : hasError ? "text-red-600" : "text-slate-600"
                }`}
              />
            </button>

            {/* Isi Accordion (tetap mounted di DOM agar data tidak pernah hilang) */}
            <div
              id={`ghpr-accordion-panel-${sec.id}`}
              role="region"
              aria-labelledby={`ghpr-accordion-trigger-${sec.id}`}
              aria-hidden={!isOpen}
              data-open={isOpen ? "true" : "false"}
              className="ghpr-accordion-content"
            >
              <div className="ghpr-accordion-inner">
                <div className="p-4 md:p-6 bg-white border-t border-slate-100">
                  {renderSectionContent(sec.id)}
                  {renderSectionNav(sec.id)}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
};
