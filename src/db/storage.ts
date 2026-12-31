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
import { isSupabaseConfigured, supabase, SUPABASE_NOT_CONFIGURED_ERROR } from './supabase';

// ---------- Generic helpers ----------

function fail<T>(labelAr: string, error?: { message?: string } | null): StorageResult<T> {
  const msg = (error?.message ?? '').toLowerCase();
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return {
      ok: false,
      error: `مش قادرين نوصل بالسيرفر عشان ${labelAr}. اتأكد من الإنترنت وجرب تاني.`,
    };
  }
  if (msg.includes('row-level security') || msg.includes('permission denied')) {
    return {
      ok: false,
      error: `مش مسموح لك بالوصول لبيانات ${labelAr}. سجل الدخول تاني وجرب.`,
    };
  }
  if (msg.includes('foreign key')) {
    return {
      ok: false,
      error: `مقدرناش نحفظ ${labelAr} لأن فيه بيانات مرتبطة بيها. احذف البيانات المرتبطة الأول.`,
    };
  }
  return { ok: false, error: `حصلت مشكلة وإحنا بنتعامل مع ${labelAr}. جرب تاني.` };
}

function notConfigured<T>(): StorageResult<T> {
  return { ok: false, error: SUPABASE_NOT_CONFIGURED_ERROR };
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

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return fallback;
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = toNumber(value, NaN);
  return Number.isNaN(n) ? null : n;
}

// ---------- Row types (snake_case columns) ----------

interface SupplierRow {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  opening_balance_piasters: number;
  notes: string;
  archived: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  history: Supplier['history'];
}

interface ProductRow {
  id: string;
  user_id: string;
  name: string;
  category: string;
  brand: string;
  notes: string;
  sale_price_mode: SalePriceMode | null;
  sale_price_piasters: number | null;
  sale_price_percent: number | null;
  archived: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  history: Product['history'];
}

interface InvoiceRow {
  id: string;
  user_id: string;
  supplier_id: string;
  supplier_name_snapshot: string;
  date: string;
  supplier_invoice_number: string;
  items: PurchaseInvoice['items'];
  items_total_piasters: number;
  discount_mode: PurchaseInvoice['discountMode'];
  discount_value: number;
  discount_piasters: number;
  tax_enabled: boolean;
  tax_mode: PurchaseInvoice['taxMode'];
  tax_value: number;
  tax_piasters: number;
  total_piasters: number;
  shipping_reference_piasters: number;
  amount_paid_piasters: number;
  photo_url: string | null;
  notes: string;
  status: PurchaseInvoice['status'];
  cancelled_at: string | null;
  cancel_reason: string;
  version: number;
  created_at: string;
  updated_at: string;
  history: PurchaseInvoice['history'];
}

interface PaymentRow {
  id: string;
  user_id: string;
  supplier_id: string;
  invoice_id: string | null;
  date: string;
  amount_piasters: number;
  source: SupplierPayment['source'];
  notes: string;
  cancelled: boolean;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  history: SupplierPayment['history'];
}

interface CreditRow {
  id: string;
  user_id: string;
  supplier_id: string;
  date: string;
  amount_piasters: number;
  reason: string;
  product_id: string | null;
  product_name_snapshot: string;
  quantity: number | null;
  unit_cost_piasters: number | null;
  cancelled: boolean;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  history: SupplierCredit['history'];
}

// ---------- Mappers ----------

function rowToSupplier(r: SupplierRow): Supplier {
  return {
    id: r.id,
    ownerId: r.user_id,
    name: r.name ?? '',
    phone: r.phone ?? '',
    openingBalancePiasters: toNumber(r.opening_balance_piasters),
    notes: r.notes ?? '',
    archived: Boolean(r.archived),
    archivedAt: r.archived_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    history: Array.isArray(r.history) ? r.history : [],
  };
}

function supplierToRow(s: Supplier): SupplierRow {
  return {
    id: s.id,
    user_id: s.ownerId,
    name: s.name,
    phone: s.phone,
    opening_balance_piasters: s.openingBalancePiasters,
    notes: s.notes,
    archived: s.archived,
    archived_at: s.archivedAt,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
    history: s.history,
  };
}

function rowToProduct(r: ProductRow): Product {
  return {
    id: r.id,
    ownerId: r.user_id,
    name: r.name ?? '',
    category: r.category ?? '',
    brand: r.brand ?? '',
    notes: r.notes ?? '',
    salePriceMode: r.sale_price_mode ?? undefined,
    salePricePiasters: toNumberOrNull(r.sale_price_piasters),
    salePricePercent: toNumberOrNull(r.sale_price_percent),
    archived: Boolean(r.archived),
    archivedAt: r.archived_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    history: Array.isArray(r.history) ? r.history : [],
  };
}

function productToRow(p: Product): ProductRow {
  return {
    id: p.id,
    user_id: p.ownerId,
    name: p.name,
    category: p.category,
    brand: p.brand,
    notes: p.notes,
    sale_price_mode: p.salePriceMode ?? null,
    sale_price_piasters: p.salePricePiasters ?? null,
    sale_price_percent: p.salePricePercent ?? null,
    archived: p.archived,
    archived_at: p.archivedAt,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
    history: p.history,
  };
}

function rowToInvoice(r: InvoiceRow): PurchaseInvoice {
  return {
    id: r.id,
    ownerId: r.user_id,
    supplierId: r.supplier_id,
    supplierNameSnapshot: r.supplier_name_snapshot ?? '',
    date: r.date,
    supplierInvoiceNumber: r.supplier_invoice_number ?? '',
    items: Array.isArray(r.items) ? r.items : [],
    itemsTotalPiasters: toNumber(r.items_total_piasters),
    discountMode: r.discount_mode,
    discountValue: toNumber(r.discount_value),
    discountPiasters: toNumber(r.discount_piasters),
    taxEnabled: Boolean(r.tax_enabled),
    taxMode: r.tax_mode,
    taxValue: toNumber(r.tax_value),
    taxPiasters: toNumber(r.tax_piasters),
    totalPiasters: toNumber(r.total_piasters),
    shippingReferencePiasters: toNumber(r.shipping_reference_piasters),
    amountPaidPiasters: toNumber(r.amount_paid_piasters),
    photoDataUrl: r.photo_url ?? null,
    notes: r.notes ?? '',
    status: r.status,
    cancelledAt: r.cancelled_at ?? null,
    cancelReason: r.cancel_reason ?? '',
    version: toNumber(r.version, 1),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    history: Array.isArray(r.history) ? r.history : [],
  };
}

function invoiceToRow(inv: PurchaseInvoice): InvoiceRow {
  return {
    id: inv.id,
    user_id: inv.ownerId,
    supplier_id: inv.supplierId,
    supplier_name_snapshot: inv.supplierNameSnapshot,
    date: inv.date,
    supplier_invoice_number: inv.supplierInvoiceNumber,
    items: inv.items,
    items_total_piasters: inv.itemsTotalPiasters,
    discount_mode: inv.discountMode,
    discount_value: inv.discountValue,
    discount_piasters: inv.discountPiasters,
    tax_enabled: inv.taxEnabled,
    tax_mode: inv.taxMode,
    tax_value: inv.taxValue,
    tax_piasters: inv.taxPiasters,
    total_piasters: inv.totalPiasters,
    shipping_reference_piasters: inv.shippingReferencePiasters,
    amount_paid_piasters: inv.amountPaidPiasters,
    photo_url: inv.photoDataUrl || null,
    notes: inv.notes,
    status: inv.status,
    cancelled_at: inv.cancelledAt,
    cancel_reason: inv.cancelReason,
    version: inv.version,
    created_at: inv.createdAt,
    updated_at: inv.updatedAt,
    history: inv.history,
  };
}

function rowToPayment(r: PaymentRow): SupplierPayment {
  return {
    id: r.id,
    ownerId: r.user_id,
    supplierId: r.supplier_id,
    date: r.date,
    amountPiasters: toNumber(r.amount_piasters),
    source: r.source,
    invoiceId: r.invoice_id ?? null,
    notes: r.notes ?? '',
    cancelled: Boolean(r.cancelled),
    cancelledAt: r.cancelled_at ?? null,
    cancelReason: r.cancel_reason ?? '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    history: Array.isArray(r.history) ? r.history : [],
  };
}

function paymentToRow(p: SupplierPayment): PaymentRow {
  return {
    id: p.id,
    user_id: p.ownerId,
    supplier_id: p.supplierId,
    invoice_id: p.invoiceId ?? null,
    date: p.date,
    amount_piasters: p.amountPiasters,
    source: p.source,
    notes: p.notes,
    cancelled: p.cancelled,
    cancelled_at: p.cancelledAt ?? null,
    cancel_reason: p.cancelReason ?? '',
    created_at: p.createdAt,
    updated_at: p.updatedAt,
    history: p.history ?? [],
  };
}

function rowToCredit(r: CreditRow): SupplierCredit {
  return {
    id: r.id,
    ownerId: r.user_id,
    supplierId: r.supplier_id,
    date: r.date,
    amountPiasters: toNumber(r.amount_piasters),
    reason: r.reason ?? '',
    productId: r.product_id ?? null,
    productNameSnapshot: r.product_name_snapshot ?? '',
    quantity: toNumberOrNull(r.quantity),
    unitCostPiasters: toNumberOrNull(r.unit_cost_piasters),
    cancelled: Boolean(r.cancelled),
    cancelledAt: r.cancelled_at ?? null,
    cancelReason: r.cancel_reason ?? '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    history: Array.isArray(r.history) ? r.history : [],
  };
}

function creditToRow(c: SupplierCredit): CreditRow {
  return {
    id: c.id,
    user_id: c.ownerId,
    supplier_id: c.supplierId,
    date: c.date,
    amount_piasters: c.amountPiasters,
    reason: c.reason,
    product_id: c.productId,
    product_name_snapshot: c.productNameSnapshot,
    quantity: c.quantity,
    unit_cost_piasters: c.unitCostPiasters,
    cancelled: c.cancelled,
    cancelled_at: c.cancelledAt,
    cancel_reason: c.cancelReason,
    created_at: c.createdAt,
    updated_at: c.updatedAt,
    history: c.history,
  };
}

// ---------- Shared list loaders ----------

async function selectSuppliers(ownerId: string): Promise<StorageResult<Supplier[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const { data, error } = await supabase
    .from('suppliers')
    .select('*')
    .eq('user_id', ownerId)
    .order('created_at', { ascending: false });
  if (error) return fail('الموردين', error);
  return { ok: true, data: ((data ?? []) as SupplierRow[]).map(rowToSupplier) };
}

async function selectProducts(ownerId: string): Promise<StorageResult<Product[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('user_id', ownerId)
    .order('created_at', { ascending: false });
  if (error) return fail('الأصناف', error);
  return { ok: true, data: ((data ?? []) as ProductRow[]).map(rowToProduct) };
}

async function selectInvoices(ownerId: string): Promise<StorageResult<PurchaseInvoice[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .eq('user_id', ownerId)
    .order('created_at', { ascending: false });
  if (error) return fail('فواتير الشراء', error);
  return { ok: true, data: ((data ?? []) as InvoiceRow[]).map(rowToInvoice) };
}

async function selectPayments(ownerId: string): Promise<StorageResult<SupplierPayment[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', ownerId)
    .order('created_at', { ascending: false });
  if (error) return fail('المدفوعات', error);
  return { ok: true, data: ((data ?? []) as PaymentRow[]).map(rowToPayment) };
}

async function selectCredits(ownerId: string): Promise<StorageResult<SupplierCredit[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const { data, error } = await supabase
    .from('credits')
    .select('*')
    .eq('user_id', ownerId)
    .order('created_at', { ascending: false });
  if (error) return fail('الخصومات والمرتجعات', error);
  return { ok: true, data: ((data ?? []) as CreditRow[]).map(rowToCredit) };
}

// ============================================================
// Suppliers
// ============================================================

export async function loadSuppliers(ownerId: string): Promise<StorageResult<Supplier[]>> {
  return selectSuppliers(ownerId);
}

export async function addSupplier(
  ownerId: string,
  input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }
): Promise<StorageResult<Supplier[]>> {
  if (!isSupabaseConfigured) return notConfigured();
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
  const { error } = await supabase.from('suppliers').insert(supplierToRow(next));
  if (error) return fail('المورد', error);
  return selectSuppliers(ownerId);
}

export async function updateSupplier(
  ownerId: string,
  id: string,
  input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }
): Promise<StorageResult<Supplier[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const found = await supabase
    .from('suppliers')
    .select('*')
    .eq('id', id)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('المورد', found.error);
  if (!found.data) return { ok: false, error: 'المورد مش موجود.' };

  const s = rowToSupplier(found.data as SupplierRow);
  const now = new Date().toISOString();
  const prevVersion = {
    name: s.name,
    phone: s.phone,
    openingBalancePiasters: s.openingBalancePiasters,
    notes: s.notes,
    savedAt: s.updatedAt,
  };
  const updated: Supplier = {
    ...s,
    name: input.name.trim(),
    phone: input.phone.trim(),
    openingBalancePiasters: Math.round(input.openingBalancePiasters),
    notes: input.notes.trim(),
    updatedAt: now,
    history: [prevVersion, ...s.history],
  };
  const { error } = await supabase.from('suppliers').update(supplierToRow(updated)).eq('id', id).eq('user_id', ownerId);
  if (error) return fail('المورد', error);
  return selectSuppliers(ownerId);
}

export async function setSupplierArchived(
  ownerId: string,
  id: string,
  archived: boolean
): Promise<StorageResult<Supplier[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('suppliers')
    .update({ archived, archived_at: archived ? now : null, updated_at: now })
    .eq('id', id)
    .eq('user_id', ownerId);
  if (error) return fail('المورد', error);
  return selectSuppliers(ownerId);
}

/**
 * Permanently removes an archived supplier. Blocked when the supplier still
 * has invoices, payments, or credits so no record is left without its supplier.
 */
export async function deleteArchivedSupplier(
  ownerId: string,
  supplierId: string
): Promise<StorageResult<Supplier[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const found = await supabase
    .from('suppliers')
    .select('*')
    .eq('id', supplierId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('المورد', found.error);
  if (!found.data) return { ok: false, error: 'المورد مش موجود.' };
  const target = rowToSupplier(found.data as SupplierRow);
  if (!target.archived) {
    return { ok: false, error: 'اعمل أرشفة للمورد الأول قبل الحذف النهائي.' };
  }

  const invRes = await supabase
    .from('invoices')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', ownerId)
    .eq('supplier_id', supplierId);
  if (invRes.error) return fail('فواتير الشراء', invRes.error);
  if ((invRes.count ?? 0) > 0) {
    return { ok: false, error: 'المورد عليه فواتير شراء. احذف الفواتير الأول وبعدين احذف المورد.' };
  }

  const payRes = await supabase
    .from('payments')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', ownerId)
    .eq('supplier_id', supplierId);
  if (payRes.error) return fail('المدفوعات', payRes.error);
  if ((payRes.count ?? 0) > 0) {
    return { ok: false, error: 'المورد عليه مدفوعات مسجلة. احذف المدفوعات الأول وبعدين احذف المورد.' };
  }

  const crdRes = await supabase
    .from('credits')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', ownerId)
    .eq('supplier_id', supplierId);
  if (crdRes.error) return fail('الخصومات والمرتجعات', crdRes.error);
  if ((crdRes.count ?? 0) > 0) {
    return { ok: false, error: 'المورد عليه خصومات أو مرتجعات. احذفها الأول وبعدين احذف المورد.' };
  }

  const { error } = await supabase.from('suppliers').delete().eq('id', supplierId).eq('user_id', ownerId);
  if (error) return fail('المورد', error);
  return selectSuppliers(ownerId);
}

// ============================================================
// Products
// ============================================================

export async function loadProducts(ownerId: string): Promise<StorageResult<Product[]>> {
  return selectProducts(ownerId);
}

export async function addProduct(
  ownerId: string,
  input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }
): Promise<StorageResult<Product[]>> {
  if (!isSupabaseConfigured) return notConfigured();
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
  const { error } = await supabase.from('products').insert(productToRow(next));
  if (error) return fail('الصنف', error);
  return selectProducts(ownerId);
}

export async function updateProduct(
  ownerId: string,
  id: string,
  input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }
): Promise<StorageResult<Product[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const found = await supabase
    .from('products')
    .select('*')
    .eq('id', id)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('الصنف', found.error);
  if (!found.data) return { ok: false, error: 'الصنف مش موجود.' };

  const p = rowToProduct(found.data as ProductRow);
  const now = new Date().toISOString();
  const prevVersion = {
    name: p.name,
    category: p.category,
    brand: p.brand,
    notes: p.notes,
    savedAt: p.updatedAt,
  };
  const updated: Product = {
    ...p,
    name: input.name.trim(),
    category: input.category.trim(),
    brand: input.brand.trim(),
    notes: input.notes.trim(),
    updatedAt: now,
    history: [prevVersion, ...p.history],
  };
  const { error } = await supabase.from('products').update(productToRow(updated)).eq('id', id).eq('user_id', ownerId);
  if (error) return fail('الصنف', error);
  return selectProducts(ownerId);
}

export async function setProductArchived(
  ownerId: string,
  id: string,
  archived: boolean
): Promise<StorageResult<Product[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('products')
    .update({ archived, archived_at: archived ? now : null, updated_at: now })
    .eq('id', id)
    .eq('user_id', ownerId);
  if (error) return fail('الصنف', error);
  return selectProducts(ownerId);
}

/**
 * Permanently removes an archived product. Old invoices keep their own name
 * snapshot, but the product will no longer show in the warehouse or lists.
 */
export async function deleteArchivedProduct(
  ownerId: string,
  productId: string
): Promise<StorageResult<Product[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const found = await supabase
    .from('products')
    .select('*')
    .eq('id', productId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('الصنف', found.error);
  if (!found.data) return { ok: false, error: 'الصنف مش موجود.' };
  const target = rowToProduct(found.data as ProductRow);
  if (!target.archived) {
    return { ok: false, error: 'اعمل أرشفة للصنف الأول قبل الحذف النهائي.' };
  }
  const { error } = await supabase.from('products').delete().eq('id', productId).eq('user_id', ownerId);
  if (error) return fail('الصنف', error);
  return selectProducts(ownerId);
}

export interface ProductSalePriceInput {
  mode: SalePriceMode;
  /** Fixed price in piasters (kept even when mode is percent so toggling is lossless). */
  salePricePiasters: number | null;
  /** Markup percentage over average cost (kept even when mode is fixed). */
  salePricePercent: number | null;
}

export async function setProductSalePrice(
  ownerId: string,
  id: string,
  pricing: ProductSalePriceInput
): Promise<StorageResult<Product[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('products')
    .update({
      sale_price_mode: pricing.mode,
      sale_price_piasters: pricing.salePricePiasters,
      sale_price_percent: pricing.salePricePercent,
      updated_at: now,
    })
    .eq('id', id)
    .eq('user_id', ownerId);
  if (error) return fail('سعر البيع', error);
  return selectProducts(ownerId);
}

// Inline creation helpers returning both list and created item
export async function addSupplierWithCreated(
  ownerId: string,
  input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }
): Promise<StorageResult<{ list: Supplier[]; created: Supplier }>> {
  if (!isSupabaseConfigured) return notConfigured();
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
  const { error } = await supabase.from('suppliers').insert(supplierToRow(created));
  if (error) return fail('المورد', error);
  const list = await selectSuppliers(ownerId);
  if (!list.ok || !list.data) return { ok: false, error: list.error };
  return { ok: true, data: { list: list.data, created } };
}

export async function addProductWithCreated(
  ownerId: string,
  input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }
): Promise<StorageResult<{ list: Product[]; created: Product }>> {
  if (!isSupabaseConfigured) return notConfigured();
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
  const { error } = await supabase.from('products').insert(productToRow(created));
  if (error) return fail('الصنف', error);
  const list = await selectProducts(ownerId);
  if (!list.ok || !list.data) return { ok: false, error: list.error };
  return { ok: true, data: { list: list.data, created } };
}

// ============================================================
// Purchase Invoices
// ============================================================

export async function loadInvoices(ownerId: string): Promise<StorageResult<PurchaseInvoice[]>> {
  return selectInvoices(ownerId);
}

export async function loadPayments(ownerId: string): Promise<StorageResult<SupplierPayment[]>> {
  return selectPayments(ownerId);
}

export type SaveInvoicePayload = Omit<
  PurchaseInvoice,
  'id' | 'ownerId' | 'status' | 'cancelledAt' | 'cancelReason' | 'version' | 'createdAt' | 'updatedAt' | 'history'
>;

async function loadInvoiceLists(
  ownerId: string
): Promise<StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[] }>> {
  const invRes = await selectInvoices(ownerId);
  if (!invRes.ok || !invRes.data) return { ok: false, error: invRes.error };
  const payRes = await selectPayments(ownerId);
  if (!payRes.ok || !payRes.data) return { ok: false, error: payRes.error };
  return { ok: true, data: { invoices: invRes.data, payments: payRes.data } };
}

function invoicePaymentNote(invoiceNumber: string): string {
  return invoiceNumber ? `مدفوع مع فاتورة رقم ${invoiceNumber}` : 'مدفوع مع فاتورة شراء';
}

export async function addInvoice(
  ownerId: string,
  payload: SaveInvoicePayload
): Promise<StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[]; created: PurchaseInvoice }>> {
  if (!isSupabaseConfigured) return notConfigured();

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

  const invInsert = await supabase.from('invoices').insert(invoiceToRow(created));
  if (invInsert.error) return fail('الفاتورة', invInsert.error);

  if (created.amountPaidPiasters > 0) {
    const linkedPay: SupplierPayment = {
      id: generateId('pay'),
      ownerId,
      supplierId: created.supplierId,
      date: created.date,
      amountPiasters: created.amountPaidPiasters,
      source: 'invoice',
      invoiceId: created.id,
      notes: invoicePaymentNote(created.supplierInvoiceNumber),
      cancelled: false,
      cancelledAt: null,
      cancelReason: '',
      createdAt: now,
      updatedAt: now,
      history: [],
    };
    const payInsert = await supabase.from('payments').insert(paymentToRow(linkedPay));
    if (payInsert.error) {
      // Roll back the invoice so it is never stored without its payment.
      await supabase.from('invoices').delete().eq('id', created.id).eq('user_id', ownerId);
      return fail('الدفعة المرتبطة بالفاتورة', payInsert.error);
    }
  }

  const lists = await loadInvoiceLists(ownerId);
  if (!lists.ok || !lists.data) return { ok: false, error: lists.error };
  return { ok: true, data: { ...lists.data, created } };
}

export async function updateInvoice(
  ownerId: string,
  invoiceId: string,
  payload: SaveInvoicePayload
): Promise<StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[]; updated: PurchaseInvoice }>> {
  if (!isSupabaseConfigured) return notConfigured();

  const found = await supabase
    .from('invoices')
    .select('*')
    .eq('id', invoiceId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('الفاتورة', found.error);
  if (!found.data) {
    return { ok: false, error: 'مقدرناش نلاقي الفاتورة دي لتعديلها. حدث الصفحة وجرب تاني.' };
  }
  const target = rowToInvoice(found.data as InvoiceRow);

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

  const { error: invErr } = await supabase
    .from('invoices')
    .update(invoiceToRow(updated))
    .eq('id', invoiceId)
    .eq('user_id', ownerId);
  if (invErr) return fail('تعديلات الفاتورة', invErr);

  // Sync the linked invoice payment record.
  const existingPayRes = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', ownerId)
    .eq('invoice_id', invoiceId)
    .eq('source', 'invoice')
    .limit(1);
  if (existingPayRes.error) return fail('الدفعات', existingPayRes.error);
  const existingPay = ((existingPayRes.data ?? []) as PaymentRow[]).map(rowToPayment)[0] ?? null;

  if (updated.amountPaidPiasters > 0) {
    if (existingPay) {
      const payUpdate = await supabase
        .from('payments')
        .update({
          supplier_id: updated.supplierId,
          date: updated.date,
          amount_piasters: updated.amountPaidPiasters,
          cancelled: updated.status === 'cancelled',
          notes: invoicePaymentNote(updated.supplierInvoiceNumber),
          updated_at: now,
        })
        .eq('id', existingPay.id)
        .eq('user_id', ownerId);
      if (payUpdate.error) return fail('الدفعة المرتبطة بالفاتورة', payUpdate.error);
    } else {
      const linkedPay: SupplierPayment = {
        id: generateId('pay'),
        ownerId,
        supplierId: updated.supplierId,
        date: updated.date,
        amountPiasters: updated.amountPaidPiasters,
        source: 'invoice',
        invoiceId: updated.id,
        notes: invoicePaymentNote(updated.supplierInvoiceNumber),
        cancelled: updated.status === 'cancelled',
        cancelledAt: null,
        cancelReason: '',
        createdAt: now,
        updatedAt: now,
        history: [],
      };
      const payInsert = await supabase.from('payments').insert(paymentToRow(linkedPay));
      if (payInsert.error) return fail('الدفعة المرتبطة بالفاتورة', payInsert.error);
    }
  } else if (existingPay) {
    const payCancel = await supabase
      .from('payments')
      .update({ cancelled: true, amount_piasters: 0, updated_at: now })
      .eq('id', existingPay.id)
      .eq('user_id', ownerId);
    if (payCancel.error) return fail('الدفعة المرتبطة بالفاتورة', payCancel.error);
  }

  const lists = await loadInvoiceLists(ownerId);
  if (!lists.ok || !lists.data) return { ok: false, error: lists.error };
  return { ok: true, data: { ...lists.data, updated } };
}

export async function cancelInvoice(
  ownerId: string,
  invoiceId: string,
  reason: string
): Promise<StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[] }>> {
  if (!isSupabaseConfigured) return notConfigured();
  const now = new Date().toISOString();

  const invUpdate = await supabase
    .from('invoices')
    .update({
      status: 'cancelled',
      cancelled_at: now,
      cancel_reason: reason.trim(),
      updated_at: now,
    })
    .eq('id', invoiceId)
    .eq('user_id', ownerId);
  if (invUpdate.error) return fail('إلغاء الفاتورة', invUpdate.error);

  const payUpdate = await supabase
    .from('payments')
    .update({ cancelled: true, updated_at: now })
    .eq('user_id', ownerId)
    .eq('invoice_id', invoiceId)
    .eq('source', 'invoice');
  if (payUpdate.error) return fail('الدفعات المرتبطة بالفاتورة', payUpdate.error);

  return loadInvoiceLists(ownerId);
}

/**
 * Permanently removes a cancelled invoice and its linked invoice payment
 * (the linked payment is removed by the database foreign key cascade).
 * Only cancelled invoices can be deleted, so an active invoice can never be
 * erased by mistake.
 */
export async function deleteCancelledInvoice(
  ownerId: string,
  invoiceId: string
): Promise<StorageResult<{ invoices: PurchaseInvoice[]; payments: SupplierPayment[] }>> {
  if (!isSupabaseConfigured) return notConfigured();
  const found = await supabase
    .from('invoices')
    .select('*')
    .eq('id', invoiceId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('الفاتورة', found.error);
  if (!found.data) return { ok: false, error: 'الفاتورة مش موجودة.' };
  const target = rowToInvoice(found.data as InvoiceRow);
  if (target.status !== 'cancelled') {
    return { ok: false, error: 'مينفعش تحذف فاتورة إلا بعد إلغائها.' };
  }

  const { error } = await supabase.from('invoices').delete().eq('id', invoiceId).eq('user_id', ownerId);
  if (error) return fail('الفاتورة', error);
  return loadInvoiceLists(ownerId);
}

// ============================================================
// Invoice autosave draft on device (stays in the browser)
// ============================================================

function invoiceDraftKey(ownerId: string): string {
  return `pctp_${ownerId}_invoice_draft_v1`;
}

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

// ============================================================
// Standalone Supplier Payments (دفعت لمورد)
// ============================================================

export async function addManualPayment(
  ownerId: string,
  input: {
    supplierId: string;
    date: string;
    amountPiasters: number;
    notes: string;
  }
): Promise<StorageResult<SupplierPayment[]>> {
  if (!isSupabaseConfigured) return notConfigured();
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
  const { error } = await supabase.from('payments').insert(paymentToRow(created));
  if (error) return fail('الدفعة', error);
  return selectPayments(ownerId);
}

export async function updatePayment(
  ownerId: string,
  paymentId: string,
  input: {
    supplierId: string;
    date: string;
    amountPiasters: number;
    notes: string;
  }
): Promise<StorageResult<SupplierPayment[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const found = await supabase
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('الدفعة', found.error);
  if (!found.data) return { ok: false, error: 'الدفعة مش موجودة.' };

  const p = rowToPayment(found.data as PaymentRow);
  const now = new Date().toISOString();
  const prev: PaymentVersion = {
    supplierId: p.supplierId,
    date: p.date,
    amountPiasters: p.amountPiasters,
    notes: p.notes,
    savedAt: p.updatedAt,
  };
  const updated: SupplierPayment = {
    ...p,
    supplierId: input.supplierId,
    date: input.date,
    amountPiasters: Math.round(input.amountPiasters),
    notes: input.notes.trim(),
    updatedAt: now,
    history: [prev, ...(p.history ?? [])],
  };
  const { error } = await supabase.from('payments').update(paymentToRow(updated)).eq('id', paymentId).eq('user_id', ownerId);
  if (error) return fail('الدفعة', error);
  return selectPayments(ownerId);
}

export async function cancelPayment(
  ownerId: string,
  paymentId: string,
  reason: string
): Promise<StorageResult<SupplierPayment[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('payments')
    .update({ cancelled: true, cancelled_at: now, cancel_reason: reason.trim(), updated_at: now })
    .eq('id', paymentId)
    .eq('user_id', ownerId);
  if (error) return fail('الدفعة', error);
  return selectPayments(ownerId);
}

/**
 * Permanently removes a cancelled standalone payment. Invoice-linked payments
 * are deleted together with their invoice instead.
 */
export async function deleteCancelledPayment(
  ownerId: string,
  paymentId: string
): Promise<StorageResult<SupplierPayment[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const found = await supabase
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('الدفعة', found.error);
  if (!found.data) return { ok: false, error: 'الدفعة مش موجودة.' };
  const target = rowToPayment(found.data as PaymentRow);
  if (target.source === 'invoice') {
    return { ok: false, error: 'الدفعة دي مرتبطة بفاتورة شراء. احذفها من جوه الفاتورة.' };
  }
  if (!target.cancelled) {
    return { ok: false, error: 'مينفعش تحذف دفعة إلا بعد إلغائها.' };
  }
  const { error } = await supabase.from('payments').delete().eq('id', paymentId).eq('user_id', ownerId);
  if (error) return fail('الدفعة', error);
  return selectPayments(ownerId);
}

// ============================================================
// Supplier Credits / Returned Goods (خصم من حساب المورد)
// ============================================================

export async function loadCredits(ownerId: string): Promise<StorageResult<SupplierCredit[]>> {
  return selectCredits(ownerId);
}

/**
 * A returned item can never be more than what was bought from the same supplier.
 * Non-item credits (price discounts) are not checked here.
 */
async function validateCreditReturn(
  ownerId: string,
  input: { supplierId: string; productId: string | null; quantity: number | null },
  excludeCreditId?: string
): Promise<StorageResult<void>> {
  if (!input.productId || input.quantity === null) return { ok: true };
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return { ok: false, error: 'عدد القطع المرتجعة لازم يكون رقم صحيح أكبر من صفر.' };
  }
  const invRes = await selectInvoices(ownerId);
  if (!invRes.ok || !invRes.data) {
    return { ok: false, error: invRes.error };
  }
  const creditsRes = await selectCredits(ownerId);
  if (!creditsRes.ok || !creditsRes.data) {
    return { ok: false, error: creditsRes.error };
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

export async function addSupplierCredit(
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
): Promise<StorageResult<SupplierCredit[]>> {
  if (!isSupabaseConfigured) return notConfigured();

  const returnError = await validateCreditReturn(ownerId, input);
  if (!returnError.ok) {
    return { ok: false, error: returnError.error };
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
  const { error } = await supabase.from('credits').insert(creditToRow(created));
  if (error) return fail('الخصم', error);
  return selectCredits(ownerId);
}

export async function updateSupplierCredit(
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
): Promise<StorageResult<SupplierCredit[]>> {
  if (!isSupabaseConfigured) return notConfigured();

  const found = await supabase
    .from('credits')
    .select('*')
    .eq('id', creditId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('الخصم', found.error);
  if (!found.data) return { ok: false, error: 'الخصم مش موجود.' };

  const returnError = await validateCreditReturn(ownerId, input, creditId);
  if (!returnError.ok) {
    return { ok: false, error: returnError.error };
  }

  const c = rowToCredit(found.data as CreditRow);
  const now = new Date().toISOString();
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
  const updated: SupplierCredit = {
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
  const { error } = await supabase.from('credits').update(creditToRow(updated)).eq('id', creditId).eq('user_id', ownerId);
  if (error) return fail('الخصم', error);
  return selectCredits(ownerId);
}

export async function cancelSupplierCredit(
  ownerId: string,
  creditId: string,
  reason: string
): Promise<StorageResult<SupplierCredit[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('credits')
    .update({ cancelled: true, cancelled_at: now, cancel_reason: reason.trim(), updated_at: now })
    .eq('id', creditId)
    .eq('user_id', ownerId);
  if (error) return fail('الخصم', error);
  return selectCredits(ownerId);
}

/** Permanently removes a cancelled credit/return entry. */
export async function deleteCancelledCredit(
  ownerId: string,
  creditId: string
): Promise<StorageResult<SupplierCredit[]>> {
  if (!isSupabaseConfigured) return notConfigured();
  const found = await supabase
    .from('credits')
    .select('*')
    .eq('id', creditId)
    .eq('user_id', ownerId)
    .maybeSingle();
  if (found.error) return fail('الخصم', found.error);
  if (!found.data) return { ok: false, error: 'الخصم مش موجود.' };
  const target = rowToCredit(found.data as CreditRow);
  if (!target.cancelled) {
    return { ok: false, error: 'مينفعش تحذف خصم إلا بعد إلغائه.' };
  }
  const { error } = await supabase.from('credits').delete().eq('id', creditId).eq('user_id', ownerId);
  if (error) return fail('الخصم', error);
  return selectCredits(ownerId);
}
