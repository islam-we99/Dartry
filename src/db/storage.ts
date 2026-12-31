import type {
  InvoiceDraft,
  PaymentVersion,
  Product,
  PurchaseInvoice,
  PurchaseInvoiceVersion,
  SalePriceMode,
  StorageResult,
  Supplier,
  SupplierCredit,
  SupplierCreditVersion,
  SupplierPayment,
} from '../types';
import { generateId } from '../utils/validation';
import { calculateReturnableQuantity } from '../utils/invoiceMath';
import { formatPiasters } from '../utils/money';

function suppliersKey(ownerId: string): string {
  return `pctp_${ownerId}_suppliers_v1`;
}

function productsKey(ownerId: string): string {
  return `pctp_${ownerId}_products_v1`;
}

function invoicesKey(ownerId: string): string {
  return `pctp_${ownerId}_invoices_v1`;
}

function paymentsKey(ownerId: string): string {
  return `pctp_${ownerId}_payments_v1`;
}

function creditsKey(ownerId: string): string {
  return `pctp_${ownerId}_credits_v1`;
}

function invoiceDraftKey(ownerId: string): string {
  return `pctp_${ownerId}_invoice_draft_v1`;
}

function readList<T>(key: string, labelAr: string): StorageResult<T[]> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return { ok: true, data: [] };
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return {
        ok: false,
        errorKind: 'corrupted',
        error: `قائمة ${labelAr} المحفوظة فيها مشكلة في التنسيق. جرب تحديث الصفحة.`,
      };
    }
    return { ok: true, data: parsed as T[] };
  } catch {
    return {
      ok: false,
      errorKind: 'corrupted',
      error: `مقدرناش نقرأ بيانات ${labelAr} من الجهاز. تأكد إن التخزين المحلي مسموح في المتصفح.`,
    };
  }
}

function storageWriteError(err: unknown, labelAr: string): StorageResult<never> {
  const isQuota =
    err instanceof DOMException &&
    (err.name === 'QuotaExceededError' || err.code === 22);
  return {
    ok: false,
    errorKind: isQuota ? 'quota' : 'unavailable',
    error: isQuota
      ? `مساحة الحفظ على الجهاز اتملت فمقدرناش نحفظ ${labelAr}.`
      : `مقدرناش نحفظ بيانات ${labelAr} على الجهاز ده. تأكد من إعدادات المتصفح.`,
  };
}

function writeList<T>(key: string, items: T[], labelAr: string): StorageResult<T[]> {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
    return { ok: true, data: items };
  } catch (err) {
    return storageWriteError(err, labelAr);
  }
}

interface RelatedWrite {
  key: string;
  items: unknown[];
  labelAr: string;
}

/**
 * Writes several localStorage keys as one unit (for example an invoice and its
 * linked payment). localStorage has no real transaction, so this reads the old
 * values first and puts them back if any write fails. A failed setItem leaves
 * that key unchanged, and putting back an older (smaller) value fits the quota
 * again.
 */
function writeListsAtomically(writes: RelatedWrite[]): StorageResult<void> {
  const snapshots: Array<{ key: string; raw: string | null }> = [];
  try {
    for (const w of writes) {
      snapshots.push({ key: w.key, raw: window.localStorage.getItem(w.key) });
    }
  } catch (err) {
    return storageWriteError(err, writes[0]?.labelAr ?? 'البيانات');
  }

  const written: string[] = [];
  for (const w of writes) {
    try {
      window.localStorage.setItem(w.key, JSON.stringify(w.items));
      written.push(w.key);
    } catch (err) {
      for (const key of written.reverse()) {
        const snap = snapshots.find((s) => s.key === key);
        if (!snap) continue;
        try {
          if (snap.raw === null) {
            window.localStorage.removeItem(key);
          } else {
            window.localStorage.setItem(key, snap.raw);
          }
        } catch {
          // Best effort: nothing else to do if restoring also fails
        }
      }
      return storageWriteError(err, w.labelAr);
    }
  }
  return { ok: true };
}

function validateInvoiceAmountPaid(payload: SaveInvoicePayload): string | null {
  if (!Number.isFinite(payload.amountPaidPiasters) || payload.amountPaidPiasters < 0) {
    return 'المبلغ المدفوع مع الفاتورة غير صحيح.';
  }
  if (payload.amountPaidPiasters > payload.totalPiasters) {
    return `المبلغ المدفوع أكبر من إجمالي الفاتورة (${formatPiasters(payload.totalPiasters)}).`;
  }
  return null;
}

// Suppliers

export function loadSuppliers(ownerId: string): StorageResult<Supplier[]> {
  return readList<Supplier>(suppliersKey(ownerId), 'الموردين');
}

export function addSupplier(
  ownerId: string,
  input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }
): StorageResult<Supplier[]> {
  const existing = loadSuppliers(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const next: Supplier = {
    id: generateId('sup'),
    ownerId,
    name: input.name.trim(),
    phone: input.phone.trim(),
    openingBalancePiasters: Math.round(input.openingBalancePiasters),
    notes: input.notes.trim(),
    archived: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    history: [],
  };

  return writeList(suppliersKey(ownerId), [next, ...existing.data], 'الموردين');
}

export function updateSupplier(
  ownerId: string,
  id: string,
  input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }
): StorageResult<Supplier[]> {
  const existing = loadSuppliers(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const updatedList = existing.data.map((s) => {
    if (s.id !== id) return s;
    const prevVersion = {
      name: s.name,
      phone: s.phone,
      openingBalancePiasters: s.openingBalancePiasters,
      notes: s.notes,
      savedAt: s.updatedAt,
    };
    return {
      ...s,
      name: input.name.trim(),
      phone: input.phone.trim(),
      openingBalancePiasters: Math.round(input.openingBalancePiasters),
      notes: input.notes.trim(),
      updatedAt: now,
      history: [prevVersion, ...s.history],
    };
  });

  return writeList(suppliersKey(ownerId), updatedList, 'الموردين');
}

export function setSupplierArchived(
  ownerId: string,
  id: string,
  archived: boolean
): StorageResult<Supplier[]> {
  const existing = loadSuppliers(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const updatedList = existing.data.map((s) => {
    if (s.id !== id) return s;
    return {
      ...s,
      archived,
      archivedAt: archived ? now : null,
      updatedAt: now,
    };
  });

  return writeList(suppliersKey(ownerId), updatedList, 'الموردين');
}

/**
 * Permanently removes an archived supplier. Blocked when the supplier still
 * has invoices, payments, or credits so no record is left without its supplier.
 */
export function deleteArchivedSupplier(
  ownerId: string,
  supplierId: string
): StorageResult<Supplier[]> {
  const existing = loadSuppliers(ownerId);
  if (!existing.ok || !existing.data) return existing;
  const target = existing.data.find((s) => s.id === supplierId);
  if (!target) {
    return { ok: false, error: 'المورد مش موجود.' };
  }
  if (!target.archived) {
    return { ok: false, error: 'اعمل أرشفة للمورد الأول قبل الحذف النهائي.' };
  }
  const invRes = loadInvoices(ownerId);
  if (!invRes.ok || !invRes.data) {
    return { ok: false, error: invRes.error, errorKind: invRes.errorKind };
  }
  if (invRes.data.some((inv) => inv.supplierId === supplierId)) {
    return { ok: false, error: 'المورد عليه فواتير شراء. احذف الفواتير الأول وبعدين احذف المورد.' };
  }
  const payRes = loadPayments(ownerId);
  if (!payRes.ok || !payRes.data) {
    return { ok: false, error: payRes.error, errorKind: payRes.errorKind };
  }
  if (payRes.data.some((p) => p.supplierId === supplierId)) {
    return { ok: false, error: 'المورد عليه مدفوعات مسجلة. احذف المدفوعات الأول وبعدين احذف المورد.' };
  }
  const crdRes = loadCredits(ownerId);
  if (!crdRes.ok || !crdRes.data) {
    return { ok: false, error: crdRes.error, errorKind: crdRes.errorKind };
  }
  if (crdRes.data.some((c) => c.supplierId === supplierId)) {
    return { ok: false, error: 'المورد عليه خصومات أو مرتجعات. احذفها الأول وبعدين احذف المورد.' };
  }
  return writeList(
    suppliersKey(ownerId),
    existing.data.filter((s) => s.id !== supplierId),
    'الموردين'
  );
}

// Products

export function loadProducts(ownerId: string): StorageResult<Product[]> {
  return readList<Product>(productsKey(ownerId), 'الأصناف');
}

export function addProduct(
  ownerId: string,
  input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }
): StorageResult<Product[]> {
  const existing = loadProducts(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const next: Product = {
    id: generateId('prd'),
    ownerId,
    name: input.name.trim(),
    category: input.category.trim(),
    brand: input.brand.trim(),
    notes: input.notes.trim(),
    archived: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    history: [],
  };

  return writeList(productsKey(ownerId), [next, ...existing.data], 'الأصناف');
}

export function updateProduct(
  ownerId: string,
  id: string,
  input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }
): StorageResult<Product[]> {
  const existing = loadProducts(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const updatedList = existing.data.map((p) => {
    if (p.id !== id) return p;
    const prevVersion = {
      name: p.name,
      category: p.category,
      brand: p.brand,
      notes: p.notes,
      savedAt: p.updatedAt,
    };
    return {
      ...p,
      name: input.name.trim(),
      category: input.category.trim(),
      brand: input.brand.trim(),
      notes: input.notes.trim(),
      updatedAt: now,
      history: [prevVersion, ...p.history],
    };
  });

  return writeList(productsKey(ownerId), updatedList, 'الأصناف');
}

export function setProductArchived(
  ownerId: string,
  id: string,
  archived: boolean
): StorageResult<Product[]> {
  const existing = loadProducts(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const updatedList = existing.data.map((p) => {
    if (p.id !== id) return p;
    return {
      ...p,
      archived,
      archivedAt: archived ? now : null,
      updatedAt: now,
    };
  });

  return writeList(productsKey(ownerId), updatedList, 'الأصناف');
}

/**
 * Permanently removes an archived product. Old invoices keep their own name
 * snapshot, but the product will no longer show in the warehouse or lists.
 */
export function deleteArchivedProduct(
  ownerId: string,
  productId: string
): StorageResult<Product[]> {
  const existing = loadProducts(ownerId);
  if (!existing.ok || !existing.data) return existing;
  const target = existing.data.find((p) => p.id === productId);
  if (!target) {
    return { ok: false, error: 'الصنف مش موجود.' };
  }
  if (!target.archived) {
    return { ok: false, error: 'اعمل أرشفة للصنف الأول قبل الحذف النهائي.' };
  }
  return writeList(
    productsKey(ownerId),
    existing.data.filter((p) => p.id !== productId),
    'الأصناف'
  );
}

export interface ProductSalePriceInput {
  mode: SalePriceMode;
  /** Fixed price in piasters (kept even when mode is percent so toggling is lossless). */
  salePricePiasters: number | null;
  /** Markup percentage over average cost (kept even when mode is fixed). */
  salePricePercent: number | null;
}

export function setProductSalePrice(
  ownerId: string,
  id: string,
  pricing: ProductSalePriceInput
): StorageResult<Product[]> {
  const existing = loadProducts(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const updatedList = existing.data.map((p) => {
    if (p.id !== id) return p;
    return {
      ...p,
      salePriceMode: pricing.mode,
      salePricePiasters: pricing.salePricePiasters,
      salePricePercent: pricing.salePricePercent,
      updatedAt: now,
    };
  });

  return writeList(productsKey(ownerId), updatedList, 'الأصناف');
}

// Inline creation helpers returning both list and created item
export function addSupplierWithCreated(
  ownerId: string,
  input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }
): StorageResult<{ list: Supplier[]; created: Supplier }> {
  const existing = loadSuppliers(ownerId);
  if (!existing.ok || !existing.data) {
    return { ok: false, error: existing.error, errorKind: existing.errorKind };
  }

  const now = new Date().toISOString();
  const created: Supplier = {
    id: generateId('sup'),
    ownerId,
    name: input.name.trim(),
    phone: input.phone.trim(),
    openingBalancePiasters: Math.round(input.openingBalancePiasters),
    notes: input.notes.trim(),
    archived: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    history: [],
  };

  const saved = writeList(suppliersKey(ownerId), [created, ...existing.data], 'الموردين');
  if (!saved.ok || !saved.data) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }
  return { ok: true, data: { list: saved.data, created } };
}

export function addProductWithCreated(
  ownerId: string,
  input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }
): StorageResult<{ list: Product[]; created: Product }> {
  const existing = loadProducts(ownerId);
  if (!existing.ok || !existing.data) {
    return { ok: false, error: existing.error, errorKind: existing.errorKind };
  }

  const now = new Date().toISOString();
  const created: Product = {
    id: generateId('prd'),
    ownerId,
    name: input.name.trim(),
    category: input.category.trim(),
    brand: input.brand.trim(),
    notes: input.notes.trim(),
    archived: false,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    history: [],
  };

  const saved = writeList(productsKey(ownerId), [created, ...existing.data], 'الأصناف');
  if (!saved.ok || !saved.data) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }
  return { ok: true, data: { list: saved.data, created } };
}

// Purchase Invoices

export function loadInvoices(ownerId: string): StorageResult<PurchaseInvoice[]> {
  return readList<PurchaseInvoice>(invoicesKey(ownerId), 'فواتير الشراء');
}

export function loadPayments(ownerId: string): StorageResult<SupplierPayment[]> {
  return readList<SupplierPayment>(paymentsKey(ownerId), 'المدفوعات');
}

export type SaveInvoicePayload = Omit<
  PurchaseInvoice,
  'id' | 'ownerId' | 'status' | 'cancelledAt' | 'cancelReason' | 'version' | 'createdAt' | 'updatedAt' | 'history'
>;

export function addInvoice(
  ownerId: string,
  payload: SaveInvoicePayload
): StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[]; created: PurchaseInvoice }> {
  const invRes = loadInvoices(ownerId);
  if (!invRes.ok || !invRes.data) {
    return { ok: false, error: invRes.error, errorKind: invRes.errorKind };
  }
  const payRes = loadPayments(ownerId);
  if (!payRes.ok || !payRes.data) {
    return { ok: false, error: payRes.error, errorKind: payRes.errorKind };
  }

  const paidError = validateInvoiceAmountPaid(payload);
  if (paidError) {
    return { ok: false, error: paidError };
  }

  const now = new Date().toISOString();
  const created: PurchaseInvoice = {
    ...payload,
    id: generateId('inv'),
    ownerId,
    status: 'active',
    cancelledAt: null,
    cancelReason: '',
    version: 1,
    createdAt: now,
    updatedAt: now,
    history: [],
  };

  const nextInvoices = [created, ...invRes.data];
  let nextPayments = payRes.data;
  const writes: RelatedWrite[] = [
    { key: invoicesKey(ownerId), items: nextInvoices, labelAr: 'فواتير الشراء' },
  ];

  if (created.amountPaidPiasters > 0) {
    const linkedPay: SupplierPayment = {
      id: generateId('pay'),
      ownerId,
      supplierId: created.supplierId,
      date: created.date,
      amountPiasters: created.amountPaidPiasters,
      source: 'invoice',
      invoiceId: created.id,
      notes: created.supplierInvoiceNumber
        ? `مدفوع مع فاتورة رقم ${created.supplierInvoiceNumber}`
        : 'مدفوع مع فاتورة شراء',
      cancelled: false,
      createdAt: now,
      updatedAt: now,
    };
    nextPayments = [linkedPay, ...payRes.data];
    writes.push({ key: paymentsKey(ownerId), items: nextPayments, labelAr: 'المدفوعات' });
  }

  const saved = writeListsAtomically(writes);
  if (!saved.ok) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }

  return {
    ok: true,
    data: { invoices: nextInvoices, payments: nextPayments, created },
  };
}

export function updateInvoice(
  ownerId: string,
  invoiceId: string,
  payload: SaveInvoicePayload
): StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[]; updated: PurchaseInvoice }> {
  const invRes = loadInvoices(ownerId);
  if (!invRes.ok || !invRes.data) {
    return { ok: false, error: invRes.error, errorKind: invRes.errorKind };
  }
  const payRes = loadPayments(ownerId);
  if (!payRes.ok || !payRes.data) {
    return { ok: false, error: payRes.error, errorKind: payRes.errorKind };
  }

  const target = invRes.data.find((inv) => inv.id === invoiceId);
  if (!target) {
    return { ok: false, error: 'مقدرناش نلاقي الفاتورة دي لتعديلها. حدث الصفحة وجرب تاني.' };
  }

  const paidError = validateInvoiceAmountPaid(payload);
  if (paidError) {
    return { ok: false, error: paidError };
  }

  const now = new Date().toISOString();
  const prevVersion: PurchaseInvoiceVersion = {
    supplierId: target.supplierId,
    supplierNameSnapshot: target.supplierNameSnapshot,
    date: target.date,
    supplierInvoiceNumber: target.supplierInvoiceNumber,
    items: target.items,
    itemsTotalPiasters: target.itemsTotalPiasters,
    discountMode: target.discountMode,
    discountValue: target.discountValue,
    discountPiasters: target.discountPiasters,
    taxEnabled: target.taxEnabled,
    taxMode: target.taxMode,
    taxValue: target.taxValue,
    taxPiasters: target.taxPiasters,
    totalPiasters: target.totalPiasters,
    shippingReferencePiasters: target.shippingReferencePiasters,
    amountPaidPiasters: target.amountPaidPiasters,
    notes: target.notes,
    savedAt: target.updatedAt,
  };

  const updated: PurchaseInvoice = {
    ...target,
    ...payload,
    version: target.version + 1,
    updatedAt: now,
    history: [prevVersion, ...target.history],
  };

  const nextInvoices = invRes.data.map((inv) => (inv.id === invoiceId ? updated : inv));

  // Sync linked invoice payment record
  const existingPay = payRes.data.find(
    (p) => p.source === 'invoice' && p.invoiceId === invoiceId
  );
  let nextPayments = payRes.data;
  if (updated.amountPaidPiasters > 0) {
    if (existingPay) {
      nextPayments = payRes.data.map((p) =>
        p.id === existingPay.id
          ? {
              ...p,
              supplierId: updated.supplierId,
              date: updated.date,
              amountPiasters: updated.amountPaidPiasters,
              cancelled: updated.status === 'cancelled',
              notes: updated.supplierInvoiceNumber
                ? `مدفوع مع فاتورة رقم ${updated.supplierInvoiceNumber}`
                : 'مدفوع مع فاتورة شراء',
              updatedAt: now,
            }
          : p
      );
    } else {
      const linkedPay: SupplierPayment = {
        id: generateId('pay'),
        ownerId,
        supplierId: updated.supplierId,
        date: updated.date,
        amountPiasters: updated.amountPaidPiasters,
        source: 'invoice',
        invoiceId: updated.id,
        notes: updated.supplierInvoiceNumber
          ? `مدفوع مع فاتورة رقم ${updated.supplierInvoiceNumber}`
          : 'مدفوع مع فاتورة شراء',
        cancelled: updated.status === 'cancelled',
        createdAt: now,
        updatedAt: now,
      };
      nextPayments = [linkedPay, ...payRes.data];
    }
  } else if (existingPay) {
    nextPayments = payRes.data.map((p) =>
      p.id === existingPay.id ? { ...p, cancelled: true, amountPiasters: 0, updatedAt: now } : p
    );
  }

  const writes: RelatedWrite[] = [
    { key: invoicesKey(ownerId), items: nextInvoices, labelAr: 'فواتير الشراء' },
  ];
  if (nextPayments !== payRes.data) {
    writes.push({ key: paymentsKey(ownerId), items: nextPayments, labelAr: 'المدفوعات' });
  }
  const saved = writeListsAtomically(writes);
  if (!saved.ok) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }

  return {
    ok: true,
    data: { invoices: nextInvoices, payments: nextPayments, updated },
  };
}

export function cancelInvoice(
  ownerId: string,
  invoiceId: string,
  reason: string
): StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[] }> {
  const invRes = loadInvoices(ownerId);
  if (!invRes.ok || !invRes.data) {
    return { ok: false, error: invRes.error, errorKind: invRes.errorKind };
  }
  const payRes = loadPayments(ownerId);
  if (!payRes.ok || !payRes.data) {
    return { ok: false, error: payRes.error, errorKind: payRes.errorKind };
  }

  const now = new Date().toISOString();
  const nextInvoices = invRes.data.map((inv) => {
    if (inv.id !== invoiceId) return inv;
    return {
      ...inv,
      status: 'cancelled' as const,
      cancelledAt: now,
      cancelReason: reason.trim(),
      updatedAt: now,
    };
  });

  const nextPayments = payRes.data.map((p) =>
    p.source === 'invoice' && p.invoiceId === invoiceId
      ? { ...p, cancelled: true, updatedAt: now }
      : p
  );
  const saved = writeListsAtomically([
    { key: invoicesKey(ownerId), items: nextInvoices, labelAr: 'فواتير الشراء' },
    { key: paymentsKey(ownerId), items: nextPayments, labelAr: 'المدفوعات' },
  ]);
  if (!saved.ok) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }

  return { ok: true, data: { invoices: nextInvoices, payments: nextPayments } };
}

/**
 * Permanently removes a cancelled invoice and its linked invoice payment.
 * Only cancelled invoices can be deleted, so an active invoice can never be
 * erased by mistake.
 */
export function deleteCancelledInvoice(
  ownerId: string,
  invoiceId: string
): StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[] }> {
  const invRes = loadInvoices(ownerId);
  if (!invRes.ok || !invRes.data) {
    return { ok: false, error: invRes.error, errorKind: invRes.errorKind };
  }
  const target = invRes.data.find((inv) => inv.id === invoiceId);
  if (!target) {
    return { ok: false, error: 'الفاتورة مش موجودة.' };
  }
  if (target.status !== 'cancelled') {
    return { ok: false, error: 'مينفعش تحذف فاتورة إلا بعد إلغائها.' };
  }
  const payRes = loadPayments(ownerId);
  if (!payRes.ok || !payRes.data) {
    return { ok: false, error: payRes.error, errorKind: payRes.errorKind };
  }

  const nextInvoices = invRes.data.filter((inv) => inv.id !== invoiceId);
  const nextPayments = payRes.data.filter(
    (p) => !(p.source === 'invoice' && p.invoiceId === invoiceId)
  );

  const writes: RelatedWrite[] = [
    { key: invoicesKey(ownerId), items: nextInvoices, labelAr: 'فواتير الشراء' },
  ];
  if (nextPayments.length !== payRes.data.length) {
    writes.push({ key: paymentsKey(ownerId), items: nextPayments, labelAr: 'المدفوعات' });
  }
  const saved = writeListsAtomically(writes);
  if (!saved.ok) {
    return { ok: false, error: saved.error, errorKind: saved.errorKind };
  }

  return { ok: true, data: { invoices: nextInvoices, payments: nextPayments } };
}

// Invoice autosave draft on device

export function loadInvoiceDraft(ownerId: string): InvoiceDraft | null {
  try {
    const raw = window.localStorage.getItem(invoiceDraftKey(ownerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InvoiceDraft;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveInvoiceDraft(ownerId: string, draft: InvoiceDraft): void {
  try {
    window.localStorage.setItem(invoiceDraftKey(ownerId), JSON.stringify(draft));
  } catch {
    // Draft autosave is best-effort; final save reports storage errors clearly
  }
}

export function clearInvoiceDraft(ownerId: string): void {
  try {
    window.localStorage.removeItem(invoiceDraftKey(ownerId));
  } catch {
    // Ignore errors clearing draft
  }
}

/**
 * A draft only counts as a pending/resumable invoice once the user has
 * entered step 2 (items). New drafts carry the explicit `reachedStep2` flag.
 *
 * Drafts saved by older versions have no flag, so for those we infer step-2
 * progress from any data that can only be entered after step 1. This keeps
 * genuinely half-filled invoices while discarding supplier/date-only drafts
 * that were autosaved too early.
 */
export function isResumableInvoiceDraft(
  draft: InvoiceDraft | null | undefined
): draft is InvoiceDraft {
  if (!draft || typeof draft !== 'object') return false;

  if ((draft as { reachedStep2?: unknown }).reachedStep2 === true) {
    return true;
  }

  const d = draft as Partial<InvoiceDraft>;

  const hasItemWork = Array.isArray(d.items)
    ? d.items.some(
        (it) =>
          Boolean(it?.productId) ||
          Boolean(typeof it?.unitPriceText === 'string' && it.unitPriceText.trim())
      )
    : false;

  return (
    hasItemWork ||
    Boolean(d.supplierInvoiceNumber && d.supplierInvoiceNumber.trim()) ||
    Boolean(d.notes && d.notes.trim()) ||
    Boolean(d.discountText && d.discountText.trim()) ||
    Boolean(d.shippingText && d.shippingText.trim()) ||
    Boolean(d.amountPaidText && d.amountPaidText.trim()) ||
    Boolean(d.photoDataUrl) ||
    d.taxEnabled === true
  );
}

// Standalone Supplier Payments (دفعت لمورد)

export function addManualPayment(
  ownerId: string,
  input: {
    supplierId: string;
    date: string;
    amountPiasters: number;
    notes: string;
  }
): StorageResult<SupplierPayment[]> {
  const existing = loadPayments(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const created: SupplierPayment = {
    id: generateId('pay'),
    ownerId,
    supplierId: input.supplierId,
    date: input.date,
    amountPiasters: Math.round(input.amountPiasters),
    source: 'manual',
    invoiceId: null,
    notes: input.notes.trim(),
    cancelled: false,
    cancelledAt: null,
    cancelReason: '',
    createdAt: now,
    updatedAt: now,
    history: [],
  };

  return writeList(paymentsKey(ownerId), [created, ...existing.data], 'المدفوعات');
}

export function updatePayment(
  ownerId: string,
  paymentId: string,
  input: {
    supplierId: string;
    date: string;
    amountPiasters: number;
    notes: string;
  }
): StorageResult<SupplierPayment[]> {
  const existing = loadPayments(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const nextList = existing.data.map((p) => {
    if (p.id !== paymentId) return p;
    const prev: PaymentVersion = {
      supplierId: p.supplierId,
      date: p.date,
      amountPiasters: p.amountPiasters,
      notes: p.notes,
      savedAt: p.updatedAt,
    };
    return {
      ...p,
      supplierId: input.supplierId,
      date: input.date,
      amountPiasters: Math.round(input.amountPiasters),
      notes: input.notes.trim(),
      updatedAt: now,
      history: [prev, ...(p.history ?? [])],
    };
  });

  return writeList(paymentsKey(ownerId), nextList, 'المدفوعات');
}

export function cancelPayment(
  ownerId: string,
  paymentId: string,
  reason: string
): StorageResult<SupplierPayment[]> {
  const existing = loadPayments(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const nextList = existing.data.map((p) => {
    if (p.id !== paymentId) return p;
    return {
      ...p,
      cancelled: true,
      cancelledAt: now,
      cancelReason: reason.trim(),
      updatedAt: now,
    };
  });

  return writeList(paymentsKey(ownerId), nextList, 'المدفوعات');
}

/**
 * Permanently removes a cancelled standalone payment. Invoice-linked payments
 * are deleted together with their invoice instead.
 */
export function deleteCancelledPayment(
  ownerId: string,
  paymentId: string
): StorageResult<SupplierPayment[]> {
  const existing = loadPayments(ownerId);
  if (!existing.ok || !existing.data) return existing;
  const target = existing.data.find((p) => p.id === paymentId);
  if (!target) {
    return { ok: false, error: 'الدفعة مش موجودة.' };
  }
  if (target.source === 'invoice') {
    return { ok: false, error: 'الدفعة دي مرتبطة بفاتورة شراء. احذفها من جوه الفاتورة.' };
  }
  if (!target.cancelled) {
    return { ok: false, error: 'مينفعش تحذف دفعة إلا بعد إلغائها.' };
  }
  return writeList(
    paymentsKey(ownerId),
    existing.data.filter((p) => p.id !== paymentId),
    'المدفوعات'
  );
}

// Supplier Credits / Returned Goods (خصم من حساب المورد)

export function loadCredits(ownerId: string): StorageResult<SupplierCredit[]> {
  return readList<SupplierCredit>(creditsKey(ownerId), 'الخصومات والمرتجعات');
}

/**
 * A returned item can never be more than what was bought from the same supplier.
 * Non-item credits (price discounts) are not checked here.
 */
function validateCreditReturn(
  ownerId: string,
  input: { supplierId: string; productId: string | null; quantity: number | null },
  excludeCreditId?: string
): StorageResult<void> {
  if (!input.productId || input.quantity === null) return { ok: true };
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return { ok: false, error: 'عدد القطع المرتجعة لازم يكون رقم صحيح أكبر من صفر.' };
  }
  const invRes = loadInvoices(ownerId);
  if (!invRes.ok || !invRes.data) {
    return { ok: false, error: invRes.error, errorKind: invRes.errorKind };
  }
  const creditsRes = loadCredits(ownerId);
  if (!creditsRes.ok || !creditsRes.data) {
    return { ok: false, error: creditsRes.error, errorKind: creditsRes.errorKind };
  }
  const available = calculateReturnableQuantity(
    input.productId,
    input.supplierId,
    invRes.data,
    creditsRes.data,
    excludeCreditId
  );
  if (input.quantity > available) {
    return {
      ok: false,
      error:
        available > 0
          ? `عدد القطع المرتجعة أكبر من الكمية المشتراة من المورد ده. المتاح للارتجاع: ${available} قطعة.`
          : 'مفيش كميات مشتراة من المورد ده للصنف ده، فمينفعش يتسجل مرتجع.',
    };
  }
  return { ok: true };
}

export function addSupplierCredit(
  ownerId: string,
  input: {
    supplierId: string;
    date: string;
    amountPiasters: number;
    reason: string;
    productId: string | null;
    productNameSnapshot: string;
    quantity: number | null;
    unitCostPiasters: number | null;
  }
): StorageResult<SupplierCredit[]> {
  const existing = loadCredits(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const returnError = validateCreditReturn(ownerId, input);
  if (!returnError.ok) {
    return { ok: false, error: returnError.error, errorKind: returnError.errorKind };
  }

  const now = new Date().toISOString();
  const created: SupplierCredit = {
    id: generateId('crd'),
    ownerId,
    supplierId: input.supplierId,
    date: input.date,
    amountPiasters: Math.round(input.amountPiasters),
    reason: input.reason.trim(),
    productId: input.productId,
    productNameSnapshot: input.productNameSnapshot,
    quantity: input.quantity,
    unitCostPiasters: input.unitCostPiasters !== null ? Math.round(input.unitCostPiasters) : null,
    cancelled: false,
    cancelledAt: null,
    cancelReason: '',
    createdAt: now,
    updatedAt: now,
    history: [],
  };

  return writeList(creditsKey(ownerId), [created, ...existing.data], 'الخصومات والمرتجعات');
}

export function updateSupplierCredit(
  ownerId: string,
  creditId: string,
  input: {
    supplierId: string;
    date: string;
    amountPiasters: number;
    reason: string;
    productId: string | null;
    productNameSnapshot: string;
    quantity: number | null;
    unitCostPiasters: number | null;
  }
): StorageResult<SupplierCredit[]> {
  const existing = loadCredits(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const returnError = validateCreditReturn(ownerId, input, creditId);
  if (!returnError.ok) {
    return { ok: false, error: returnError.error, errorKind: returnError.errorKind };
  }

  const now = new Date().toISOString();
  const nextList = existing.data.map((c) => {
    if (c.id !== creditId) return c;
    const prev: SupplierCreditVersion = {
      supplierId: c.supplierId,
      date: c.date,
      amountPiasters: c.amountPiasters,
      reason: c.reason,
      productId: c.productId,
      productNameSnapshot: c.productNameSnapshot,
      quantity: c.quantity,
      unitCostPiasters: c.unitCostPiasters,
      savedAt: c.updatedAt,
    };
    return {
      ...c,
      supplierId: input.supplierId,
      date: input.date,
      amountPiasters: Math.round(input.amountPiasters),
      reason: input.reason.trim(),
      productId: input.productId,
      productNameSnapshot: input.productNameSnapshot,
      quantity: input.quantity,
      unitCostPiasters: input.unitCostPiasters !== null ? Math.round(input.unitCostPiasters) : null,
      updatedAt: now,
      history: [prev, ...c.history],
    };
  });

  return writeList(creditsKey(ownerId), nextList, 'الخصومات والمرتجعات');
}

export function cancelSupplierCredit(
  ownerId: string,
  creditId: string,
  reason: string
): StorageResult<SupplierCredit[]> {
  const existing = loadCredits(ownerId);
  if (!existing.ok || !existing.data) return existing;

  const now = new Date().toISOString();
  const nextList = existing.data.map((c) => {
    if (c.id !== creditId) return c;
    return {
      ...c,
      cancelled: true,
      cancelledAt: now,
      cancelReason: reason.trim(),
      updatedAt: now,
    };
  });

  return writeList(creditsKey(ownerId), nextList, 'الخصومات والمرتجعات');
}

/** Permanently removes a cancelled credit/return entry. */
export function deleteCancelledCredit(
  ownerId: string,
  creditId: string
): StorageResult<SupplierCredit[]> {
  const existing = loadCredits(ownerId);
  if (!existing.ok || !existing.data) return existing;
  const target = existing.data.find((c) => c.id === creditId);
  if (!target) {
    return { ok: false, error: 'الخصم مش موجود.' };
  }
  if (!target.cancelled) {
    return { ok: false, error: 'مينفعش تحذف خصم إلا بعد إلغائه.' };
  }
  return writeList(
    creditsKey(ownerId),
    existing.data.filter((c) => c.id !== creditId),
    'الخصومات والمرتجعات'
  );
}


