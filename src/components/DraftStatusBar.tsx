import React from "react";
import { Check, AlertCircle, Trash2, Clock, RotateCcw } from "lucide-react";
import { formatDraftDateTime, formatDraftTimeOnly } from "../lib/draftStorage";

export type DraftSaveState = "idle" | "saving" | "saved" | "error";

interface DraftRestoreBannerProps {
  savedAt: number;
  onContinue: () => void;
  onDeleteAndRestart: () => void;
}

export const DraftRestoreBanner: React.FC<DraftRestoreBannerProps> = ({
  savedAt,
  onContinue,
  onDeleteAndRestart,
}) => {
  return (
    <div
      id="ghpr-draft-restore-banner"
      role="status"
      aria-live="polite"
      className="rounded-[12px] border border-amber-300 bg-amber-50 p-3.5 md:p-4 shadow-xs text-slate-900"
    >
      <div className="flex items-start gap-2.5">
        <Clock size={18} className="text-amber-700 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] md:text-[13px] font-semibold text-slate-900 leading-snug">
            Draft sebelumnya dipulihkan • Terakhir disimpan {formatDraftDateTime(savedAt)}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 sm:flex sm:items-center gap-2 sm:pl-7">
        <button
          type="button"
          onClick={onContinue}
          className="min-h-[48px] md:min-h-[38px] px-3.5 py-2 rounded-[10px] md:rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[13px] font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
        >
          <Check size={15} className="shrink-0" />
          <span>Lanjutkan Draft</span>
        </button>

        <button
          type="button"
          onClick={onDeleteAndRestart}
          className="min-h-[48px] md:min-h-[38px] px-3.5 py-2 rounded-[10px] md:rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-[13px] font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
        >
          <RotateCcw size={14} className="shrink-0" />
          <span>Hapus Draft, Mulai Baru</span>
        </button>
      </div>
    </div>
  );
};

interface DraftStatusIndicatorProps {
  status: DraftSaveState;
  savedAt: number | null;
  hasDraft: boolean;
  onRequestDeleteDraft: () => void;
}

export const DraftStatusIndicator: React.FC<DraftStatusIndicatorProps> = ({
  status,
  savedAt,
  hasDraft,
  onRequestDeleteDraft,
}) => {
  const timeLabel = savedAt ? formatDraftTimeOnly(savedAt) : "";

  return (
    <div
      id="ghpr-draft-status-bar"
      className="min-h-[36px] flex items-center justify-between gap-2 px-1 py-0.5 text-[13px]"
      aria-live="polite"
    >
      <div className="min-w-0 flex items-center gap-1.5 leading-tight truncate">
        {status === "saving" && (
          <>
            <span className="h-2.5 w-2.5 rounded-full border-2 border-slate-300 border-t-slate-600 animate-spin shrink-0" />
            <span className="text-slate-600 font-medium truncate">
              Menyimpan draft...
            </span>
          </>
        )}

        {status === "saved" && timeLabel && (
          <>
            <Check size={14} className="text-emerald-700 shrink-0" />
            <span className="text-emerald-700 font-medium truncate">
              Draft tersimpan otomatis • {timeLabel}
            </span>
          </>
        )}

        {status === "error" && (
          <>
            <AlertCircle size={14} className="text-red-700 shrink-0" />
            <span className="text-red-700 font-medium truncate">
              Draft gagal disimpan di HP ini
            </span>
          </>
        )}

        {status === "idle" && (
          <span className="text-slate-500 font-normal truncate">
            Draft otomatis tersimpan di HP ini
          </span>
        )}
      </div>

      {hasDraft && (
        <button
          type="button"
          onClick={onRequestDeleteDraft}
          className="shrink-0 min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-[12px] font-semibold transition cursor-pointer"
          title="Hapus draft lokal yang tersimpan di HP ini"
        >
          <Trash2 size={13} className="shrink-0" />
          <span>Hapus Draft</span>
        </button>
      )}
    </div>
  );
};
