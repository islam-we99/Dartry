import { ArrowRight, Receipt, Package, Calculator, FileSpreadsheet } from 'lucide-react';

interface StepPlaceholderViewProps {
  title: string;
  stepNumber: 2 | 3;
  description: string;
  icon: 'purchases' | 'warehouse' | 'averages' | 'export';
  actionLabel: string;
  onAction: () => void;
  onBack?: () => void;
}

const ICONS = {
  purchases: Receipt,
  warehouse: Package,
  averages: Calculator,
  export: FileSpreadsheet,
};

export function StepPlaceholderView({
  title,
  stepNumber,
  description,
  icon,
  actionLabel,
  onAction,
  onBack,
}: StepPlaceholderViewProps) {
  const Icon = ICONS[icon];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ms-2 px-2 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
            <span>رجوع للمزيد</span>
          </button>
        )}
        <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">{title}</h2>
      </div>

      <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#64748B] mb-4">
          <Icon className="w-7 h-7" aria-hidden="true" />
        </div>
        <h3 className="text-xl font-semibold text-[#0F172A]">
          شاشة {title} هتشتغل في الخطوة {stepNumber}
        </h3>
        <p className="mt-2 text-base text-[#64748B] max-w-md mx-auto leading-relaxed">
          {description}
        </p>
        <button
          type="button"
          onClick={onAction}
          className="mt-6 min-h-[48px] px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center justify-center cursor-pointer"
        >
          {actionLabel}
        </button>
      </section>
    </div>
  );
}
