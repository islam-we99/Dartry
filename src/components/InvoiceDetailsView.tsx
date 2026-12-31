import { useState } from 'react';
import {
  ArrowRight,
  Pencil,
  Ban,
  History,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  X,
  Trash2,
} from 'lucide-react';
import type { PurchaseInvoice } from '../types';
import { formatPiasters } from '../utils/money';
import { formatIsoDateDisplay } from '../utils/invoiceMath';
import { formatShortDateAr } from '../utils/validation';

interface InvoiceDetailsViewProps {
  invoice: PurchaseInvoice;
  onBack: () => void;
  onEdit: (invoice: PurchaseInvoice) => void;
  onCancelInvoice: (invoiceId: string, reason: string) => Promise<string | null>;
  onDeleteInvoice: (invoiceId: string) => Promise<string | null>;
}

export function InvoiceDetailsView({
  invoice,
  onBack,
  onEdit,
  onCancelInvoice,
  onDeleteInvoice,
}: InvoiceDetailsViewProps) {
  const [showHistory, setShowHistory] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isCancelled = invoice.status === 'cancelled';

  async function handleConfirmCancel() {
    setCancelError(null);
    const err = await onCancelInvoice(invoice.id, cancelReason);
    if (err) {
      setCancelError(err);
      return;
    }
    setCancelOpen(false);
    setCancelReason('');
  }

  async function handleConfirmDelete() {
    setDeleteError(null);
    const err = await onDeleteInvoice(invoice.id);
    if (err) {
      setDeleteError(err);
      return;
    }
    setDeleteOpen(false);
  }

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">
            تفاصيل الفاتورة
          </h2>
          {isCancelled && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#F6F8FB] border border-[#E5E7EB] text-[#64748B] text-sm font-medium whitespace-nowrap">
              ملغاة
            </span>
          )}
        </div>
      </div>

      {/* Main summary card */}
      <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold text-[#0F172A]">
              {invoice.supplierNameSnapshot}
            </h3>
            <p className="mt-1 text-base text-[#64748B] tabular-nums">
              التاريخ: {formatIsoDateDisplay(invoice.date)}
              {invoice.supplierInvoiceNumber &&
                ` · رقم فاتورة المورد: ${invoice.supplierInvoiceNumber}`}
              {invoice.version > 1 && ` · نسخة ${invoice.version}`}
            </p>
          </div>
          <div className="text-right">
            <div className="text-sm text-[#64748B]">إجمالي الفاتورة</div>
            <div
              className={`text-2xl font-bold tabular-nums ${
                isCancelled ? 'text-[#64748B] line-through' : 'text-[#0F172A]'
              }`}
            >
              {formatPiasters(invoice.totalPiasters)}
            </div>
          </div>
        </div>

        {isCancelled && invoice.cancelReason && (
          <p className="text-sm text-[#64748B]">
            سبب الإلغاء: {invoice.cancelReason}
          </p>
        )}

        {!isCancelled && (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => onEdit(invoice)}
              className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-2 cursor-pointer"
            >
              <Pencil className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
              <span>تعديل الفاتورة</span>
            </button>
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="min-h-[44px] px-4 rounded-xl border border-[#B3423A]/30 text-base font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-2 cursor-pointer"
            >
              <Ban className="w-4 h-4" aria-hidden="true" />
              <span>إلغاء الفاتورة</span>
            </button>
          </div>
        )}

        {isCancelled && (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="min-h-[44px] px-4 rounded-xl border border-[#B3423A]/30 text-base font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>حذف نهائي</span>
            </button>
          </div>
        )}
      </section>

      {/* Items breakdown */}
      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-[#0F172A]">الأصناف وتكلفة كل قطعة</h3>
        {invoice.items.map((line) => (
          <article
            key={line.id}
            className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-2"
          >
            <div className="flex items-start justify-between gap-3">
              <div dir="auto" className="text-lg font-semibold text-[#0F172A] text-right">
                {line.productNameSnapshot}
              </div>
              <div className="text-base font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                {formatPiasters(line.finalTotalPiasters)}
              </div>
            </div>
            <div className="text-base text-[#64748B] tabular-nums">
              الكمية: {line.quantity} × {formatPiasters(line.unitPricePiasters)} ={' '}
              {formatPiasters(line.lineValuePiasters)}
            </div>
            {(line.discountSharePiasters > 0 || line.taxSharePiasters > 0) && (
              <div className="text-sm text-[#64748B] tabular-nums">
                {line.discountSharePiasters > 0 &&
                  `نصيب الخصم: -${formatPiasters(line.discountSharePiasters)}`}
                {line.discountSharePiasters > 0 && line.taxSharePiasters > 0 && ' · '}
                {line.taxSharePiasters > 0 &&
                  `نصيب الضريبة: +${formatPiasters(line.taxSharePiasters)}`}
              </div>
            )}
            <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-base">
              <span className="text-[#64748B]">التكلفة النهائية للقطعة</span>
              <span className="font-bold text-[#2563EB] tabular-nums">
                {formatPiasters(line.finalUnitCostPiasters)}
              </span>
            </div>
          </article>
        ))}
      </section>

      {/* Totals */}
      <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-3 text-base">
        <div className="flex items-center justify-between">
          <span className="text-[#64748B]">إجمالي الأصناف</span>
          <span className="tabular-nums text-[#0F172A]">
            {formatPiasters(invoice.itemsTotalPiasters)}
          </span>
        </div>
        {invoice.discountPiasters > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-[#64748B]">
              الخصم
              {invoice.discountMode === 'percent' ? ` (${invoice.discountValue}%)` : ''}
            </span>
            <span className="tabular-nums text-[#2E7D5B]">
              -{formatPiasters(invoice.discountPiasters)}
            </span>
          </div>
        )}
        {invoice.taxPiasters > 0 && (
          <div className="flex items-center justify-between">
            <span className="text-[#64748B]">
              الضريبة
              {invoice.taxMode === 'percent' ? ` (${invoice.taxValue}%)` : ''}
            </span>
            <span className="tabular-nums text-[#0F172A]">
              +{formatPiasters(invoice.taxPiasters)}
            </span>
          </div>
        )}
        <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between font-bold text-lg text-[#0F172A]">
          <span>الإجمالي النهائي</span>
          <span className="tabular-nums">{formatPiasters(invoice.totalPiasters)}</span>
        </div>

        {invoice.shippingReferencePiasters > 0 && (
          <div className="rounded-xl bg-[#FFF4D6] px-4 py-3 text-[#7A5200] flex items-center justify-between gap-2">
            <span>الشحن (للعلم فقط - لا يدخل في الإجمالي)</span>
            <span className="font-semibold tabular-nums whitespace-nowrap">
              {formatPiasters(invoice.shippingReferencePiasters)}
            </span>
          </div>
        )}

        {invoice.amountPaidPiasters > 0 && (
          <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between">
            <span className="text-[#64748B]">المدفوع مع الفاتورة (سُجّل كدفعة للمورد)</span>
            <span className="font-semibold text-[#2E7D5B] tabular-nums">
              {formatPiasters(invoice.amountPaidPiasters)}
            </span>
          </div>
        )}

        {invoice.notes && (
          <div className="pt-3 border-t border-[#E5E7EB] text-[#64748B]">
            ملاحظات: {invoice.notes}
          </div>
        )}
      </section>

      {invoice.photoDataUrl && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-3">
          <h3 className="text-lg font-semibold text-[#0F172A]">صورة الفاتورة</h3>
          <img
            src={invoice.photoDataUrl}
            alt="صورة الفاتورة"
            className="w-full max-h-[520px] object-contain rounded-xl border border-[#E5E7EB] bg-[#F6F8FB]"
          />
        </section>
      )}

      {/* Previous versions */}
      {invoice.history.length > 0 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5">
          <button
            type="button"
            aria-expanded={showHistory}
            onClick={() => setShowHistory((v) => !v)}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 text-lg font-semibold text-[#2563EB] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <History className="w-5 h-5" aria-hidden="true" />
              <span>التعديلات السابقة ({invoice.history.length})</span>
            </span>
            {showHistory ? (
              <ChevronUp className="w-5 h-5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          {showHistory && (
            <div className="mt-4 pt-4 border-t border-[#E5E7EB] space-y-4">
              {invoice.history.map((ver, idx) => (
                <div
                  key={`${ver.savedAt}-${idx}`}
                  className={idx > 0 ? 'pt-3 border-t border-[#E5E7EB]' : ''}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-base font-semibold text-[#0F172A]">
                    <span>{ver.supplierNameSnapshot}</span>
                    <span className="tabular-nums text-sm text-[#64748B]">
                      حُفظت في {formatShortDateAr(ver.savedAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-base text-[#64748B] tabular-nums">
                    التاريخ: {formatIsoDateDisplay(ver.date)} · الإجمالي:{' '}
                    {formatPiasters(ver.totalPiasters)} · المدفوع:{' '}
                    {formatPiasters(ver.amountPaidPiasters)}
                  </div>
                  <ul className="mt-2 space-y-1 text-sm text-[#64748B] tabular-nums">
                    {ver.items.map((it) => (
                      <li key={`${ver.savedAt}-${it.id}`}>
                        {it.productNameSnapshot}: {it.quantity} ×{' '}
                        {formatPiasters(it.finalUnitCostPiasters)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Cancel confirmation dialog */}
      {cancelOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-inv-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 id="cancel-inv-title" className="text-xl font-bold text-[#0F172A]">
                إلغاء الفاتورة؟
              </h3>
              <button
                type="button"
                onClick={() => setCancelOpen(false)}
                className="min-h-[44px] px-3 rounded-xl text-base text-[#64748B] hover:bg-[#F6F8FB] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                <span>إغلاق</span>
              </button>
            </div>

            <p className="text-base text-[#64748B] leading-relaxed">
              الفاتورة مش هتتمسح وهتفضل محفوظة للرجوع ليها، لكن هتتشال من المخزن ومتوسط الأسعار وحساب المورد (وكمان أي دفعة اتسجلت معاها).
            </p>

            {cancelError && (
              <div
                role="alert"
                className="rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-2"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-base">{cancelError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="cancel-reason"
                className="block text-base font-medium text-[#0F172A] mb-1.5"
              >
                سبب الإلغاء (اختياري)
              </label>
              <input
                id="cancel-reason"
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="مثال: فاتورة اتسجلت بالغلط"
                className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] px-4 text-base text-[#0F172A]"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCancelOpen(false)}
                className="min-h-[48px] flex-1 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] cursor-pointer"
              >
                رجوع
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="min-h-[48px] flex-1 rounded-xl bg-[#B3423A] hover:bg-[#96352E] text-white text-base font-semibold cursor-pointer"
              >
                تأكيد الإلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent delete confirmation dialog */}
      {deleteOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-inv-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 id="delete-inv-title" className="text-xl font-bold text-[#0F172A]">
                حذف الفاتورة نهائياً؟
              </h3>
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="min-h-[44px] px-3 rounded-xl text-base text-[#64748B] hover:bg-[#F6F8FB] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                <span>إغلاق</span>
              </button>
            </div>

            <p className="text-base text-[#64748B] leading-relaxed">
              الفاتورة هتتمسح خالص ومش هينفع ترجعها تاني. وهتتمسح كمان الدفعة المرتبطة بيها إن وجدت. الخطوة دي مش ليها تراجع.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-2"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-base">{deleteError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="min-h-[48px] flex-1 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] cursor-pointer"
              >
                رجوع
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="min-h-[48px] flex-1 rounded-xl bg-[#B3423A] hover:bg-[#96352E] text-white text-base font-semibold cursor-pointer"
              >
                تأكيد الحذف النهائي
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
