import { Construction, ArrowRight } from 'lucide-react';

interface ComingSoonViewProps {
  title: string;
  description: string;
  onHome: () => void;
}

export function ComingSoonView({ title, description, onHome }: ComingSoonViewProps) {
  return (
    <div className="dt-card dt-rise mx-auto mt-4 max-w-xl p-8 sm:p-12 text-center space-y-5">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-50 text-brand-600">
        <Construction className="h-8 w-8" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <h2 className="text-2xl font-extrabold text-ink">{title}</h2>
        <p className="text-base leading-relaxed text-ink-muted">{description}</p>
      </div>
      <button
        type="button"
        onClick={onHome}
        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 text-base font-bold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/25 cursor-pointer"
      >
        <ArrowRight className="h-5 w-5" aria-hidden="true" />
        <span>العودة للرئيسية</span>
      </button>
    </div>
  );
}
