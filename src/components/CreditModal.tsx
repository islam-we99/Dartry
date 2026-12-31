import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  X,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Calculator,
} from 'lucide-react';
import type {
  Product,
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
} from '../types';
import {
  formatPiasters,
  parseEgpToPiasters,
  piastersToInputValue,
} from '../utils/money';
import {
  buildWarehouseSummaries,
  calculateReturnableQuantity,
  getTodayIsoDate,
} from '../utils/invoiceMath';
import { normalizeDigits } from '../utils/money';

interface CreditModalProps {
  open: boolean;
  suppliers: Supplier[];
  products: Product[];
  invoices: PurchaseInvoice[];
  credits: SupplierCredit[];
  editingCredit: SupplierCredit | null;
  defaultSupplierId?: string;
  lockSupplier?: boolean;
  onSave: (
    payload: {
      supplierId: string;
      date: string;
      amountPiasters: number;
      reason: string;
      productId: string | null;
      productNameSnapshot: string;
      quantity: number | null;
      unitCostPiasters: number | null;
    },
    editingId: string | null
  ) => Promise<string | null>;
  onClose: () => void;
}

export function CreditModal({
  open,
  suppliers,
  products,
  invoices,
  credits,
  editingCredit,
  defaultSupplierId,
  lockSupplier = false,
  onSave,
  onClose,
}: CreditModalProps) {
  const [supplierId, setSupplierId] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [amountText, setAmountText] = useState('');
  const [reason, setReason] = useState('');
  const [showExtra, setShowExtra] = useState(false);

  const [hasReturnedItem, setHasReturnedItem] = useState(false);
  const [productId, setProductId] = useState('');
  const [quantityText, setQuantityText] = useState('');
  const [unitCostText, setUnitCostText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const selectableSuppliers = suppliers.filter(
    (s) => !s.archived || s.id === editingCredit?.supplierId || s.id === defaultSupplierId
  );

  const summaries = useMemo(
    () => buildWarehouseSummaries(invoices, products, credits),
    [invoices, products, credits]
  );

  // Max pieces that can still be returned to the selected supplier
  const availableReturnQty = useMemo(
    () =>
      productId
        ? calculateReturnableQuantity(
            productId,
            supplierId,
            invoices,
            credits,
            editingCredit?.id
          )
        : 0,
    [productId, supplierId, invoices, credits, editingCredit?.id]
  );

  const selectableProducts = useMemo(() => {
    const active = products.filter(
      (p) => !p.archived || p.id === editingCredit?.productId
    );
    return active;
  }, [products, editingCredit]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingCredit) {
      setSupplierId(editingCredit.supplierId);
      setDate(editingCredit.date);
      setAmountText(piastersToInputValue(editingCredit.amountPiasters));
      setReason(editingCredit.reason);
      const isReturn = Boolean(editingCredit.productId && editingCredit.quantity);
      setHasReturnedItem(isReturn);
      setShowExtra(isReturn);
      setProductId(editingCredit.productId ?? '');
      setQuantityText(editingCredit.quantity ? String(editingCredit.quantity) : '');
      setUnitCostText(
        editingCredit.unitCostPiasters !== null
          ? piastersToInputValue(editingCredit.unitCostPiasters)
          : ''
      );
    } else {
      setSupplierId(defaultSupplierId ?? selectableSuppliers[0]?.id ?? '');
      setDate(getTodayIsoDate());
      setAmountText('');
      setReason('');
      setShowExtra(false);
      setHasReturnedItem(false);
      setProductId('');
      setQuantityText('');
      setUnitCostText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingCredit, defaultSupplierId]);

  if (!open) return null;

  function findSuggestedUnitCost(targetProductId: string, targetSupplierId: string): number | null {
    const summary = summaries.find((s) => s.productId === targetProductId);
    if (!summary) return null;
    const fromSupplier = summary.history.find(
      (h) => h.entryType !== 'return' && h.supplierId === targetSupplierId
    );
    if (fromSupplier) return fromSupplier.finalUnitCostPiasters;
    return summary.lastUnitCostPiasters;
  }

  function handleSelectProduct(nextProductId: string) {
    setProductId(nextProductId);
    if (!nextProductId) return;
    const suggested = findSuggestedUnitCost(nextProductId, supplierId);
    if (suggested !== null) {
      setUnitCostText(piastersToInputValue(suggested));
    }
  }

  function parseQty(raw: string): number | null {
    const cleaned = normalizeDigits(raw).trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num <= 0 || !Number.isInteger(num)) return null;
    return num;
  }

  const parsedQty = parseQty(quantityText);
  const parsedUnitCost = parseEgpToPiasters(unitCostText);
  const computedReturnTotal =
    hasReturnedItem && parsedQty !== null && parsedUnitCost !== null && parsedUnitCost > 0
      ? parsedQty * parsedUnitCost
      : null;

  function handleApplyComputedAmount() {
    if (computedReturnTotal !== null && computedReturnTotal > 0) {
      setAmountText(piastersToInputValue(computedReturnTotal));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!supplierId) {
      setError('اختار المورد الأول.');
      return;
    }
    if (!date) {
      setError('اختار تاريخ الخصم.');
      return;
    }
    if (!reason.trim()) {
      setError('اكتب سبب الخصم (مثال: مرتجع عيب صناعة أو فرق سعر).');
      return;
    }

    const amountPiasters = parseEgpToPiasters(amountText);
    if (amountPiasters === null || amountPiasters <= 0) {
      setError('اكتب مبلغ الخصم بالأرقام أكبر من صفر (مثال: 5950).');
      return;
    }

    let finalProductId: string | null = null;
    let finalProductName = '';
    let finalQty: number | null = null;
    let finalUnitCost: number | null = null;

    if (hasReturnedItem) {
      if (!productId) {
        setError('اختار الصنف المرتجع أو اقفل خيار مرتجع البضاعة.');
        return;
      }
      if (parsedQty === null) {
        setError('اكتب عدد القطع المرتجعة كرقم صحيح أكبر من صفر.');
        return;
      }
      if (parsedQty > availableReturnQty) {
        setError(
          availableReturnQty > 0
            ? `عدد القطع المرتجعة أكبر من الكمية المشتراة من المورد ده. المتاح للارتجاع: ${availableReturnQty} قطعة.`
            : 'مفيش كميات مشتراة من المورد ده للصنف ده، فمينفعش يتسجل مرتجع.'
        );
        return;
      }
      if (parsedUnitCost === null || parsedUnitCost <= 0) {
        setError('اكتب التكلفة النهائية للقطعة بالأرقام أكبر من صفر.');
        return;
      }
      const product = products.find((p) => p.id === productId);
      finalProductId = productId;
      finalProductName = product?.name ?? editingCredit?.productNameSnapshot ?? '';
      finalQty = parsedQty;
      finalUnitCost = parsedUnitCost;
    }

    const saveErr = await onSave(
      {
        supplierId,
        date,
        amountPiasters,
        reason,
        productId: finalProductId,
        productNameSnapshot: finalProductName,
        quantity: finalQty,
        unitCostPiasters: finalUnitCost,
      },
      editingCredit?.id ?? null
    );

    if (saveErr) {
      setError(saveErr);
      return;
    }
    onClose();
  }

  const parsedAmount = parseEgpToPiasters(amountText);
  const selectedSummary = productId
    ? summaries.find((s) => s.productId === productId) ?? null
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="credit-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6">
        <div className="flex items-center justify-between gap-3 mb-5">
          <h3 id="credit-modal-title" className="text-xl font-bold text-[#0F172A]">
            {editingCredit ? 'تعديل خصم من حساب المورد' : 'خصم من حساب المورد'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3 rounded-xl text-base font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
            <span>إغلاق</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-base">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="credit-supplier"
              className="block text-base font-medium text-[#0F172A] mb-1.5"
            >
              المورد
            </label>
            <select
              id="credit-supplier"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              disabled={lockSupplier}
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 disabled:bg-[#F6F8FB] disabled:text-[#64748B]"
            >
              <option value="">اختار المورد...</option>
              {selectableSuppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="credit-amount"
              className="block text-base font-medium text-[#0F172A] mb-1.5"
            >
              مبلغ الخصم (جنيه مصري)
            </label>
            <input
              id="credit-amount"
              type="text"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="مثال: 5950"
              dir="ltr"
              className="w-full min-h-[52px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-lg font-semibold text-[#0F172A] text-right placeholder:text-[#64748B]/70 placeholder:font-normal focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 tabular-nums"
            />
            {parsedAmount !== null && parsedAmount > 0 && (
              <p className="mt-1.5 text-sm text-[#2E7D5B] tabular-nums">
                هيتخصم من حساب المورد: {formatPiasters(parsedAmount)}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="credit-reason"
              className="block text-base font-medium text-[#0F172A] mb-1.5"
            >
              سبب الخصم
            </label>
            <input
              id="credit-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: مرتجع عيب صناعة أو خصم فرق سعر"
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <div>
            <label
              htmlFor="credit-date"
              className="block text-base font-medium text-[#0F172A] mb-1.5"
            >
              التاريخ
            </label>
            <input
              id="credit-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 tabular-nums"
            />
          </div>

          <div className="pt-1">
            <button
              type="button"
              aria-expanded={showExtra}
              onClick={() => setShowExtra((v) => !v)}
              className="min-h-[44px] text-base font-medium text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {showExtra ? (
                <ChevronUp className="w-5 h-5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-5 h-5" aria-hidden="true" />
              )}
              <span>خيارات إضافية (مرتجع بضاعة من المخزن)</span>
            </button>

            {showExtra && (
              <div className="mt-3 pt-3 border-t border-[#E5E7EB] space-y-4">
                <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={hasReturnedItem}
                    onChange={(e) => setHasReturnedItem(e.target.checked)}
                    className="mt-1 w-5 h-5 rounded border-[#E5E7EB] text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <span className="text-base text-[#0F172A]">
                    الخصم بسبب مرتجع صنف (يتخصم من الكمية المشتراة ومتوسط السعر في المخزن)
                  </span>
                </label>

                {hasReturnedItem && (
                  <div className="rounded-xl bg-[#F6F8FB] border border-[#E5E7EB] p-4 space-y-4">
                    <div>
                      <label
                        htmlFor="credit-product"
                        className="block text-base font-medium text-[#0F172A] mb-1.5"
                      >
                        الصنف المرتجع
                      </label>
                      <select
                        id="credit-product"
                        value={productId}
                        onChange={(e) => handleSelectProduct(e.target.value)}
                        className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                      >
                        <option value="">اختار الصنف...</option>
                        {selectableProducts.map((prd) => (
                          <option key={prd.id} value={prd.id}>
                            {prd.name}
                          </option>
                        ))}
                      </select>
                      {selectedSummary && (
                        <p className="mt-1.5 text-sm text-[#64748B] tabular-nums">
                          الكمية المشتراة حاليًا: {selectedSummary.totalPurchasedQuantity} · المتاح للارتجاع من المورد
                          ده: {availableReturnQty} · آخر تكلفة:{' '}
                          {formatPiasters(selectedSummary.lastUnitCostPiasters)} · المتوسط:{' '}
                          {formatPiasters(selectedSummary.averageUnitCostPiasters)}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="credit-qty"
                          className="block text-base font-medium text-[#0F172A] mb-1.5"
                        >
                          الكمية المرتجعة
                        </label>
                        <input
                          id="credit-qty"
                          type="text"
                          inputMode="numeric"
                          value={quantityText}
                          onChange={(e) => setQuantityText(e.target.value)}
                          placeholder="مثال: 5"
                          dir="ltr"
                          className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 tabular-nums"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="credit-unit-cost"
                          className="block text-base font-medium text-[#0F172A] mb-1.5"
                        >
                          تكلفة القطعة النهائية
                        </label>
                        <input
                          id="credit-unit-cost"
                          type="text"
                          inputMode="decimal"
                          value={unitCostText}
                          onChange={(e) => setUnitCostText(e.target.value)}
                          placeholder="مثال: 1190"
                          dir="ltr"
                          className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 tabular-nums"
                        />
                      </div>
                    </div>

                    {computedReturnTotal !== null && (
                      <button
                        type="button"
                        onClick={handleApplyComputedAmount}
                        className="w-full min-h-[44px] px-4 rounded-xl border border-[#2563EB]/40 bg-[#FFFFFF] hover:bg-[#2563EB]/5 text-[#2563EB] text-base font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Calculator className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="tabular-nums">
                          حط المبلغ تلقائيًا: {formatPiasters(computedReturnTotal)}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
            >
              {editingCredit ? 'حفظ التعديل' : 'حفظ الخصم'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
