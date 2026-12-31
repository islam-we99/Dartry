import { useEffect, useState, type FormEvent } from 'react';
import {
  X,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Users,
} from 'lucide-react';
import type { Supplier, SupplierPayment } from '../types';
import {
  formatPiasters,
  parseEgpToPiasters,
  piastersToInputValue,
} from '../utils/money';
import { getTodayIsoDate } from '../utils/invoiceMath';

interface PaymentModalProps {
  open: boolean;
  suppliers: Supplier[];
  editingPayment: SupplierPayment | null;
  defaultSupplierId?: string;
  lockSupplier?: boolean;
  onSave: (
    payload: {
      supplierId: string;
      date: string;
      amountPiasters: number;
      notes: string;
    },
    editingId: string | null
  ) => Promise<string | null>;
  onClose: () => void;
  onGoSuppliers?: () => void;
}

export function PaymentModal({
  open,
  suppliers,
  editingPayment,
  defaultSupplierId,
  lockSupplier = false,
  onSave,
  onClose,
  onGoSuppliers,
}: PaymentModalProps) {
  const [supplierId, setSupplierId] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [amountText, setAmountText] = useState('');
  const [notes, setNotes] = useState('');
  const [showExtra, setShowExtra] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectableSuppliers = suppliers.filter(
    (s) => !s.archived || s.id === editingPayment?.supplierId || s.id === defaultSupplierId
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingPayment) {
      setSupplierId(editingPayment.supplierId);
      setDate(editingPayment.date);
      setAmountText(piastersToInputValue(editingPayment.amountPiasters));
      setNotes(editingPayment.notes);
      setShowExtra(Boolean(editingPayment.notes));
    } else {
      const initialSup =
        defaultSupplierId ??
        selectableSuppliers[0]?.id ??
        '';
      setSupplierId(initialSup);
      setDate(getTodayIsoDate());
      setAmountText('');
      setNotes('');
      setShowExtra(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingPayment, defaultSupplierId]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!supplierId) {
      setError('اختار المورد الأول عشان نعرف الدفعة دي لمين.');
      return;
    }
    if (!date) {
      setError('اختار تاريخ الدفعة.');
      return;
    }

    const amountPiasters = parseEgpToPiasters(amountText);
    if (amountPiasters === null || amountPiasters <= 0) {
      setError('اكتب مبلغ الدفعة بالأرقام أكبر من صفر (مثال: 2000 أو 1500.50).');
      return;
    }

    const saveErr = await onSave(
      {
        supplierId,
        date,
        amountPiasters,
        notes,
      },
      editingPayment?.id ?? null
    );

    if (saveErr) {
      setError(saveErr);
      return;
    }
    onClose();
  }

  const parsedPreview = parseEgpToPiasters(amountText);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6">
        <div className="flex items-center justify-between gap-3 mb-5">
          <h3 id="payment-modal-title" className="text-xl font-bold text-[#0F172A]">
            {editingPayment ? 'تعديل دفعة لمورد' : 'دفعت لمورد'}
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

        {selectableSuppliers.length === 0 ? (
          <div className="text-center py-4 space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#64748B]">
              <Users className="w-7 h-7" aria-hidden="true" />
            </div>
            <p className="text-base text-[#64748B]">
              لسه مفيش موردين متسجلين. ضيف مورد الأول عشان تقدر تسجّل له دفعة.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] flex-1 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
              >
                إغلاق
              </button>
              {onGoSuppliers && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoSuppliers();
                  }}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
                >
                  روح للموردين
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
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
                  htmlFor="pay-supplier"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  المورد
                </label>
                <select
                  id="pay-supplier"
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
                  htmlFor="pay-amount"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  المبلغ المدفوع (جنيه مصري)
                </label>
                <input
                  id="pay-amount"
                  type="text"
                  inputMode="decimal"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  placeholder="مثال: 2000"
                  dir="ltr"
                  className="w-full min-h-[52px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-lg font-semibold text-[#0F172A] text-right placeholder:text-[#64748B]/70 placeholder:font-normal focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 tabular-nums"
                />
                {parsedPreview !== null && parsedPreview > 0 && (
                  <p className="mt-1.5 text-sm text-[#2E7D5B] tabular-nums">
                    المبلغ المسجّل: {formatPiasters(parsedPreview)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="pay-date"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  التاريخ
                </label>
                <input
                  id="pay-date"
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
                  <span>خيارات إضافية</span>
                </button>

                {showExtra && (
                  <div className="mt-3 pt-3 border-t border-[#E5E7EB]">
                    <label
                      htmlFor="pay-notes"
                      className="block text-base font-medium text-[#0F172A] mb-1.5"
                    >
                      ملاحظات (طريقة الدفع أو أي تفصيل)
                    </label>
                    <textarea
                      id="pay-notes"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="مثال: تحويل إنستاباي أو كاش من المحل"
                      className="w-full rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-3 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                )}
              </div>

              <p className="text-sm text-[#64748B]">
                الدفعة بتتخصم من إجمالي حساب المورد مباشرةً بدون توزيعها على فواتير بعينها.
              </p>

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
                  {editingPayment ? 'حفظ التعديل' : 'حفظ الدفعة'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
