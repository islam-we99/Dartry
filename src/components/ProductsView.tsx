import { useMemo, useState, type FormEvent } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Archive,
  RotateCcw,
  Trash2,
  History,
  X,
  AlertCircle,
  Cpu,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Tag,
} from 'lucide-react';
import type { Product } from '../types';
import {
  formatShortDateAr,
  normalizeSearchText,
  validateProductName,
} from '../utils/validation';

interface ProductsViewProps {
  products: Product[];
  storageError: string | null;
  onBack: () => void;
  onAdd: (input: {
    name: string;
    category: string;
    brand: string;
    notes: string;
  }) => Promise<string | null>;
  onUpdate: (
    id: string,
    input: {
      name: string;
      category: string;
      brand: string;
      notes: string;
    }
  ) => Promise<string | null>;
  onSetArchived: (id: string, archived: boolean) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
  onOpenProduct?: (productId: string) => void;
}

export function ProductsView({
  products,
  storageError,
  onBack,
  onAdd,
  onUpdate,
  onSetArchived,
  onDelete,
  onOpenProduct,
}: ProductsViewProps) {
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [notes, setNotes] = useState('');
  const [showExtra, setShowExtra] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeCount = useMemo(
    () => products.filter((p) => !p.archived).length,
    [products]
  );
  const archivedCount = useMemo(
    () => products.filter((p) => p.archived).length,
    [products]
  );

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return products.filter((p) => {
      if (p.archived !== showArchived) return false;
      if (!q) return true;
      return (
        normalizeSearchText(p.name).includes(q) ||
        normalizeSearchText(p.brand).includes(q) ||
        normalizeSearchText(p.category).includes(q) ||
        normalizeSearchText(p.notes).includes(q)
      );
    });
  }, [products, showArchived, search]);

  function openAdd() {
    setEditing(null);
    setName('');
    setBrand('');
    setCategory('');
    setNotes('');
    setShowExtra(false);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setName(product.name);
    setBrand(product.brand);
    setCategory(product.category);
    setNotes(product.notes);
    setShowExtra(Boolean(product.brand || product.category || product.notes));
    setFormError(null);
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    setEditing(null);
    setFormError(null);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const otherNames = products
      .filter((p) => !editing || p.id !== editing.id)
      .map((p) => p.name);

    const nameErr = validateProductName(name, otherNames);
    if (nameErr) {
      setFormError(nameErr);
      return;
    }

    const payload = { name, brand, category, notes };
    const err = editing ? await onUpdate(editing.id, payload) : await onAdd(payload);
    if (err) {
      setFormError(err);
      return;
    }

    closeDialog();
  }

  async function handleToggleArchive(product: Product) {
    setActionError(null);
    const err = await onSetArchived(product.id, !product.archived);
    if (err) {
      setActionError(err);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    const err = await onDelete(deleteTarget.id);
    if (err) {
      setDeleteError(err);
      return;
    }
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] -ms-2 px-2 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
            <span>رجوع للمزيد</span>
          </button>
          <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">الأصناف</h2>
          <p className="text-base text-[#64748B]">
            سجّل أسماء قطع الكمبيوتر والموديلات اللي بتشتريها.
          </p>
        </div>

        {(activeCount > 0 || showArchived) && (
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[48px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>إضافة صنف</span>
          </button>
        )}
      </div>

      {(storageError || actionError) && (
        <div
          role="alert"
          className="rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-base">{storageError ?? actionError}</p>
        </div>
      )}

      {(activeCount > 0 || archivedCount > 0) && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-5 h-5 text-[#64748B] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="ابحث عن صنف"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم الصنف أو الموديل أو الماركة..."
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-12 pe-4 text-base text-[#0F172A] placeholder:text-[#64748B]/75 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <div
            role="tablist"
            aria-label="حالة الأصناف"
            className="flex items-center p-1 bg-[#FFFFFF] border border-[#E5E7EB] rounded-xl shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!showArchived}
              onClick={() => setShowArchived(false)}
              className={`flex-1 sm:flex-none min-h-[44px] px-4 rounded-lg text-base font-medium transition-colors cursor-pointer whitespace-nowrap ${
                !showArchived
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              الحالية ({activeCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={showArchived}
              onClick={() => setShowArchived(true)}
              className={`flex-1 sm:flex-none min-h-[44px] px-4 rounded-lg text-base font-medium transition-colors cursor-pointer whitespace-nowrap ${
                showArchived
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              المؤرشفة ({archivedCount})
            </button>
          </div>
        </div>
      )}

      {activeCount === 0 && !showArchived && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#64748B] mb-4">
            <Cpu className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 className="text-xl font-semibold text-[#0F172A]">لسه مفيش أصناف متسجلة</h3>
          <p className="mt-2 text-base text-[#64748B] max-w-md mx-auto">
            أضف أسماء القطع والموديلات اللي بتشتريها عشان تكون جاهزة عند تسجيل فواتير الشراء.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-6 min-h-[48px] px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>إضافة أول صنف</span>
          </button>
        </section>
      )}

      {(activeCount > 0 || showArchived) && filtered.length === 0 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center">
          <p className="text-base text-[#64748B]">
            {showArchived && archivedCount === 0
              ? 'مفيش أصناف في الأرشيف.'
              : 'مفيش نتائج مطابقة للبحث. جرّب كلمة تانية أو امسح خانة البحث.'}
          </p>
          {search.trim() && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="mt-4 min-h-[44px] px-5 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
            >
              مسح البحث
            </button>
          )}
        </section>
      )}

      {filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((product) => {
            const isExpanded = expandedHistoryId === product.id;
            const metaParts = [product.brand, product.category].filter(Boolean);

            return (
              <article
                key={product.id}
                className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3
                      dir="auto"
                      className="text-lg font-semibold text-[#0F172A] break-words"
                    >
                      {product.name}
                    </h3>
                    {product.archived && (
                      <span className="text-sm font-medium text-[#7A5200] bg-[#FFF4D6] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                        مؤرشف
                      </span>
                    )}
                  </div>

                  {metaParts.length > 0 && (
                    <p className="text-base text-[#64748B]">
                      {metaParts.join(' · ')}
                    </p>
                  )}

                  {product.notes && (
                    <p className="text-base text-[#64748B] border-t border-[#E5E7EB] pt-2.5 mt-2.5">
                      {product.notes}
                    </p>
                  )}
                </div>

                <div className="space-y-3 border-t border-[#E5E7EB] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenProduct && (
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product.id)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#2563EB]/8 border border-[#2563EB]/25 text-[#1D4ED8] text-base font-bold hover:bg-[#2563EB]/12 inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Tag className="w-4 h-4" aria-hidden="true" />
                        <span>كارت الصنف</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEdit(product)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                      <span>تعديل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleArchive(product)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {product.archived ? (
                        <>
                          <RotateCcw className="w-4 h-4" aria-hidden="true" />
                          <span>استعادة</span>
                        </>
                      ) : (
                        <>
                          <Archive className="w-4 h-4" aria-hidden="true" />
                          <span>أرشفة</span>
                        </>
                      )}
                    </button>

                    {product.archived && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(product);
                        }}
                        className="min-h-[44px] px-4 rounded-xl border border-[#B3423A]/30 text-base font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>حذف نهائي</span>
                      </button>
                    )}

                    {product.history.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedHistoryId(isExpanded ? null : product.id)
                        }
                        className="min-h-[44px] px-3 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 transition-colors cursor-pointer ms-auto"
                      >
                        <History className="w-4 h-4" aria-hidden="true" />
                        <span>التعديلات السابقة ({product.history.length})</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>

                  {isExpanded && product.history.length > 0 && (
                    <div className="rounded-xl bg-[#F6F8FB] border border-[#E5E7EB] p-3.5 space-y-2.5 text-sm text-[#64748B]">
                      <p className="font-semibold text-[#0F172A]">النسخ السابقة محفوظة للمراجعة:</p>
                      {product.history.map((ver, idx) => (
                        <div
                          key={`${ver.savedAt}-${idx}`}
                          className={idx > 0 ? 'pt-2 border-t border-[#E5E7EB]' : ''}
                        >
                          <div className="flex items-center justify-between gap-2 text-[#0F172A] font-medium">
                            <span dir="auto">{ver.name}</span>
                            <span className="tabular-nums text-[#64748B]">
                              {formatShortDateAr(ver.savedAt)}
                            </span>
                          </div>
                          {(ver.brand || ver.category) && (
                            <div className="mt-0.5">
                              {[ver.brand, ver.category].filter(Boolean).join(' · ')}
                            </div>
                          )}
                          {ver.notes && <div className="mt-0.5">ملاحظات: {ver.notes}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Permanent delete confirmation dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-delete-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
            <h3 id="product-delete-title" className="text-xl font-bold text-[#0F172A]">
              حذف الصنف نهائياً
            </h3>
            <p className="text-base text-[#64748B]">
              هيتم حذف الصنف ({deleteTarget.name}) نهائياً ومش هيقدر يرجع. الفواتير القديمة هتفضل محفوظة باسم الصنف، بس الصنف مش هيظهر تاني في المخزن والأصناف.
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

      {dialogOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-dialog-title"
        >
          <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h3 id="product-dialog-title" className="text-xl font-bold text-[#0F172A]">
                {editing ? 'تعديل الصنف' : 'إضافة صنف جديد'}
              </h3>
              <button
                type="button"
                onClick={closeDialog}
                className="min-h-[44px] px-3 rounded-xl text-base font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                <span>إغلاق</span>
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-base">{formError}</p>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="product-name"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  اسم الصنف أو الموديل
                </label>
                <input
                  id="product-name"
                  type="text"
                  required
                  dir="auto"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: RTX 4060 8GB أو Kingston Fury 16GB"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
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
                  <div className="mt-3 space-y-4 pt-3 border-t border-[#E5E7EB]">
                    <div>
                      <label
                        htmlFor="product-brand"
                        className="block text-base font-medium text-[#0F172A] mb-1.5"
                      >
                        الماركة (اختياري)
                      </label>
                      <input
                        id="product-brand"
                        type="text"
                        dir="auto"
                        value={brand}
                        onChange={(e) => setBrand(e.target.value)}
                        placeholder="مثال: ASUS أو Intel"
                        className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="product-category"
                        className="block text-base font-medium text-[#0F172A] mb-1.5"
                      >
                        التصنيف (اختياري)
                      </label>
                      <input
                        id="product-category"
                        type="text"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="مثال: كارت شاشة، رام، هارد SSD"
                        className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="product-notes"
                        className="block text-base font-medium text-[#0F172A] mb-1.5"
                      >
                        ملاحظات
                      </label>
                      <textarea
                        id="product-notes"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="أي تفاصيل عن الموديل أو المواصفات"
                        className="w-full rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-3 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 flex flex-col-reverse sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={closeDialog}
                  className="min-h-[48px] flex-1 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="min-h-[48px] flex-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold cursor-pointer"
                >
                  {editing ? 'حفظ التعديل' : 'حفظ الصنف'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
