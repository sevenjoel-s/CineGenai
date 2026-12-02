import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export const ToastContainer: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
        const accent =
          t.type === 'success'
            ? 'border-emerald-500/40 text-emerald-300'
            : t.type === 'error'
            ? 'border-rose-500/40 text-rose-300'
            : 'border-[#00E6FF]/40 text-[#00E6FF]';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 bg-[#12183F]/95 backdrop-blur-md border ${accent} rounded-xl px-4 py-3 shadow-lg`}
          >
            <Icon className="w-4 h-4 mt-0.5 shrink-0" />
            <p className="text-xs text-slate-100 leading-relaxed flex-1">{t.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss message"
              className="text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
