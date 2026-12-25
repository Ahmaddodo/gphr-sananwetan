import React from "react";
import { CheckCircle2 } from "lucide-react";

interface AccordionProgressBarProps {
  activeSection: number | null;
  completedCount: number;
  totalSections?: number;
  stickyTopOffset?: number;
}

export const AccordionProgressBar: React.FC<AccordionProgressBarProps> = ({
  activeSection,
  completedCount,
  totalSections = 7,
  stickyTopOffset = 0,
}) => {
  const percent = Math.round((completedCount / totalSections) * 100);
  const displaySection = activeSection ?? 1;

  return (
    <div
      id="ghpr-accordion-progress-bar"
      className="sticky z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-2xs print:hidden"
      style={{ top: `${stickyTopOffset}px` }}
    >
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 py-2 md:py-2.5">
        <div className="flex items-center justify-between gap-3 text-[13px] md:text-xs">
          <span className="font-bold text-slate-900 whitespace-nowrap shrink-0">
            Bagian {displaySection} dari {totalSections}
          </span>

          <span
            className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 ${
              completedCount === totalSections
                ? "text-emerald-700"
                : "text-slate-700"
            }`}
          >
            {completedCount === totalSections && (
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
            )}
            <span>
              {completedCount} dari {totalSections} bagian lengkap
            </span>
          </span>
        </div>

        <div
          className="mt-1.5 h-2 w-full rounded-full bg-slate-200 overflow-hidden"
          role="progressbar"
          aria-valuenow={completedCount}
          aria-valuemin={0}
          aria-valuemax={totalSections}
          aria-label={`${completedCount} dari ${totalSections} bagian lengkap`}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${
              completedCount === totalSections ? "bg-emerald-600" : "bg-blue-700"
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  );
};
