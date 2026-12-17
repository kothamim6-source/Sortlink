import React, { useEffect, useRef, useState } from 'react';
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
  const [domainFormat, setDomainFormat] = useState<DomainLinkFormat>('direct');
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
  const [domainPrefixDrafts, setDomainPrefixDrafts] = useState<Record<string, string>>({});
  const [savingPrefixId, setSavingPrefixId] = useState<string | null>(null);
  const brandDirtyRef = useRef(false);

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
    if (brandDirtyRef.current) return;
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
      const ok = await onSaveBrandSecurity({
        hideDashboardOnCustomDomains: hideDashboard,
        rootAction,
        rootRedirectUrl,
      });
      if (ok) {
        brandDirtyRef.current = false;
      }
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
        <div className="rounded-[18px] p-5 text-white bg-gradient-to-br from-[#3730a3] via-[#4f46e5] to-[#6d28d9] border border-indigo-500/30 shadow-[0_10px_24px_rgba(0,0,0,0.3)]">
          <div className="text-xs font-bold opacity-85 mb-1">Workspace Owner</div>
          <div className="text-base font-black break-all">
            {user.workspaceOwnerEmail || user.email}
          </div>
          <div className="text-[11px] opacity-85 mt-1.5">
            Your Role: <span className="uppercase font-extrabold">{user.teamRole || 'owner'}</span>
          </div>
        </div>

        <div className="rounded-[18px] p-5 text-white bg-gradient-to-br from-[#075985] via-[#0284c7] to-[#0891b2] border border-sky-500/30 shadow-[0_10px_24px_rgba(0,0,0,0.3)]">
          <div className="text-xs font-bold opacity-85 mb-1">Shared Custom Domains</div>
          <div className="text-[28px] font-black leading-tight tabular-nums">{customDomains.length}</div>
          <div className="text-[11px] opacity-85 mt-1">
            Available to owner &amp; all team members
          </div>
        </div>

        <div className="rounded-[18px] p-5 text-white bg-gradient-to-br from-[#065f46] via-[#059669] to-[#0d9488] border border-emerald-500/30 shadow-[0_10px_24px_rgba(0,0,0,0.3)]">
          <div className="text-xs font-bold opacity-85 mb-1">Team Members</div>
          <div className="text-[28px] font-black leading-tight tabular-nums">{teamMembers.length}</div>
          <div className="text-[11px] opacity-85 mt-1">
            Sub-users sharing this workspace
          </div>
        </div>
      </div>

      {/* CUSTOM DOMAINS CARD */}
      <div className="overflow-hidden bg-[#0f172a] border border-slate-800 rounded-[22px] shadow-[0_12px_28px_rgba(0,0,0,0.35)]">
        <div className="h-1 w-full bg-gradient-to-r from-[#0284c7] via-[#06b6d4] to-[#10b981]" />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-[18px] font-black text-slate-50">
                🌐 Custom Branded Domains (Shared With Team)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Add your own domain (e.g. <span className="font-mono-code font-bold text-slate-200">go.yourbrand.com</span>).
                All team members in this workspace can pick it when generating links.
              </p>
            </div>
            <div className="bg-[#0b1120] border border-sky-800/60 rounded-xl px-3.5 py-2 text-[11px] text-sky-300">
              <div className="font-extrabold">DNS Setup (CNAME Target):</div>
              <div className="font-mono-code font-bold text-slate-100">{currentHost}</div>
            </div>
          </div>

          {canManageDomains ? (
            <form
              onSubmit={(e) => void handleDomainSubmit(e)}
              className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4 mb-5 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  required
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder="e.g. urlshorty.app or https://translate.google.com/translate?u=https://urlshorty.app"
                  className="flex-1 min-w-[230px] font-mono-code px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500"
                />
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-sky-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={domainDefault}
                    onChange={(e) => setDomainDefault(e.target.checked)}
                    className="w-4 h-4 accent-[#0ea5e9]"
                  />
                  Set as Default Domain
                </label>
                <button
                  type="submit"
                  disabled={addingDomain}
                  className="px-5 py-2.5 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#0284c7] to-[#0ea5e9] shadow-sm hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  {addingDomain ? 'Adding...' : '+ Add Custom Domain'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold text-slate-400">Link Format:</span>
                {(
                  [
                    { id: 'direct', label: '⚡ Direct (Recommended)' },
                    { id: 'share_google', label: '🔗 Share.google' },
                    { id: 'search_app', label: '🔍 Search.app' },
                    { id: 'google_translate_auto', label: '🌐 Translate (sl=auto)' },
                    { id: 'google_translate', label: '🌐 Translate (?u=)' },
                    { id: 'google_url', label: '🔗 Google Redirect (Notice)' },
                    { id: 'auto_mix', label: '🎲 Auto-Mix Rotate' },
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
                        ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                        : 'bg-[#0f172a] text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-300 bg-emerald-950/60 border border-emerald-800/70 px-2.5 py-1.5 rounded-xl cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={domainAppendTag}
                    onChange={(e) => setDomainAppendTag(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#10b981]"
                  />
                  🏷️ Random Query Tag (?HTTZ2F / &amp;6ppz3H)
                </label>
              </div>

              {domainFormat === 'custom' && (
                <input
                  type="text"
                  value={domainCustomPrefix}
                  onChange={(e) => setDomainCustomPrefix(e.target.value)}
                  placeholder="Custom prefix e.g. https://search.app/fdl?link= or https://translate.google.com/translate?u="
                  className="w-full font-mono-code px-3 py-2 border border-slate-700 rounded-xl text-xs bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
                />
              )}

              <div className="bg-[#0f172a] border border-slate-800 rounded-xl px-3 py-2 font-mono-code text-[11px] text-sky-300 break-all">
                Format Preview →{' '}
                <strong className="text-sky-200">
                  {buildFormattedLinkPreview(
                    `https://${
                      domainInput
                        .trim()
                        .replace(/^https?:\/\/(?:translate\.google\.com\/translate\?(?:[^#]*?&)?u=|(?:www\.)?share\.google\/\?(?:[^#]*?&)?link=|search\.app\/(?:fdl\/?)?\?(?:[^#]*?&)?link=|(?:www\.)?google\.com\/url\?(?:[^#]*?&)?(?:q|url)=)/i, '')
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
            <div className="bg-[#0b1120] border border-slate-800 rounded-xl p-3 text-xs text-slate-400 mb-4">
              You have view/use access for custom domains added by the workspace owner.
            </div>
          )}

          {customDomains.length === 0 ? (
            <div className="text-xs text-slate-400 bg-[#0b1120] border border-dashed border-slate-700 rounded-2xl p-6 text-center">
              No custom domains added yet. Links currently use the default server domain, or add a
              custom domain above so your entire team can generate branded links.
            </div>
          ) : (
            <div className="space-y-2.5">
              {customDomains.map((dom) => {
                const isGlobalDom = Boolean(dom.isGlobal) || dom.workspaceOwner === '__global__';
                const domFormat: DomainLinkFormat = dom.linkFormat || 'direct';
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
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-800 bg-[#0b1120]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-code text-sm font-black text-slate-50">
                          https://{dom.effectiveDomain || dom.domain}
                        </span>
                        {isGlobalDom && (
                          <span className="bg-purple-950/70 text-purple-300 border border-purple-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            GLOBAL (ADMIN)
                          </span>
                        )}
                        <span className="bg-indigo-950/70 text-indigo-300 border border-indigo-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                          {getDomainFormatBadgeLabel(domFormat)}
                          {domTag ? ' + ?TAG' : ''}
                        </span>
                        {dom.dailySubdomainEnabled && (
                          <span className="bg-indigo-950/60 text-indigo-300 border border-indigo-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            🔄 DAILY SUBDOMAIN (*.{dom.domain})
                          </span>
                        )}
                        {dom.isDefault && (
                          <span className="bg-sky-950/70 text-sky-300 border border-sky-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            ★ DEFAULT
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            dom.dnsStatus === 'verified'
                              ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/70'
                              : dom.dnsStatus === 'error'
                              ? 'bg-red-950/60 text-red-300 border-red-800/70'
                              : 'bg-amber-950/60 text-amber-300 border-amber-800/70'
                          }`}
                        >
                          {dom.dnsStatus === 'verified'
                            ? '✓ Verified & Live'
                            : dom.dnsStatus === 'error'
                            ? '✕ Not Connected'
                            : '⏳ Pending DNS'}
                        </span>
                      </div>
                      <div className="font-mono-code text-[11px] font-bold text-indigo-300 mt-1 break-all">
                        ✨ Format Output: {activeSample}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {dom.dnsDetail} • Added by <strong className="text-slate-300">{dom.addedByName}</strong> •{' '}
                        {fmtDate(dom.createdAt)}
                      </div>
                    </div>

                    {!isGlobalDom ? (
                      <div className="flex flex-col items-stretch sm:items-end gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canManageDomains && (
                            <>
                              <select
                                value={domFormat}
                                onChange={(e) => {
                                  const nextFmt = e.target.value as DomainLinkFormat;
                                  if (
                                    nextFmt === 'custom' &&
                                    domainPrefixDrafts[dom.id] === undefined
                                  ) {
                                    setDomainPrefixDrafts((prev) => ({
                                      ...prev,
                                      [dom.id]: dom.customPrefix || '',
                                    }));
                                  }
                                  void onUpdateDomainFormat(dom.id, {
                                    linkFormat: nextFmt,
                                  });
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-indigo-800/70 bg-[#0f172a] text-indigo-300 font-bold text-[11px] outline-none cursor-pointer"
                              >
                                <option value="direct">⚡ Direct</option>
                                <option value="share_google">🔗 Share.google</option>
                                <option value="search_app">🔍 Search.app</option>
                                <option value="google_translate_auto">🌐 Translate (sl=auto)</option>
                                <option value="google_translate">🌐 Translate (?u=)</option>
                                <option value="google_url">🔗 Google Redirect</option>
                                <option value="auto_mix">🎲 Auto-Mix Rotate</option>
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
                                    ? 'border-emerald-800/70 bg-emerald-950/60 text-emerald-300'
                                    : 'border-slate-700 bg-[#0f172a] text-slate-400'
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
                            className="px-3 py-1.5 rounded-lg border border-sky-800/70 bg-sky-950/60 text-sky-300 font-bold text-[11px] cursor-pointer hover:bg-sky-950 disabled:opacity-60"
                          >
                            {verifyingDomainId === dom.id ? 'Checking...' : 'Verify DNS'}
                          </button>
                          {canManageDomains && !dom.isDefault && (
                            <button
                              type="button"
                              onClick={() => void onSetDefaultDomain(dom.id)}
                              className="px-3 py-1.5 rounded-lg border border-indigo-800/70 bg-indigo-950/60 text-indigo-300 font-bold text-[11px] cursor-pointer hover:bg-indigo-950"
                            >
                              Set Default
                            </button>
                          )}
                          {canManageDomains && (
                            <button
                              type="button"
                              onClick={() => void onDeleteDomain(dom.id)}
                              className="px-3 py-1.5 rounded-lg border border-red-800/70 bg-red-950/60 text-red-300 font-bold text-[11px] cursor-pointer hover:bg-red-950"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        {canManageDomains && domFormat === 'custom' && (
                          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                            <input
                              type="text"
                              value={domainPrefixDrafts[dom.id] ?? dom.customPrefix ?? ''}
                              onChange={(e) =>
                                setDomainPrefixDrafts((prev) => ({
                                  ...prev,
                                  [dom.id]: e.target.value,
                                }))
                              }
                              placeholder="https://my-worker.workers.dev or https://search.app/fdl?link="
                              className="flex-1 min-w-[220px] font-mono-code px-2.5 py-1.5 rounded-lg border border-indigo-800/70 bg-[#0f172a] text-slate-100 placeholder:text-slate-500 text-[11px] outline-none focus:border-indigo-500"
                            />
                            <button
                              type="button"
                              disabled={savingPrefixId === dom.id}
                              onClick={async () => {
                                setSavingPrefixId(dom.id);
                                try {
                                  await onUpdateDomainFormat(dom.id, {
                                    linkFormat: 'custom',
                                    customPrefix:
                                      domainPrefixDrafts[dom.id] ?? dom.customPrefix ?? '',
                                  });
                                } finally {
                                  setSavingPrefixId(null);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-60"
                            >
                              {savingPrefixId === dom.id ? 'Saving...' : 'Save Prefix'}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] font-bold text-purple-300">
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
            className="mt-5 p-4 rounded-2xl border border-indigo-800/60 bg-[#0b1120]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="text-[13.5px] font-black text-slate-100">
                  🛡️ Brand Security — Hide Dashboard on Custom Domains
                </div>
                <div className="text-[11px] text-slate-400">
                  When enabled, visitors opening <span className="font-mono-code font-bold text-slate-300">https://your-custom-domain.com/</span> never see your login or admin panel — only short redirect links (<span className="font-mono-code font-bold text-slate-300">/slug</span>) work.
                </div>
              </div>
              <label className="inline-flex items-center gap-2 bg-[#0f172a] border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-extrabold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideDashboard}
                  disabled={!canManageDomains}
                  onChange={(e) => {
                    brandDirtyRef.current = true;
                    setHideDashboard(e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#6366f1]"
                />
                {hideDashboard ? 'Stealth Mode: ON' : 'Stealth Mode: OFF'}
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Custom Domain Root (/) Action
                </label>
                <select
                  value={rootAction}
                  disabled={!canManageDomains || !hideDashboard}
                  onChange={(e) => {
                    brandDirtyRef.current = true;
                    setRootAction(e.target.value as 'blank' | 'redirect');
                  }}
                  className="w-full px-3 py-2 border border-slate-700 rounded-xl text-xs font-bold bg-[#0f172a] text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-60"
                >
                  <option value="blank">Show Clean Stealth 404 Page</option>
                  <option value="redirect">Redirect Visitors to Safe URL</option>
                </select>
              </div>
              <div className="md:col-span-6">
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Safe Redirect URL (Optional, for Root Redirect mode)
                </label>
                <input
                  type="text"
                  disabled={!canManageDomains || !hideDashboard || rootAction !== 'redirect'}
                  value={rootRedirectUrl}
                  onChange={(e) => {
                    brandDirtyRef.current = true;
                    setRootRedirectUrl(e.target.value);
                  }}
                  placeholder="https://your-safe-landing-site.com"
                  className="w-full font-mono-code px-3 py-2 border border-slate-700 rounded-xl text-xs bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 disabled:opacity-50"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={!canManageDomains || savingBrand}
                  className="w-full py-2 px-3 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {savingBrand ? 'Saving...' : 'Save Security'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* TEAM MEMBERS / SUB-USERS CARD */}
      <div className="overflow-hidden bg-[#0f172a] border border-slate-800 rounded-[22px] shadow-[0_12px_28px_rgba(0,0,0,0.35)]">
        <div className="h-1 w-full bg-gradient-to-r from-[#7c3aed] via-[#ec4899] to-[#f97316]" />
        <div className="p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="text-[18px] font-black text-slate-50">
              👥 Team Members &amp; Sub-User Access
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Create logins for your team members. They share your VIP plan, workspace links, and
              all added Custom Domains based on the permissions you set.
            </p>
          </div>

          {isWorkspaceManager ? (
            <form
              onSubmit={(e) => void handleMemberSubmit(e)}
              className="bg-[#0b1120] border border-slate-800 rounded-2xl p-4 mb-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-purple-300 mb-1">
                    Member Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="e.g. Rahim"
                    className="w-full px-3 py-2.5 border border-slate-700 rounded-xl text-xs bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-purple-300 mb-1">
                    Login Username / Email *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="e.g. rahim@team"
                    className="w-full px-3 py-2.5 border border-slate-700 rounded-xl text-xs bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-purple-300 mb-1">
                    Password *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberPassword}
                    onChange={(e) => setMemberPassword(e.target.value)}
                    placeholder="Min 3 characters"
                    className="w-full px-3 py-2.5 border border-slate-700 rounded-xl text-xs bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-purple-300 mb-1">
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
                    className="w-full px-3 py-2.5 border border-slate-700 rounded-xl text-xs font-bold bg-[#0f172a] text-slate-100 outline-none focus:border-purple-500"
                  >
                    <option value="member">Team Member (Custom Perms)</option>
                    <option value="manager">Team Manager (Full Access)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-300">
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
                        className="w-4 h-4 accent-[#8b5cf6]"
                      />
                      {p.label}
                    </label>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={addingMember}
                  className="px-5 py-2.5 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#7c3aed] via-[#ec4899] to-[#f97316] shadow-sm hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  {addingMember ? 'Creating...' : '+ Add Team Member'}
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-purple-950/50 border border-purple-800/70 rounded-xl p-3.5 text-xs text-purple-200 mb-4 font-semibold">
              You are signed in as a Team Member under{' '}
              <strong>{user.workspaceOwnerEmail}</strong>. You can use all shared Custom Domains in
              Link Studio.
            </div>
          )}

          {teamMembers.length === 0 ? (
            <div className="text-xs text-slate-400 bg-[#0b1120] border border-dashed border-slate-700 rounded-2xl p-6 text-center">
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
                        ? 'bg-red-950/40 border-red-800/70'
                        : 'bg-[#0b1120] border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-sm text-slate-50">{m.name}</span>
                        <span className="font-mono-code text-xs text-purple-300 font-bold">
                          ({m.email})
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-purple-950/70 text-purple-300 border border-purple-800/70">
                          {m.teamRole || 'member'}
                        </span>
                        {m.isBanned && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-600 text-white">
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
                                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/70'
                                : 'bg-slate-900 text-slate-400 border-slate-700'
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
                              ? 'border-emerald-800/70 bg-emerald-950/60 text-emerald-300'
                              : 'border-amber-800/70 bg-amber-950/60 text-amber-300'
                          }`}
                        >
                          {m.isBanned ? 'Enable' : 'Disable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteMember(m.id)}
                          className="px-3 py-1.5 rounded-lg border border-red-800/70 bg-red-950/60 text-red-300 font-bold text-[11px] cursor-pointer hover:bg-red-950"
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
