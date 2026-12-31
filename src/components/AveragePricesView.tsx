import { useMemo, useState } from 'react';
import { ArrowRight, Search, Calculator, Plus } from 'lucide-react';
import type { Product, PurchaseInvoice, SupplierCredit } from '../types';
import { buildWarehouseSummaries } from '../utils/invoiceMath';
import { formatPiasters } from '../utils/money';
import { normalizeSearchText } from '../utils/validation';

interface AveragePricesViewProps {
  invoices: PurchaseInvoice[];
  products: Product[];
  credits: SupplierCredit[];
  onBack: () => void;
  onNewInvoice: () => void;
}

export function AveragePricesView({
  invoices,
  products,
  credits,
  onBack,
  onNewInvoice,
}: AveragePricesViewProps) {
  const [search, setSearch] = useState('');

  const summaries = useMemo(
    () => buildWarehouseSummaries(invoices, products, credits),
    [invoices, products, credits]
  );

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    if (!q) return summaries;
    return summaries.filter(
      (item) =>
        normalizeSearchText(item.productName).includes(q) ||
        normalizeSearchText(item.brand).includes(q) ||
        normalizeSearchText(item.category).includes(q)
    );
  }, [summaries, search]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] -ms-2 px-2 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
          <span>رجوع</span>
        </button>
        <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">
          متوسط أسعار الشراء
        </h2>
        <p className="text-base text-[#64748B]">
          إجمالي التكلفة النهائية مقسوم على الكمية المشتراة (الفواتير الملغاة والشحن غير محسوبين).
        </p>
      </div>

      {summaries.length > 0 && (
        <div className="relative">
          <Search
            className="w-5 h-5 text-[#64748B] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="ابحث في متوسط الأسعار"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم الصنف أو الموديل..."
            className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-12 pe-4 text-base text-[#0F172A] placeholder:text-[#64748B]/75 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>
      )}

      {summaries.length === 0 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#64748B] mb-4">
            <Calculator className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 className="text-xl font-semibold text-[#0F172A]">لسه مفيش أسعار محسوبة</h3>
          <p className="mt-2 text-base text-[#64748B] max-w-md mx-auto">
            سجّل فواتير شراء الأول عشان يظهر متوسط سعر الشراء وآخر سعر لكل صنف.
          </p>
          <button
            type="button"
            onClick={onNewInvoice}
            className="mt-6 min-h-[48px] px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>اشتريت بضاعة</span>
          </button>
        </section>
      )}

      {summaries.length > 0 && filtered.length === 0 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center space-y-4">
          <p className="text-base text-[#64748B]">مفيش نتائج مطابقة للبحث.</p>
          <button
            type="button"
            onClick={() => setSearch('')}
            className="min-h-[44px] px-5 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] cursor-pointer"
          >
            مسح البحث
          </button>
        </section>
      )}

      {filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <article
              key={item.productId}
              className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-4"
            >
              <div>
                <h3 dir="auto" className="text-xl font-semibold text-[#0F172A] text-right">
                  {item.productName}
                </h3>
                {(item.brand || item.category) && (
                  <p className="mt-0.5 text-base text-[#64748B]">
                    {[item.brand, item.category].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#E5E7EB]">
                <div>
                  <div className="text-sm text-[#64748B]">الكمية المشتراة</div>
                  <div className="text-lg font-bold text-[#0F172A] tabular-nums">
                    {item.totalPurchasedQuantity}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-[#64748B]">متوسط السعر</div>
                  <div className="text-lg font-bold text-[#2563EB] tabular-nums">
                    {formatPiasters(item.averageUnitCostPiasters)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-[#64748B]">آخر سعر</div>
                  <div className="text-lg font-bold text-[#0F172A] tabular-nums">
                    {formatPiasters(item.lastUnitCostPiasters)}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
