import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  AlertTriangle,
  Info,
  ImagePlus,
  X,
  Check,
} from 'lucide-react';
import type {
  AdjustmentMode,
  InvoiceDraft,
  InvoiceDraftItem,
  InvoiceLineInput,
  Product,
  PurchaseInvoice,
  Supplier,
} from '../types';
import {
  formatPiasters,
  normalizeDigits,
  parseEgpToPiasters,
  piastersToInputValue,
} from '../utils/money';
import {
  calculatePurchaseInvoice,
  findDuplicateSupplierInvoice,
  formatIsoDateDisplay,
  getTodayIsoDate,
} from '../utils/invoiceMath';
import {
  generateId,
  validateProductName,
  validateSupplierName,
} from '../utils/validation';
import { compressInvoicePhoto } from '../utils/image';
import { isResumableInvoiceDraft } from '../db/storage';
import type { SaveInvoicePayload } from '../db/storage';

interface InvoiceWizardProps {
  suppliers: Supplier[];
  products: Product[];
  existingInvoices: PurchaseInvoice[];
  editingInvoice: PurchaseInvoice | null;
  initialDraft: InvoiceDraft | null;
  defaultSupplierId?: string;
  onSaveDraft: (draft: InvoiceDraft) => void;
  onClearDraft: () => void;
  onQuickAddSupplier: (input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }) => Promise<{ error: string | null; created?: Supplier }>;
  onQuickAddProduct: (input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }) => Promise<{ error: string | null; created?: Product }>;
  onSaveInvoice: (payload: SaveInvoicePayload, editingId: string | null) => Promise<string | null>;
  onCancel: () => void;
}

function emptyDraftItem(): InvoiceDraftItem {
  return {
    id: generateId('line'),
    productId: '',
    quantityText: '1',
    unitPriceText: '',
  };
}

function parsePositiveNumber(raw: string): number | null {
  const cleaned = normalizeDigits(raw).trim().replace(/٫/g, '.').replace(/,/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function parseNonNegativePercent(raw: string): number | null {
  const cleaned = normalizeDigits(raw).trim().replace(/٫/g, '.').replace(/,/g, '');
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return num;
}

export function InvoiceWizard({
  suppliers,
  products,
  existingInvoices,
  editingInvoice,
  initialDraft,
  defaultSupplierId,
  onSaveDraft,
  onClearDraft,
  onQuickAddSupplier,
  onQuickAddProduct,
  onSaveInvoice,
  onCancel,
}: InvoiceWizardProps) {
  const isEditing = editingInvoice !== null;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [restoredBanner, setRestoredBanner] = useState(
    !isEditing && !defaultSupplierId && initialDraft !== null
  );
  // A draft is only considered a real pending invoice after the user enters
  // step 2. A restored draft from App is already resumable; derive defensively.
  const [reachedStep2, setReachedStep2] = useState<boolean>(
    () => !isEditing && initialDraft !== null && isResumableInvoiceDraft(initialDraft)
  );

  // Form fields
  const [supplierId, setSupplierId] = useState(() =>
    isEditing
      ? editingInvoice.supplierId
      : defaultSupplierId ?? initialDraft?.supplierId ?? ''
  );
  const [date, setDate] = useState(() =>
    isEditing ? editingInvoice.date : initialDraft?.date || getTodayIsoDate()
  );
  const [items, setItems] = useState<InvoiceDraftItem[]>(() => {
    if (isEditing) {
      return editingInvoice.items.map((it) => ({
        id: it.id,
        productId: it.productId,
        quantityText: String(it.quantity),
        unitPriceText: piastersToInputValue(it.unitPricePiasters),
      }));
    }
    if (initialDraft && initialDraft.items.length > 0) {
      return initialDraft.items;
    }
    return [emptyDraftItem()];
  });

  const [discountMode, setDiscountMode] = useState<AdjustmentMode>(() =>
    isEditing ? editingInvoice.discountMode : initialDraft?.discountMode ?? 'amount'
  );
  const [discountText, setDiscountText] = useState(() => {
    if (isEditing) {
      if (editingInvoice.discountValue <= 0) return '';
      return editingInvoice.discountMode === 'percent'
        ? String(editingInvoice.discountValue)
        : piastersToInputValue(editingInvoice.discountValue);
    }
    return initialDraft?.discountText ?? '';
  });

  const [taxEnabled, setTaxEnabled] = useState(() =>
    isEditing ? editingInvoice.taxEnabled : initialDraft?.taxEnabled ?? false
  );
  const [taxMode, setTaxMode] = useState<AdjustmentMode>(() =>
    isEditing ? editingInvoice.taxMode : initialDraft?.taxMode ?? 'percent'
  );
  const [taxText, setTaxText] = useState(() => {
    if (isEditing) {
      if (editingInvoice.taxValue <= 0) return '';
      return editingInvoice.taxMode === 'percent'
        ? String(editingInvoice.taxValue)
        : piastersToInputValue(editingInvoice.taxValue);
    }
    return initialDraft?.taxText ?? '';
  });

  const [shippingText, setShippingText] = useState(() =>
    isEditing
      ? piastersToInputValue(editingInvoice.shippingReferencePiasters)
      : initialDraft?.shippingText ?? ''
  );
  const [amountPaidText, setAmountPaidText] = useState(() =>
    isEditing
      ? piastersToInputValue(editingInvoice.amountPaidPiasters)
      : initialDraft?.amountPaidText ?? ''
  );
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState(() =>
    isEditing
      ? editingInvoice.supplierInvoiceNumber
      : initialDraft?.supplierInvoiceNumber ?? ''
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(() =>
    isEditing ? editingInvoice.photoDataUrl : initialDraft?.photoDataUrl ?? null
  );
  const [notes, setNotes] = useState(() =>
    isEditing ? editingInvoice.notes : initialDraft?.notes ?? ''
  );

  const [showExtra, setShowExtra] = useState(() => {
    if (isEditing) {
      return Boolean(
        editingInvoice.discountPiasters > 0 ||
          editingInvoice.taxEnabled ||
          editingInvoice.shippingReferencePiasters > 0 ||
          editingInvoice.amountPaidPiasters > 0 ||
          editingInvoice.supplierInvoiceNumber ||
          editingInvoice.photoDataUrl ||
          editingInvoice.notes
      );
    }
    return initialDraft?.showExtra ?? false;
  });

  const [error, setError] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  // Quick add supplier modal
  const [quickSupOpen, setQuickSupOpen] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [quickSupPhone, setQuickSupPhone] = useState('');
  const [quickSupError, setQuickSupError] = useState<string | null>(null);

  // Quick add product modal
  const [quickPrdOpen, setQuickPrdOpen] = useState(false);
  const [quickPrdLineId, setQuickPrdLineId] = useState<string | null>(null);
  const [quickPrdName, setQuickPrdName] = useState('');
  const [quickPrdError, setQuickPrdError] = useState<string | null>(null);

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => !s.archived || s.id === supplierId),
    [suppliers, supplierId]
  );

  const activeProducts = useMemo(() => {
    const selectedIds = new Set(items.map((i) => i.productId));
    return products.filter((p) => !p.archived || selectedIds.has(p.id));
  }, [products, items]);

  // Every fresh wizard mount (including the reset after a successful save)
  // starts at the top of the form.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  // Autosave draft on device (for new invoices only).
  // Step 1 (supplier/date) alone is never persisted: a pending invoice is only
  // created once the user advances into step 2 (items).
  const skipFirstAutosave = useRef(true);
  useEffect(() => {
    if (isEditing) return;
    if (skipFirstAutosave.current) {
      skipFirstAutosave.current = false;
      return;
    }
    if (!reachedStep2) return;
    const hasContent =
      Boolean(supplierId) ||
      Boolean(supplierInvoiceNumber.trim()) ||
      Boolean(notes.trim()) ||
      Boolean(discountText.trim()) ||
      Boolean(shippingText.trim()) ||
      Boolean(amountPaidText.trim()) ||
      taxEnabled ||
      items.some((it) => it.productId || it.unitPriceText.trim());

    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      onSaveDraft(buildDraft());
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    isEditing,
    reachedStep2,
    supplierId,
    date,
    items,
    discountMode,
    discountText,
    taxEnabled,
    taxMode,
    taxText,
    shippingText,
    amountPaidText,
    supplierInvoiceNumber,
    photoDataUrl,
    notes,
    showExtra,
    onSaveDraft,
  ]);

  const duplicateInvoice = useMemo(
    () =>
      findDuplicateSupplierInvoice(
        existingInvoices,
        supplierId,
        supplierInvoiceNumber,
        editingInvoice?.id
      ),
    [existingInvoices, supplierId, supplierInvoiceNumber, editingInvoice?.id]
  );

  function parseDraftCalculation() {
    const parsedLines: InvoiceLineInput[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.productId) {
        return { ok: false as const, error: `اختار الصنف في السطر رقم ${i + 1}.` };
      }
      const qty = parsePositiveNumber(it.quantityText);
      if (qty === null) {
        return {
          ok: false as const,
          error: `اكتب كمية صحيحة أكبر من صفر في السطر رقم ${i + 1}.`,
        };
      }
      const price = parseEgpToPiasters(it.unitPriceText);
      if (price === null || price <= 0 || it.unitPriceText.trim() === '') {
        return {
          ok: false as const,
          error: `اكتب سعر القطعة الصحيح أكبر من صفر في السطر رقم ${i + 1}.`,
        };
      }
      const product = products.find((p) => p.id === it.productId);
      parsedLines.push({
        id: it.id,
        productId: it.productId,
        productNameSnapshot: product?.name ?? 'صنف',
        quantity: qty,
        unitPricePiasters: price,
      });
    }

    let discountValue = 0;
    if (discountText.trim() !== '') {
      if (discountMode === 'percent') {
        const pct = parseNonNegativePercent(discountText);
        if (pct === null) {
          return { ok: false as const, error: 'نسبة الخصم لازم تكون رقم من 0 لـ 100.' };
        }
        discountValue = pct;
      } else {
        const amt = parseEgpToPiasters(discountText);
        if (amt === null || amt < 0) {
          return { ok: false as const, error: 'اكتب قيمة الخصم بالأرقام صح (مثال: 200).' };
        }
        discountValue = amt;
      }
    }

    let taxValue = 0;
    if (taxEnabled && taxText.trim() !== '') {
      if (taxMode === 'percent') {
        const pct = parseNonNegativePercent(taxText);
        if (pct === null) {
          return { ok: false as const, error: 'نسبة الضريبة لازم تكون رقم من 0 لـ 100.' };
        }
        taxValue = pct;
      } else {
        const amt = parseEgpToPiasters(taxText);
        if (amt === null || amt < 0) {
          return { ok: false as const, error: 'اكتب قيمة الضريبة بالأرقام صح (مثال: 1750).' };
        }
        taxValue = amt;
      }
    }

    let shippingReferencePiasters = 0;
    if (shippingText.trim() !== '') {
      const shp = parseEgpToPiasters(shippingText);
      if (shp === null || shp < 0) {
        return { ok: false as const, error: 'اكتب مبلغ الشحن بالأرقام صح (أو سيبه فاضي).' };
      }
      shippingReferencePiasters = shp;
    }

    let amountPaidPiasters = 0;
    if (amountPaidText.trim() !== '') {
      const paid = parseEgpToPiasters(amountPaidText);
      if (paid === null || paid < 0) {
        return { ok: false as const, error: 'اكتب المبلغ المدفوع بالأرقام صح (مثال: 10000).' };
      }
      amountPaidPiasters = paid;
    }

    const calc = calculatePurchaseInvoice({
      items: parsedLines,
      discountMode,
      discountValue,
      taxEnabled,
      taxMode,
      taxValue,
      shippingReferencePiasters,
    });

    if (amountPaidPiasters > calc.totalPiasters) {
      return {
        ok: false as const,
        error: `المبلغ المدفوع أكبر من إجمالي الفاتورة (${formatPiasters(calc.totalPiasters)}). قلّل المدفوع أو صحّح الأصناف.`,
      };
    }

    return {
      ok: true as const,
      calc,
      discountValue,
      taxValue,
      amountPaidPiasters,
    };
  }

  // Soft live preview (never shows errors)
  const livePreview = useMemo(() => {
    const validLines: InvoiceLineInput[] = [];
    for (const it of items) {
      const qty = parsePositiveNumber(it.quantityText);
      const price = parseEgpToPiasters(it.unitPriceText);
      if (qty !== null && price !== null && price > 0 && it.unitPriceText.trim() !== '') {
        validLines.push({
          id: it.id,
          productId: it.productId || 'tmp',
          productNameSnapshot: '',
          quantity: qty,
          unitPricePiasters: price,
        });
      }
    }
    if (validLines.length === 0) return null;

    let discountValue = 0;
    if (discountText.trim()) {
      discountValue =
        discountMode === 'percent'
          ? parseNonNegativePercent(discountText) ?? 0
          : Math.max(0, parseEgpToPiasters(discountText) ?? 0);
    }

    let taxValue = 0;
    if (taxEnabled && taxText.trim()) {
      taxValue =
        taxMode === 'percent'
          ? parseNonNegativePercent(taxText) ?? 0
          : Math.max(0, parseEgpToPiasters(taxText) ?? 0);
    }

    const shippingReferencePiasters = Math.max(
      0,
      parseEgpToPiasters(shippingText) ?? 0
    );

    return calculatePurchaseInvoice({
      items: validLines,
      discountMode,
      discountValue,
      taxEnabled,
      taxMode,
      taxValue,
      shippingReferencePiasters,
    });
  }, [items, discountMode, discountText, taxEnabled, taxMode, taxText, shippingText]);

  function handleStep1Next() {
    setError(null);
    if (!supplierId) {
      setError('اختار المورد الأول أو أضف مورد جديد عشان نكمل الفاتورة.');
      return;
    }
    if (!date) {
      setError('اختار تاريخ الفاتورة.');
      return;
    }
    setReachedStep2(true);
    setStep(2);
  }

  function handleStep2Next() {
    setError(null);
    const parsed = parseDraftCalculation();
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setStep(3);
  }

  async function handleFinalSave() {
    setError(null);
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) {
      setError('اختار المورد الأول.');
      setStep(1);
      return;
    }
    const parsed = parseDraftCalculation();
    if (!parsed.ok) {
      setError(parsed.error);
      setStep(2);
      return;
    }

    const payload: SaveInvoicePayload = {
      supplierId: supplier.id,
      supplierNameSnapshot: supplier.name,
      date,
      supplierInvoiceNumber: supplierInvoiceNumber.trim(),
      items: parsed.calc.lines,
      itemsTotalPiasters: parsed.calc.itemsTotalPiasters,
      discountMode,
      discountValue: parsed.discountValue,
      discountPiasters: parsed.calc.discountPiasters,
      taxEnabled,
      taxMode,
      taxValue: parsed.taxValue,
      taxPiasters: parsed.calc.taxPiasters,
      totalPiasters: parsed.calc.totalPiasters,
      shippingReferencePiasters: parsed.calc.shippingReferencePiasters,
      amountPaidPiasters: parsed.amountPaidPiasters,
      photoDataUrl,
      notes: notes.trim(),
    };

    const err = await onSaveInvoice(payload, editingInvoice?.id ?? null);
    if (err) {
      setError(err);
      return;
    }
  }

  function handleResetDraft() {
    onClearDraft();
    setSupplierId('');
    setDate(getTodayIsoDate());
    setItems([emptyDraftItem()]);
    setDiscountMode('amount');
    setDiscountText('');
    setTaxEnabled(false);
    setTaxMode('percent');
    setTaxText('');
    setShippingText('');
    setAmountPaidText('');
    setSupplierInvoiceNumber('');
    setPhotoDataUrl(null);
    setNotes('');
    setShowExtra(false);
    setRestoredBanner(false);
    setError(null);
    setReachedStep2(false);
    setStep(1);
  }

  // Single source of truth for the autosaved draft payload.
  function buildDraft(): InvoiceDraft {
    return {
      reachedStep2: true,
      supplierId,
      date,
      items,
      discountMode,
      discountText,
      taxEnabled,
      taxMode,
      taxText,
      shippingText,
      amountPaidText,
      supplierInvoiceNumber,
      photoDataUrl,
      notes,
      showExtra,
      updatedAt: new Date().toISOString(),
    };
  }

  // Any input beyond the pristine defaults. A completely untouched form can
  // be closed without a confirmation; anything else risks losing work.
  const hasAnyInput = useMemo(() => {
    return (
      Boolean(supplierId) ||
      Boolean(supplierInvoiceNumber.trim()) ||
      Boolean(notes.trim()) ||
      Boolean(discountText.trim()) ||
      Boolean(shippingText.trim()) ||
      Boolean(amountPaidText.trim()) ||
      taxEnabled ||
      items.some((it) => {
        const qty = it.quantityText.trim();
        return (
          Boolean(it.productId) ||
          Boolean(it.unitPriceText.trim()) ||
          (qty !== '' && qty !== '1')
        );
      })
    );
  }, [
    supplierId,
    supplierInvoiceNumber,
    notes,
    discountText,
    shippingText,
    amountPaidText,
    taxEnabled,
    items,
  ]);

  const isExitDirty = isEditing || hasAnyInput || initialDraft !== null;
  const canKeepDraftOnExit = !isEditing && reachedStep2;

  // Every exit (top "back" link or bottom "cancel" button) goes through here.
  function requestExit() {
    if (!isExitDirty) {
      onCancel();
      return;
    }
    setExitConfirmOpen(true);
  }

  function closeExitConfirm() {
    setExitConfirmOpen(false);
  }

  // Keep the autosaved draft so the invoice can be resumed from the list.
  function keepDraftAndExit() {
    if (!isEditing && reachedStep2) {
      onSaveDraft(buildDraft());
    }
    setExitConfirmOpen(false);
    onCancel();
  }

  // Explicit cancellation: discard the draft so the pending prompt disappears.
  function discardAndExit() {
    if (!isEditing) {
      onClearDraft();
    }
    setExitConfirmOpen(false);
    onCancel();
  }

  function updateItem(id: string, patch: Partial<InvoiceDraftItem>) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function addItemLine() {
    setItems((prev) => [...prev, emptyDraftItem()]);
  }

  function removeItemLine(id: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setPhotoLoading(true);
    const res = await compressInvoicePhoto(file);
    setPhotoLoading(false);
    if (!res.ok || !res.dataUrl) {
      setError(res.error ?? 'مقدرناش نضيف الصورة.');
      return;
    }
    setPhotoDataUrl(res.dataUrl);
  }

  async function handleQuickSupplierSubmit(e: FormEvent) {
    e.preventDefault();
    setQuickSupError(null);
    const errVal = validateSupplierName(
      quickSupName,
      suppliers.map((s) => s.name)
    );
    if (errVal) {
      setQuickSupError(errVal);
      return;
    }
    const res = await onQuickAddSupplier({
      name: quickSupName,
      phone: quickSupPhone,
      openingBalancePiasters: 0,
      notes: '',
    });
    if (res.error || !res.created) {
      setQuickSupError(res.error ?? 'مقدرناش نضيف المورد.');
      return;
    }
    setSupplierId(res.created.id);
    setQuickSupName('');
    setQuickSupPhone('');
    setQuickSupOpen(false);
  }

  async function handleQuickProductSubmit(e: FormEvent) {
    e.preventDefault();
    setQuickPrdError(null);
    const errVal = validateProductName(
      quickPrdName,
      products.map((p) => p.name)
    );
    if (errVal) {
      setQuickPrdError(errVal);
      return;
    }
    const res = await onQuickAddProduct({
      name: quickPrdName,
      brand: '',
      category: '',
      notes: '',
    });
    if (res.error || !res.created) {
      setQuickPrdError(res.error ?? 'مقدرناش نضيف الصنف.');
      return;
    }
    if (quickPrdLineId) {
      updateItem(quickPrdLineId, { productId: res.created.id });
    }
    setQuickPrdName('');
    setQuickPrdLineId(null);
    setQuickPrdOpen(false);
  }

  const reviewParsed = step === 3 ? parseDraftCalculation() : null;
  const selectedSupplier = suppliers.find((s) => s.id === supplierId);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <button
          type="button"
          onClick={requestExit}
          className="min-h-[44px] -ms-2 px-2 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
          <span>{isEditing ? 'إلغاء التعديل' : 'رجوع للمشتريات'}</span>
        </button>
        <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">
          {isEditing ? 'تعديل فاتورة شراء' : 'فاتورة شراء جديدة'}
        </h2>
      </div>

      {/* Step progress indicator */}
      <ol className="grid grid-cols-3 gap-2" aria-label="خطوات الفاتورة">
        {[
          { num: 1 as const, label: '1. المورد والتاريخ' },
          { num: 2 as const, label: '2. الأصناف' },
          { num: 3 as const, label: '3. المراجعة' },
        ].map((s) => {
          const isCurrent = step === s.num;
          const isDone = step > s.num;
          return (
            <li
              key={s.num}
              className={`min-h-[44px] rounded-xl border px-2 py-2 flex items-center justify-center gap-1.5 text-sm sm:text-base font-medium text-center ${
                isCurrent
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : isDone
                    ? 'border-[#2E7D5B]/40 bg-[#2E7D5B]/10 text-[#2E7D5B]'
                    : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#64748B]'
              }`}
            >
              {isDone && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
              <span className="truncate">{s.label}</span>
            </li>
          );
        })}
      </ol>

      {restoredBanner && (
        <div className="rounded-xl bg-[#FFF4D6] px-4 py-3 text-[#7A5200] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-base">تم استرجاع فاتورة غير مكتملة كانت محفوظة تلقائيًا على جهازك.</p>
          </div>
          <button
            type="button"
            onClick={handleResetDraft}
            className="min-h-[44px] px-4 rounded-xl border border-[#7A5200]/30 bg-[#FFFFFF]/70 hover:bg-[#FFFFFF] text-[#7A5200] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            بدء فاتورة جديدة
          </button>
        </div>
      )}

      {/* Exit / cancel confirmation */}
      {exitConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-inv-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 id="exit-inv-title" className="text-xl font-bold text-[#0F172A]">
                {isEditing ? 'إلغاء التعديلات؟' : 'إلغاء الفاتورة؟'}
              </h3>
              <button
                type="button"
                onClick={closeExitConfirm}
                aria-label="إغلاق"
                className="min-h-[44px] px-3 rounded-xl text-base text-[#64748B] hover:bg-[#F6F8FB] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-base text-[#64748B] leading-relaxed">
              {isEditing
                ? 'التعديلات اللي عملتها على الفاتورة مش هتتحفظ، والفاتورة الأصلية هتفضل موجودة.'
                : canKeepDraftOnExit
                  ? 'الفاتورة دي اتسجلت كمسودة على الجهاز. ممكن تحفظها وتخرج وتكملها بعدين من «كمّل الفاتورة المحفوظة»، أو تلغيها نهائيًا وتمسح المسودة.'
                  : 'أنت لسه في الخطوات الأولى. لو أكدت الإلغاء هتخرج من الفاتورة من غير حفظ البيانات اللي دخلتها.'}
            </p>

            <div className="flex flex-col gap-3 pt-1">
              {!isEditing && canKeepDraftOnExit && (
                <button
                  type="button"
                  onClick={keepDraftAndExit}
                  className="min-h-[48px] w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
                >
                  حفظ المسودة والخروج
                </button>
              )}
              <div className="flex flex-col-reverse sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={closeExitConfirm}
                  className="min-h-[48px] flex-1 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
                >
                  متابعة التعديل
                </button>
                <button
                  type="button"
                  onClick={discardAndExit}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#B3423A] hover:bg-[#96352E] text-white text-base font-semibold cursor-pointer"
                >
                  {isEditing
                    ? 'تأكيد إلغاء التعديل'
                    : canKeepDraftOnExit
                      ? 'إلغاء نهائي وحذف المسودة'
                      : 'تأكيد الإلغاء'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-base">{error}</p>
        </div>
      )}

      {/* STEP 1: Supplier & Date */}
      {step === 1 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="inv-supplier"
                className="text-base font-medium text-[#0F172A]"
              >
                المورد
              </label>
              <button
                type="button"
                onClick={() => {
                  setQuickSupError(null);
                  setQuickSupOpen(true);
                }}
                className="min-h-[44px] px-3 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>إضافة مورد جديد</span>
              </button>
            </div>
            <select
              id="inv-supplier"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            >
              <option value="">-- اختار المورد --</option>
              {activeSuppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="inv-date"
              className="block text-base font-medium text-[#0F172A]"
            >
              تاريخ الفاتورة
            </label>
            <input
              id="inv-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row gap-3">
            <button
              type="button"
              onClick={requestExit}
              className="min-h-[48px] sm:w-40 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleStep1Next}
              className="min-h-[48px] flex-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
            >
              التالي: الأصناف
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Items & Optional Fields */}
      {step === 2 && (
        <section className="space-y-5">
          <div className="space-y-4">
            {items.map((line, index) => {
              const qty = parsePositiveNumber(line.quantityText);
              const price = parseEgpToPiasters(line.unitPriceText);
              const lineTotal =
                qty !== null && price !== null && price > 0 && line.unitPriceText.trim() !== ''
                  ? Math.round(qty * price)
                  : null;

              return (
                <div
                  key={line.id}
                  className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-base font-semibold text-[#0F172A]">
                      صنف {index + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickPrdError(null);
                          setQuickPrdLineId(line.id);
                          setQuickPrdOpen(true);
                        }}
                        className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>صنف جديد</span>
                      </button>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItemLine(line.id)}
                          aria-label={`حذف السطر ${index + 1}`}
                          className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`line-prd-${line.id}`}
                      className="block text-base font-medium text-[#0F172A] mb-1.5"
                    >
                      الصنف
                    </label>
                    <select
                      id={`line-prd-${line.id}`}
                      value={line.productId}
                      onChange={(e) => updateItem(line.id, { productId: e.target.value })}
                      className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                    >
                      <option value="">-- اختار الصنف --</option>
                      {activeProducts.map((prd) => (
                        <option key={prd.id} value={prd.id}>
                          {prd.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor={`line-qty-${line.id}`}
                        className="block text-base font-medium text-[#0F172A] mb-1.5"
                      >
                        الكمية
                      </label>
                      <input
                        id={`line-qty-${line.id}`}
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={line.quantityText}
                        onChange={(e) => updateItem(line.id, { quantityText: e.target.value })}
                        placeholder="1"
                        className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`line-price-${line.id}`}
                        className="block text-base font-medium text-[#0F172A] mb-1.5"
                      >
                        سعر القطعة (ج.م)
                      </label>
                      <input
                        id={`line-price-${line.id}`}
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={line.unitPriceText}
                        onChange={(e) => updateItem(line.id, { unitPriceText: e.target.value })}
                        placeholder="1000"
                        className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                  </div>

                  {lineTotal !== null && (
                    <div className="text-base text-[#64748B] flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
                      <span>قيمة السطر</span>
                      <span className="font-semibold text-[#0F172A] tabular-nums">
                        {formatPiasters(lineTotal)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={addItemLine}
              className="w-full min-h-[48px] rounded-xl border border-dashed border-[#2563EB]/50 bg-[#FFFFFF] hover:bg-[#2563EB]/5 text-[#2563EB] text-base font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>إضافة صنف آخر</span>
            </button>
          </div>

          {/* Optional fields under خيارات إضافية */}
          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5">
            <button
              type="button"
              aria-expanded={showExtra}
              onClick={() => setShowExtra((v) => !v)}
              className="w-full min-h-[44px] flex items-center justify-between gap-2 text-lg font-semibold text-[#0F172A] cursor-pointer"
            >
              <span>خيارات إضافية</span>
              {showExtra ? (
                <ChevronUp className="w-5 h-5 text-[#64748B]" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[#64748B]" aria-hidden="true" />
              )}
            </button>

            {showExtra && (
              <div className="mt-4 pt-4 border-t border-[#E5E7EB] space-y-5">
                {/* Discount */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="inv-discount"
                      className="text-base font-medium text-[#0F172A]"
                    >
                      الخصم
                    </label>
                    <div className="flex items-center p-1 bg-[#F6F8FB] border border-[#E5E7EB] rounded-xl">
                      <button
                        type="button"
                        onClick={() => setDiscountMode('amount')}
                        className={`min-h-[36px] px-3 rounded-lg text-sm font-medium cursor-pointer ${
                          discountMode === 'amount'
                            ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#E5E7EB]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        مبلغ (ج.م)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscountMode('percent')}
                        className={`min-h-[36px] px-3 rounded-lg text-sm font-medium cursor-pointer ${
                          discountMode === 'percent'
                            ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#E5E7EB]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        نسبة (%)
                      </button>
                    </div>
                  </div>
                  <input
                    id="inv-discount"
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={discountText}
                    onChange={(e) => setDiscountText(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>

                {/* Tax (OFF by default) */}
                <div className="space-y-2 pt-3 border-t border-[#E5E7EB]">
                  <label className="min-h-[44px] flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={taxEnabled}
                      onChange={(e) => {
                        setTaxEnabled(e.target.checked);
                        if (e.target.checked && !taxText) {
                          setTaxText('14');
                        }
                      }}
                      className="w-5 h-5 accent-[#2563EB]"
                    />
                    <span className="text-base font-medium text-[#0F172A]">
                      إضافة ضريبة على الفاتورة
                    </span>
                  </label>

                  {taxEnabled && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="inv-tax"
                          className="text-base text-[#64748B]"
                        >
                          قيمة الضريبة
                        </label>
                        <div className="flex items-center p-1 bg-[#F6F8FB] border border-[#E5E7EB] rounded-xl">
                          <button
                            type="button"
                            onClick={() => setTaxMode('percent')}
                            className={`min-h-[36px] px-3 rounded-lg text-sm font-medium cursor-pointer ${
                              taxMode === 'percent'
                                ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#E5E7EB]'
                                : 'text-[#64748B]'
                            }`}
                          >
                            نسبة (%)
                          </button>
                          <button
                            type="button"
                            onClick={() => setTaxMode('amount')}
                            className={`min-h-[36px] px-3 rounded-lg text-sm font-medium cursor-pointer ${
                              taxMode === 'amount'
                                ? 'bg-[#FFFFFF] text-[#0F172A] border border-[#E5E7EB]'
                                : 'text-[#64748B]'
                            }`}
                          >
                            مبلغ (ج.م)
                          </button>
                        </div>
                      </div>
                      <input
                        id="inv-tax"
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        value={taxText}
                        onChange={(e) => setTaxText(e.target.value)}
                        placeholder={taxMode === 'percent' ? '14' : '1750'}
                        className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                  )}
                </div>

                {/* Shipping (reference only) */}
                <div className="space-y-2 pt-3 border-t border-[#E5E7EB]">
                  <label
                    htmlFor="inv-shipping"
                    className="block text-base font-medium text-[#0F172A]"
                  >
                    الشحن (للعلم فقط - ج.م)
                  </label>
                  <input
                    id="inv-shipping"
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={shippingText}
                    onChange={(e) => setShippingText(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                  <p className="text-sm text-[#7A5200] bg-[#FFF4D6] rounded-xl px-3.5 py-2.5 leading-relaxed">
                    مبلغ الشحن مكتوب على الفاتورة للعلم فقط. لا يدخل في إجمالي الفاتورة، ولا في حساب المورد، ولا يغيّر سعر أي قطعة.
                  </p>
                </div>

                {/* Amount paid with invoice */}
                <div className="space-y-2 pt-3 border-t border-[#E5E7EB]">
                  <label
                    htmlFor="inv-paid"
                    className="block text-base font-medium text-[#0F172A]"
                  >
                    المبلغ المدفوع مع الفاتورة (ج.م)
                  </label>
                  <input
                    id="inv-paid"
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={amountPaidText}
                    onChange={(e) => setAmountPaidText(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                  <p className="text-sm text-[#64748B]">
                    لو دفعت مبلغ دلوقتي بيتسجل كدفعة على حساب المورد تلقائيًا.
                  </p>
                </div>

                {/* Supplier invoice number + duplicate warning */}
                <div className="space-y-2 pt-3 border-t border-[#E5E7EB]">
                  <label
                    htmlFor="inv-number"
                    className="block text-base font-medium text-[#0F172A]"
                  >
                    رقم فاتورة المورد
                  </label>
                  <input
                    id="inv-number"
                    type="text"
                    dir="auto"
                    value={supplierInvoiceNumber}
                    onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                    placeholder="مثال: 1042"
                    className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                  {duplicateInvoice && (
                    <div
                      role="status"
                      className="rounded-xl bg-[#FFF4D6] px-4 py-3 text-[#7A5200] flex items-start gap-2.5"
                    >
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                      <p className="text-sm leading-relaxed">
                        تنبيه: رقم الفاتورة ده متسجل قبل كده لنفس المورد بتاريخ{' '}
                        <span className="tabular-nums font-semibold">
                          {formatIsoDateDisplay(duplicateInvoice.date)}
                        </span>{' '}
                        بإجمالي{' '}
                        <span className="tabular-nums font-semibold">
                          {formatPiasters(duplicateInvoice.totalPiasters)}
                        </span>
                        . راجع الرقم قبل الحفظ عشان متتكررش الفاتورة.
                      </p>
                    </div>
                  )}
                </div>

                {/* Invoice photo */}
                <div className="space-y-2 pt-3 border-t border-[#E5E7EB]">
                  <span className="block text-base font-medium text-[#0F172A]">
                    صورة الفاتورة
                  </span>
                  {photoDataUrl ? (
                    <div className="space-y-2">
                      <img
                        src={photoDataUrl}
                        alt="صورة الفاتورة المرفقة"
                        className="w-full max-h-64 object-contain rounded-xl border border-[#E5E7EB] bg-[#F6F8FB]"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotoDataUrl(null)}
                        className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-[#B3423A] text-base font-medium inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>إزالة الصورة</span>
                      </button>
                    </div>
                  ) : (
                    <label className="min-h-[48px] px-4 rounded-xl border border-[#E5E7EB] bg-[#F6F8FB] hover:bg-[#E5E7EB]/40 text-[#0F172A] text-base font-medium inline-flex items-center gap-2 cursor-pointer">
                      <ImagePlus className="w-5 h-5 text-[#2563EB]" aria-hidden="true" />
                      <span>{photoLoading ? 'جاري تجهيز الصورة...' : 'اختيار صورة الفاتورة'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>

                {/* Notes */}
                <div className="space-y-2 pt-3 border-t border-[#E5E7EB]">
                  <label
                    htmlFor="inv-notes"
                    className="block text-base font-medium text-[#0F172A]"
                  >
                    ملاحظات
                  </label>
                  <textarea
                    id="inv-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="أي ملاحظة عن الضمان أو الاستلام"
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-3 text-base text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
              </div>
            )}
          </div>

          {livePreview && (
            <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-4 flex items-center justify-between gap-3">
              <span className="text-base text-[#64748B]">إجمالي الفاتورة الحالي</span>
              <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                {formatPiasters(livePreview.totalPiasters)}
              </span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[48px] sm:w-40 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
            >
              رجوع
            </button>
            <button
              type="button"
              onClick={handleStep2Next}
              className="min-h-[48px] flex-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
            >
              التالي: المراجعة
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: Review & Save */}
      {step === 3 && reviewParsed && reviewParsed.ok && (
        <section className="space-y-5">
          {duplicateInvoice && (
            <div
              role="status"
              className="rounded-xl bg-[#FFF4D6] px-4 py-3 text-[#7A5200] flex items-start gap-2.5"
            >
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-base">
                تنبيه: رقم الفاتورة ({supplierInvoiceNumber}) مسجّل قبل كده لنفس المورد بتاريخ{' '}
                <span className="tabular-nums font-semibold">
                  {formatIsoDateDisplay(duplicateInvoice.date)}
                </span>
                .
              </p>
            </div>
          )}

          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xl font-bold text-[#0F172A]">
                {selectedSupplier?.name ?? 'مورد'}
              </h3>
              <span className="text-base text-[#64748B] tabular-nums">
                {formatIsoDateDisplay(date)}
              </span>
            </div>
            {supplierInvoiceNumber && (
              <p className="text-base text-[#64748B] tabular-nums">
                رقم فاتورة المورد: {supplierInvoiceNumber}
              </p>
            )}
          </div>

          {/* Item breakdown */}
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-[#0F172A]">تفصيل الأصناف وتكلفة القطعة</h3>
            {reviewParsed.calc.lines.map((line) => (
              <article
                key={line.id}
                className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-4 space-y-2"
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
                  {line.quantity} × {formatPiasters(line.unitPricePiasters)} ={' '}
                  {formatPiasters(line.lineValuePiasters)}
                </div>
                {(line.discountSharePiasters > 0 || line.taxSharePiasters > 0) && (
                  <div className="text-sm text-[#64748B] tabular-nums">
                    {line.discountSharePiasters > 0 && (
                      <span>نصيب الخصم: -{formatPiasters(line.discountSharePiasters)}</span>
                    )}
                    {line.discountSharePiasters > 0 && line.taxSharePiasters > 0 && ' · '}
                    {line.taxSharePiasters > 0 && (
                      <span>نصيب الضريبة: +{formatPiasters(line.taxSharePiasters)}</span>
                    )}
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
          </div>

          {/* Totals summary */}
          <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-3 text-base">
            <div className="flex items-center justify-between">
              <span className="text-[#64748B]">إجمالي الأصناف</span>
              <span className="font-medium text-[#0F172A] tabular-nums">
                {formatPiasters(reviewParsed.calc.itemsTotalPiasters)}
              </span>
            </div>
            {reviewParsed.calc.discountPiasters > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">الخصم</span>
                <span className="font-medium text-[#2E7D5B] tabular-nums">
                  -{formatPiasters(reviewParsed.calc.discountPiasters)}
                </span>
              </div>
            )}
            {reviewParsed.calc.taxPiasters > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">
                  الضريبة{taxMode === 'percent' ? ` (${taxText || 0}%)` : ''}
                </span>
                <span className="font-medium text-[#0F172A] tabular-nums">
                  +{formatPiasters(reviewParsed.calc.taxPiasters)}
                </span>
              </div>
            )}
            <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between">
              <span className="text-lg font-bold text-[#0F172A]">الإجمالي النهائي</span>
              <span className="text-2xl font-bold text-[#0F172A] tabular-nums">
                {formatPiasters(reviewParsed.calc.totalPiasters)}
              </span>
            </div>

            {reviewParsed.calc.shippingReferencePiasters > 0 && (
              <div className="rounded-xl bg-[#FFF4D6] px-4 py-3 text-[#7A5200] flex items-center justify-between gap-2">
                <span>الشحن (للعلم فقط - لا يُضاف للإجمالي)</span>
                <span className="font-semibold tabular-nums whitespace-nowrap">
                  {formatPiasters(reviewParsed.calc.shippingReferencePiasters)}
                </span>
              </div>
            )}

            {reviewParsed.amountPaidPiasters > 0 && (
              <div className="pt-3 border-t border-[#E5E7EB] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">المدفوع مع الفاتورة</span>
                  <span className="font-semibold text-[#2E7D5B] tabular-nums">
                    {formatPiasters(reviewParsed.amountPaidPiasters)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#64748B]">المتبقي من الفاتورة</span>
                  <span className="font-bold text-[#0F172A] tabular-nums">
                    {formatPiasters(
                      Math.max(
                        0,
                        reviewParsed.calc.totalPiasters - reviewParsed.amountPaidPiasters
                      )
                    )}
                  </span>
                </div>
              </div>
            )}

            {notes.trim() && (
              <div className="pt-3 border-t border-[#E5E7EB] text-[#64748B]">
                ملاحظات: {notes}
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[48px] sm:w-44 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
            >
              رجوع للتعديل
            </button>
            <button
              type="button"
              onClick={handleFinalSave}
              className="min-h-[48px] flex-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
            >
              {isEditing ? 'حفظ التعديل' : 'حفظ'}
            </button>
          </div>
        </section>
      )}

      {/* Quick Add Supplier Modal (without leaving invoice) */}
      {quickSupOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-sup-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 id="quick-sup-title" className="text-xl font-bold text-[#0F172A]">
                إضافة مورد سريع
              </h3>
              <button
                type="button"
                onClick={() => setQuickSupOpen(false)}
                className="min-h-[44px] px-3 rounded-xl text-base text-[#64748B] hover:bg-[#F6F8FB] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                <span>إغلاق</span>
              </button>
            </div>
            {quickSupError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] text-base"
              >
                {quickSupError}
              </div>
            )}
            <form onSubmit={handleQuickSupplierSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="quick-sup-name"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  اسم المورد
                </label>
                <input
                  id="quick-sup-name"
                  type="text"
                  required
                  value={quickSupName}
                  onChange={(e) => setQuickSupName(e.target.value)}
                  placeholder="مثال: شركة النور للكمبيوتر"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] px-4 text-base text-[#0F172A]"
                />
              </div>
              <div>
                <label
                  htmlFor="quick-sup-phone"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  رقم التليفون (اختياري)
                </label>
                <input
                  id="quick-sup-phone"
                  type="tel"
                  dir="ltr"
                  value={quickSupPhone}
                  onChange={(e) => setQuickSupPhone(e.target.value)}
                  placeholder="01012345678"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] px-4 text-base text-[#0F172A] text-right tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
              >
                حفظ واختيار المورد
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Product Modal (without leaving invoice) */}
      {quickPrdOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-prd-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 id="quick-prd-title" className="text-xl font-bold text-[#0F172A]">
                إضافة صنف سريع
              </h3>
              <button
                type="button"
                onClick={() => setQuickPrdOpen(false)}
                className="min-h-[44px] px-3 rounded-xl text-base text-[#64748B] hover:bg-[#F6F8FB] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                <span>إغلاق</span>
              </button>
            </div>
            {quickPrdError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] text-base"
              >
                {quickPrdError}
              </div>
            )}
            <form onSubmit={handleQuickProductSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="quick-prd-name"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  اسم الصنف أو الموديل
                </label>
                <input
                  id="quick-prd-name"
                  type="text"
                  required
                  dir="auto"
                  value={quickPrdName}
                  onChange={(e) => setQuickPrdName(e.target.value)}
                  placeholder="مثال: RTX 4060 8GB"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] px-4 text-base text-[#0F172A]"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
              >
                حفظ واختيار الصنف
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
