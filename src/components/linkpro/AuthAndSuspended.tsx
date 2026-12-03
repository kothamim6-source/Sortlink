import React, { useState } from 'react';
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
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#f4f5fb] via-[#f9f6ff] to-[#fff6f2]">
      <div className="max-w-[440px] w-full bg-white rounded-[24px] p-8 text-center border border-[#fecaca] shadow-[0_20px_45px_rgba(0,0,0,0.12)]">
        <div className="w-[54px] h-[54px] rounded-2xl bg-[#fee2e2] text-[#dc2626] font-black text-xl flex items-center justify-center mx-auto mb-3.5">
          !
        </div>
        <span className="inline-block bg-[#fef2f2] text-[#dc2626] text-[10px] font-extrabold px-2.5 py-1 rounded-full border border-[#fecaca]">
          ACCESS RESTRICTED
        </span>
        <h2 className="text-xl font-black text-[#0f172a] mt-3 mb-1.5">
          Account Suspended by 19-20 LinkPro Admin
        </h2>
        <p className="text-[12.5px] text-[#64748b] leading-relaxed mb-3.5">
          {reason || 'Your account or active session token was revoked by Admin.'}
        </p>
        {email && (
          <div className="font-mono-code text-xs font-bold bg-[#f1f5f9] text-[#0f172a] px-3 py-1.5 rounded-lg inline-block mb-4">
            {email}
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 px-5 rounded-xl font-extrabold text-[13px] text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.25)] hover:opacity-95 transition-opacity cursor-pointer"
        >
          Return to Sign In Screen
        </button>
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

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#f4f5fb] via-[#f9f6ff] to-[#fff6f2]">
      <div className="w-full max-w-[880px] grid grid-cols-1 lg:grid-cols-12 bg-white rounded-[24px] overflow-hidden shadow-[0_20px_50px_rgba(88,28,135,0.08)] border border-[#e2e8f0]">
        <div className="lg:col-span-5 bg-gradient-to-br from-[#581c87] via-[#7e22ce] to-[#ea580c] text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-[42px] h-[42px] rounded-[14px] bg-white/20 border border-white/30 text-white flex items-center justify-center font-black text-[13px] shadow-[0_8px_18px_rgba(124,58,237,0.22)]">
                19-20
              </div>
              <div>
                <div className="text-[18px] font-black">
                  19-20 <span className="text-[#fde047]">LinkPro</span>
                </div>
                <div className="text-[10px] tracking-[0.1em] uppercase text-[#e9d5ff] font-bold">
                  VIP CONSOLE • NODE.JS
                </div>
              </div>
            </div>
            <h2 className="text-[26px] font-black leading-[1.25] mb-3">
              Working Node.js Link &amp; Redirect Console
            </h2>
            <p className="text-[13px] text-[#f3e8ff] leading-[1.6] mb-5">
              Powered by Express Node.js backend for cPanel hosting. Short links route dynamically to
              your Main Destination URL with real server-side analytics.
            </p>
            <div className="text-xs text-[#f3e8ff] leading-[1.9]">
              <div>• Zero Trial Limits</div>
              <div>• Instant Server-Side Redirect on Click</div>
              <div>• Click Hit → Main Link + Secret Sponsor Window</div>
            </div>
          </div>

          <div className="border-t border-white/20 pt-3.5 mt-6 flex justify-between text-[11.5px] text-[#e9d5ff]">
            <span>19-20 LinkPro Node Engine</span>
            <span className="text-[#6ee7b7] font-extrabold">● ONLINE</span>
          </div>
        </div>

        <div className="lg:col-span-7 py-9 px-8 flex flex-col justify-center">
          <div className="flex gap-2 bg-[#f1f5f9] p-[5px] rounded-[14px] w-fit mb-5">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`px-4 py-2 rounded-full font-extrabold text-xs cursor-pointer transition-all ${
                authMode === 'login'
                  ? 'bg-gradient-to-r from-[#a855f7] to-[#ec4899] text-white'
                  : 'bg-transparent text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`px-4 py-2 rounded-full font-extrabold text-xs cursor-pointer transition-all ${
                authMode === 'register'
                  ? 'bg-gradient-to-r from-[#a855f7] to-[#ec4899] text-white'
                  : 'bg-transparent text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              Sign Up (VIP)
            </button>
          </div>

          <h3 className="text-[22px] font-black text-[#0f172a] mb-1">
            {authMode === 'login' ? 'Sign In to 19-20 LinkPro' : 'Create VIP Account'}
          </h3>
          <p className="text-[13px] text-[#64748b] mb-[18px]">
            {authMode === 'login'
              ? 'Manage your links, rotation status, and real-time click stats.'
              : 'Instant VIP account with zero trial restriction.'}
          </p>

          {errorMsg && (
            <div className="bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] px-3.5 py-2.5 rounded-xl text-xs font-bold mb-3.5">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {authMode === 'register' && (
              <div className="mb-3">
                <label className="block text-xs font-bold text-[#334155] mb-1.5">
                  Full Name / Workspace Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Jordan Lee"
                  className="w-full px-3.5 py-[11px] border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white transition-all"
                />
              </div>
            )}

            <div className="mb-3">
              <label className="block text-xs font-bold text-[#334155] mb-1.5">
                Email or Username <span className="text-[#ef4444]">*</span>
              </label>
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter username or email"
                className="w-full px-3.5 py-[11px] border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white transition-all"
              />
            </div>

            <div className="mb-[18px]">
              <label className="block text-xs font-bold text-[#334155] mb-1.5">
                Password <span className="text-[#ef4444]">*</span>
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-[11px] border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-[13px] px-5 rounded-xl font-extrabold text-[13px] text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.25)] hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              {submitting
                ? authMode === 'login'
                  ? 'Signing In...'
                  : 'Creating Account...'
                : authMode === 'login'
                ? 'Sign In to Console'
                : 'Create VIP Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
