import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Gift, Lock, Mail, User, X } from 'lucide-react';
import { api, setAuthToken } from '../api';
import { useLanguage } from '../i18n';
import type { UserProfile } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  initialReferralCode?: string;
  onClose: () => void;
  onSuccess: (user: UserProfile, notice?: { type: 'success' | 'warning'; text: string }) => void;
}

export function AuthModal({
  isOpen,
  initialReferralCode = '',
  onClose,
  onSuccess,
}: AuthModalProps) {
  const { t, L } = useLanguage();
  const lockedRefCode = initialReferralCode.trim().toUpperCase();
  const isReferralLocked = lockedRefCode.length > 0;
  const [mode, setMode] = useState<'login' | 'register'>(
    isReferralLocked ? 'register' : 'login'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState(lockedRefCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      if (lockedRefCode) {
        setReferralCode(lockedRefCode);
        setMode('register');
      }
    }
  }, [isOpen, lockedRefCode]);

  if (!isOpen) return null;

  const effectiveReferralCode = isReferralLocked
    ? lockedRefCode
    : referralCode.trim().toUpperCase();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ email, password });
        setAuthToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await api.register({
          name,
          email,
          password,
          referralCode: effectiveReferralCode || undefined,
        });
        setAuthToken(res.token);
        const notice =
          res.referralStatus === 'blocked' && res.referralMessage
            ? { type: 'warning' as const, text: res.referralMessage }
            : res.referralStatus === 'credited' && res.referralMessage
            ? { type: 'success' as const, text: res.referralMessage }
            : undefined;
        onSuccess(res.user, notice);
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : L('একটি সমস্যা হয়েছে।', 'Something went wrong.', 'कुछ गड़बड़ हो गई।')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060A14]/75 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md game-panel overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b-2 border-[#26385E] bg-[#111A2E]">
          <h2 id="auth-modal-title" className="text-lg font-extrabold text-white">
            {mode === 'login' ? t('auth_login_title') : t('auth_register_title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('btn_close')}
            className="game-btn game-btn-slate min-h-[40px] min-w-[40px] px-2.5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-2 p-1.5 game-subpanel">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`game-btn h-10 text-sm whitespace-nowrap ${
                mode === 'login' ? 'game-btn-gold' : 'game-btn-slate'
              }`}
            >
              {t('auth_tab_login')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                if (lockedRefCode) setReferralCode(lockedRefCode);
                setError(null);
              }}
              className={`game-btn h-10 text-sm whitespace-nowrap ${
                mode === 'register' ? 'game-btn-gold' : 'game-btn-slate'
              }`}
            >
              {t('auth_tab_register')}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl bg-[#4C1118] border-2 border-[#EF4444] px-3.5 py-2.5 text-sm font-semibold text-red-100">
              {error}
            </div>
          )}

          {mode === 'register' && effectiveReferralCode.length > 0 && (
            <div className="rounded-xl bg-[#0F3F23] border-2 border-[#22C55E] px-3.5 py-2.5 text-xs font-bold text-[#DCFCE7] flex items-center gap-2">
              {isReferralLocked ? (
                <Lock className="w-4 h-4 text-[#4ADE80] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
              )}
              <span>
                {isReferralLocked
                  ? L(
                      `রেফারেল লিংক থেকে কোড অটোমেটিক সেট ও লক হয়েছে: ${effectiveReferralCode}`,
                      `Referral code auto-applied & locked from invite link: ${effectiveReferralCode}`,
                      `इनवाइट लिंक से रेफरल कोड अपने आप लागू और लॉक हो गया: ${effectiveReferralCode}`
                    )
                  : t('auth_ref_applied', { code: effectiveReferralCode })}
              </span>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-bold text-[#E2E8F0] mb-1.5">
                {t('auth_name_label')}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('auth_name_placeholder')}
                  className="game-input w-full h-11 pl-10 pr-3.5 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#E2E8F0] mb-1.5">
              {t('auth_email_label')}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="game-input w-full h-11 pl-10 pr-3.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#E2E8F0] mb-1.5">
              {t('auth_password_label')}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="game-input w-full h-11 pl-10 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-bold text-[#E2E8F0]">
                  {isReferralLocked
                    ? L(
                        'রেফারেল কোড (লিংক থেকে লক করা)',
                        'Referral Code (Locked from link)',
                        'रेफरल कोड (लिंक से लॉक)'
                      )
                    : t('auth_ref_label')}
                </label>
              </div>
              <div className="relative">
                <Gift
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                    isReferralLocked ? 'text-[#4ADE80]' : 'text-[#FBBF24]'
                  }`}
                />
                <input
                  type="text"
                  maxLength={16}
                  readOnly={isReferralLocked}
                  aria-readonly={isReferralLocked}
                  value={isReferralLocked ? lockedRefCode : referralCode}
                  onChange={(e) => {
                    if (isReferralLocked) return;
                    setReferralCode(e.target.value.toUpperCase());
                  }}
                  placeholder={t('auth_ref_placeholder')}
                  className={`game-input w-full h-11 pl-10 text-sm font-mono-num uppercase ${
                    isReferralLocked
                      ? 'pr-24 !bg-[#0F291D] !border-[#22C55E]/70 !text-[#86EFAC] font-extrabold cursor-not-allowed select-none'
                      : 'pr-3.5'
                  }`}
                />
                {isReferralLocked && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-[11px] font-extrabold text-[#4ADE80] pointer-events-none">
                    <Lock className="w-3.5 h-3.5" />
                    {L('লক করা', 'Locked', 'लॉक')}
                  </span>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="game-btn game-btn-green w-full h-12 text-sm"
          >
            {loading
              ? t('btn_wait')
              : mode === 'login'
              ? t('auth_submit_login')
              : t('auth_submit_register')}
          </button>
        </form>
      </div>
    </div>
  );
}
