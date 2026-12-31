import { useMemo, useState } from 'react';
import {
  Search,
  Package,
  Calculator,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Plus,
  Tag,
} from 'lucide-react';
import type {
  Product,
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
} from '../types';
import { buildWarehouseSummaries, formatIsoDateDisplay } from '../utils/invoiceMath';
import { formatPiasters } from '../utils/money';
import { normalizeSearchText } from '../utils/validation';
import { computeSalePricePiasters } from '../utils/pricing';

interface WarehouseViewProps {
  invoices: PurchaseInvoice[];
  products: Product[];
  credits: SupplierCredit[];
  suppliers: Supplier[];
  onOpenAverages: () => void;
  onOpenInvoice: (invoiceId: string) => void;
  onOpenProduct: (productId: string) => void;
  onNewInvoice: () => void;
}

export function WarehouseView({
  invoices,
  products,
  credits,
  suppliers,
  onOpenAverages,
  onOpenInvoice,
  onOpenProduct,
  onNewInvoice,
}: WarehouseViewProps) {
  const [search, setSearch] = useState('');
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);

  const supplierNameById = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s.name])),
    [suppliers]
  );

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">المخزن</h2>
          <p className="text-base text-[#64748B]">
            الكمية المشتراة وآخر سعر وسجل الشراء لكل صنف من الفواتير الفعّالة.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAverages}
          className="min-h-[48px] px-5 rounded-xl border border-[#2563EB]/40 bg-[#FFFFFF] hover:bg-[#2563EB]/5 text-[#2563EB] text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Calculator className="w-5 h-5" aria-hidden="true" />
          <span>متوسط أسعار الشراء</span>
        </button>
      </div>

      {summaries.length > 0 && (
        <div className="relative">
          <Search
            className="w-5 h-5 text-[#64748B] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="ابحث في المخزن"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم الصنف أو الموديل أو الماركة..."
            className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-12 pe-4 text-base text-[#0F172A] placeholder:text-[#64748B]/75 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>
      )}

      {summaries.length === 0 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#64748B] mb-4">
            <Package className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 className="text-xl font-semibold text-[#0F172A]">لسه مفيش أصناف مشتراة</h3>
          <p className="mt-2 text-base text-[#64748B] max-w-md mx-auto">
            أول ما تسجّل فاتورة شراء هيظهر هنا كل صنف مع الكمية المشتراة وآخر سعر وتاريخ الشراء.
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
          <p className="text-base text-[#64748B]">
            مفيش نتائج مطابقة للبحث. جرّب كلمة تانية.
          </p>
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
        <div className="space-y-4">
          {filtered.map((item) => {
            const isExpanded = expandedProductId === item.productId;
            const metaParts = [item.brand, item.category].filter(Boolean);
            const product = productById.get(item.productId);
            const salePrice = product
              ? computeSalePricePiasters(
                  product,
                  item.averageUnitCostPiasters,
                  item.lastUnitCostPiasters
                )
              : null;
            return (
              <article
                key={item.productId}
                className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <h3 dir="auto" className="text-xl font-semibold text-[#0F172A] text-right">
                      {item.productName}
                    </h3>
                    {metaParts.length > 0 && (
                      <p className="mt-0.5 text-base text-[#64748B]">
                        {metaParts.join(' · ')}
                      </p>
                    )}
                    {salePrice !== null && (
                      <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-sm font-extrabold text-[#2E7D5B] tabular-nums">
                        <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                        سعر البيع: {formatPiasters(salePrice)}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4 sm:gap-6 pt-2 sm:pt-0">
                    <div>
                      <div className="text-sm text-[#64748B]">الكمية المشتراة</div>
                      <div className="text-xl font-bold text-[#0F172A] tabular-nums">
                        {item.totalPurchasedQuantity}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-[#64748B]">آخر سعر</div>
                      <div className="text-xl font-bold text-[#2563EB] tabular-nums whitespace-nowrap">
                        {formatPiasters(item.lastUnitCostPiasters)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item.productId)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/5 px-4 text-sm font-extrabold text-[#1D4ED8] transition-colors hover:bg-[#2563EB]/10 cursor-pointer"
                  >
                    <Tag className="h-4 w-4" aria-hidden="true" />
                    <span>كارت الصنف وتسعير البيع</span>
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="pt-3 border-t border-[#E5E7EB]">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedProductId(isExpanded ? null : item.productId)
                    }
                    className="min-h-[44px] w-full flex items-center justify-between gap-2 text-base font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                  >
                    <span>سجل الشراء الكامل ({item.purchaseCount})</span>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-5 h-5" aria-hidden="true" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="mt-3 space-y-2.5">
                      {item.history.map((rec, idx) => {
                        if (rec.entryType === 'return') {
                          const supName =
                            supplierNameById.get(rec.supplierId) ?? rec.supplierName ?? 'مورد';
                          return (
                            <div
                              key={`${rec.creditId ?? 'ret'}-${idx}`}
                              className="w-full rounded-xl bg-[#FFF4D6] border border-[#7A5200]/20 p-4 text-right flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="text-base font-semibold text-[#7A5200]">
                                  مرتجع / خصم — {supName}
                                </div>
                                <div className="text-sm text-[#7A5200] tabular-nums">
                                  {formatIsoDateDisplay(rec.invoiceDate)}
                                  {` · مرتجع ${Math.abs(rec.quantity)} قطعة`}
                                  {rec.reason ? ` · ${rec.reason}` : ''}
                                </div>
                              </div>

                              <div className="text-right tabular-nums shrink-0">
                                <div className="text-base font-bold text-[#7A5200] whitespace-nowrap">
                                  {formatPiasters(rec.finalUnitCostPiasters)} / قطعة
                                </div>
                                <div className="text-sm text-[#7A5200] whitespace-nowrap">
                                  خصم من الإجمالي:{' '}
                                  {formatPiasters(Math.abs(rec.finalTotalPiasters))}
                                </div>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={`${rec.invoiceId}-${idx}`}
                            type="button"
                            onClick={() => onOpenInvoice(rec.invoiceId)}
                            className="w-full rounded-xl bg-[#F6F8FB] border border-[#E5E7EB] hover:border-[#2563EB]/40 p-4 text-right flex items-center justify-between gap-3 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="text-base font-semibold text-[#0F172A]">
                                {rec.supplierName}
                              </div>
                              <div className="text-sm text-[#64748B] tabular-nums">
                                {formatIsoDateDisplay(rec.invoiceDate)}
                                {rec.supplierInvoiceNumber &&
                                  ` · فاتورة ${rec.supplierInvoiceNumber}`}
                                {` · الكمية: ${rec.quantity}`}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right tabular-nums">
                                <div className="text-base font-bold text-[#0F172A] whitespace-nowrap">
                                  {formatPiasters(rec.finalUnitCostPiasters)} / قطعة
                                </div>
                                <div className="text-sm text-[#64748B] whitespace-nowrap">
                                  الإجمالي: {formatPiasters(rec.finalTotalPiasters)}
                                </div>
                              </div>
                              <ChevronLeft className="w-5 h-5 text-[#64748B]" aria-hidden="true" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
