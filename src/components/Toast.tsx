import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastData {
  id: number;
  kind: ToastKind;
  message: string;
}

const KIND_STYLES: Record<
  ToastKind,
  { icon: typeof CheckCircle2; iconClass: string; barClass: string }
> = {
  success: {
    icon: CheckCircle2,
    iconClass: 'bg-[#DCFCE7] text-[#2E7D5B]',
    barClass: 'bg-[#16A34A]',
  },
  error: {
    icon: AlertCircle,
    iconClass: 'bg-[#FDECEA] text-[#B3423A]',
    barClass: 'bg-[#DC2626]',
  },
  info: {
    icon: Info,
    iconClass: 'bg-[#DBEAFE] text-[#1D4ED8]',
    barClass: 'bg-[#2563EB]',
  },
};

export function ToastHost({
  toast,
  onClose,
}: {
  toast: ToastData | null;
  onClose: () => void;
}) {
  if (!toast) return null;
  const style = KIND_STYLES[toast.kind];
  const Icon = style.icon;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex justify-center px-4 sm:top-6">
      <div
        key={toast.id}
        role={toast.kind === 'error' ? 'alert' : 'status'}
        aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
        className="dt-pop pointer-events-auto relative flex w-full max-w-md items-center gap-3 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-3.5 pe-3 shadow-[var(--dt-shadow-pop)] sm:p-4"
      >
        <span className={`absolute inset-y-0 start-0 w-1 ${style.barClass}`} aria-hidden="true" />
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.iconClass}`}
        >
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="flex-1 text-[15px] font-extrabold leading-snug text-[#0F172A]">
          {toast.message}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق التنبيه"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#64748B] transition-colors hover:bg-[#F6F8FB] hover:text-[#0F172A] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB]/20 cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
