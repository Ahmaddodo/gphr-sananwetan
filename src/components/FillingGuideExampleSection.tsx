import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Lock,
  ShieldAlert,
  XCircle
} from "lucide-react";

interface GuideFormRow {
  field: string;
  value: string;
}

interface TimelineEntry {
  date: string;
  description: string;
  tone: "blue" | "emerald" | "amber" | "slate";
}

const EXAMPLE_FORM_ROWS: GuideFormRow[] = [
  { field: "Nama Pasien / Korban", value: "Raka Pratama (nama contoh)" },
  { field: "Umur", value: "8 th" },
  { field: "Kelurahan Domisili", value: "Gedog (menentukan petugas Gedog yang berhak mengedit)" },
  { field: "Alamat Domisili", value: "Jl. Contoh No. 10 RT 02 RW 03 Gedog" },
  { field: "Tanggal Kejadian", value: "1 Desember 2026 (patokan hitung 14 hari & masa koreksi)" },
  { field: "Kelurahan / Lokasi Kejadian", value: "Sananwetan (hanya untuk pemetaan kejadian)" },
  { field: "Kronologi Singkat", value: "Digigit dan dicakar kucing peliharaan tetangga nenek di Kel. Sananwetan saat memberi makan." },
  { field: "Kondisi & Lokasi Luka", value: "Luka gigitan dan cakaran di tangan kanan." },
  { field: "Pertolongan Pertama", value: "Cuci luka dengan sabun dan air mengalir kurang lebih 15 menit di rumah." },
  { field: "Tgl Berkunjung ke Faskes", value: "2 Desember 2026" },
  { field: "Nama Faskes", value: "UPT Puskesmas Sananwetan" },
  { field: "VAR Dosis Pertama", value: "2 Desember 2026 (dicatat saat benar-benar diberikan)" },
  {
    field: "VAR Dosis Berikutnya",
    value: "Dicatat setiap kali benar-benar diberikan sesuai jadwal dokter/petugas faskes; jika terlambat dicatat tanggal datang sebenarnya."
  },
  { field: "Spesies HPR", value: "Kucing peliharaan" },
  { field: "Pemilik Hewan", value: "Jelas, dicatat nama pemiliknya (tetangga nenek)" },
  { field: "Riwayat Vaksinasi HPR", value: "Belum pernah divaksin rabies" },
  { field: "Kondisi Hewan Saat Kejadian", value: "Sehat / normal" },
  { field: "Tindakan terhadap HPR", value: "Hewan masih ada dan dikandangkan untuk observasi 14 hari." },
  { field: "Hak Edit Petugas", value: "Petugas Gedog bisa mengedit. Petugas Sananwetan hanya bisa melihat, tidak bisa mengedit." },
  { field: "Selesai Observasi", value: "15 Desember 2026 (Tanggal Kejadian + 14 hari)" },
  { field: "Masa Koreksi User", value: "Sampai 22 Desember 2026 pukul 23.59 WIB (mulai 23 Desember 2026 terkunci untuk user)" }
];

const EXAMPLE_TIMELINE: TimelineEntry[] = [
  {
    date: "1 Des 2026",
    description: "Tanggal Kejadian.",
    tone: "blue"
  },
  {
    date: "2 Des 2026",
    description: "Datang ke faskes, VAR dosis pertama.",
    tone: "blue"
  },
  {
    date: "1–15 Des 2026",
    description:
      "Observasi kucing hari ke-1 sampai ke-14, petugas Update kondisi hewan sehat/normal. Jika hewan sakit, mati, atau hilang, segera Update dan lapor Koordinator, jangan tunggu hari ke-14.",
    tone: "amber"
  },
  {
    date: "15 Des 2026",
    description: "Selesai Observasi, yaitu Tanggal Kejadian + 14 hari, kucing tetap sehat.",
    tone: "emerald"
  },
  {
    date: "s.d. 22 Des 2026\n23.59 WIB",
    description: "Masa koreksi user petugas Gedog untuk tombol Update dan Form PE.",
    tone: "amber"
  },
  {
    date: "Mulai\n23 Des 2026",
    description: "Terkunci untuk user, koreksi berikutnya melalui Minta Buka Kunci ke Admin. Admin bisa edit kapan saja.",
    tone: "slate"
  }
];

const COMMON_MISTAKES: string[] = [
  "Tanggal Kejadian bukan tanggal periksa.",
  "Domisili bukan lokasi kejadian.",
  "VAR tidak dicatat sebelum diberikan.",
  "Observasi tidak ditutup sebelum hari ke-14 walaupun hewan terlihat sehat."
];

const DOT_STYLES: Record<TimelineEntry["tone"], string> = {
  blue: "bg-blue-600 ring-blue-100",
  emerald: "bg-emerald-600 ring-emerald-100",
  amber: "bg-amber-500 ring-amber-100",
  slate: "bg-slate-600 ring-slate-200"
};

interface FillingGuideExampleSectionProps {
  defaultOpen?: boolean;
  id?: string;
  compactOnMobile?: boolean;
}

export const FillingGuideExampleSection: React.FC<FillingGuideExampleSectionProps> = ({
  defaultOpen = true,
  id = "section-panduan-pengisian",
  compactOnMobile = false
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);

  return (
    <section
      id={id}
      className={
        compactOnMobile && !isOpen
          ? "rounded-2xl sm:rounded-3xl border border-blue-200 bg-white shadow-xs sm:shadow-sm overflow-hidden"
          : "rounded-3xl border border-blue-200 bg-white shadow-sm overflow-hidden"
      }
    >
      {/* Header Panduan Pengisian (bisa dilipat/dibuka) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={
          compactOnMobile && !isOpen
            ? "w-full px-3 py-2.5 sm:px-7 sm:py-5 bg-white sm:bg-linear-to-r sm:from-blue-900 sm:via-blue-800 sm:to-indigo-900 text-blue-900 sm:text-white flex items-center justify-between gap-2.5 sm:gap-3 text-left cursor-pointer hover:bg-blue-50/70 sm:hover:brightness-105 transition min-h-[44px]"
            : "w-full px-5 sm:px-7 py-4 sm:py-5 bg-linear-to-r from-blue-900 via-blue-800 to-indigo-900 text-white flex items-center justify-between gap-3 text-left cursor-pointer hover:brightness-105 transition"
        }
        aria-expanded={isOpen}
      >
        {compactOnMobile && !isOpen ? (
          <>
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <div className="h-7 w-7 sm:h-11 sm:w-11 rounded-lg sm:rounded-2xl bg-blue-50 sm:bg-white/15 border border-blue-200 sm:border-white/20 flex items-center justify-center shrink-0">
                <BookOpen size={15} className="text-blue-700 sm:text-amber-300" />
              </div>
              <div className="min-w-0">
                <span className="hidden sm:block text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  Panduan Pengisian PE GHPR Sananwetan
                </span>
                <span className="sm:hidden text-[12.5px] font-bold text-blue-900 leading-tight block truncate whitespace-nowrap">
                  Panduan & Contoh Pengisian
                </span>
                <h2 className="hidden sm:block text-xl font-black text-white leading-tight">
                  Contoh Pengisian Lengkap
                </h2>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-lg sm:rounded-xl bg-blue-50 sm:bg-white/15 border border-blue-200 sm:border-white/20 px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold text-blue-800 sm:text-white shrink-0 whitespace-nowrap">
              <span className="hidden sm:inline">Lihat Contoh</span>
              <span className="sm:hidden">Buka</span>
              <ChevronDown size={14} />
            </span>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <BookOpen size={20} className="text-amber-300" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-blue-200 block">
                  Panduan Pengisian PE GHPR Sananwetan
                </span>
                <h2 className="text-base sm:text-xl font-black text-white leading-tight">
                  Contoh Pengisian Lengkap
                </h2>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-xl bg-white/15 border border-white/20 px-3 py-1.5 text-xs font-bold text-white shrink-0 whitespace-nowrap">
              <span>{isOpen ? "Tutup" : "Lihat Contoh"}</span>
              {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </span>
          </>
        )}
      </button>

      {isOpen && (
        <div className="p-4 sm:p-7 space-y-6">
          {/* LABEL BESAR WAJIB DI ATAS */}
          <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3.5 text-center shadow-2xs">
            <div className="inline-flex items-center justify-center gap-2 text-amber-900">
              <AlertTriangle size={20} className="text-amber-600 shrink-0" />
              <span className="text-sm sm:text-lg font-black tracking-wide uppercase">
                CONTOH - BUKAN DATA PASIEN ASLI
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-amber-800 font-medium mt-1">
              Hanya digunakan sebagai acuan pengisian oleh petugas. Tidak masuk Daftar Pasien dan tidak dihitung di statistik.
            </p>
          </div>

          {/* 1. Cerita Singkat */}
          <div className="space-y-2.5">
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2 border-b border-slate-200 pb-2">
              <ClipboardList size={17} className="text-blue-600 shrink-0" />
              <span>1. Cerita Singkat Kasus Contoh</span>
            </h3>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 sm:p-5 text-xs sm:text-sm text-slate-700 leading-relaxed space-y-3">
              <p>
                <strong className="text-slate-900">Raka Pratama (nama contoh)</strong>, anak{" "}
                <strong className="text-slate-900">8 tahun</strong>, domisili{" "}
                <strong className="text-slate-900">Kel. Gedog</strong>, Jl. Contoh No. 10 RT 02 RW 03 Gedog.{" "}
                <strong className="text-slate-900">Tanggal Kejadian 1 Desember 2026</strong>, digigit dan dicakar kucing peliharaan tetangga nenek di{" "}
                <strong className="text-slate-900">Kel. Sananwetan</strong> saat memberi makan. Luka di tangan kanan, dicuci sabun dan air mengalir kurang lebih 15 menit di rumah. Datang ke{" "}
                <strong className="text-slate-900">UPT Puskesmas Sananwetan 2 Desember 2026</strong>, mendapat VAR dosis pertama pada 2 Desember 2026. Dosis VAR berikutnya dicatat setiap kali benar-benar diberikan sesuai jadwal dokter/petugas faskes, jika terlambat dicatat tanggal datang sebenarnya.
              </p>
              <p>
                <strong className="text-slate-900">Data HPR:</strong> kucing peliharaan, pemilik jelas dicatat namanya, belum pernah divaksin rabies, kondisi saat kejadian sehat/normal, hewan masih ada dan dikandangkan untuk observasi.
              </p>
              <p className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-blue-900 text-xs sm:text-[13px] font-medium">
                <strong>Aturan Hak Edit:</strong> Domisili pasien <strong>Gedog</strong> menentukan petugas Gedog yang berhak mengedit. Lokasi kejadian <strong>Sananwetan</strong> hanya untuk pemetaan kejadian, petugas Sananwetan hanya bisa melihat, tidak bisa mengedit.
              </p>
            </div>
          </div>

          {/* 2. Tabel Isian Form (2 kolom: Field | Contoh Isian) */}
          <div className="space-y-2.5">
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2 border-b border-slate-200 pb-2">
              <BookOpen size={17} className="text-blue-600 shrink-0" />
              <span>2. Tabel Isian Form</span>
            </h3>
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[10.5px] sm:text-xs">
                    <th className="py-2.5 px-3 sm:px-4 w-[38%] sm:w-[34%]">Field</th>
                    <th className="py-2.5 px-3 sm:px-4">Contoh Isian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {EXAMPLE_FORM_ROWS.map((row) => (
                    <tr key={row.field} className="hover:bg-slate-50/70 align-top">
                      <td className="py-2.5 px-3 sm:px-4 font-bold text-slate-800 bg-slate-50/50 break-words">
                        {row.field}
                      </td>
                      <td className="py-2.5 px-3 sm:px-4 text-slate-700 leading-relaxed break-words">
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. Garis Waktu Observasi (Timeline Vertikal Mobile-Friendly: tanggal di kiri, keterangan di kanan) */}
          <div className="space-y-2.5">
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2 border-b border-slate-200 pb-2">
              <CalendarClock size={17} className="text-blue-600 shrink-0" />
              <span>3. Garis Waktu Observasi</span>
            </h3>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 sm:p-5">
              <ol className="space-y-0">
                {EXAMPLE_TIMELINE.map((item, idx) => {
                  const isLast = idx === EXAMPLE_TIMELINE.length - 1;
                  return (
                    <li
                      key={item.date}
                      className="grid grid-cols-[96px_18px_1fr] sm:grid-cols-[128px_24px_1fr] gap-x-2 sm:gap-x-3 items-stretch"
                    >
                      {/* Tanggal di kiri */}
                      <div className="text-right pt-0.5 pb-4">
                        <span className="text-[11px] sm:text-xs font-extrabold text-slate-900 whitespace-pre-line leading-tight block">
                          {item.date}
                        </span>
                      </div>

                      {/* Garis vertikal + titik */}
                      <div className="relative flex flex-col items-center">
                        <span
                          className={`mt-1 h-3 w-3 rounded-full ring-4 shrink-0 z-10 flex items-center justify-center ${DOT_STYLES[item.tone]}`}
                        />
                        {!isLast && (
                          <span className="w-0.5 flex-1 bg-slate-300 mt-1" />
                        )}
                      </div>

                      {/* Keterangan di kanan */}
                      <div className={`pb-4 ${isLast ? "pb-1" : ""}`}>
                        <div className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs sm:text-[13px] text-slate-700 leading-relaxed shadow-2xs">
                          {item.tone === "slate" && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded mr-1.5 align-middle">
                              <Lock size={10} className="shrink-0" />
                              Terkunci
                            </span>
                          )}
                          <span>{item.description}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* 4. Kesalahan yang Dihindari */}
          <div className="space-y-2.5">
            <h3 className="text-sm sm:text-base font-black text-rose-900 flex items-center gap-2 border-b border-rose-200 pb-2">
              <ShieldAlert size={17} className="text-rose-600 shrink-0" />
              <span>4. Kesalahan yang Dihindari</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {COMMON_MISTAKES.map((mistake) => (
                <div
                  key={mistake}
                  className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-rose-900 font-semibold leading-snug"
                >
                  <XCircle size={17} className="text-rose-600 shrink-0 mt-0.5" />
                  <span>{mistake}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
