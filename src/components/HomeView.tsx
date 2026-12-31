import { useMemo, useState } from 'react';
import {
  Plus,
  Banknote,
  ChevronLeft,
  Search,
  X,
  Receipt,
  Wallet,
  FileText,
  Clock,
  CheckCircle2,
  SearchX,
  TrendingUp,
} from 'lucide-react';
import type {
  OwnerProfile,
  Product,
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
  SupplierPayment,
} from '../types';
import { calculateTotalSuppliersBalance } from '../utils/invoiceMath';
import { formatPiasters } from '../utils/money';
import { normalizeSearchText } from '../utils/validation';

interface HomeViewProps {
  owner: OwnerProfile;
  suppliers: Supplier[];
  products: Product[];
  invoices: PurchaseInvoice[];
  payments: SupplierPayment[];
  credits: SupplierCredit[];
  onBuyGoods: () => void;
  onPaySupplier: () => void;
  onOpenInvoice: (invoiceId: string) => void;
  onGoSuppliers: () => void;
  onGoPurchases: () => void;
  onGoWarehouse: () => void;
}

function formatDateNumeric(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

function StatCard({
  label,
  value,
  icon: Icon,
  iconClass,
  delay = 0,
}: {
  label: string;
  value: string;
  icon: typeof FileText;
  iconClass: string;
  delay?: number;
}) {
  return (
    <div
      className="dt-card dt-rise flex items-center gap-4 p-5 transition-transform duration-200 hover:-translate-y-0.5"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${iconClass}`}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-500">{label}</p>
        <p className="mt-0.5 truncate text-xl font-extrabold tracking-tight text-slate-900 tabular-nums sm:text-2xl">
          {value}
        </p>
      </div>
    </div>
  );
}

export function HomeView({
  owner,
  suppliers,
  products: _products,
  invoices,
  payments,
  credits,
  onBuyGoods,
  onPaySupplier,
  onOpenInvoice,
  onGoSuppliers,
  onGoPurchases,
  onGoWarehouse: _onGoWarehouse,
}: HomeViewProps) {
  const [invoiceQuery, setInvoiceQuery] = useState('');

  const balance = useMemo(
    () => calculateTotalSuppliersBalance(suppliers, invoices, payments, credits),
    [suppliers, invoices, payments, credits]
  );

  const activeInvoices = useMemo(
    () => invoices.filter((inv) => inv.status === 'active'),
    [invoices]
  );

  const sortedInvoices = useMemo(
    () =>
      activeInvoices.slice().sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
      }),
    [activeInvoices]
  );

  // ---- Dashboard metrics (all derived from real local data) ----
  const totalAllInvoices = useMemo(
    () => activeInvoices.reduce((sum, inv) => sum + inv.totalPiasters, 0),
    [activeInvoices]
  );

  const totalOutstandingOnInvoices = useMemo(
    () =>
      activeInvoices.reduce(
        (sum, inv) => sum + Math.max(0, inv.totalPiasters - inv.amountPaidPiasters),
        0
      ),
    [activeInvoices]
  );

  const recentPaymentsTotal = useMemo(() => {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    return payments
      .filter((p) => !p.cancelled && p.date >= cutoff)
      .reduce((sum, p) => sum + p.amountPiasters, 0);
  }, [payments]);

  const visibleInvoices = useMemo(() => {
    const q = normalizeSearchText(invoiceQuery);
    if (!q) return sortedInvoices.slice(0, 5);
    return sortedInvoices
      .filter(
        (inv) =>
          normalizeSearchText(inv.supplierNameSnapshot).includes(q) ||
          normalizeSearchText(inv.supplierInvoiceNumber || '').includes(q)
      )
      .slice(0, 8);
  }, [invoiceQuery, sortedInvoices]);

  const isSearching = invoiceQuery.trim().length > 0;

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* ============ Greeting + primary actions ============ */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[32px] sm:leading-[1.25]">
            أهلاً بك يا{' '}
            <span dir="auto" className="inline-block">
              {owner.name}!
            </span>
          </h1>
          <p className="mt-1.5 text-[15px] font-medium text-slate-500 sm:text-base">
            إليك نظرة سريعة على حسابك اليوم.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={onBuyGoods}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-6 text-base font-extrabold text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.7)] transition-all hover:bg-brand-700 hover:shadow-[0_14px_28px_-10px_rgba(29,78,216,0.75)] focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/30 active:scale-[0.99] cursor-pointer sm:w-auto"
          >
            <Plus className="h-5 w-5" aria-hidden="true" strokeWidth={2.6} />
            <span>اشتريت بضاعة</span>
          </button>
          <button
            type="button"
            onClick={onPaySupplier}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-6 text-base font-extrabold text-slate-700 transition-colors hover:border-brand-200 hover:bg-brand-50/60 hover:text-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/20 active:scale-[0.99] cursor-pointer sm:w-auto"
          >
            <Banknote className="h-5 w-5" aria-hidden="true" />
            <span>دفوعات الموردين</span>
          </button>
        </div>
      </div>

      {/* ============ Hero KPI: total owed to suppliers ============ */}
      <section className="dt-card dt-rise relative overflow-hidden p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -start-20 h-72 w-72 rounded-full bg-brand-500/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -end-16 h-72 w-72 rounded-full bg-accent-500/12 blur-3xl"
        />

        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-500 sm:text-base">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </span>
              إجمالي المستحق للموردين
            </div>

            <p className="mt-3 text-[40px] font-extrabold leading-none tracking-tight text-slate-900 tabular-nums sm:text-[56px]">
              {formatPiasters(balance.totalOwedToSuppliersPiasters)}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-bg px-3 py-1.5 text-xs font-extrabold text-success-deep sm:text-sm">
                <span className="dt-dot-live h-2 w-2 rounded-full bg-success" />
                محدث الآن
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-bg/70 px-3 py-1.5 text-xs font-extrabold text-success-deep sm:text-sm">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                نشط
              </span>
              {balance.totalCreditWithSuppliersPiasters > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-bg px-3 py-1.5 text-xs font-extrabold text-warning-ink sm:text-sm tabular-nums">
                  ليك عند الموردين: {formatPiasters(balance.totalCreditWithSuppliersPiasters)}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4 md:flex-col md:items-stretch">
            <span className="hidden h-20 w-20 items-center justify-center rounded-[28px] bg-gradient-to-br from-brand-600 via-brand-500 to-accent-500 text-white shadow-[0_18px_40px_-14px_rgba(37,99,235,0.8)] md:flex">
              <TrendingUp className="h-10 w-10" aria-hidden="true" />
            </span>
            <button
              type="button"
              onClick={onGoSuppliers}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-5 text-sm font-extrabold text-brand-700 shadow-sm transition-all hover:border-brand-300 hover:bg-brand-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/20 cursor-pointer"
            >
              <span>عرض الموردين</span>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* ============ Three summary stat cards ============ */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard
          label="كل الفواتير"
          value={formatPiasters(totalAllInvoices)}
          icon={FileText}
          iconClass="bg-brand-50 text-brand-600"
          delay={60}
        />
        <StatCard
          label="الفواتير المستحقة"
          value={formatPiasters(totalOutstandingOnInvoices)}
          icon={Clock}
          iconClass="bg-warning-bg text-warning-ink"
          delay={120}
        />
        <StatCard
          label="المدفوعات الأخيرة"
          value={formatPiasters(recentPaymentsTotal)}
          icon={Banknote}
          iconClass="bg-success-bg text-success-deep"
          delay={180}
        />
      </section>

      {/* ============ Last 5 invoices ============ */}
      <section className="dt-card dt-rise overflow-hidden" style={{ animationDelay: '220ms' }}>
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
              <Receipt className="h-5 w-5 text-brand-600" aria-hidden="true" />
              آخر 5 فواتير
            </h2>
            <button
              type="button"
              onClick={onGoPurchases}
              className="inline-flex min-h-[40px] items-center gap-0.5 rounded-lg px-2 text-sm font-extrabold text-brand-700 transition-colors hover:bg-brand-50 cursor-pointer lg:hidden"
            >
              عرض الكل
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={invoiceQuery}
                onChange={(e) => setInvoiceQuery(e.target.value)}
                placeholder="ابحث في آخر الفواتير..."
                aria-label="بحث في الفواتير"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/90 ps-10 pe-9 text-sm font-medium text-slate-800 placeholder:font-normal placeholder:text-slate-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-600/10"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => setInvoiceQuery('')}
                  aria-label="مسح البحث"
                  className="absolute end-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onGoPurchases}
              className="hidden min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-3 text-sm font-extrabold text-brand-700 transition-colors hover:bg-brand-50 cursor-pointer lg:inline-flex"
            >
              عرض الكل
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* States */}
        {sortedInvoices.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-100 text-slate-400">
              <Receipt className="h-8 w-8" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">لسه مفيش فواتير شراء</h3>
            <p className="mx-auto mt-1.5 max-w-md text-[15px] text-slate-500">
              اضغط «اشتريت بضاعة» عشان تسجّل أول فاتورة شراء وهتظهر هنا على طول.
            </p>
            <button
              type="button"
              onClick={onBuyGoods}
              className="mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-brand-600 px-6 text-base font-extrabold text-white transition-colors hover:bg-brand-700 cursor-pointer"
            >
              <Plus className="h-5 w-5" aria-hidden="true" strokeWidth={2.6} />
              تسجيل أول فاتورة
            </button>
          </div>
        ) : visibleInvoices.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-100 text-slate-400">
              <SearchX className="h-8 w-8" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">مفيش فاتورة مطابقة للبحث</h3>
            <p className="mt-1.5 text-[15px] text-slate-500">
              مفيش نتائج لـ «{invoiceQuery.trim()}». جرّب اسم المورد أو رقم الفاتورة.
            </p>
            <button
              type="button"
              onClick={() => setInvoiceQuery('')}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 px-5 text-sm font-extrabold text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer"
            >
              مسح البحث
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visibleInvoices.map((inv) => (
              <li key={inv.id}>
                <button
                  type="button"
                  onClick={() => onOpenInvoice(inv.id)}
                  className="group flex w-full items-center gap-3 px-4 py-4 text-right transition-colors hover:bg-slate-50/80 focus:outline-none focus-visible:bg-brand-50/50 sm:gap-4 sm:px-6"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-accent-500/10 text-base font-extrabold text-brand-700 sm:h-12 sm:w-12">
                    {inv.supplierNameSnapshot.trim().charAt(0) || 'ف'}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-extrabold text-slate-900 sm:text-base">
                      {inv.supplierNameSnapshot}
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] font-medium text-slate-500 tabular-nums">
                      {inv.items.length} صنف · {formatDateNumeric(inv.date)}
                      {inv.supplierInvoiceNumber ? ` · فاتورة ${inv.supplierInvoiceNumber}` : ''}
                    </span>
                  </span>

                  <span className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                    <span className="whitespace-nowrap text-base font-extrabold text-slate-900 tabular-nums sm:text-lg">
                      {formatPiasters(inv.totalPiasters)}
                    </span>
                    <ChevronLeft
                      className="h-5 w-5 text-slate-300 transition-transform group-hover:-translate-x-0.5 group-hover:text-brand-500"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
