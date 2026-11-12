import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/50 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full sm:max-w-md min-h-dvh sm:min-h-0 bg-[#FFFBF5] sm:bg-white sm:rounded-3xl border-0 sm:border border-[#EADFD2] shadow-xl flex flex-col justify-between p-5 sm:p-6 safe-top safe-bottom safe-x">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div
              className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${
                destructive
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-[#FFF2DF] text-[#B45309]'
              }`}
              aria-hidden="true"
            >
              <AlertTriangle className="w-5 h-5" />
            </div>

            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              aria-label="Close dialog"
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#5C4B3E] hover:bg-[#F7EFE4] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2 min-w-0">
            <h2
              id="confirm-dialog-title"
              className="text-xl font-extrabold text-[#231B15] break-words"
            >
              {title}
            </h2>
            <p className="text-sm sm:text-base text-[#5C4B3E] leading-relaxed break-words">
              {message}
            </p>
          </div>
        </div>

        <div className="pt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-[#231B15] font-semibold text-sm sm:text-base transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-sm sm:text-base text-white disabled:opacity-60 transition-colors cursor-pointer ${
              destructive
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : 'bg-[#E86A33] hover:bg-[#D55924]'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

