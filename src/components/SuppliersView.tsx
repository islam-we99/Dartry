import { useMemo, useState, type FormEvent } from 'react';
import {
  Plus,
  Search,
  Phone,
  MessageCircle,
  Pencil,
  Archive,
  RotateCcw,
  Trash2,
  History,
  X,
  AlertCircle,
  Users,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
} from 'lucide-react';
import type {
  PurchaseInvoice,
  Supplier,
  SupplierCredit,
  SupplierPayment,
} from '../types';
import {
  formatPiasters,
  parseEgpToPiasters,
  piastersToInputValue,
} from '../utils/money';
import { calculateSupplierOwedPiasters } from '../utils/invoiceMath';
import { buildTelUrl, buildWhatsAppUrl } from '../utils/phone';
import {
  formatShortDateAr,
  normalizeSearchText,
  validateSupplierName,
} from '../utils/validation';

interface SuppliersViewProps {
  suppliers: Supplier[];
  invoices: PurchaseInvoice[];
  payments: SupplierPayment[];
  credits: SupplierCredit[];
  storageError: string | null;
  onOpenAccount: (supplierId: string) => void;
  onAdd: (input: {
    name: string;
    phone: string;
    openingBalancePiasters: number;
    notes: string;
  }) => Promise<string | null>;
  onUpdate: (
    id: string,
    input: {
      name: string;
      phone: string;
      openingBalancePiasters: number;
      notes: string;
    }
  ) => Promise<string | null>;
  onSetArchived: (id: string, archived: boolean) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
}

type BalanceDirection = 'owe_them' | 'they_owe_me';

export function SuppliersView({
  suppliers,
  invoices,
  payments,
  credits,
  storageError,
  onOpenAccount,
  onAdd,
  onUpdate,
  onSetArchived,
  onDelete,
}: SuppliersViewProps) {
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [balanceInput, setBalanceInput] = useState('');
  const [balanceDirection, setBalanceDirection] = useState<BalanceDirection>('owe_them');
  const [notes, setNotes] = useState('');
  const [showExtra, setShowExtra] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeCount = useMemo(
    () => suppliers.filter((s) => !s.archived).length,
    [suppliers]
  );
  const archivedCount = useMemo(
    () => suppliers.filter((s) => s.archived).length,
    [suppliers]
  );

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return suppliers.filter((s) => {
      if (s.archived !== showArchived) return false;
      if (!q) return true;
      return (
        normalizeSearchText(s.name).includes(q) ||
        normalizeSearchText(s.phone).includes(q) ||
        normalizeSearchText(s.notes).includes(q)
      );
    });
  }, [suppliers, showArchived, search]);

  function openAdd() {
    setEditing(null);
    setName('');
    setPhone('');
    setBalanceInput('');
    setBalanceDirection('owe_them');
    setNotes('');
    setShowExtra(false);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(supplier: Supplier) {
    setEditing(supplier);
    setName(supplier.name);
    setPhone(supplier.phone);
    if (supplier.openingBalancePiasters < 0) {
      setBalanceDirection('they_owe_me');
      setBalanceInput(piastersToInputValue(Math.abs(supplier.openingBalancePiasters)));
    } else {
      setBalanceDirection('owe_them');
      setBalanceInput(piastersToInputValue(supplier.openingBalancePiasters));
    }
    setNotes(supplier.notes);
    setShowExtra(supplier.openingBalancePiasters !== 0 || Boolean(supplier.notes));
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

    const otherNames = suppliers
      .filter((s) => !editing || s.id !== editing.id)
      .map((s) => s.name);

    const nameErr = validateSupplierName(name, otherNames);
    if (nameErr) {
      setFormError(nameErr);
      return;
    }

    let openingBalancePiasters = 0;
    if (balanceInput.trim() !== '') {
      const parsed = parseEgpToPiasters(balanceInput);
      if (parsed === null || parsed < 0) {
        setFormError(
          'اكتب مبلغ الرصيد الافتتاحي بالأرقام صح (مثال: 4250 أو 4250.50). واختار هل هو عليك للمورد أم ليك عنده.'
        );
        return;
      }
      openingBalancePiasters =
        parsed === 0 ? 0 : balanceDirection === 'they_owe_me' ? -parsed : parsed;
    }

    const payload = {
      name,
      phone,
      openingBalancePiasters,
      notes,
    };

    const err = editing ? await onUpdate(editing.id, payload) : await onAdd(payload);
    if (err) {
      setFormError(err);
      return;
    }

    closeDialog();
  }

  async function handleToggleArchive(supplier: Supplier) {
    setActionError(null);
    const err = await onSetArchived(supplier.id, !supplier.archived);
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

  function renderBalanceLabel(supplier: Supplier) {
    const owed = calculateSupplierOwedPiasters(supplier, invoices, payments, credits);
    const hasOpening = supplier.openingBalancePiasters !== 0;

    return (
      <div className="space-y-1.5">
        {owed > 0 && (
          <div className="text-base text-[#0F172A]">
            <span className="text-[#64748B]">عليك للمورد: </span>
            <span className="text-lg font-bold tabular-nums">{formatPiasters(owed)}</span>
          </div>
        )}
        {owed < 0 && (
          <div className="inline-flex items-center gap-2 rounded-lg bg-[#FFF4D6] text-[#7A5200] px-3 py-1 text-base">
            <span className="font-medium">ليك عند المورد:</span>
            <span className="font-bold tabular-nums">
              {formatPiasters(owed, { absolute: true })}
            </span>
          </div>
        )}
        {owed === 0 && (
          <div className="text-base font-medium text-[#2E7D5B]">
            الحساب خالص (0 ج.م)
          </div>
        )}
        {hasOpening && (
          <div className="text-sm text-[#64748B] tabular-nums">
            رصيد افتتاحي:{' '}
            {supplier.openingBalancePiasters < 0
              ? `ليك عند المورد ${formatPiasters(supplier.openingBalancePiasters, { absolute: true })}`
              : formatPiasters(supplier.openingBalancePiasters)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">الموردين</h2>
          <p className="text-base text-[#64748B]">
            سجّل أسماء الموردين وأرقامهم والرصيد القديم اللي ليك أو عليك.
          </p>
        </div>

        {(activeCount > 0 || showArchived) && (
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[48px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>إضافة مورد</span>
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

      {/* Search and Active/Archived filter */}
      {(activeCount > 0 || archivedCount > 0) && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-5 h-5 text-[#64748B] absolute start-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="ابحث عن مورد"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو رقم التليفون..."
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] ps-12 pe-4 text-base text-[#0F172A] placeholder:text-[#64748B]/75 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <div
            role="tablist"
            aria-label="حالة الموردين"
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
              الحاليين ({activeCount})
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
              المؤرشفين ({archivedCount})
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {activeCount === 0 && !showArchived && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F6F8FB] border border-[#E5E7EB] flex items-center justify-center text-[#64748B] mb-4">
            <Users className="w-7 h-7" aria-hidden="true" />
          </div>
          <h3 className="text-xl font-semibold text-[#0F172A]">لسه مفيش موردين متسجلين</h3>
          <p className="mt-2 text-base text-[#64748B] max-w-md mx-auto">
            ابدأ بإضافة أول مورد بتشتري منه عشان تحفظ رقمه وتواصل واتساب والرصيد القديم إن وجد.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-6 min-h-[48px] px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>إضافة أول مورد</span>
          </button>
        </section>
      )}

      {/* No Search Results or Empty Archive */}
      {(activeCount > 0 || showArchived) && filtered.length === 0 && (
        <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-8 text-center">
          <p className="text-base text-[#64748B]">
            {showArchived && archivedCount === 0
              ? 'مفيش موردين في الأرشيف.'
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

      {/* Supplier Cards */}
      {filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((supplier) => {
            const waUrl = buildWhatsAppUrl(supplier.phone);
            const telUrl = buildTelUrl(supplier.phone);
            const isExpanded = expandedHistoryId === supplier.id;

            return (
              <article
                key={supplier.id}
                className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenAccount(supplier.id)}
                      className="text-lg font-semibold text-[#0F172A] hover:text-[#2563EB] break-words text-right cursor-pointer"
                    >
                      {supplier.name}
                    </button>
                    {supplier.archived && (
                      <span className="text-sm font-medium text-[#7A5200] bg-[#FFF4D6] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
                        مؤرشف
                      </span>
                    )}
                  </div>

                  {renderBalanceLabel(supplier)}

                  {supplier.phone ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {telUrl && (
                        <a
                          href={telUrl}
                          className="min-h-[44px] px-3.5 rounded-xl border border-[#E5E7EB] bg-[#F6F8FB] hover:bg-[#E5E7EB]/50 text-[#0F172A] text-base inline-flex items-center gap-2 transition-colors tabular-nums"
                        >
                          <Phone className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
                          <span dir="ltr">{supplier.phone}</span>
                        </a>
                      )}
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] px-3.5 rounded-xl border border-[#2E7D5B]/30 bg-[#2E7D5B]/5 hover:bg-[#2E7D5B]/10 text-[#2E7D5B] text-base font-medium inline-flex items-center gap-2 transition-colors"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>واتساب</span>
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="text-base text-[#64748B]">مفيش رقم تليفون مسجل</p>
                  )}

                  {supplier.notes && (
                    <p className="text-base text-[#64748B] border-t border-[#E5E7EB] pt-3">
                      {supplier.notes}
                    </p>
                  )}
                </div>

                <div className="space-y-3 border-t border-[#E5E7EB] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenAccount(supplier.id)}
                      className="min-h-[44px] px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-base font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>عرض الحساب</span>
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openEdit(supplier)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                      <span>تعديل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleArchive(supplier)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#E5E7EB] text-base font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F6F8FB] inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      {supplier.archived ? (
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

                    {supplier.archived && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(supplier);
                        }}
                        className="min-h-[44px] px-4 rounded-xl border border-[#B3423A]/30 text-base font-medium text-[#B3423A] hover:bg-[#B3423A]/5 inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>حذف نهائي</span>
                      </button>
                    )}

                    {supplier.history.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedHistoryId(isExpanded ? null : supplier.id)
                        }
                        className="min-h-[44px] px-3 rounded-xl text-base font-medium text-[#2563EB] hover:bg-[#2563EB]/5 inline-flex items-center gap-1.5 transition-colors cursor-pointer ms-auto"
                      >
                        <History className="w-4 h-4" aria-hidden="true" />
                        <span>التعديلات السابقة ({supplier.history.length})</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>

                  {isExpanded && supplier.history.length > 0 && (
                    <div className="rounded-xl bg-[#F6F8FB] border border-[#E5E7EB] p-3.5 space-y-2.5 text-sm text-[#64748B]">
                      <p className="font-semibold text-[#0F172A]">النسخ السابقة محفوظة للمراجعة:</p>
                      {supplier.history.map((ver, idx) => (
                        <div
                          key={`${ver.savedAt}-${idx}`}
                          className={idx > 0 ? 'pt-2 border-t border-[#E5E7EB]' : ''}
                        >
                          <div className="flex items-center justify-between gap-2 text-[#0F172A] font-medium">
                            <span>{ver.name}</span>
                            <span className="tabular-nums text-[#64748B]">
                              {formatShortDateAr(ver.savedAt)}
                            </span>
                          </div>
                          <div className="mt-0.5 tabular-nums">
                            {ver.phone || 'بدون رقم'} · رصيد افتتاحي:{' '}
                            {ver.openingBalancePiasters < 0
                              ? `ليك عند المورد ${formatPiasters(ver.openingBalancePiasters, { absolute: true })}`
                              : formatPiasters(ver.openingBalancePiasters)}
                          </div>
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
          aria-labelledby="supplier-delete-title"
        >
          <div className="w-full sm:max-w-md bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6 space-y-4">
            <h3 id="supplier-delete-title" className="text-xl font-bold text-[#0F172A]">
              حذف المورد نهائياً
            </h3>
            <p className="text-base text-[#64748B]">
              هيتم حذف المورد ({deleteTarget.name}) نهائياً ومش هيقدر يرجع. لو عليه فواتير أو مدفوعات أو خصومات مش هينفع يتحذف.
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

      {/* Add / Edit Modal */}
      {dialogOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="supplier-dialog-title"
        >
          <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-[#FFFFFF] rounded-t-2xl sm:rounded-2xl border border-[#E5E7EB] p-6">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h3 id="supplier-dialog-title" className="text-xl font-bold text-[#0F172A]">
                {editing ? 'تعديل بيانات المورد' : 'إضافة مورد جديد'}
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
                  htmlFor="supplier-name"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  اسم المورد
                </label>
                <input
                  id="supplier-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: شركة النور للكمبيوتر"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="supplier-phone"
                  className="block text-base font-medium text-[#0F172A] mb-1.5"
                >
                  رقم التليفون أو واتساب
                </label>
                <input
                  id="supplier-phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01012345678"
                  dir="ltr"
                  className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 tabular-nums"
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
                        htmlFor="supplier-opening"
                        className="block text-base font-medium text-[#0F172A] mb-1.5"
                      >
                        الرصيد الافتتاحي القديم (جنيه مصري)
                      </label>
                      <input
                        id="supplier-opening"
                        type="text"
                        inputMode="decimal"
                        value={balanceInput}
                        onChange={(e) => setBalanceInput(e.target.value)}
                        placeholder="0"
                        dir="ltr"
                        className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] text-right placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 tabular-nums"
                      />

                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setBalanceDirection('owe_them')}
                          className={`min-h-[44px] rounded-xl border px-3 text-base font-medium transition-colors cursor-pointer ${
                            balanceDirection === 'owe_them'
                              ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                              : 'border-[#E5E7EB] text-[#64748B] hover:text-[#0F172A]'
                          }`}
                        >
                          عليا للمورد
                        </button>
                        <button
                          type="button"
                          onClick={() => setBalanceDirection('they_owe_me')}
                          className={`min-h-[44px] rounded-xl border px-3 text-base font-medium transition-colors cursor-pointer ${
                            balanceDirection === 'they_owe_me'
                              ? 'border-[#7A5200] bg-[#FFF4D6] text-[#7A5200]'
                              : 'border-[#E5E7EB] text-[#64748B] hover:text-[#0F172A]'
                          }`}
                        >
                          ليك عند المورد
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="supplier-notes"
                        className="block text-base font-medium text-[#0F172A] mb-1.5"
                      >
                        ملاحظات
                      </label>
                      <textarea
                        id="supplier-notes"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="العنوان أو مواعيد العمل أو أي معلومة تهمك"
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
                  {editing ? 'حفظ التعديل' : 'حفظ المورد'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
