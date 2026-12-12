import React, { useEffect, useState } from 'react';
import {
  buildFormattedLinkPreview,
  fmtDate,
  getDomainFormatBadgeLabel,
} from '../../linkpro/storage';
import type {
  DomainLinkFormat,
  LinkProBrandSecurityConfig,
  LinkProCustomDomain,
  LinkProUser,
  TeamPermissions,
} from '../../linkpro/types';

interface TeamAndDomainsTabProps {
  user: LinkProUser;
  customDomains: LinkProCustomDomain[];
  teamMembers: LinkProUser[];
  brandSecurity: LinkProBrandSecurityConfig;
  onAddDomain: (
    domain: string,
    isDefault: boolean,
    linkFormat: DomainLinkFormat,
    customPrefix: string,
    appendQueryTag: boolean
  ) => Promise<boolean>;
  onUpdateDomainFormat: (
    domainId: string,
    payload: {
      linkFormat?: DomainLinkFormat;
      customPrefix?: string;
      appendQueryTag?: boolean;
    }
  ) => Promise<void>;
  onSetDefaultDomain: (domainId: string) => Promise<void>;
  onVerifyDomain: (domainId: string) => Promise<void>;
  onDeleteDomain: (domainId: string) => Promise<void>;
  onSaveBrandSecurity: (payload: LinkProBrandSecurityConfig) => Promise<boolean>;
  onAddMember: (payload: {
    name: string;
    email: string;
    password: string;
    teamRole: 'manager' | 'member';
    teamPermissions: TeamPermissions;
  }) => Promise<boolean>;
  onUpdateMember: (
    memberId: string,
    payload: {
      teamRole?: 'manager' | 'member';
      teamPermissions?: TeamPermissions;
      isBanned?: boolean;
    }
  ) => Promise<void>;
  onDeleteMember: (memberId: string) => Promise<void>;
}

export const TeamAndDomainsTab: React.FC<TeamAndDomainsTabProps> = ({
  user,
  customDomains,
  teamMembers,
  brandSecurity,
  onAddDomain,
  onUpdateDomainFormat,
  onSetDefaultDomain,
  onVerifyDomain,
  onDeleteDomain,
  onSaveBrandSecurity,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
}) => {
  const [domainInput, setDomainInput] = useState('');
  const [domainDefault, setDomainDefault] = useState(true);
  const [domainFormat, setDomainFormat] = useState<DomainLinkFormat>('google_translate');
  const [domainCustomPrefix, setDomainCustomPrefix] = useState('');
  const [domainAppendTag, setDomainAppendTag] = useState(true);
  const [addingDomain, setAddingDomain] = useState(false);
  const [verifyingDomainId, setVerifyingDomainId] = useState<string | null>(null);

  const [hideDashboard, setHideDashboard] = useState(
    brandSecurity.hideDashboardOnCustomDomains !== false
  );
  const [rootAction, setRootAction] = useState<'blank' | 'redirect'>(
    brandSecurity.rootAction === 'redirect' ? 'redirect' : 'blank'
  );
  const [rootRedirectUrl, setRootRedirectUrl] = useState(brandSecurity.rootRedirectUrl || '');
  const [savingBrand, setSavingBrand] = useState(false);

  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [memberRole, setMemberRole] = useState<'manager' | 'member'>('member');
  const [perms, setPerms] = useState<TeamPermissions>({
    canCreateLinks: true,
    canEditLinks: true,
    canDeleteLinks: false,
    canManageDomains: false,
  });
  const [addingMember, setAddingMember] = useState(false);

  useEffect(() => {
    setHideDashboard(brandSecurity.hideDashboardOnCustomDomains !== false);
    setRootAction(brandSecurity.rootAction === 'redirect' ? 'redirect' : 'blank');
    setRootRedirectUrl(brandSecurity.rootRedirectUrl || '');
  }, [
    brandSecurity.hideDashboardOnCustomDomains,
    brandSecurity.rootAction,
    brandSecurity.rootRedirectUrl,
  ]);

  const isWorkspaceManager =
    user.role === 'admin' || !user.teamOwnerEmail || user.teamRole === 'manager';
  const canManageDomains =
    user.role === 'admin' ||
    !user.teamOwnerEmail ||
    Boolean(user.teamPermissions?.canManageDomains);

  const currentHost = typeof window !== 'undefined' ? window.location.host : 'your-server-host';

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingBrand) return;
    setSavingBrand(true);
    try {
      await onSaveBrandSecurity({
        hideDashboardOnCustomDomains: hideDashboard,
        rootAction,
        rootRedirectUrl,
      });
    } finally {
      setSavingBrand(false);
    }
  };

  const handleDomainSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainInput.trim() || addingDomain) return;
    setAddingDomain(true);
    try {
      const ok = await onAddDomain(
        domainInput.trim(),
        domainDefault,
        domainFormat,
        domainCustomPrefix,
        domainAppendTag
      );
      if (ok) {
        setDomainInput('');
      }
    } finally {
      setAddingDomain(false);
    }
  };

  const handleVerifyClick = async (domainId: string) => {
    if (verifyingDomainId) return;
    setVerifyingDomainId(domainId);
    try {
      await onVerifyDomain(domainId);
    } finally {
      setVerifyingDomainId(null);
    }
  };

  const handleMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberEmail.trim() || !memberPassword || addingMember) return;
    setAddingMember(true);
    try {
      const ok = await onAddMember({
        name: memberName.trim() || memberEmail.trim(),
        email: memberEmail.trim(),
        password: memberPassword,
        teamRole: memberRole,
        teamPermissions: perms,
      });
      if (ok) {
        setMemberName('');
        setMemberEmail('');
        setMemberPassword('');
        setMemberRole('member');
      }
    } finally {
      setAddingMember(false);
    }
  };

  const toggleMemberPerm = (member: LinkProUser, key: keyof TeamPermissions) => {
    const cur: TeamPermissions = member.teamPermissions || {
      canCreateLinks: true,
      canEditLinks: true,
      canDeleteLinks: false,
      canManageDomains: false,
    };
    void onUpdateMember(member.id, {
      teamPermissions: {
        ...cur,
        [key]: !cur[key],
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* WORKSPACE SUMMARY */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-[18px] p-5 text-white bg-gradient-to-br from-[#4f46e5] via-[#6366f1] to-[#7c3aed] shadow-[0_8px_20px_rgba(79,70,229,0.2)]">
          <div className="text-xs font-bold opacity-85 mb-1">Workspace Owner</div>
          <div className="text-base font-black break-all">
            {user.workspaceOwnerEmail || user.email}
          </div>
          <div className="text-[11px] opacity-85 mt-1.5">
            Your Role: <span className="uppercase font-extrabold">{user.teamRole || 'owner'}</span>
          </div>
        </div>

        <div className="rounded-[18px] p-5 text-white bg-gradient-to-br from-[#0284c7] via-[#0ea5e9] to-[#06b6d4] shadow-[0_8px_20px_rgba(2,132,199,0.2)]">
          <div className="text-xs font-bold opacity-85 mb-1">Shared Custom Domains</div>
          <div className="text-[28px] font-black leading-tight">{customDomains.length}</div>
          <div className="text-[11px] opacity-85 mt-1">
            Available to owner &amp; all team members
          </div>
        </div>

        <div className="rounded-[18px] p-5 text-white bg-gradient-to-br from-[#059669] via-[#10b981] to-[#34d399] shadow-[0_8px_20px_rgba(5,150,105,0.2)]">
          <div className="text-xs font-bold opacity-85 mb-1">Team Members</div>
          <div className="text-[28px] font-black leading-tight">{teamMembers.length}</div>
          <div className="text-[11px] opacity-85 mt-1">
            Sub-users sharing this workspace
          </div>
        </div>
      </div>

      {/* CUSTOM DOMAINS CARD */}
      <div className="overflow-hidden bg-white border-2 border-[#bae6fd] rounded-[22px] shadow-[0_8px_24px_rgba(2,132,199,0.08)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0284c7] via-[#06b6d4] to-[#10b981]" />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-[18px] font-black text-[#0f172a]">
                🌐 Custom Branded Domains (Shared With Team)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                Add your own domain (e.g. <span className="font-mono-code font-bold">go.yourbrand.com</span>).
                All team members in this workspace can pick it when generating links.
              </p>
            </div>
            <div className="bg-[#f0f9ff] border border-[#bae6fd] rounded-xl px-3.5 py-2 text-[11px] text-[#0369a1]">
              <div className="font-extrabold">DNS Setup (CNAME Target):</div>
              <div className="font-mono-code font-bold text-[#0f172a]">{currentHost}</div>
            </div>
          </div>

          {canManageDomains ? (
            <form
              onSubmit={(e) => void handleDomainSubmit(e)}
              className="bg-gradient-to-r from-[#f0f9ff] via-[#ecfeff] to-[#f0fdf4] border border-[#bae6fd] rounded-2xl p-4 mb-5 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  required
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder="e.g. urlshorty.app or https://translate.google.com/translate?u=https://urlshorty.app"
                  className="flex-1 min-w-[230px] font-mono-code px-3.5 py-2.5 border-2 border-[#bae6fd] rounded-xl text-[13px] bg-white text-[#0f172a] outline-none focus:border-[#0284c7]"
                />
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-[#0369a1] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={domainDefault}
                    onChange={(e) => setDomainDefault(e.target.checked)}
                    className="w-4 h-4 accent-[#0284c7]"
                  />
                  Set as Default Domain
                </label>
                <button
                  type="submit"
                  disabled={addingDomain}
                  className="px-5 py-2.5 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#0284c7] to-[#0ea5e9] shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  {addingDomain ? 'Adding...' : '+ Add Custom Domain'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold text-[#334155]">Link Format:</span>
                {(
                  [
                    { id: 'google_translate_auto', label: '🌐 Translate (sl=auto)' },
                    { id: 'google_translate', label: '🌐 Translate (?u=)' },
                    { id: 'search_app', label: '🔍 Search.app' },
                    { id: 'google_url', label: '🔗 Google Redirect' },
                    { id: 'auto_mix', label: '🎲 Auto-Mix Rotate' },
                    { id: 'direct', label: '⚡ Direct' },
                    { id: 'custom', label: '🧩 Custom Prefix' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      setDomainFormat(fmt.id);
                      if (fmt.id !== 'direct') setDomainAppendTag(true);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-all ${
                      domainFormat === fmt.id
                        ? 'bg-[#0284c7] text-white border-[#0284c7] shadow-sm'
                        : 'bg-white text-[#334155] border-[#cbd5e1] hover:bg-[#f8fafc]'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#047857] bg-white border border-[#a7f3d0] px-2.5 py-1.5 rounded-xl cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={domainAppendTag}
                    onChange={(e) => setDomainAppendTag(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#059669]"
                  />
                  🏷️ Random Query Tag (?HTTZ2F / &amp;6ppz3H)
                </label>
              </div>

              {domainFormat === 'custom' && (
                <input
                  type="text"
                  value={domainCustomPrefix}
                  onChange={(e) => setDomainCustomPrefix(e.target.value)}
                  placeholder="Custom prefix e.g. https://search.app/?link= or https://translate.google.com/translate?u="
                  className="w-full font-mono-code px-3 py-2 border border-[#c7d2fe] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                />
              )}

              <div className="bg-white/90 border border-[#cbd5e1] rounded-xl px-3 py-2 font-mono-code text-[11px] text-[#0369a1] break-all">
                Format Preview →{' '}
                <strong>
                  {buildFormattedLinkPreview(
                    `https://${
                      domainInput
                        .trim()
                        .replace(/^https?:\/\/(?:translate\.google\.com\/translate\?(?:[^#]*?&)?u=|search\.app\/\?(?:[^#]*?&)?link=|(?:www\.)?google\.com\/url\?(?:[^#]*?&)?(?:q|url)=)/i, '')
                        .replace(/^https?:\/\//i, '')
                        .split(/[/?#&]/)[0] || 'urlshorty.app'
                    }/xdsah1`,
                    'xdsah1',
                    domainFormat,
                    domainAppendTag,
                    'HTTZ2F',
                    domainCustomPrefix
                  )}
                </strong>
              </div>
            </form>
          ) : (
            <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-3 text-xs text-[#64748b] mb-4">
              You have view/use access for custom domains added by the workspace owner.
            </div>
          )}

          {customDomains.length === 0 ? (
            <div className="text-xs text-[#64748b] bg-[#f8fafc] border border-dashed border-[#cbd5e1] rounded-2xl p-6 text-center">
              No custom domains added yet. Links currently use the default server domain, or add a
              custom domain above so your entire team can generate branded links.
            </div>
          ) : (
            <div className="space-y-2.5">
              {customDomains.map((dom) => {
                const isGlobalDom = Boolean(dom.isGlobal) || dom.workspaceOwner === '__global__';
                const domFormat: DomainLinkFormat = dom.linkFormat || 'search_app';
                const domTag =
                  dom.appendQueryTag !== undefined
                    ? Boolean(dom.appendQueryTag)
                    : domFormat !== 'direct';
                const activeSample = buildFormattedLinkPreview(
                  `https://${dom.effectiveDomain || dom.domain}/xdsah1`,
                  'xdsah1',
                  domFormat,
                  domTag,
                  'HTTZ2F',
                  dom.customPrefix
                );
                return (
                  <div
                    key={dom.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc]/70"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-code text-sm font-black text-[#0f172a]">
                          https://{dom.effectiveDomain || dom.domain}
                        </span>
                        {isGlobalDom && (
                          <span className="bg-[#f3e8ff] text-[#7e22ce] border border-[#d8b4fe] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            GLOBAL (ADMIN)
                          </span>
                        )}
                        <span className="bg-[#e0e7ff] text-[#3730a3] border border-[#a5b4fc] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                          {getDomainFormatBadgeLabel(domFormat)}
                          {domTag ? ' + ?TAG' : ''}
                        </span>
                        {dom.dailySubdomainEnabled && (
                          <span className="bg-[#eef2ff] text-[#4338ca] border border-[#c7d2fe] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            🔄 DAILY SUBDOMAIN (*.{dom.domain})
                          </span>
                        )}
                        {dom.isDefault && (
                          <span className="bg-[#dbeafe] text-[#1d4ed8] border border-[#93c5fd] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            ★ DEFAULT
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            dom.dnsStatus === 'verified'
                              ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                              : 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]'
                          }`}
                        >
                          {dom.dnsStatus === 'verified' ? '✓ DNS Resolved' : '⏳ Pending DNS'}
                        </span>
                      </div>
                      <div className="font-mono-code text-[11px] font-bold text-[#4338ca] mt-1 break-all">
                        ✨ Format Output: {activeSample}
                      </div>
                      <div className="text-[11px] text-[#64748b] mt-1">
                        {dom.dnsDetail} • Added by <strong>{dom.addedByName}</strong> •{' '}
                        {fmtDate(dom.createdAt)}
                      </div>
                    </div>

                    {!isGlobalDom ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canManageDomains && (
                          <>
                            <select
                              value={domFormat}
                              onChange={(e) =>
                                void onUpdateDomainFormat(dom.id, {
                                  linkFormat: e.target.value as DomainLinkFormat,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[#c7d2fe] bg-white text-[#3730a3] font-bold text-[11px] outline-none cursor-pointer"
                            >
                              <option value="google_translate_auto">🌐 Translate (sl=auto)</option>
                              <option value="google_translate">🌐 Translate (?u=)</option>
                              <option value="search_app">🔍 Search.app</option>
                              <option value="google_url">🔗 Google Redirect</option>
                              <option value="auto_mix">🎲 Auto-Mix Rotate</option>
                              <option value="direct">⚡ Direct</option>
                              <option value="custom">🧩 Custom Prefix</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateDomainFormat(dom.id, {
                                  appendQueryTag: !domTag,
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer ${
                                domTag
                                  ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]'
                                  : 'border-[#cbd5e1] bg-white text-[#64748b]'
                              }`}
                            >
                              {domTag ? '🏷️ ?TAG: ON' : '🏷️ ?TAG: OFF'}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={verifyingDomainId === dom.id}
                          onClick={() => void handleVerifyClick(dom.id)}
                          className="px-3 py-1.5 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] font-bold text-[11px] cursor-pointer hover:bg-[#e0f2fe] disabled:opacity-60"
                        >
                          {verifyingDomainId === dom.id ? 'Checking...' : 'Verify DNS'}
                        </button>
                        {canManageDomains && !dom.isDefault && (
                          <button
                            type="button"
                            onClick={() => void onSetDefaultDomain(dom.id)}
                            className="px-3 py-1.5 rounded-lg border border-[#c7d2fe] bg-[#eef2ff] text-[#4338ca] font-bold text-[11px] cursor-pointer hover:bg-[#e0e7ff]"
                          >
                            Set Default
                          </button>
                        )}
                        {canManageDomains && (
                          <button
                            type="button"
                            onClick={() => void onDeleteDomain(dom.id)}
                            className="px-3 py-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] font-bold text-[11px] cursor-pointer hover:bg-[#fee2e2]"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] font-bold text-[#7e22ce]">
                        Managed by Admin • Ready for all links
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* BRAND SECURITY: HIDE DASHBOARD ON CUSTOM DOMAINS */}
          <form
            onSubmit={handleSaveBrand}
            className="mt-5 p-4 rounded-2xl border border-[#c7d2fe] bg-gradient-to-r from-[#eef2ff]/80 via-[#f8fafc] to-[#f0fdf4]/80"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="text-[13.5px] font-black text-[#0f172a]">
                  🛡️ Brand Security — Hide Dashboard on Custom Domains
                </div>
                <div className="text-[11px] text-[#475569]">
                  When enabled, visitors opening <span className="font-mono-code font-bold">https://your-custom-domain.com/</span> never see your login or admin panel — only short redirect links (<span className="font-mono-code font-bold">/slug</span>) work.
                </div>
              </div>
              <label className="inline-flex items-center gap-2 bg-white border border-[#cbd5e1] rounded-xl px-3 py-1.5 text-xs font-extrabold text-[#0f172a] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideDashboard}
                  disabled={!canManageDomains}
                  onChange={(e) => setHideDashboard(e.target.checked)}
                  className="w-4 h-4 accent-[#4f46e5]"
                />
                {hideDashboard ? 'Stealth Mode: ON' : 'Stealth Mode: OFF'}
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-[#334155] mb-1">
                  Custom Domain Root (/) Action
                </label>
                <select
                  value={rootAction}
                  disabled={!canManageDomains || !hideDashboard}
                  onChange={(e) => setRootAction(e.target.value as 'blank' | 'redirect')}
                  className="w-full px-3 py-2 border border-[#cbd5e1] rounded-xl text-xs font-bold bg-white text-[#0f172a] outline-none focus:border-[#4f46e5] disabled:opacity-60"
                >
                  <option value="blank">Show Clean Stealth 404 Page</option>
                  <option value="redirect">Redirect Visitors to Safe URL</option>
                </select>
              </div>
              <div className="md:col-span-6">
                <label className="block text-[11px] font-bold text-[#334155] mb-1">
                  Safe Redirect URL (Optional, for Root Redirect mode)
                </label>
                <input
                  type="text"
                  disabled={!canManageDomains || !hideDashboard || rootAction !== 'redirect'}
                  value={rootRedirectUrl}
                  onChange={(e) => setRootRedirectUrl(e.target.value)}
                  placeholder="https://your-safe-landing-site.com"
                  className="w-full font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#4f46e5] disabled:opacity-50"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={!canManageDomains || savingBrand}
                  className="w-full py-2 px-3 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] shadow-sm hover:brightness-105 disabled:opacity-50 cursor-pointer"
                >
                  {savingBrand ? 'Saving...' : 'Save Security'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* TEAM MEMBERS / SUB-USERS CARD */}
      <div className="overflow-hidden bg-white border-2 border-[#ddd6fe] rounded-[22px] shadow-[0_8px_24px_rgba(124,58,237,0.08)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#7c3aed] via-[#ec4899] to-[#f97316]" />
        <div className="p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="text-[18px] font-black text-[#0f172a]">
              👥 Team Members &amp; Sub-User Access
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Create logins for your team members. They share your VIP plan, workspace links, and
              all added Custom Domains based on the permissions you set.
            </p>
          </div>

          {isWorkspaceManager ? (
            <form
              onSubmit={(e) => void handleMemberSubmit(e)}
              className="bg-gradient-to-br from-[#faf5ff] via-[#fff1f2]/50 to-[#fff7ed]/60 border border-[#ddd6fe] rounded-2xl p-4 mb-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-[#4c1d95] mb-1">
                    Member Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="e.g. Rahim"
                    className="w-full px-3 py-2.5 border border-[#ddd6fe] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[#4c1d95] mb-1">
                    Login Username / Email *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="e.g. rahim@team"
                    className="w-full px-3 py-2.5 border border-[#ddd6fe] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[#4c1d95] mb-1">
                    Password *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder="Min 3 characters"
                    className="w-full px-3 py-2.5 border border-[#ddd6fe] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[#4c1d95] mb-1">
                    Team Role
                  </label>
                  <select
                    value={memberRole}
                    onChange={(e) => {
                      const r = e.target.value as 'manager' | 'member';
                      setMemberRole(r);
                      if (r === 'manager') {
                        setPerms({
                          canCreateLinks: true,
                          canEditLinks: true,
                          canDeleteLinks: true,
                          canManageDomains: true,
                        });
                      }
                    }}
                    className="w-full px-3 py-2.5 border border-[#ddd6fe] rounded-xl text-xs font-bold bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                  >
                    <option value="member">Team Member (Custom Perms)</option>
                    <option value="manager">Team Manager (Full Access)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-[#334155]">
                  {(
                    [
                      { key: 'canCreateLinks', label: 'Create Links' },
                      { key: 'canEditLinks', label: 'Edit Links & Rules' },
                      { key: 'canDeleteLinks', label: 'Delete Links' },
                      { key: 'canManageDomains', label: 'Add/Remove Domains' },
                    ] as const
                  ).map((p) => (
                    <label key={p.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={perms[p.key]}
                        onChange={(e) =>
                          setPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#7c3aed]"
                      />
                      {p.label}
                    </label>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={addingMember}
                  className="px-5 py-2.5 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#7c3aed] via-[#ec4899] to-[#f97316] shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  {addingMember ? 'Creating...' : '+ Add Team Member'}
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-[#f5f3ff] border border-[#ddd6fe] rounded-xl p-3.5 text-xs text-[#5b21b6] mb-4 font-semibold">
              You are signed in as a Team Member under{' '}
              <strong>{user.workspaceOwnerEmail}</strong>. You can use all shared Custom Domains in
              Link Studio.
            </div>
          )}

          {teamMembers.length === 0 ? (
            <div className="text-xs text-[#64748b] bg-[#f8fafc] border border-dashed border-[#cbd5e1] rounded-2xl p-6 text-center">
              No team members added yet. Add sub-users above to let your team generate &amp; manage
              links using your workspace custom domains.
            </div>
          ) : (
            <div className="space-y-2.5">
              {teamMembers.map((m) => {
                const mp = m.teamPermissions || {
                  canCreateLinks: true,
                  canEditLinks: true,
                  canDeleteLinks: false,
                  canManageDomains: false,
                };
                return (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                      m.isBanned
                        ? 'bg-[#fef2f2] border-[#fca5a5]'
                        : 'bg-[#f8fafc]/80 border-[#e2e8f0]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-sm text-[#0f172a]">{m.name}</span>
                        <span className="font-mono-code text-xs text-[#6d28d9] font-bold">
                          ({m.email})
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-[#f3e8ff] text-[#6d28d9]">
                          {m.teamRole || 'member'}
                        </span>
                        {m.isBanned && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#dc2626] text-white">
                            DISABLED
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {(
                          [
                            { key: 'canCreateLinks', label: 'Create' },
                            { key: 'canEditLinks', label: 'Edit' },
                            { key: 'canDeleteLinks', label: 'Delete' },
                            { key: 'canManageDomains', label: 'Domains' },
                          ] as const
                        ).map((perm) => (
                          <button
                            key={perm.key}
                            type="button"
                            disabled={!isWorkspaceManager}
                            onClick={() => toggleMemberPerm(m, perm.key)}
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-extrabold border cursor-pointer disabled:cursor-default ${
                              mp[perm.key]
                                ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                                : 'bg-white text-[#94a3b8] border-[#e2e8f0]'
                            }`}
                          >
                            {mp[perm.key] ? '✓' : '✕'} {perm.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {isWorkspaceManager && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateMember(m.id, { isBanned: !m.isBanned })
                          }
                          className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer ${
                            m.isBanned
                              ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]'
                              : 'border-[#fde68a] bg-[#fffbeb] text-[#b45309]'
                          }`}
                        >
                          {m.isBanned ? 'Enable' : 'Disable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteMember(m.id)}
                          className="px-3 py-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] font-bold text-[11px] cursor-pointer hover:bg-[#fee2e2]"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
