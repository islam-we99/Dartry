import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Package,
  Tag,
  Percent,
  Check,
  AlertCircle,
  TrendingUp,
  History,
  ChevronLeft,
  Boxes,
  Calculator,
} from 'lucide-react';
import type {
  Product,
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
  SalePriceMode,
} from '../types';
import { buildWarehouseSummaries, formatIsoDateDisplay } from '../utils/invoiceMath';
import {
  formatPiasters,
  normalizeDigits,
  parseEgpToPiasters,
  piastersToInputValue,
} from '../utils/money';
import {
  computeSalePriceFromInput,
  computeSalePricePiasters,
  resolveCostBasisPiasters,
} from '../utils/pricing';
import type { ProductSalePriceInput } from '../db/storage';

interface ProductDetailViewProps {
  product: Product;
  invoices: PurchaseInvoice[];
  products: Product[];
  credits: SupplierCredit[];
  suppliers: Supplier[];
  onBack: () => void;
  onOpenInvoice: (invoiceId: string) => void;
  onSaveSalePrice: (productId: string, pricing: ProductSalePriceInput) => Promise<string | null>;
}

function parsePercent(raw: string): number | null {
  const cleaned = normalizeDigits(raw)
    .trim()
    .replace(/٫/g, '.')
    .replace(/,/g, '');
  if (cleaned === '') return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0 || n > 1000) return null;
  return n;
}

function StatTile({
  label,
  value,
  accent,
  icon: Icon,
}: {
  label: string;
  value: string;
  accent?: string;
  icon: typeof Package;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2 text-[13px] font-bold text-slate-500">
        <Icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
        {label}
      </div>
      <div
        className={`mt-1.5 text-xl font-extrabold tabular-nums sm:text-2xl ${
          accent ?? 'text-slate-900'
        }`}
      >
        {value}
      </div>
    </div>
  );
}

export function ProductDetailView({
  product,
  invoices,
  products,
  credits,
  suppliers,
  onBack,
  onOpenInvoice,
  onSaveSalePrice,
}: ProductDetailViewProps) {
  const summary = useMemo(
    () =>
      buildWarehouseSummaries(invoices, products, credits).find(
        (s) => s.productId === product.id
      ) ?? null,
    [invoices, products, credits, product.id]
  );

  const supplierNameById = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s.name])),
    [suppliers]
  );

  const avgCost = summary?.averageUnitCostPiasters ?? 0;
  const lastCost = summary?.lastUnitCostPiasters ?? 0;
  const basis = resolveCostBasisPiasters(avgCost, lastCost);

  const savedSalePrice = computeSalePricePiasters(product, avgCost, lastCost);

  const [mode, setMode] = useState<SalePriceMode>(product.salePriceMode ?? 'fixed');
  const [fixedText, setFixedText] = useState(
    product.salePricePiasters ? piastersToInputValue(product.salePricePiasters) : ''
  );
  const [percentText, setPercentText] = useState(
    product.salePricePercent !== null && product.salePricePercent !== undefined
      ? String(product.salePricePercent)
      : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  const fixedParsed = fixedText.trim() === '' ? null : parseEgpToPiasters(fixedText);
  const percentParsed = parsePercent(percentText);

  const livePrice = computeSalePriceFromInput({
    mode,
    fixedPiasters: fixedParsed,
    percent: percentParsed,
    costBasisPiasters: basis,
  });

  const liveProfit = livePrice !== null && basis > 0 ? livePrice - basis : null;
  const liveMarginPct =
    livePrice !== null && liveProfit !== null && livePrice > 0
      ? Math.round((liveProfit / livePrice) * 1000) / 10
      : null;

  async function handleSave() {
    setError(null);

    const fixedValue = fixedText.trim() === '' ? null : parseEgpToPiasters(fixedText);
    const percentValue = parsePercent(percentText);

    if (mode === 'fixed') {
      if (fixedValue === null || fixedValue <= 0) {
        setError('اكتب سعر بيع ثابت صحيح أكبر من صفر.');
        return;
      }
    } else {
      if (percentValue === null) {
        setError('اكتب نسبة مئوية صحيحة (من 0 إلى 1000).');
        return;
      }
      if (basis <= 0) {
        setError(
          'النسبة بتتحسب على متوسط تكلفة الشراء، ولازم يكون للصنف فاتورة شراء فعّالة أولًا. ممكن تستخدم القيمة المحددة بدل النسبة.'
        );
        return;
      }
    }

    const payload: ProductSalePriceInput = {
      mode,
      salePricePiasters: fixedValue,
      salePricePercent: percentValue,
    };
    const err = await onSaveSalePrice(product.id, payload);
    if (err) {
      setError(err);
      return;
    }
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2200);
  }

  const history = summary?.history ?? [];
  const metaParts = [product.brand, product.category].filter(Boolean);

  return (
    <div className="space-y-5">
      {/* Back */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] -ms-2 items-center gap-1.5 rounded-xl px-2 text-base font-bold text-brand-700 transition-colors hover:bg-brand-50 cursor-pointer"
      >
        <ArrowRight className="h-5 w-5" aria-hidden="true" />
        <span>رجوع للمخزن</span>
      </button>

      {/* Product header */}
      <section className="dt-card dt-rise flex items-start gap-4 p-5 sm:p-6">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-accent-500 text-white shadow-[0_14px_30px_-12px_rgba(37,99,235,0.8)] sm:h-16 sm:w-16">
          <Package className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 dir="auto" className="break-words text-xl font-extrabold text-slate-900 sm:text-2xl">
              {product.name}
            </h1>
            {product.archived && (
              <span className="rounded-lg bg-warning-bg px-2.5 py-1 text-xs font-extrabold text-warning-ink">
                مؤرشف
              </span>
            )}
          </div>
          {metaParts.length > 0 && (
            <p className="mt-1 text-[15px] font-medium text-slate-500">{metaParts.join(' · ')}</p>
          )}
        </div>
      </section>

      {/* Cost / quantity stats */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          label="إجمالي الكمية المشتراة"
          value={String(summary?.totalPurchasedQuantity ?? 0)}
          icon={Boxes}
        />
        <StatTile
          label="متوسط تكلفة الشراء"
          value={avgCost > 0 ? formatPiasters(avgCost) : '—'}
          accent="text-brand-700"
          icon={Calculator}
        />
        <StatTile
          label="آخر سعر شراء"
          value={lastCost > 0 ? formatPiasters(lastCost) : '—'}
          icon={TrendingUp}
        />
      </section>

      {/* Selling price editor */}
      <section className="dt-card dt-rise overflow-hidden" style={{ animationDelay: '80ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Tag className="h-5 w-5" aria-hidden="true" />
            </span>
            سعر البيع
          </h2>
          <div className="flex items-center gap-2 rounded-full bg-success-bg px-3.5 py-1.5">
            <span className="text-xs font-bold text-success-deep">السعر الحالي</span>
            <span className="text-base font-extrabold text-success-deep tabular-nums">
              {savedSalePrice !== null ? formatPiasters(savedSalePrice) : 'غير محدد'}
            </span>
          </div>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {/* Mode segmented control */}
          <div
            role="tablist"
            aria-label="طريقة تحديد سعر البيع"
            className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'fixed'}
              onClick={() => setMode('fixed')}
              className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl text-[15px] font-extrabold transition-all cursor-pointer ${
                mode === 'fixed'
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Tag className="h-4.5 w-4.5" aria-hidden="true" />
              قيمة محددة
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'percent'}
              onClick={() => setMode('percent')}
              className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl text-[15px] font-extrabold transition-all cursor-pointer ${
                mode === 'percent'
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Percent className="h-4.5 w-4.5" aria-hidden="true" />
              نسبة %
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Input */}
            <div className="space-y-2">
              {mode === 'fixed' ? (
                <>
                  <label htmlFor="sale-fixed" className="block text-sm font-extrabold text-slate-700">
                    سعر البيع للقطعة (ج.م)
                  </label>
                  <div className="relative">
                    <input
                      id="sale-fixed"
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={fixedText}
                      onChange={(e) => setFixedText(e.target.value)}
                      placeholder="مثال: 6500"
                      className="h-[52px] w-full rounded-2xl border border-slate-200 bg-white px-4 pe-14 text-right text-lg font-extrabold text-slate-900 tabular-nums placeholder:font-medium placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-600/15"
                    />
                    <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                      ج.م
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <label htmlFor="sale-percent" className="block text-sm font-extrabold text-slate-700">
                    نسبة الزيادة على التكلفة (%)
                  </label>
                  <div className="relative">
                    <input
                      id="sale-percent"
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={percentText}
                      onChange={(e) => setPercentText(e.target.value)}
                      placeholder="مثال: 20"
                      className="h-[52px] w-full rounded-2xl border border-slate-200 bg-white px-4 pe-12 text-right text-lg font-extrabold text-slate-900 tabular-nums placeholder:font-medium placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-600/15"
                    />
                    <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-lg font-extrabold text-slate-400">
                      %
                    </span>
                  </div>
                  <p className="text-[13px] font-medium leading-relaxed text-slate-500">
                    تُحسب النسبة على متوسط تكلفة الشراء
                    {basis > 0 ? (
                      <>
                        {' '}
                        <span className="font-extrabold text-slate-700 tabular-nums">
                          {formatPiasters(basis)}
                        </span>
                        .
                      </>
                    ) : (
                      <> (غير متوفر حاليًا — سجّل فاتورة شراء أولًا).</>
                    )}
                  </p>
                </>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-danger-deep/25 bg-danger-deep/5 px-3.5 py-2.5 text-sm font-bold text-danger-deep"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* Live result */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50/80 to-accent-500/5 p-4">
              <div>
                <p className="text-[13px] font-extrabold text-brand-700">السعر بعد التطبيق</p>
                <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {livePrice !== null ? formatPiasters(livePrice) : '—'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-lg bg-white/80 px-2.5 py-1 text-xs font-extrabold text-slate-600 tabular-nums">
                  التكلفة: {basis > 0 ? formatPiasters(basis) : '—'}
                </span>
                <span
                  className={`rounded-lg px-2.5 py-1 text-xs font-extrabold tabular-nums ${
                    liveProfit !== null && liveProfit >= 0
                      ? 'bg-success-bg text-success-deep'
                      : 'bg-danger-deep/10 text-danger-deep'
                  }`}
                >
                  ربح القطعة: {liveProfit !== null ? formatPiasters(liveProfit) : '—'}
                </span>
                {liveMarginPct !== null && (
                  <span className="rounded-lg bg-white/80 px-2.5 py-1 text-xs font-extrabold text-brand-700 tabular-nums">
                    هامش الربح: {liveMarginPct}%
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-200 px-6 text-base font-extrabold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
            >
              رجوع
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-brand-600 px-8 text-base font-extrabold text-white shadow-[0_12px_26px_-12px_rgba(37,99,235,0.8)] transition-all hover:bg-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/30 active:scale-[0.99] cursor-pointer"
            >
              {savedFlash ? (
                <>
                  <Check className="h-5 w-5" aria-hidden="true" strokeWidth={3} />
                  تم الحفظ
                </>
              ) : (
                <>
                  <Tag className="h-5 w-5" aria-hidden="true" />
                  حفظ سعر البيع
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Purchase history */}
      <section className="dt-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 p-5 sm:p-6">
          <History className="h-5 w-5 text-brand-600" aria-hidden="true" />
          <h2 className="text-lg font-extrabold text-slate-900">سجل الشراء ({history.length})</h2>
        </div>

        {history.length === 0 ? (
          <p className="p-6 text-center text-[15px] font-medium text-slate-500">
            مفيش عمليات شراء أو مرتجعات مسجلة للصنف ده بعد.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((rec, idx) => {
              const isReturn = rec.entryType === 'return';
              const supName =
                supplierNameById.get(rec.supplierId) ?? rec.supplierName ?? 'مورد';

              if (isReturn) {
                return (
                  <div
                    key={`${rec.creditId ?? 'ret'}-${idx}`}
                    className="flex flex-col gap-2 bg-warning-bg/40 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-extrabold text-warning-ink">
                        مرتجع / خصم — {supName}
                      </p>
                      <p className="mt-0.5 text-[13px] font-medium text-warning-ink/80 tabular-nums">
                        {formatIsoDateDisplay(rec.invoiceDate)} · مرتجع {Math.abs(rec.quantity)} قطعة
                        {rec.reason ? ` · ${rec.reason}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-left tabular-nums">
                      <p className="text-[15px] font-extrabold text-warning-ink whitespace-nowrap">
                        {formatPiasters(rec.finalUnitCostPiasters)} / قطعة
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={`${rec.invoiceId}-${idx}`}
                  type="button"
                  onClick={() => rec.invoiceId && onOpenInvoice(rec.invoiceId)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-right transition-colors hover:bg-slate-50 sm:p-5 cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate text-[15px] font-extrabold text-slate-900">{supName}</p>
                    <p className="truncate text-[13px] font-medium text-slate-500 tabular-nums">
                      {formatIsoDateDisplay(rec.invoiceDate)}
                      {rec.supplierInvoiceNumber ? ` · فاتورة ${rec.supplierInvoiceNumber}` : ''}
                      {` · الكمية: ${rec.quantity}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-left tabular-nums">
                      <p className="text-[15px] font-extrabold text-slate-900 whitespace-nowrap">
                        {formatPiasters(rec.finalUnitCostPiasters)} / قطعة
                      </p>
                      <p className="text-[13px] font-medium text-slate-500 whitespace-nowrap">
                        الإجمالي: {formatPiasters(rec.finalTotalPiasters)}
                      </p>
                    </div>
                    <ChevronLeft className="h-5 w-5 shrink-0 text-slate-300" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
