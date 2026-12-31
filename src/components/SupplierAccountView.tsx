import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Phone,
  MessageCircle,
  Plus,
  Banknote,
  RotateCcw,
  Receipt,
  ChevronLeft,
  Pencil,
  Ban,
  Trash2,
  History,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import type {
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
  SupplierPayment,
} from '../types';
import {
  calculateSupplierOwedPiasters,
  formatIsoDateDisplay,
} from '../utils/invoiceMath';
import { formatPiasters } from '../utils/money';
import { buildTelUrl, buildWhatsAppUrl } from '../utils/phone';
import { formatShortDateAr } from '../utils/validation';

interface SupplierAccountViewProps {
  supplier: Supplier;
  invoices: PurchaseInvoice[];
  payments: SupplierPayment[];
  credits: SupplierCredit[];
  onBack: () => void;
  onNewInvoiceForSupplier: (supplierId: string) => void;
  onOpenNewPayment: (supplierId: string) => void;
  onEditPayment: (payment: SupplierPayment) => void;
  onCancelPayment: (paymentId: string, reason: string) => Promise<string | null>;
  onDeletePayment: (paymentId: string) => Promise<string | null>;
  onOpenNewCredit: (supplierId: string) => void;
  onEditCredit: (credit: SupplierCredit) => void;
  onCancelCredit: (creditId: string, reason: string) => Promise<string | null>;
  onDeleteCredit: (creditId: string) => Promise<string | null>;
  onOpenInvoice: (invoiceId: string) => void;
}

type AccountTab = 'statement' | 'invoices' | 'payments' | 'credits';

interface StatementRow {
  id: string;
  kind: 'invoice' | 'payment' | 'credit';
  date: string;
  createdAt: string;
  title: string;
  subtitle: string;
  amountPiasters: number; // signed effect on owed (+ increases owed, - reduces owed)
  displayAmountPiasters: number;
  cancelled: boolean;
  invoiceId?: string;
}

export function SupplierAccountView({
  supplier,
  invoices,
  payments,
  credits,
  onBack,
  onNewInvoiceForSupplier,
  onOpenNewPayment,
  onEditPayment,
  onCancelPayment,
  onDeletePayment,
  onOpenNewCredit,
  onEditCredit,
  onCancelCredit,
  onDeleteCredit,
  onOpenInvoice,
}: SupplierAccountViewProps) {
  const [tab, setTab] = useState<AccountTab>('statement');
  const [expandedHistoryKey, setExpandedHistoryKey] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{
    kind: 'payment' | 'credit';
    id: string;
    label: string;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'payment' | 'credit';
    id: string;
    label: string;
  } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const supplierInvoices = useMemo(
    () =>
      invoices
        .filter((inv) => inv.supplierId === supplier.id)
        .sort((a, b) => {
          const cmp = b.date.localeCompare(a.date);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        }),
    [invoices, supplier.id]
  );

  const supplierPayments = useMemo(
    () =>
      payments
        .filter((p) => p.supplierId === supplier.id)
        .sort((a, b) => {
          const cmp = b.date.localeCompare(a.date);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        }),
    [payments, supplier.id]
  );

  const supplierCredits = useMemo(
    () =>
      credits
        .filter((c) => c.supplierId === supplier.id)
        .sort((a, b) => {
          const cmp = b.date.localeCompare(a.date);
          return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
        }),
    [credits, supplier.id]
  );

  const owedPiasters = useMemo(
    () => calculateSupplierOwedPiasters(supplier, invoices, payments, credits),
    [supplier, invoices, payments, credits]
  );

  const totals = useMemo(() => {
    const activeInvoices = supplierInvoices
      .filter((i) => i.status === 'active')
      .reduce((acc, i) => acc + i.totalPiasters, 0);
    const activePayments = supplierPayments
      .filter((p) => !p.cancelled)
      .reduce((acc, p) => acc + p.amountPiasters, 0);
    const activeCredits = supplierCredits
      .filter((c) => !c.cancelled)
      .reduce((acc, c) => acc + c.amountPiasters, 0);
    return { activeInvoices, activePayments, activeCredits };
  }, [supplierInvoices, supplierPayments, supplierCredits]);

  const statementRows = useMemo<StatementRow[]>(() => {
    const rows: StatementRow[] = [];

    for (const inv of supplierInvoices) {
      rows.push({
        id: `inv-${inv.id}`,
        kind: 'invoice',
        date: inv.date,
        createdAt: inv.createdAt,
        title: inv.supplierInvoiceNumber
          ? `فاتورة شراء رقم ${inv.supplierInvoiceNumber}`
          : 'فاتورة شراء',
        subtitle: `${inv.items.length} صنف${inv.status === 'cancelled' ? ' · ملغاة' : ''}`,
        amountPiasters: inv.totalPiasters,
        displayAmountPiasters: inv.totalPiasters,
        cancelled: inv.status === 'cancelled',
        invoiceId: inv.id,
      });
    }

    for (const pay of supplierPayments) {
      rows.push({
        id: `pay-${pay.id}`,
        kind: 'payment',
        date: pay.date,
        createdAt: pay.createdAt,
        title: pay.source === 'invoice' ? 'دفعة مع فاتورة شراء' : 'دفعة للمورد',
        subtitle:
          pay.notes ||
          (pay.source === 'invoice' ? 'مسجّلة من داخل الفاتورة' : 'دفعة مستقلة'),
        amountPiasters: -pay.amountPiasters,
        displayAmountPiasters: pay.amountPiasters,
        cancelled: pay.cancelled,
        invoiceId: pay.invoiceId ?? undefined,
      });
    }

    for (const crd of supplierCredits) {
      rows.push({
        id: `crd-${crd.id}`,
        kind: 'credit',
        date: crd.date,
        createdAt: crd.createdAt,
        title: crd.productId ? `خصم ومرتجع: ${crd.productNameSnapshot}` : 'خصم من حساب المورد',
        subtitle: crd.productId && crd.quantity
          ? `${crd.reason} · الكمية المرتجعة: ${crd.quantity}`
          : crd.reason,
        amountPiasters: -crd.amountPiasters,
        displayAmountPiasters: crd.amountPiasters,
        cancelled: crd.cancelled,
      });
    }

    rows.sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
    });
    return rows;
  }, [supplierInvoices, supplierPayments, supplierCredits]);

  const waUrl = buildWhatsAppUrl(supplier.phone);
  const telUrl = buildTelUrl(supplier.phone);

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setActionError(null);
    const err =
      cancelTarget.kind === 'payment'
        ? await onCancelPayment(cancelTarget.id, cancelReason)
        : await onCancelCredit(cancelTarget.id, cancelReason);
    if (err) {
      setActionError(err);
      return;
    }
    setCancelTarget(null);
    setCancelReason('');
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    const err =
      deleteTarget.kind === 'payment'
        ? await onDeletePayment(deleteTarget.id)
        : await onDeleteCredit(deleteTarget.id);
    if (err) {
      setDeleteError(err);
      return;
    }
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] -ms-2 px-2 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
          <span>رجوع للموردين</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#0F172A] break-words">
              {supplier.name}
            </h2>
            {supplier.notes && (
              <p className="mt-1 text-base text-[#64748B]">{supplier.notes}</p>
            )}
          </div>

          {(telUrl || waUrl) && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {telUrl && (
                <a
                  href={telUrl}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] hover:bg-[#F6F8FB] text-[#0F172A] text-base inline-flex items-center gap-2 tabular-nums"
                >
                  <Phone className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                  <span dir="ltr">{supplier.phone}</span>
                </a>
              )}
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#2E7D5B]/30 bg-[#2E7D5B]/5 hover:bg-[#2E7D5B]/10 text-[#2E7D5B] text-base font-medium inline-flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>واتساب</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-base">{actionError}</p>
        </div>
      )}

      {/* Balance Banner */}
      <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 space-y-5">
        <div
          className={`rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
            owedPiasters < 0
              ? 'bg-[#FFF4D6] text-[#7A5200]'
              : owedPiasters === 0
              ? 'bg-[#F6F8FB] border border-[#E5E7EB] text-[#2E7D5B]'
              : 'bg-[#F6F8FB] border border-[#E5E7EB] text-[#0F172A]'
          }`}
        >
          <div className="text-base font-medium">
            {owedPiasters > 0 && 'الباقي عليك للمورد'}
            {owedPiasters < 0 && 'ليك عند المورد'}
            {owedPiasters === 0 && 'الحساب خالص (لا يوجد مستحق)'}
          </div>
          <div className="text-3xl font-bold tabular-nums whitespace-nowrap">
            {formatPiasters(owedPiasters, { absolute: true })}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-sm text-[#64748B]">
              {supplier.openingBalancePiasters < 0
                ? 'رصيد افتتاحي (ليك)'
                : 'رصيد افتتاحي'}
            </div>
            <div className="text-lg font-semibold text-[#0F172A] tabular-nums">
              {formatPiasters(supplier.openingBalancePiasters, { absolute: true })}
            </div>
          </div>
          <div>
            <div className="text-sm text-[#64748B]">إجمالي الفواتير الفعّالة</div>
            <div className="text-lg font-semibold text-[#0F172A] tabular-nums">
              {formatPiasters(totals.activeInvoices)}
            </div>
          </div>
          <div>
            <div className="text-sm text-[#64748B]">إجمالي المدفوعات</div>
            <div className="text-lg font-semibold text-[#2E7D5B] tabular-nums">
              {formatPiasters(totals.activePayments)}
            </div>
          </div>
          <div>
            <div className="text-sm text-[#64748B]">الخصومات والمرتجعات</div>
            <div className="text-lg font-semibold text-[#7A5200] tabular-nums">
              {formatPiasters(totals.activeCredits)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E5E7EB]">
          <button
            type="button"
            onClick={() => onOpenNewPayment(supplier.id)}
            className="min-h-[48px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Banknote className="w-5 h-5" aria-hidden="true" />
            <span>دفعت لمورد</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenNewCredit(supplier.id)}
            className="min-h-[48px] px-4 rounded-xl border border-[#2563EB]/40 bg-[#FFFFFF] hover:bg-[#2563EB]/5 text-[#2563EB] text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" aria-hidden="true" />
            <span>خصم من حساب المورد</span>
          </button>

          <button
            type="button"
            onClick={() => onNewInvoiceForSupplier(supplier.id)}
            className="min-h-[48px] px-4 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] hover:bg-[#F6F8FB] text-[#0F172A] text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-5 h-5 text-[#2563EB]" aria-hidden="true" />
            <span>فاتورة جديدة</span>
          </button>
        </div>
      </section>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="أقسام حساب المورد"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#FFFFFF] border border-[#E5E7EB] rounded-xl"
      >
        {(
          [
            { id: 'statement', label: `كشف الحساب (${statementRows.length})` },
            { id: 'invoices', label: `الفواتير (${supplierInvoices.length})` },
            { id: 'payments', label: `المدفوعات (${supplierPayments.length})` },
            { id: 'credits', label: `الخصومات (${supplierCredits.length})` },
          ] as { id: AccountTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-[44px] px-3 rounded-lg text-base font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#2563EB] text-white'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Statement Tab */}
      {tab === 'statement' && (
        <section className="space-y-3">
          {statementRows.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center text-base text-[#64748B]">
              لسه مفيش حركات مسجّلة على المورد ده (غير الرصيد الافتتاحي إن وجد).
            </div>
          ) : (
            statementRows.map((row) => {
              const clickableInvoice = row.kind === 'invoice' && row.invoiceId;
              const content = (
                <>
                  <div className="min-w-0 space-y-1 text-right">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-base font-semibold ${
                          row.cancelled ? 'text-[#64748B] line-through' : 'text-[#0F172A]'
                        }`}
                      >
                        {row.title}
                      </span>
                      {row.cancelled && (
                        <span className="text-sm font-medium text-[#B3423A] bg-[#B3423A]/10 px-2 py-0.5 rounded-lg">
                          ملغاة
                        </span>
                      )}
                      {!row.cancelled && row.kind === 'payment' && (
                        <span className="text-sm font-medium text-[#2E7D5B] bg-[#2E7D5B]/10 px-2 py-0.5 rounded-lg">
                          دفع
                        </span>
                      )}
                      {!row.cancelled && row.kind === 'credit' && (
                        <span className="text-sm font-medium text-[#7A5200] bg-[#FFF4D6] px-2 py-0.5 rounded-lg">
                          خصم
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-[#64748B]">
                      <span className="tabular-nums">{formatIsoDateDisplay(row.date)}</span>
                      {row.subtitle && ` · ${row.subtitle}`}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div
                      className={`text-lg font-bold tabular-nums whitespace-nowrap ${
                        row.cancelled
                          ? 'text-[#64748B] line-through'
                          : row.kind === 'invoice'
                          ? 'text-[#0F172A]'
                          : 'text-[#2E7D5B]'
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {row.kind === 'invoice' ? '+' : '-'}
                        {formatPiasters(row.displayAmountPiasters, { withCurrency: false })}
                      </span>{' '}
                      ج.م
                    </div>
                    {clickableInvoice && (
                      <ChevronLeft className="w-5 h-5 text-[#64748B]" aria-hidden="true" />
                    )}
                  </div>
                </>
              );

              if (clickableInvoice && row.invoiceId) {
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => onOpenInvoice(row.invoiceId!)}
                    className="w-full bg-[#FFFFFF] border border-[#E5E7EB] hover:border-[#2563EB]/40 rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    {content}
                  </button>
                );
              }
              return (
                <article
                  key={row.id}
                  className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  {content}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* Invoices Tab */}
      {tab === 'invoices' && (
        <section className="space-y-3">
          {supplierInvoices.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center space-y-4">
              <p className="text-base text-[#64748B]">مفيش فواتير شراء للمورد ده لسه.</p>
              <button
                type="button"
                onClick={() => onNewInvoiceForSupplier(supplier.id)}
                className="min-h-[48px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Receipt className="w-5 h-5" aria-hidden="true" />
                <span>فاتورة جديدة</span>
              </button>
            </div>
          ) : (
            supplierInvoices.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => onOpenInvoice(inv.id)}
                className="w-full bg-[#FFFFFF] border border-[#E5E7EB] hover:border-[#2563EB]/40 rounded-2xl p-4 flex items-center justify-between gap-3 text-right cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-[#0F172A]">
                      {inv.supplierInvoiceNumber
                        ? `فاتورة رقم ${inv.supplierInvoiceNumber}`
                        : 'فاتورة شراء'}
                    </span>
                    {inv.status === 'cancelled' && (
                      <span className="text-sm font-medium text-[#64748B] bg-[#F6F8FB] border border-[#E5E7EB] px-2 py-0.5 rounded-lg">
                        ملغاة
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-[#64748B] tabular-nums">
                    {formatIsoDateDisplay(inv.date)} · {inv.items.length} صنف
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className={`text-lg font-bold tabular-nums whitespace-nowrap ${
                      inv.status === 'cancelled'
                        ? 'text-[#64748B] line-through'
                        : 'text-[#0F172A]'
                    }`}
                  >
                    {formatPiasters(inv.totalPiasters)}
                  </div>
                  <ChevronLeft className="w-5 h-5 text-[#64748B]" aria-hidden="true" />
                </div>
              </button>
            ))
          )}
        </section>
      )}

      {/* Payments Tab */}
      {tab === 'payments' && (
        <section className="space-y-3">
          {supplierPayments.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center space-y-4">
              <p className="text-base text-[#64748B]">مفيش مدفوعات مسجّلة للمورد ده لسه.</p>
              <button
                type="button"
                onClick={() => onOpenNewPayment(supplier.id)}
                className="min-h-[48px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Banknote className="w-5 h-5" aria-hidden="true" />
                <span>دفعت لمورد</span>
              </button>
            </div>
          ) : (
            supplierPayments.map((pay) => {
              const historyKey = `pay-${pay.id}`;
              const isExpanded = expandedHistoryKey === historyKey;
              const history = pay.history ?? [];

              return (
                <article
                  key={pay.id}
                  className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-lg font-semibold text-[#0F172A]">
                          {pay.source === 'invoice' ? 'دفعة مع فاتورة شراء' : 'دفعة مستقلة'}
                        </span>
                        {pay.cancelled && (
                          <span className="text-sm font-medium text-[#B3423A] bg-[#B3423A]/10 px-2 py-0.5 rounded-lg">
                            ملغاة
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-[#64748B] tabular-nums">
                        {formatIsoDateDisplay(pay.date)}
                      </div>
                      {pay.notes && (
                        <p className="text-base text-[#64748B]">{pay.notes}</p>
                      )}
                      {pay.cancelled && pay.cancelReason && (
                        <p className="text-sm text-[#B3423A]">سبب الإلغاء: {pay.cancelReason}</p>
                      )}
                    </div>

                    <div
                      className={`text-xl font-bold tabular-nums whitespace-nowrap ${
                        pay.cancelled ? 'text-[#64748B] line-through' : 'text-[#2E7D5B]'
                      }`}
                    >
                      {formatPiasters(pay.amountPiasters)}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center gap-2">
                    {pay.source === 'invoice' && pay.invoiceId ? (
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(pay.invoiceId!)}
                        className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#2563EB] hover:bg-[#F6F8FB] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Receipt className="w-4 h-4" aria-hidden="true" />
                        <span>فتح الفاتورة (التعديل والإلغاء منها)</span>
                      </button>
                    ) : (
                      !pay.cancelled && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditPayment(pay)}
                            className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCancelReason('');
                              setCancelTarget({
                                kind: 'payment',
                                id: pay.id,
                                label: `دفعة بقيمة ${formatPiasters(pay.amountPiasters)}`,
                              });
                            }}
                            className="min-h-[44px] px-4 rounded-xl border border-[#B3423A]/30 text-base font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Ban className="w-4 h-4" aria-hidden="true" />
                            <span>إلغاء الدفعة</span>
                          </button>
                        </>
                      )
                    )}

                    {pay.source === 'manual' && pay.cancelled && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget({
                            kind: 'payment',
                            id: pay.id,
                            label: `دفعة بقيمة ${formatPiasters(pay.amountPiasters)}`,
                          });
                        }}
                        className="min-h-[44px] px-4 rounded-xl border border-[#B3423A]/30 text-base font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>حذف نهائي</span>
                      </button>
                    )}

                    {history.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedHistoryKey(isExpanded ? null : historyKey)}
                        className="min-h-[44px] px-3 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer ms-auto"
                      >
                        <History className="w-4 h-4" aria-hidden="true" />
                        <span>التعديلات السابقة ({history.length})</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>

                  {isExpanded && history.length > 0 && (
                    <div className="rounded-xl bg-[#F6F8FB] border border-[#E5E7EB] p-3.5 space-y-2 text-sm text-[#64748B]">
                      {history.map((ver, idx) => (
                        <div
                          key={`${ver.savedAt}-${idx}`}
                          className={idx > 0 ? 'pt-2 border-t border-[#E5E7EB]' : ''}
                        >
                          <div className="flex items-center justify-between gap-2 text-[#0F172A] font-medium tabular-nums">
                            <span>{formatPiasters(ver.amountPiasters)}</span>
                            <span className="text-[#64748B]">{formatShortDateAr(ver.savedAt)}</span>
                          </div>
                          <div>التاريخ: {formatIsoDateDisplay(ver.date)}</div>
                          {ver.notes && <div>ملاحظات: {ver.notes}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* Credits Tab */}
      {tab === 'credits' && (
        <section className="space-y-3">
          {supplierCredits.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center space-y-4">
              <p className="text-base text-[#64748B]">مفيش خصومات أو مرتجعات مسجّلة للمورد ده لسه.</p>
              <button
                type="button"
                onClick={() => onOpenNewCredit(supplier.id)}
                className="min-h-[48px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" aria-hidden="true" />
                <span>خصم من حساب المورد</span>
              </button>
            </div>
          ) : (
            supplierCredits.map((crd) => {
              const historyKey = `crd-${crd.id}`;
              const isExpanded = expandedHistoryKey === historyKey;
              return (
                <article
                  key={crd.id}
                  className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-lg font-semibold text-[#0F172A]">
                          {crd.reason}
                        </span>
                        {crd.cancelled && (
                          <span className="text-sm font-medium text-[#B3423A] bg-[#B3423A]/10 px-2 py-0.5 rounded-lg">
                            ملغى
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-[#64748B] tabular-nums">
                        {formatIsoDateDisplay(crd.date)}
                      </div>
                      {crd.productId && crd.quantity && (
                        <div className="rounded-lg bg-[#FFF4D6] text-[#7A5200] px-3 py-1.5 text-sm inline-block tabular-nums">
                          مرتجع من المخزن: <span dir="auto">{crd.productNameSnapshot}</span> ·{' '}
                          {crd.quantity} قطعة ×{' '}
                          {formatPiasters(crd.unitCostPiasters ?? Math.round(crd.amountPiasters / crd.quantity))}
                        </div>
                      )}
                      {crd.cancelled && crd.cancelReason && (
                        <p className="text-sm text-[#B3423A]">سبب الإلغاء: {crd.cancelReason}</p>
                      )}
                    </div>

                    <div
                      className={`text-xl font-bold tabular-nums whitespace-nowrap ${
                        crd.cancelled ? 'text-[#64748B] line-through' : 'text-[#7A5200]'
                      }`}
                    >
                      {formatPiasters(crd.amountPiasters)}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center gap-2">
                    {!crd.cancelled && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditCredit(crd)}
                          className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelReason('');
                            setCancelTarget({
                              kind: 'credit',
                              id: crd.id,
                              label: `خصم بقيمة ${formatPiasters(crd.amountPiasters)}`,
                            });
                          }}
                          className="min-h-[44px] px-4 rounded-xl border border-[#B3423A]/30 text-base font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Ban className="w-4 h-4" aria-hidden="true" />
                          <span>إلغاء الخصم</span>
                        </button>
                      </>
                    )}

                    {crd.cancelled && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget({
                            kind: 'credit',
                            id: crd.id,
                            label: `خصم بقيمة ${formatPiasters(crd.amountPiasters)}`,
                          });
                        }}
                        className="min-h-[44px] px-4 rounded-xl border border-[#B3423A]/30 text-base font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>حذف نهائي</span>
                      </button>
                    )}

                    {crd.history.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedHistoryKey(isExpanded ? null : historyKey)}
                        className="min-h-[44px] px-3 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer ms-auto"
                      >
                        <History className="w-4 h-4" aria-hidden="true" />
                        <span>التعديلات السابقة ({crd.history.length})</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>

                  {isExpanded && crd.history.length > 0 && (
                    <div className="rounded-xl bg-[#F6F8FB] border border-[#E5E7EB] p-3.5 space-y-2 text-sm text-[#64748B]">
                      {crd.history.map((ver, idx) => (
                        <div
                          key={`${ver.savedAt}-${idx}`}
                          className={idx > 0 ? 'pt-2 border-t border-[#E5E7EB]' : ''}
                        >
                          <div className="flex items-center justify-between gap-2 text-[#0F172A] font-medium tabular-nums">
                            <span>{formatPiasters(ver.amountPiasters)}</span>
                            <span className="text-[#64748B]">{formatShortDateAr(ver.savedAt)}</span>
                          </div>
                          <div>السبب: {ver.reason}</div>
                          <div>التاريخ: {formatIsoDateDisplay(ver.date)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-entry-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
            <h3 id="delete-entry-title" className="text-xl font-bold text-[#0F172A]">
              حذف نهائي
            </h3>
            <p className="text-base text-[#64748B]">
              هيتم حذف ({deleteTarget.label}) نهائياً ومش هيقدر يرجع.
            </p>
            {deleteError && (
              <div
                role="alert"
                className="rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-base">{deleteError}</p>
              </div>
            )}
            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[48px] flex-1 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="min-h-[48px] flex-1 rounded-xl bg-[#B3423A] hover:bg-[#96362F] text-white text-base font-semibold cursor-pointer"
              >
                حذف نهائي
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-entry-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
            <h3 id="cancel-entry-title" className="text-xl font-bold text-[#0F172A]">
              تأكيد الإلغاء
            </h3>
            <p className="text-base text-[#64748B]">
              هيتم إلغاء ({cancelTarget.label}) مع الاحتفاظ به في السجل للمراجعة. تقدر تحذفه نهائياً بعد كده.
            </p>
            <div>
              <label
                htmlFor="cancel-entry-reason"
                className="block text-base font-medium text-[#0F172A] mb-1.5"
              >
                سبب الإلغاء (اختياري)
              </label>
              <input
                id="cancel-entry-reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="مثال: اتسجل بالغلط"
                className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] px-4 text-base text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="min-h-[48px] flex-1 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="min-h-[48px] flex-1 rounded-xl bg-[#B3423A] hover:bg-[#96362F] text-white text-base font-semibold cursor-pointer"
              >
                تأكيد الإلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
