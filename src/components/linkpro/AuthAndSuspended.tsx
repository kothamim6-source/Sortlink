import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { AuthMode } from '../../linkpro/types';

interface SuspendedScreenProps {
  email: string;
  reason: string;
  onClose: () => void;
}

export const SuspendedScreen: React.FC<SuspendedScreenProps> = ({
  email,
  reason,
  onClose,
}) => {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#fff1f2] via-[#fef2f2] to-[#fff7ed]">
      <div className="max-w-[440px] w-full bg-white rounded-[26px] overflow-hidden border border-[#fecaca] shadow-[0_24px_55px_rgba(220,38,38,0.14)]">
        <div className="h-1.5 bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#f59e0b]" />
        <div className="p-8 text-center">
          <div className="w-[56px] h-[56px] rounded-2xl bg-gradient-to-br from-[#fee2e2] to-[#ffedd5] text-[#dc2626] font-black text-xl flex items-center justify-center mx-auto mb-3.5 border border-[#fecaca]">
            !
          </div>
          <span className="inline-block bg-[#fef2f2] text-[#dc2626] text-[10.5px] font-extrabold px-3 py-1 rounded-md border border-[#fecaca]">
            ACCESS RESTRICTED
          </span>
          <h2 className="text-xl font-black text-[#0f172a] mt-3 mb-1.5">
            Account Suspended by 19-20 LinkPro Admin
          </h2>
          <p className="text-[12.5px] text-[#64748b] leading-relaxed mb-4">
            {reason || 'Your account or active session token was revoked by Admin.'}
          </p>
          {email && (
            <div className="font-mono-code text-xs font-bold bg-[#f1f5f9] text-[#0f172a] px-3.5 py-2 rounded-xl inline-block mb-5 border border-[#e2e8f0]">
              {email}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3.5 px-5 rounded-xl font-extrabold text-[13px] text-white bg-gradient-to-r from-[#6366f1] via-[#ec4899] to-[#f97316] shadow-[0_10px_24px_rgba(236,72,153,0.28)] hover:brightness-105 transition-all cursor-pointer"
          >
            Return to Sign In Screen
          </button>
        </div>
      </div>
    </div>
  );
};

interface AuthScreenProps {
  onLogin: (emailOrUser: string, password: string) => Promise<string | null>;
  onRegister: (name: string, emailOrUser: string, password: string) => Promise<string | null>;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLogin, onRegister }) => {
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const err =
        authMode === 'login'
          ? await onLogin(email, password)
          : await onRegister(name, email, password);
      if (err) {
        setErrorMsg(err);
      } else {
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isRegister = authMode === 'register';

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-gradient-to-br from-[#eef2ff] via-[#fdf2f8] to-[#fff7ed]">
      {/* Soft ambient color glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full bg-[#818cf8]/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-24 w-[440px] h-[440px] rounded-full bg-[#fb7185]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[300px] rounded-full bg-[#fbbf24]/15 blur-3xl"
      />

      <div className="relative z-10 w-full max-w-[940px] bg-white rounded-[28px] overflow-hidden shadow-[0_28px_70px_rgba(79,70,229,0.16)] border border-[#e0e7ff]">
        {/* Top Prism Color Bar */}
        <div className="h-2 w-full bg-gradient-to-r from-[#4f46e5] via-[#ec4899] via-[#f97316] to-[#10b981]" />

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Colorful Showcase Panel */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[#312e81] via-[#7e22ce] to-[#db2777] text-white p-7 sm:p-8 flex flex-col justify-between relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[#f97316]/25 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-10 -bottom-12 w-48 h-48 rounded-full bg-[#38bdf8]/20 blur-2xl"
            />

            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-7">
                <div className="w-[46px] h-[46px] rounded-[15px] bg-gradient-to-br from-[#fbbf24] via-[#f97316] to-[#ec4899] text-white flex items-center justify-center font-black text-[14px] shadow-[0_10px_22px_rgba(249,115,22,0.35)] border border-white/30">
                  19-20
                </div>
                <div>
                  <div className="text-[20px] font-black tracking-tight">
                    19-20 <span className="text-[#fde047]">LinkPro</span>
                  </div>
                  <div className="text-[11px] tracking-[0.06em] text-[#e9d5ff] font-bold">
                    Smart Link &amp; Redirect Console
                  </div>
                </div>
              </div>

              <h2 className="text-[26px] font-black leading-[1.25] mb-3 text-balance">
                Smart Multi-Link Routing &amp; Instant Failover
              </h2>
              <p className="text-[13.5px] text-[#f3e8ff]/95 leading-[1.65] mb-6">
                Combine 10–20+ destination links into one clean smart link with live health checks,
                automatic failover, and instant dashboard alerts.
              </p>

              <div className="space-y-2.5">
                <div className="flex items-center gap-3 rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="w-8 h-8 rounded-xl bg-[#38bdf8]/25 text-[#7dd3fc] flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <div className="font-extrabold text-white">10–20+ URLs → 1 Smart Link</div>
                    <div className="text-[11px] text-[#e9d5ff]/85">
                      Always routes visitors to a healthy destination
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="w-8 h-8 rounded-xl bg-[#34d399]/25 text-[#6ee7b7] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <div className="font-extrabold text-white">Broken Link Auto-Detection</div>
                    <div className="text-[11px] text-[#e9d5ff]/85">
                      Dead URLs highlight in red for easy delete or replace
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="w-8 h-8 rounded-xl bg-[#fbbf24]/25 text-[#fde047] flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <div className="font-extrabold text-white">Real-Time Traffic Analytics</div>
                    <div className="text-[11px] text-[#e9d5ff]/85">
                      Live clicks, device split, and country breakdown
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 border-t border-white/20 pt-3.5 mt-7 flex justify-between items-center text-[11.5px] text-[#e9d5ff]">
              <span className="font-semibold">19-20 LinkPro Console</span>
              <span className="text-[#6ee7b7] font-extrabold">VIP Access Ready</span>
            </div>
          </div>

          {/* Right Colorful Auth Box */}
          <div className="lg:col-span-7 py-8 px-6 sm:px-9 flex flex-col justify-center bg-gradient-to-b from-white via-[#faf5ff]/40 to-[#fff7ed]/40">
            {/* Colorful Segmented Mode Switcher */}
            <div className="inline-flex gap-1.5 bg-[#f1f5f9] p-1.5 rounded-2xl w-fit mb-6 border border-[#e2e8f0]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`px-5 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer transition-all duration-200 whitespace-nowrap ${
                  authMode === 'login'
                    ? 'bg-gradient-to-r from-[#4f46e5] via-[#7c3aed] to-[#db2777] text-white shadow-[0_6px_16px_rgba(99,102,241,0.3)]'
                    : 'bg-transparent text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`px-5 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer transition-all duration-200 whitespace-nowrap ${
                  authMode === 'register'
                    ? 'bg-gradient-to-r from-[#ec4899] via-[#f43f5e] to-[#f97316] text-white shadow-[0_6px_16px_rgba(236,72,153,0.3)]'
                    : 'bg-transparent text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                Sign Up (VIP)
              </button>
            </div>

            <h3 className="text-[24px] font-black text-[#0f172a] mb-1 tracking-tight">
              {isRegister ? (
                <span>
                  Create Your{' '}
                  <span className="bg-gradient-to-r from-[#db2777] to-[#ea580c] bg-clip-text text-transparent">
                    VIP Account
                  </span>
                </span>
              ) : (
                <span>
                  Sign In to{' '}
                  <span className="bg-gradient-to-r from-[#4f46e5] via-[#7c3aed] to-[#db2777] bg-clip-text text-transparent">
                    19-20 LinkPro
                  </span>
                </span>
              )}
            </h3>
            <p className="text-[13px] text-[#64748b] mb-5">
              {isRegister
                ? 'Start generating multi-link smart redirects with instant health monitoring.'
                : 'Manage your smart links, rotation rules, and real-time click analytics.'}
            </p>

            {errorMsg && (
              <div className="bg-gradient-to-r from-[#fef2f2] to-[#fff1f2] border border-[#fca5a5] text-[#b91c1c] px-4 py-3 rounded-xl text-xs font-bold mb-4 shadow-sm">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister && (
                <div>
                  <label className="block text-xs font-extrabold text-[#0369a1] mb-1.5">
                    Full Name / Workspace Name
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-[#e0f2fe] text-[#0284c7] flex items-center justify-center pointer-events-none">
                      <User className="w-3.5 h-3.5" />
                    </span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Jordan Lee"
                      className="w-full pl-12 pr-4 py-3 border-2 border-[#bae6fd] rounded-xl text-[13.5px] font-medium bg-[#f0f9ff]/70 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#0284c7] focus:bg-white focus:ring-4 focus:ring-[#0284c7]/15 transition-all"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-extrabold text-[#5b21b6] mb-1.5">
                  Email or Username <span className="text-[#ef4444]">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-[#ede9fe] text-[#7c3aed] flex items-center justify-center pointer-events-none">
                    <Mail className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter username or email"
                    className="w-full pl-12 pr-4 py-3 border-2 border-[#ddd6fe] rounded-xl text-[13.5px] font-medium bg-[#f5f3ff]/70 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#7c3aed] focus:bg-white focus:ring-4 focus:ring-[#7c3aed]/15 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#be123c] mb-1.5">
                  Password <span className="text-[#ef4444]">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-[#ffe4e6] text-[#e11d48] flex items-center justify-center pointer-events-none">
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-12 pr-12 py-3 border-2 border-[#fecdd3] rounded-xl text-[13.5px] font-medium bg-[#fff1f2]/60 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#e11d48] focus:bg-white focus:ring-4 focus:ring-[#e11d48]/15 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#64748b] hover:text-[#0f172a] hover:bg-[#ffe4e6]/70 cursor-pointer transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full py-3.5 px-5 rounded-xl font-extrabold text-[13.5px] text-white flex items-center justify-center gap-2 transition-all duration-200 hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60 disabled:hover:translate-y-0 cursor-pointer ${
                  isRegister
                    ? 'bg-gradient-to-r from-[#ec4899] via-[#f43f5e] to-[#f97316] shadow-[0_10px_24px_rgba(244,63,94,0.3)]'
                    : 'bg-gradient-to-r from-[#4f46e5] via-[#7c3aed] to-[#db2777] shadow-[0_10px_24px_rgba(99,102,241,0.3)]'
                }`}
              >
                <span>
                  {submitting
                    ? isRegister
                      ? 'Creating VIP Account...'
                      : 'Signing In...'
                    : isRegister
                    ? 'Create VIP Account'
                    : 'Sign In to Console'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
