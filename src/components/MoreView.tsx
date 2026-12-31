import { Cpu, Calculator, FileSpreadsheet, Settings, ChevronLeft } from 'lucide-react';
import type { MoreSubView } from '../types';

interface MoreViewProps {
  productsCount: number;
  onOpenSubView: (view: MoreSubView) => void;
}

export function MoreView({ productsCount, onOpenSubView }: MoreViewProps) {
  const items: {
    id: MoreSubView;
    label: string;
    description: string;
    meta?: string;
    icon: typeof Cpu;
  }[] = [
    {
      id: 'products',
      label: 'الأصناف',
      description: 'إضافة وتعديل وأرشفة قطع الكمبيوتر والموديلات',
      meta: `${productsCount} صنف`,
      icon: Cpu,
    },
    {
      id: 'averages',
      label: 'متوسط أسعار الشراء',
      description: 'متوسط السعر وآخر سعر والكمية المشتراة لكل صنف',
      icon: Calculator,
    },
    {
      id: 'export',
      label: 'تصدير إكسل',
      description: 'تحميل ملف إكسل فيه كل بياناتك وأوراق الحساب',
      icon: FileSpreadsheet,
    },
    {
      id: 'settings',
      label: 'الإعدادات',
      description: 'بيانات الحساب، كلمة المرور، تسجيل الخروج',
      icon: Settings,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">المزيد</h2>
        <p className="text-base text-[#64748B]">
          الأصناف ومتوسط أسعار الشراء والإعدادات وتصدير البيانات.
        </p>
      </div>

      <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl overflow-hidden divide-y divide-[#E5E7EB]">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenSubView(item.id)}
              className="w-full min-h-[72px] px-5 py-4 flex items-center justify-between gap-4 text-right hover:bg-[#F6F8FB] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#2563EB] shrink-0">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-semibold text-[#0F172A]">{item.label}</div>
                  <div className="text-base text-[#64748B] truncate">{item.description}</div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.meta && (
                  <span className="text-sm font-medium text-[#64748B] whitespace-nowrap tabular-nums">
                    {item.meta}
                  </span>
                )}
                <ChevronLeft className="w-5 h-5 text-[#64748B]" aria-hidden="true" />
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
