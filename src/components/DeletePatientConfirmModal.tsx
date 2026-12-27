import React from "react";
import { Trash2, AlertTriangle } from "lucide-react";
import { PatientMonitoringItem, UserAccessProfile } from "../types";
import { canUserDeleteCases } from "../lib/patientMonitoring";

interface DeletePatientConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: PatientMonitoringItem | null;
  currentUser: UserAccessProfile;
  onConfirmDelete: (id_kasus: string) => void;
}

export const DeletePatientConfirmModal: React.FC<DeletePatientConfirmModalProps> = ({
  isOpen,
  onClose,
  patient,
  currentUser,
  onConfirmDelete
}) => {
  if (!isOpen || !patient || !canUserDeleteCases(currentUser)) return null;

  const displayName =
    patient.namaKorban && patient.namaKorban.trim() && patient.namaKorban.trim() !== "-"
      ? patient.namaKorban.trim()
      : patient.id_kasus || "pasien ini";

  return (
    <div
      id="delete-patient-modal-overlay"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="p-6 text-center space-y-4">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-700">
            <AlertTriangle size={28} />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-slate-900">
              Konfirmasi Hapus Data
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Hapus data <strong className="text-slate-900">{displayName}</strong>? Tindakan ini tidak bisa dibatalkan.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-left text-xs space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 font-semibold shrink-0">ID Kasus:</span>
              <span className="font-mono font-bold text-slate-800 truncate">{patient.id_kasus}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 font-semibold shrink-0">Nama Pasien:</span>
              <span className="font-bold text-slate-900 truncate">{displayName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 font-semibold shrink-0">Kelurahan:</span>
              <span className="font-bold text-slate-700 truncate">{patient.kelurahan || "-"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400 font-semibold shrink-0">Status:</span>
              <span className="font-medium text-slate-700 truncate">{patient.statusPemantauan || "Belum ada status"}</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              id="btn-cancel-delete-patient"
              type="button"
              onClick={onClose}
              className="w-1/2 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              id="btn-confirm-delete-patient"
              type="button"
              onClick={() => {
                onConfirmDelete(patient.id_kasus);
                onClose();
              }}
              className="w-1/2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white text-xs font-bold transition shadow-sm cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 size={15} />
              <span>Hapus Data</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
