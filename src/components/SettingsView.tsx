import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  LogOut,
  Info,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type { OwnerProfile } from '../types';
import { updateOwnerDetails } from '../auth/supabaseAuth';

interface SettingsViewProps {
  owner: OwnerProfile;
  onBack: () => void;
  onOwnerUpdated: (owner: OwnerProfile) => void;
  onSignOut: () => void;
}

export function SettingsView({
  owner,
  onBack,
  onOwnerUpdated,
  onSignOut,
}: SettingsViewProps) {
  const [name, setName] = useState(owner.name);
  const [businessName, setBusinessName] = useState(
    owner.businessName === 'PC Trader Pro' ? '' : owner.businessName
  );
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setSavingProfile(true);

    try {
      const res = await updateOwnerDetails({ name, businessName });
      if (!res.ok || !res.data) {
        setProfileError(res.error ?? 'مقدرناش نحفظ التعديلات. جرب تاني.');
        return;
      }
      onOwnerUpdated(res.data);
      setProfileSuccess('تم حفظ بيانات الحساب.');
    } finally {
      setSavingProfile(false);
    }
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
          <span>رجوع للمزيد</span>
        </button>
        <h2 className="hidden lg:block text-2xl font-bold text-[#0F172A]">الإعدادات</h2>
        <p className="text-base text-[#64748B]">
          بيانات حساب المالك وحالة حفظ البيانات.
        </p>
      </div>

      <div className="rounded-2xl bg-[#FFF4D6] px-5 py-4 text-[#7A5200] flex items-start gap-3">
        <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-base leading-relaxed">
          حسابك متسجل برقم التليفون: {owner.phone}. بياناتك بتتحفظ على حسابك في السحابة، وتقدر تدخل عليها من أي جهاز بنفس الرقم وكود التأكيد.
        </p>
      </div>

      {/* Profile section */}
      <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6">
        <h3 className="text-xl font-semibold text-[#0F172A] mb-4">بيانات المالك</h3>

        {profileError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#B3423A]/30 bg-[#B3423A]/5 px-4 py-3 text-[#B3423A] flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-base">{profileError}</p>
          </div>
        )}

        {profileSuccess && (
          <div className="mb-4 rounded-xl border border-[#2E7D5B]/30 bg-[#2E7D5B]/5 px-4 py-3 text-[#2E7D5B] flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-base">{profileSuccess}</p>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="settings-owner-name"
              className="block text-base font-medium text-[#0F172A] mb-1.5"
            >
              اسمك
            </label>
            <input
              id="settings-owner-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <div>
            <label
              htmlFor="settings-business-name"
              className="block text-base font-medium text-[#0F172A] mb-1.5"
            >
              اسم المحل أو النشاط (اختياري)
            </label>
            <input
              id="settings-business-name"
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="PC Trader Pro"
              className="w-full min-h-[48px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-base text-[#0F172A] placeholder:text-[#64748B]/70 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[48px] px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
          >
            {savingProfile ? 'جاري الحفظ...' : 'حفظ البيانات'}
          </button>
        </form>
      </section>

      {/* Sign out */}
      <section className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-[#0F172A]">قفل الدفتر</h3>
          <p className="text-base text-[#64748B]">
            تسجيل الخروج مش بيمسح أي بيانات، هتحتاج كود التليفون للدخول تاني.
          </p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[48px] px-5 rounded-xl border border-[#B3423A]/40 text-[#B3423A] hover:bg-[#B3423A]/5 text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogOut className="w-5 h-5" aria-hidden="true" />
          <span>تسجيل الخروج</span>
        </button>
      </section>
    </div>
  );
}
