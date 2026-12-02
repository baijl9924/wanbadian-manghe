import { CheckCircle2, RotateCcw } from 'lucide-react';

interface ToastProps {
  message: string | null;
  undoLabel?: string | null;
  onUndo?: () => void;
}

export function Toast({ message, undoLabel, onUndo }: ToastProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 animate-fade-up max-w-[92vw]"
    >
      <div className="flex items-center gap-2.5 rounded-full bg-[#291D14] px-4 py-2.5 text-xs font-medium text-[#FFFBF2] shadow-xl border border-[#EA580C]/40">
        <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
        <span className="truncate">{message}</span>
        {undoLabel && onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1 rounded-full bg-[#EA580C] px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-[#D94E08] shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{undoLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
