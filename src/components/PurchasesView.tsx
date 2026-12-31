import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Receipt,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Info,
} from 'lucide-react';
import type { InvoiceDraft, PurchaseInvoice, Supplier } from '../types';
import { formatPiasters } from '../utils/money';
import { formatIsoDateDisplay } from '../utils/invoiceMath';
import { normalizeSearchText } from '../utils/validation';

interface PurchasesViewProps {
  invoices: PurchaseInvoice[];
  suppliers: Supplier[];
  hasDraft: InvoiceDraft | null;
  storageError: string | null;
  onNewInvoice: () => void;
  onOpenInvoice: (invoiceId: string) => void;
}

type StatusFilter = 'active' | 'cancelled' | 'all';

export function PurchasesView({
  invoices,
  suppliers,
  hasDraft,
  storageError,
  onNewInvoice,
  onOpenInvoice,
}: PurchasesViewProps) {
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [showFilters, setShowFilters] = useState(false);

  const activeCount = useMemo(
    () => invoices.filter((i) => i.status === 'active').length,
    [invoices]
  );
  const cancelledCount = useMemo(
    () => invoices.filter((i) => i.status === 'cancelled').length,
    [invoices]
  );

  const hasAdvancedFilter = Boolean(supplierFilter || dateFrom || dateTo);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return invoices
      .filter((inv) => {
        if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
        if (supplierFilter && inv.supplierId !== supplierFilter) return false;
        if (dateFrom && inv.date < dateFrom) return false;
        if (dateTo && inv.date > dateTo) return false;
        if (!q) return true;
        const hitSupplier = normalizeSearchText(inv.supplierNameSnapshot).includes(q);
        const hitNumber = normalizeSearchText(inv.supplierInvoiceNumber).includes(q);
        const hitNotes = normalizeSearchText(inv.notes).includes(q);
        const hitItems = inv.items.some((it) =>
          normalizeSearchText(it.productNameSnapshot).includes(q)
        );
        return hitSupplier || hitNumber || hitNotes || hitItems;
      })
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        if (d !== 0) return d;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [invoices, statusFilter, supplierFilter, dateFrom, dateTo, search]);

  function clearAllFilters() {
    setSearch('');
    setSupplierFilter('');
    setDateFrom('');
    setDateTo('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">المشتريات</h2>
          <p className="text-base text-[#64748B]">
            كل فواتير الشراء مع بحث وفلترة بالمورد والتاريخ.
          </p>
        </div>

        {/* When there are no invoices the empty-state card owns the primary
            CTA (including "resume draft"), so avoid a duplicate button here. */}
        {invoices.length > 0 && (
          <button
            type="button"
            onClick={onNewInvoice}
            className="min-h-[48px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>{hasDraft ? 'كمّل الفاتورة المحفوظة' : 'اشتريت بضاعة'}</span>
          </button>
        )}
      </div>

      {storageError && (
        <div
          role="alert"
          className="rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-base">{storageError}</p>
        </div>
      )}

      {hasDraft && invoices.length > 0 && (
        <div className="rounded-xl bg-[#FFF4D6] px-4 py-3 text-[#7A5200] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-base">عندك فاتورة شراء غير مكتملة محفوظة تلقائيًا على الجهاز.</p>
          </div>
          <button
            type="button"
            onClick={onNewInvoice}
            className="min-h-[44px] px-4 rounded-xl bg-[#FFFFFF] border border-[#7A5200]/30 text-[#7A5200] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            استكمال الفاتورة
          </button>
        </div>
      )}

      {/* Search & filters */}
      {invoices.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-5 h-5 text-[#64748B] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="ابحث في الفواتير"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث بالمورد أو الصنف أو رقم الفاتورة..."
                className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-12 pe-4 text-base text-[#0F172A] placeholder:text-[#64748B]/75 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>

            <button
              type="button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((v) => !v)}
              className={`min-h-[48px] px-4 rounded-xl border text-base font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                hasAdvancedFilter
                  ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                  : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#0F172A]'
              }`}
            >
              <span>تصفية</span>
              {showFilters ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {showFilters && (
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="flt-supplier"
                  className="block text-sm font-medium text-[#64748B] mb-1"
                >
                  المورد
                </label>
                <select
                  id="flt-supplier"
                  value={supplierFilter}
                  onChange={(e) => setSupplierFilter(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-base text-[#0F172A]"
                >
                  <option value="">كل الموردين</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="flt-from"
                  className="block text-sm font-medium text-[#64748B] mb-1"
                >
                  من تاريخ
                </label>
                <input
                  id="flt-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-base text-[#0F172A] tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="flt-to"
                  className="block text-sm font-medium text-[#64748B] mb-1"
                >
                  إلى تاريخ
                </label>
                <input
                  id="flt-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-base text-[#0F172A] tabular-nums"
                />
              </div>
              {hasAdvancedFilter && (
                <div className="sm:col-span-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSupplierFilter('');
                      setDateFrom('');
                      setDateTo('');
                    }}
                    className="min-h-[44px] px-4 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 cursor-pointer"
                  >
                    مسح التصفية
                  </button>
                </div>
              )}
            </div>
          )}

          <div
            role="tablist"
            aria-label="حالة الفواتير"
            className="flex items-center p-1 bg-[#FFFFFF] border border-[#E5E7EB] rounded-xl"
          >
            {[
              { id: 'active' as const, label: `الفعّالة (${activeCount})` },
              { id: 'cancelled' as const, label: `الملغاة (${cancelledCount})` },
              { id: 'all' as const, label: `الكل (${invoices.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`flex-1 min-h-[44px] px-3 rounded-lg text-base font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {invoices.length === 0 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#64748B] mb-4">
            <Receipt className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 className="text-xl font-semibold text-[#0F172A]">لسه مفيش فواتير شراء</h3>
          <p className="mt-2 text-base text-[#64748B] max-w-md mx-auto">
            سجّل أول فاتورة شراء في 3 خطوات بسيطة وهنحسبلك تكلفة كل قطعة ومتوسط الأسعار تلقائيًا.
          </p>
          <button
            type="button"
            onClick={onNewInvoice}
            className="mt-6 min-h-[48px] px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>{hasDraft ? 'كمّل الفاتورة المحفوظة' : 'اشتريت بضاعة'}</span>
          </button>
        </section>
      )}

      {invoices.length > 0 && filtered.length === 0 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center space-y-4">
          <p className="text-base text-[#64748B]">
            {statusFilter === 'cancelled' && cancelledCount === 0
              ? 'مفيش فواتير ملغاة.'
              : 'مفيش فواتير مطابقة للبحث أو التصفية الحالية.'}
          </p>
          {(search || hasAdvancedFilter) && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-[44px] px-5 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
            >
              مسح البحث والتصفية
            </button>
          )}
        </section>
      )}

      {/* Invoice cards */}
      {filtered.length > 0 && (
        <div className="space-y-3">
          {filtered.map((inv) => {
            const isCancelled = inv.status === 'cancelled';
            const totalUnits = inv.items.reduce((acc, it) => acc + it.quantity, 0);
            return (
              <button
                key={inv.id}
                type="button"
                onClick={() => onOpenInvoice(inv.id)}
                className="w-full bg-[#FFFFFF] border border-[#E5E7EB] hover:border-[#2563EB]/40 rounded-2xl p-5 text-right flex items-center justify-between gap-4 transition-colors cursor-pointer"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-[#0F172A] break-words">
                      {inv.supplierNameSnapshot}
                    </h3>
                    {isCancelled && (
                      <span className="inline-flex items-center text-sm font-medium text-[#64748B] bg-[#F6F8FB] border border-[#E5E7EB] px-2.5 py-0.5 rounded-lg whitespace-nowrap">
                        ملغاة
                      </span>
                    )}
                  </div>

                  <p className="text-base text-[#64748B] tabular-nums">
                    {formatIsoDateDisplay(inv.date)}
                    {inv.supplierInvoiceNumber && ` · فاتورة ${inv.supplierInvoiceNumber}`}
                    {` · ${inv.items.length} صنف (${totalUnits} قطعة)`}
                  </p>

                  {inv.shippingReferencePiasters > 0 && (
                    <p className="text-sm text-[#7A5200] tabular-nums">
                      شحن للعلم فقط: {formatPiasters(inv.shippingReferencePiasters)}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-lg font-bold tabular-nums whitespace-nowrap ${
                        isCancelled ? 'text-[#64748B] line-through' : 'text-[#0F172A]'
                      }`}
                    >
                      {formatPiasters(inv.totalPiasters)}
                    </div>
                    {!isCancelled && inv.amountPaidPiasters > 0 && (
                      <div className="text-sm text-[#2E7D5B] tabular-nums whitespace-nowrap">
                        دُفع {formatPiasters(inv.amountPaidPiasters)}
                      </div>
                    )}
                  </div>
                  <ChevronLeft className="w-5 h-5 text-[#64748B]" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
