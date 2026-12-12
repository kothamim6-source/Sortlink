import React, { useEffect, useMemo, useState } from 'react';
import {
  buildFormattedLinkPreview,
  daysLeft,
  fmtDate,
  getDomainFormatBadgeLabel,
  todayKey,
} from '../../linkpro/storage';
import type {
  DomainLinkFormat,
  LinkProAdConfig,
  LinkProBrandSecurityConfig,
  LinkProCode,
  LinkProCustomDomain,
  LinkProDomainAutoConnectConfig,
  LinkProHealthMonitorConfig,
  LinkProHitLog,
  LinkProLink,
  LinkProNoticeBanner,
  LinkProUser,
  NoticeTone,
} from '../../linkpro/types';

type UserFilter = 'ALL' | 'ACTIVE' | 'BANNED';

interface AdminTabProps {
  users: LinkProUser[];
  links: LinkProLink[];
  codes: LinkProCode[];
  customDomains: LinkProCustomDomain[];
  brandSecurity: LinkProBrandSecurityConfig;
  domainAutoConnect: LinkProDomainAutoConnectConfig;
  adConfig: LinkProAdConfig;
  noticeBanner: LinkProNoticeBanner;
  healthMonitor: LinkProHealthMonitorConfig;
  adminRecentHits: LinkProHitLog[];
  onSaveDomainAutoConnect: (payload: {
    provider: 'none' | 'cloudflare' | 'vercel';
    originUrl?: string;
    cloudflareApiToken?: string;
    cloudflareAccountId?: string;
    clearCloudflareToken?: boolean;
    vercelApiToken?: string;
    vercelTeamId?: string;
    vercelProjectName?: string;
    clearVercelToken?: boolean;
  }) => Promise<boolean>;
  onAddGlobalDomain: (
    domain: string,
    isDefault: boolean,
    dailySubdomainEnabled: boolean,
    linkFormat: DomainLinkFormat,
    customPrefix: string,
    appendQueryTag: boolean
  ) => Promise<boolean>;
  onAddGlobalDomainsBulk: (
    domains: string,
    dailySubdomainEnabled: boolean,
    linkFormat: DomainLinkFormat,
    customPrefix: string,
    appendQueryTag: boolean
  ) => Promise<boolean>;
  onUpdateGlobalDomainFormat: (
    domainId: string,
    payload: {
      linkFormat?: DomainLinkFormat;
      customPrefix?: string;
      appendQueryTag?: boolean;
    }
  ) => void | Promise<void>;
  onRotateAllGlobalSubdomains: () => void | Promise<void>;
  onProvisionGlobalDomain: (domainId: string) => void | Promise<void>;
  onSetDefaultGlobalDomain: (domainId: string) => void | Promise<void>;
  onRotateGlobalSubdomain: (domainId: string) => void | Promise<void>;
  onToggleDailySubdomain: (domainId: string) => void | Promise<void>;
  onVerifyGlobalDomain: (domainId: string) => void | Promise<void>;
  onDeleteGlobalDomain: (domainId: string) => void | Promise<void>;
  onToggleDisallowHostDomain: () => void | Promise<void>;
  onToggleAdRouting: () => void | Promise<void>;
  onSaveAdConfig: (adUrl: string, clickInterval: number) => void | Promise<void>;
  onSaveNotice: (payload: {
    enabled: boolean;
    title: string;
    message: string;
    tone: NoticeTone;
  }) => Promise<boolean>;
  onSaveHealthMonitor: (payload: {
    enabled: boolean;
    intervalMinutes: number;
    telegramBotToken?: string;
    telegramChatId?: string;
    clearTelegramToken?: boolean;
  }) => Promise<void>;
  onRunHealthSweepNow: () => Promise<void>;
  onTestTelegramAlert: () => Promise<void>;
  onDownloadBackup: () => void | Promise<void>;
  onDownloadDistZip: () => void | Promise<void>;
  onRestoreBackup: (data: unknown) => Promise<boolean>;
  onCreateCodes: (days: number, qty: number, customPrefix: string) => Promise<boolean>;
  onCopy: (text: string) => void;
  onDeleteCode: (codeId: string) => void | Promise<void>;
  onAddUserDays: (userId: string, extraDays: number) => void | Promise<void>;
  onUpdateUserVip: (userId: string, daysLeft: number, planName?: string) => void | Promise<void>;
  onRevokeUserToken: (userId: string) => void | Promise<void>;
  onToggleBanUser: (userId: string, reason?: string) => void | Promise<void>;
  onDeleteUser: (userId: string) => void | Promise<void>;
}

const BAN_PRESETS = [
  'Policy Violation / Abuse',
  'Spam / Fake Click Traffic',
  'Subscription Payment Issue',
  'Account Suspended by 19-20 LinkPro Admin.',
];

function getInitials(name: string, email: string): string {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export const AdminTab: React.FC<AdminTabProps> = ({
  users,
  links,
  codes,
  customDomains,
  brandSecurity,
  domainAutoConnect,
  adConfig,
  noticeBanner,
  healthMonitor,
  adminRecentHits,
  onSaveDomainAutoConnect,
  onAddGlobalDomain,
  onAddGlobalDomainsBulk,
  onUpdateGlobalDomainFormat,
  onRotateAllGlobalSubdomains,
  onProvisionGlobalDomain,
  onSetDefaultGlobalDomain,
  onRotateGlobalSubdomain,
  onToggleDailySubdomain,
  onVerifyGlobalDomain,
  onDeleteGlobalDomain,
  onToggleDisallowHostDomain,
  onToggleAdRouting,
  onSaveAdConfig,
  onSaveNotice,
  onSaveHealthMonitor,
  onRunHealthSweepNow,
  onTestTelegramAlert,
  onDownloadBackup,
  onDownloadDistZip,
  onRestoreBackup,
  onCreateCodes,
  onCopy,
  onDeleteCode,
  onAddUserDays,
  onUpdateUserVip,
  onRevokeUserToken,
  onToggleBanUser,
  onDeleteUser,
}) => {
  const [adUrl, setAdUrl] = useState(
    adConfig.adUrls?.length ? adConfig.adUrls.join('\n') : adConfig.adsterraUrl || ''
  );
  const [clickInterval, setClickInterval] = useState(adConfig.clickInterval || 3);
  const [noticeEnabled, setNoticeEnabled] = useState(Boolean(noticeBanner.enabled));
  const [noticeTitle, setNoticeTitle] = useState(noticeBanner.title || 'System Notice');
  const [noticeMessage, setNoticeMessage] = useState(noticeBanner.message || '');
  const [noticeTone, setNoticeTone] = useState<NoticeTone>(noticeBanner.tone || 'purple');
  const [savingNotice, setSavingNotice] = useState(false);

  const [monitorEnabled, setMonitorEnabled] = useState(healthMonitor.enabled !== false);
  const [monitorInterval, setMonitorInterval] = useState(healthMonitor.intervalMinutes || 5);
  const [tgTokenInput, setTgTokenInput] = useState('');
  const [tgChatInput, setTgChatInput] = useState(healthMonitor.telegramChatId || '');
  const [savingMonitor, setSavingMonitor] = useState(false);
  const [runningSweep, setRunningSweep] = useState(false);
  const [testingTg, setTestingTg] = useState(false);

  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    data: unknown;
    summary: string;
  } | null>(null);
  const [restoreErr, setRestoreErr] = useState('');
  const [restoringDb, setRestoringDb] = useState(false);

  const [planDays, setPlanDays] = useState(7);
  const [codeQty, setCodeQty] = useState(1);
  const [customCode, setCustomCode] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('ALL');
  const [banModalUser, setBanModalUser] = useState<LinkProUser | null>(null);
  const [banReason, setBanReason] = useState(BAN_PRESETS[0]);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<LinkProUser | null>(null);
  const [vipModalUser, setVipModalUser] = useState<LinkProUser | null>(null);
  const [vipDaysInput, setVipDaysInput] = useState(30);
  const [vipPlanNameInput, setVipPlanNameInput] = useState('');
  const [savingVip, setSavingVip] = useState(false);
  const [globalDomainInput, setGlobalDomainInput] = useState('');
  const [globalDomainDefault, setGlobalDomainDefault] = useState(true);
  const [globalDailySubdomain, setGlobalDailySubdomain] = useState(true);
  const [globalLinkFormat, setGlobalLinkFormat] = useState<DomainLinkFormat>('google_translate');
  const [globalCustomPrefix, setGlobalCustomPrefix] = useState('');
  const [globalAppendTag, setGlobalAppendTag] = useState(true);
  const [addingGlobalDomain, setAddingGlobalDomain] = useState(false);
  const [verifyingGlobalId, setVerifyingGlobalId] = useState<string | null>(null);
  const [rotatingGlobalId, setRotatingGlobalId] = useState<string | null>(null);
  const [rotatingAllGlobal, setRotatingAllGlobal] = useState(false);
  const [provisioningGlobalId, setProvisioningGlobalId] = useState<string | null>(null);
  const [showCfWorkerGuide, setShowCfWorkerGuide] = useState(false);
  const [showAutoConnectPanel, setShowAutoConnectPanel] = useState(false);
  const [autoProvider, setAutoProvider] = useState<'none' | 'cloudflare' | 'vercel'>(
    domainAutoConnect.provider || 'none'
  );
  const [autoOriginUrl, setAutoOriginUrl] = useState(domainAutoConnect.originUrl || '');
  const [cfTokenInput, setCfTokenInput] = useState('');
  const [cfAccountIdInput, setCfAccountIdInput] = useState(
    domainAutoConnect.cloudflareAccountId || ''
  );
  const [vercelTokenInput, setVercelTokenInput] = useState('');
  const [vercelTeamIdInput, setVercelTeamIdInput] = useState(domainAutoConnect.vercelTeamId || '');
  const [vercelProjInput, setVercelProjInput] = useState(
    domainAutoConnect.vercelProjectName || 'linkpro-domain-proxy'
  );
  const [savingAutoConnect, setSavingAutoConnect] = useState(false);

  const globalDomains = useMemo(
    () =>
      customDomains.filter(
        (d) => Boolean(d.isGlobal) || d.workspaceOwner === '__global__'
      ),
    [customDomains]
  );
  const disallowHostDomain = brandSecurity.disallowHostDomainForLinks !== false;
  const currentHostOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-hosting-domain.com';

  useEffect(() => {
    setAutoProvider(domainAutoConnect.provider || 'none');
    setAutoOriginUrl(domainAutoConnect.originUrl || currentHostOrigin);
    setCfAccountIdInput(domainAutoConnect.cloudflareAccountId || '');
    setVercelTeamIdInput(domainAutoConnect.vercelTeamId || '');
    setVercelProjInput(domainAutoConnect.vercelProjectName || 'linkpro-domain-proxy');
  }, [
    domainAutoConnect.provider,
    domainAutoConnect.originUrl,
    domainAutoConnect.cloudflareAccountId,
    domainAutoConnect.vercelTeamId,
    domainAutoConnect.vercelProjectName,
    currentHostOrigin,
  ]);

  useEffect(() => {
    setAdUrl(adConfig.adUrls?.length ? adConfig.adUrls.join('\n') : adConfig.adsterraUrl || '');
    setClickInterval(adConfig.clickInterval || 3);
  }, [adConfig.adsterraUrl, adConfig.adUrls, adConfig.clickInterval]);

  useEffect(() => {
    setNoticeEnabled(Boolean(noticeBanner.enabled));
    setNoticeTitle(noticeBanner.title || 'System Notice');
    setNoticeMessage(noticeBanner.message || '');
    setNoticeTone(noticeBanner.tone || 'purple');
  }, [noticeBanner.enabled, noticeBanner.title, noticeBanner.message, noticeBanner.tone]);

  useEffect(() => {
    setMonitorEnabled(healthMonitor.enabled !== false);
    setMonitorInterval(healthMonitor.intervalMinutes || 5);
    setTgChatInput(healthMonitor.telegramChatId || '');
  }, [healthMonitor.enabled, healthMonitor.intervalMinutes, healthMonitor.telegramChatId]);

  const availCodes = useMemo(() => codes.filter((c) => !c.isUsed), [codes]);
  const allUserClicks = useMemo(
    () => links.reduce((s, l) => s + (l.clicks || 0), 0),
    [links]
  );
  const todayAdShows = adConfig.todayAdShows || 0;
  const lifetimeAdShows = adConfig.lifetimeAdShows || 0;
  const sumEvents = allUserClicks + lifetimeAdShows;
  const sharePct = sumEvents > 0 ? Math.round((lifetimeAdShows / sumEvents) * 100) : 0;
  const activeAdPoolCount = useMemo(
    () =>
      adUrl
        .split(/[\s|\n\r,]+/)
        .map((s) => s.trim())
        .filter(Boolean).length,
    [adUrl]
  );

  const userCounts = useMemo(() => {
    let active = 0;
    let banned = 0;
    for (const u of users) {
      if (u.isBanned) banned += 1;
      else active += 1;
    }
    return { all: users.length, active, banned };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const matchesFilter =
        userFilter === 'ALL' ||
        (userFilter === 'ACTIVE' && !u.isBanned) ||
        (userFilter === 'BANNED' && u.isBanned);
      const matchesQuery =
        !q ||
        u.email.toLowerCase().includes(q) ||
        (u.name && u.name.toLowerCase().includes(q));
      return matchesFilter && matchesQuery;
    });
  }, [users, userSearch, userFilter]);

  const handleSaveAd = (e: React.FormEvent) => {
    e.preventDefault();
    void onSaveAdConfig(adUrl, clickInterval);
  };

  const handleSaveNoticeForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingNotice) return;
    setSavingNotice(true);
    try {
      await onSaveNotice({
        enabled: noticeEnabled,
        title: noticeTitle.trim() || 'Admin Notice',
        message: noticeMessage.trim(),
        tone: noticeTone,
      });
    } finally {
      setSavingNotice(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setRestoreErr('');
    setPendingRestore(null);
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        database?: { users?: unknown[]; links?: unknown[]; codes?: unknown[] };
        users?: unknown[];
        links?: unknown[];
        codes?: unknown[];
      };
      const root = parsed.database && typeof parsed.database === 'object' ? parsed.database : parsed;
      if (!Array.isArray(root.users) || !Array.isArray(root.links) || !Array.isArray(root.codes)) {
        setRestoreErr('Invalid backup file: missing users, links, or codes arrays.');
        return;
      }
      setPendingRestore({
        fileName: file.name,
        data: parsed,
        summary: `${root.users.length} Users • ${root.links.length} Links • ${root.codes.length} Codes`,
      });
    } catch {
      setRestoreErr('Could not parse JSON backup file.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || restoringDb) return;
    setRestoringDb(true);
    try {
      const ok = await onRestoreBackup(pendingRestore.data);
      if (ok) {
        setPendingRestore(null);
      }
    } finally {
      setRestoringDb(false);
    }
  };

  const handleGenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onCreateCodes(planDays, codeQty, customCode);
    if (ok) {
      setCustomCode('');
    }
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banModalUser) return;
    await onToggleBanUser(banModalUser.id, banReason.trim() || BAN_PRESETS[3]);
    setBanModalUser(null);
  };

  const openVipModal = (target: LinkProUser) => {
    const currentDays = daysLeft(target.planExpiresAt);
    setVipModalUser(target);
    setVipDaysInput(currentDays);
    setVipPlanNameInput(target.planName || '');
  };

  const handleSaveVip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vipModalUser || savingVip) return;
    setSavingVip(true);
    try {
      const cleanDays = Math.max(0, Math.min(3650, Number.parseInt(String(vipDaysInput), 10) || 0));
      await onUpdateUserVip(vipModalUser.id, cleanDays, vipPlanNameInput.trim() || undefined);
      setVipModalUser(null);
    } finally {
      setSavingVip(false);
    }
  };

  const today = todayKey();

  return (
    <div>
      {/* ADMIN KPI GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-[22px]">
        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_20px_rgba(15,23,42,0.06)] bg-gradient-to-br from-[#9333ea] via-[#7e22ce] to-[#6366f1]">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Today Admin Ad Shows</span>
            <span>📅</span>
          </div>
          <div className="text-[28px] font-black leading-[1.15]">{todayAdShows}</div>
          <div className="text-[11px] opacity-85 mt-2">New window ad opens today</div>
        </div>

        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_20px_rgba(15,23,42,0.06)] bg-gradient-to-br from-[#f59e0b] via-[#f97316] to-[#ef4444]">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Lifetime Admin Ad Shows</span>
            <span>🏆</span>
          </div>
          <div className="text-[28px] font-black leading-[1.15]">{lifetimeAdShows}</div>
          <div className="text-[11px] opacity-85 mt-2">Total secret sponsor windows</div>
        </div>

        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_20px_rgba(15,23,42,0.06)] bg-gradient-to-br from-[#059669] via-[#10b981] to-[#34d399]">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Total User Clicks</span>
            <span>🖱</span>
          </div>
          <div className="text-[28px] font-black leading-[1.15]">{allUserClicks}</div>
          <div className="text-[11px] opacity-85 mt-2">Shown on user dashboards</div>
        </div>

        <div className="rounded-[18px] p-5 bg-white text-[#0f172a] border border-[#e2e8f0] shadow-[0_8px_20px_rgba(15,23,42,0.06)]">
          <div className="text-xs font-bold text-[#475569] mb-2 flex justify-between">
            <span>Total Users &amp; Codes</span>
            <span>👥</span>
          </div>
          <div className="text-[28px] font-black leading-[1.15] text-[#0f172a]">{users.length}</div>
          <div className="text-[11px] text-[#059669] font-bold mt-2">
            {availCodes.length} / {codes.length} Codes Available
          </div>
        </div>
      </div>

      {/* ADMIN SECRET NEW-WINDOW AD ENGINE */}
      <div className="bg-gradient-to-br from-[#161026] via-[#21153b] to-[#2e184a] text-white rounded-[22px] p-6 mb-[22px] border border-[#a855f7]/30 shadow-[0_14px_30px_rgba(22,16,38,0.22)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 pb-4 mb-[18px]">
          <div>
            <div className="flex gap-2 items-center mb-1.5 flex-wrap">
              <span className="bg-[#fbbf24]/20 text-[#fcd34d] border border-[#fbbf24]/35 text-[10px] font-extrabold px-2.5 py-[3px] rounded-full">
                SECRET NEW-WINDOW AD ENGINE
              </span>
              <span
                className={`text-[10px] font-extrabold px-2.5 py-[3px] rounded-full ${
                  adConfig.enabled
                    ? 'bg-[#10b981]/20 text-[#6ee7b7]'
                    : 'bg-[#ef4444]/20 text-[#fca5a5]'
                }`}
              >
                {adConfig.enabled ? 'ROTATION ON' : 'ROTATION OFF'}
              </span>
            </div>
            <h3 className="text-[18px] font-black text-white">
              ⚙ Admin Ad Link &amp; Click Interval Control
            </h3>
            <p className="text-xs text-[#ddd6fe] mt-1">
              Whenever a link is clicked every Nth time, your Admin Ad opens in a separate new window
              without appearing in the user&apos;s dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onToggleAdRouting()}
            className={`px-4 py-2.5 rounded-lg border font-bold text-xs cursor-pointer ${
              adConfig.enabled
                ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                : 'bg-[#fef2f2] text-[#dc2626] border-[#fecaca]'
            }`}
          >
            {adConfig.enabled ? 'Admin Ad: ON' : 'Admin Ad: OFF'}
          </button>
        </div>

        <form onSubmit={handleSaveAd}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
            <div className="lg:col-span-6">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-bold text-[#e9d5ff]">
                  Admin Ad / Sponsor Links (1 per line or | to auto-rotate) *
                </label>
                <span className="bg-[#a855f7]/25 text-[#f3e8ff] border border-[#a855f7]/40 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                  {activeAdPoolCount} Ad URL(s) Rotating
                </span>
              </div>
              <textarea
                rows={3}
                required
                value={adUrl}
                onChange={(e) => setAdUrl(e.target.value)}
                placeholder={'https://ad-network-1.com/smartlink\nhttps://ad-network-2.com/smartlink'}
                className="w-full font-mono-code px-3.5 py-2.5 border border-white/20 rounded-xl text-[12.5px] bg-white/10 text-white placeholder:text-white/50 outline-none focus:border-[#a855f7]"
              />
            </div>
            <div className="lg:col-span-4">
              <label className="block text-xs font-bold text-[#e9d5ff] mb-1.5">
                Show Admin Ad After Every (N) Clicks
              </label>
              <div className="flex gap-1.5 items-center flex-wrap">
                {[1, 2, 3, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setClickInterval(n)}
                    className={`px-2.5 py-2 rounded-lg border font-bold text-[11px] cursor-pointer ${
                      clickInterval === n
                        ? 'bg-[#7c3aed] text-white border-[#7c3aed]'
                        : 'bg-white text-[#1e293b] border-[#cbd5e1] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={clickInterval}
                  onChange={(e) =>
                    setClickInterval(
                      Math.max(1, Math.min(100, Number.parseInt(e.target.value, 10) || 1))
                    )
                  }
                  className="w-[66px] px-2 py-2 text-center font-extrabold border border-white/20 rounded-xl text-[13px] bg-white/10 text-white outline-none focus:border-[#a855f7]"
                />
              </div>
              <p className="text-[11px] text-[#c4b5fd] mt-2">
                Multiple links rotate automatically on every ad trigger in round-robin order.
              </p>
            </div>
            <div className="lg:col-span-2 lg:pt-6">
              <button
                type="submit"
                className="w-full py-[11px] px-4 rounded-xl font-extrabold text-[13px] text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.25)] hover:opacity-95 cursor-pointer"
              >
                Save Ad Rule
              </button>
            </div>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-3.5">
          <div className="bg-white/6 border border-white/12 rounded-[14px] p-3">
            <div className="text-[11px] text-[#c4b5fd]">Click Trigger Rule</div>
            <div className="text-[13.5px] font-black text-[#fde047] mt-1">
              Every {adConfig.clickInterval || 3}th Click → New Window Ad
            </div>
          </div>
          <div className="bg-white/6 border border-white/12 rounded-[14px] p-3">
            <div className="text-[11px] text-[#c4b5fd]">Today vs Lifetime Ad Shows</div>
            <div className="text-[13.5px] font-black text-[#6ee7b7] mt-1">
              Today: {todayAdShows} • Lifetime: {lifetimeAdShows}
            </div>
          </div>
          <div className="bg-white/6 border border-white/12 rounded-[14px] p-3">
            <div className="text-[11px] text-[#c4b5fd]">Hidden Ad Share</div>
            <div className="text-[13.5px] font-black text-[#67e8f9] mt-1">
              {sharePct}% Ad Window Ratio ({adConfig.adUrls?.length || activeAdPoolCount} Links)
            </div>
          </div>
        </div>
      </div>

      {/* ADMIN GLOBAL CUSTOM DOMAINS (SHARED WITH ALL USERS) */}
      <div className="overflow-hidden bg-white border-2 border-[#bae6fd] rounded-[22px] mb-[22px] shadow-[0_8px_24px_rgba(2,132,199,0.08)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0284c7] via-[#6366f1] to-[#10b981]" />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                  ALL-USER GLOBAL DOMAINS
                </span>
                <span
                  className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                    disallowHostDomain
                      ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                      : 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]'
                  }`}
                >
                  {disallowHostDomain ? 'HOST DOMAIN BLOCKED FOR LINKS' : 'HOST DOMAIN ALLOWED'}
                </span>
                {domainAutoConnect.provider !== 'none' && (
                  <span className="bg-[#f3e8ff] text-[#6d28d9] border border-[#d8b4fe] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase">
                    ⚡ AUTO-CONNECT: {domainAutoConnect.provider}
                  </span>
                )}
              </div>
              <h3 className="text-[18px] font-black text-[#0f172a]">
                🌐 Global Custom Domains (All Users)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                Add custom domains here so <strong>every user</strong> uses them when generating
                links — your main hosting domain will never appear in generated links.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void onToggleDisallowHostDomain()}
                className={`px-3.5 py-2 rounded-xl border font-extrabold text-xs cursor-pointer ${
                  disallowHostDomain
                    ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                    : 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]'
                }`}
              >
                {disallowHostDomain
                  ? '🛡️ Hosting Domain: Blocked (Recommended)'
                  : '⚠️ Hosting Domain: Allowed'}
              </button>
              {globalDomains.length > 0 && (
                <button
                  type="button"
                  disabled={rotatingAllGlobal}
                  onClick={async () => {
                    setRotatingAllGlobal(true);
                    try {
                      await onRotateAllGlobalSubdomains();
                    } finally {
                      setRotatingAllGlobal(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] font-extrabold text-xs cursor-pointer hover:bg-[#d1fae5] disabled:opacity-60"
                >
                  {rotatingAllGlobal
                    ? 'Rotating All...'
                    : `🔄 Rotate All Subdomains (${globalDomains.length})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAutoConnectPanel((v) => !v)}
                className="px-3.5 py-2 rounded-xl border border-[#d8b4fe] bg-[#f3e8ff] text-[#6d28d9] font-extrabold text-xs cursor-pointer hover:bg-[#e9d5ff]"
              >
                {showAutoConnectPanel
                  ? 'Hide Auto-Connect API'
                  : '🔌 Auto-Connect & Nameservers'}
              </button>
              <button
                type="button"
                onClick={() => setShowCfWorkerGuide((v) => !v)}
                className="px-3.5 py-2 rounded-xl border border-[#c7d2fe] bg-[#eef2ff] text-[#4338ca] font-extrabold text-xs cursor-pointer hover:bg-[#e0e7ff]"
              >
                {showCfWorkerGuide ? 'Hide Worker Script' : '⚡ Manual Worker Script'}
              </button>
            </div>
          </div>

          {showAutoConnectPanel && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (savingAutoConnect) return;
                setSavingAutoConnect(true);
                try {
                  const ok = await onSaveDomainAutoConnect({
                    provider: autoProvider,
                    originUrl: autoOriginUrl.trim() || currentHostOrigin,
                    cloudflareApiToken: cfTokenInput.trim() || undefined,
                    cloudflareAccountId: cfAccountIdInput.trim(),
                    vercelApiToken: vercelTokenInput.trim() || undefined,
                    vercelTeamId: vercelTeamIdInput.trim(),
                    vercelProjectName: vercelProjInput.trim() || 'linkpro-domain-proxy',
                  });
                  if (ok) {
                    setCfTokenInput('');
                    setVercelTokenInput('');
                  }
                } finally {
                  setSavingAutoConnect(false);
                }
              }}
              className="mb-4 p-4 rounded-2xl border-2 border-[#d8b4fe] bg-gradient-to-br from-[#faf5ff] via-[#ffffff] to-[#eef2ff] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-black text-[13.5px] text-[#4c1d95]">
                    🔌 One-Click Domain Auto-Connect & Nameserver Generator
                  </div>
                  <p className="text-[11.5px] text-[#475569] mt-0.5">
                    Save a free <strong>Vercel</strong> (no card required) or{' '}
                    <strong>Cloudflare</strong> API token once. After that, adding any{' '}
                    <code className="font-mono-code">.xyz</code> domain here automatically sets up
                    Wildcard <code className="font-mono-code">*</code> + SSL and shows the 2
                    Nameservers to paste at your registrar.
                  </p>
                </div>
                {domainAutoConnect.lastStatusMessage && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]">
                    {domainAutoConnect.lastStatusMessage}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'vercel', label: '▲ Vercel (Free • No Card)' },
                    { id: 'cloudflare', label: '☁ Cloudflare (Free DNS + Worker)' },
                    { id: 'none', label: 'Manual Only' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAutoProvider(opt.id)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold cursor-pointer ${
                      autoProvider === opt.id
                        ? 'bg-[#6d28d9] text-white border-[#6d28d9]'
                        : 'bg-white text-[#334155] border-[#cbd5e1] hover:bg-[#f8fafc]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#334155] mb-1">
                  Origin Hosting URL (where this console is hosted)
                </label>
                <input
                  type="url"
                  value={autoOriginUrl}
                  onChange={(e) => setAutoOriginUrl(e.target.value)}
                  placeholder={currentHostOrigin}
                  className="w-full font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                />
              </div>

              {autoProvider === 'vercel' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[#334155] mb-1">
                      Vercel API Token{' '}
                      {domainAutoConnect.hasVercelToken && (
                        <span className="text-[#059669]">(Saved ✓)</span>
                      )}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="password"
                        value={vercelTokenInput}
                        onChange={(e) => setVercelTokenInput(e.target.value)}
                        placeholder={
                          domainAutoConnect.hasVercelToken
                            ? '•••••••• (Saved — enter new token to replace)'
                            : 'Paste token from vercel.com/account/tokens'
                        }
                        className="flex-1 font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                      />
                      {domainAutoConnect.hasVercelToken && (
                        <button
                          type="button"
                          onClick={() =>
                            void onSaveDomainAutoConnect({
                              provider: autoProvider,
                              clearVercelToken: true,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] text-[11px] font-bold cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#334155] mb-1">
                      Proxy Project Name
                    </label>
                    <input
                      type="text"
                      value={vercelProjInput}
                      onChange={(e) => setVercelProjInput(e.target.value)}
                      placeholder="linkpro-domain-proxy"
                      className="w-full font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-[#334155] mb-1">
                      Vercel Team ID (Optional — leave blank for personal Hobby account)
                    </label>
                    <input
                      type="text"
                      value={vercelTeamIdInput}
                      onChange={(e) => setVercelTeamIdInput(e.target.value)}
                      placeholder="team_... (optional)"
                      className="w-full font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                    />
                  </div>
                </div>
              )}

              {autoProvider === 'cloudflare' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#334155] mb-1">
                      Cloudflare API Token{' '}
                      {domainAutoConnect.hasCloudflareToken && (
                        <span className="text-[#059669]">(Saved ✓)</span>
                      )}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="password"
                        value={cfTokenInput}
                        onChange={(e) => setCfTokenInput(e.target.value)}
                        placeholder={
                          domainAutoConnect.hasCloudflareToken
                            ? '•••••••• (Saved — enter new token to replace)'
                            : 'Zone:Edit + DNS:Edit + Workers Scripts/Routes:Edit'
                        }
                        className="flex-1 font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                      />
                      {domainAutoConnect.hasCloudflareToken && (
                        <button
                          type="button"
                          onClick={() =>
                            void onSaveDomainAutoConnect({
                              provider: autoProvider,
                              clearCloudflareToken: true,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] text-[11px] font-bold cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#334155] mb-1">
                      Cloudflare Account ID (Optional — auto-detected)
                    </label>
                    <input
                      type="text"
                      value={cfAccountIdInput}
                      onChange={(e) => setCfAccountIdInput(e.target.value)}
                      placeholder="Auto-detected from token if empty"
                      className="w-full font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#64748b]">
                  Tokens stay encrypted/private on your server — never sent to normal users.
                </span>
                <button
                  type="submit"
                  disabled={savingAutoConnect}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#4f46e5] text-white text-xs font-extrabold cursor-pointer hover:brightness-105 disabled:opacity-60"
                >
                  {savingAutoConnect ? 'Connecting & Deploying...' : 'Save & Deploy Auto-Connect'}
                </button>
              </div>
            </form>
          )}

          {showCfWorkerGuide && (
            <div className="mb-4 p-4 rounded-2xl border border-[#c7d2fe] bg-[#eef2ff]/70 text-xs text-[#1e1b4b] space-y-2">
              <div className="font-black text-[13px]">
                ⚡ Connect Wildcard Custom Domains Without cPanel Slots (Daily Subdomains + Old Links 100% Live)
              </div>
              <p className="text-[11.5px] text-[#334155] leading-relaxed">
                Point both <code className="font-mono-code bg-white px-1 py-0.5 rounded border border-[#c7d2fe]">@</code> and wildcard{' '}
                <code className="font-mono-code bg-white px-1 py-0.5 rounded border border-[#c7d2fe]">*</code> DNS records to Cloudflare (Proxied 🟠), set your Cloudflare Worker route to{' '}
                <code className="font-mono-code bg-white px-1.5 py-0.5 rounded border border-[#c7d2fe]">
                  *crispvale.xyz/*
                </code>
                , and paste this script once. After this 1-time setup, daily rotating subdomains work automatically and every old subdomain link stays 100% active forever:
              </p>
              <pre className="font-mono-code text-[11px] bg-[#0f172a] text-[#e2e8f0] p-3 rounded-xl overflow-x-auto">{`export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = "${currentHostOrigin}" + url.pathname + url.search;
    const headers = new Headers(request.headers);
    headers.set("X-LinkPro-Host", url.hostname);
    headers.delete("host");
    return fetch(target, { method: request.method, headers, redirect: "manual" });
  }
};`}</pre>
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const raw = globalDomainInput.trim();
              if (!raw || addingGlobalDomain) return;
              const entries = raw
                .split(/[\n\r,;\s]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              setAddingGlobalDomain(true);
              try {
                const ok =
                  entries.length > 1
                    ? await onAddGlobalDomainsBulk(
                        raw,
                        globalDailySubdomain,
                        globalLinkFormat,
                        globalCustomPrefix,
                        globalAppendTag
                      )
                    : await onAddGlobalDomain(
                        entries[0] || raw,
                        globalDomainDefault,
                        globalDailySubdomain,
                        globalLinkFormat,
                        globalCustomPrefix,
                        globalAppendTag
                      );
                if (ok) setGlobalDomainInput('');
              } finally {
                setAddingGlobalDomain(false);
              }
            }}
            className="bg-gradient-to-r from-[#f0f9ff] via-[#eef2ff] to-[#ecfdf5] border border-[#bae6fd] rounded-2xl p-4 mb-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-start gap-3">
              <textarea
                rows={2}
                required
                value={globalDomainInput}
                onChange={(e) => setGlobalDomainInput(e.target.value)}
                placeholder={'Paste domain(s) or full formatted links (one per line):\nurlshorty.app\nhttps://translate.google.com/translate?u=https://urlshorty.app/xdsah1?HTTZ2F\nhttps://search.app/?link=https://domain1.xyz'}
                className="flex-1 min-w-[230px] font-mono-code px-3.5 py-2.5 border-2 border-[#bae6fd] rounded-xl text-[13px] bg-white text-[#0f172a] outline-none focus:border-[#0284c7] resize-y"
              />
              <button
                type="submit"
                disabled={addingGlobalDomain}
                className="px-5 py-3 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#0284c7] to-[#4f46e5] shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer shrink-0"
              >
                {addingGlobalDomain ? 'Adding...' : '+ Add Domain(s)'}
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
                    setGlobalLinkFormat(fmt.id);
                    if (fmt.id !== 'direct') setGlobalAppendTag(true);
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-all ${
                    globalLinkFormat === fmt.id
                      ? 'bg-[#4f46e5] text-white border-[#4f46e5] shadow-sm'
                      : 'bg-white text-[#334155] border-[#cbd5e1] hover:bg-[#f8fafc]'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
              <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#047857] bg-white border border-[#a7f3d0] px-2.5 py-1.5 rounded-xl cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={globalAppendTag}
                  onChange={(e) => setGlobalAppendTag(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#059669]"
                />
                🏷️ Random Query Tag (?HTTZ2F / &amp;6ppz3H)
              </label>
            </div>

            {globalLinkFormat === 'custom' && (
              <div>
                <input
                  type="text"
                  value={globalCustomPrefix}
                  onChange={(e) => setGlobalCustomPrefix(e.target.value)}
                  placeholder="Custom prefix e.g. https://search.app/?link= or https://translate.google.com/translate?u="
                  className="w-full font-mono-code px-3 py-2 border border-[#c7d2fe] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
                />
              </div>
            )}

            <div className="bg-white/90 border border-[#cbd5e1] rounded-xl px-3 py-2 font-mono-code text-[11px] text-[#4338ca] break-all">
              Format Preview →{' '}
              <strong>
                {buildFormattedLinkPreview(
                  `https://${
                    globalDomainInput
                      .trim()
                      .split(/[\n\r,;\s]+/)[0]
                      ?.replace(/^https?:\/\/(?:translate\.google\.com\/translate\?(?:[^#]*?&)?u=|search\.app\/\?(?:[^#]*?&)?link=|(?:www\.)?google\.com\/url\?(?:[^#]*?&)?(?:q|url)=)/i, '')
                      .replace(/^https?:\/\//i, '')
                      .split(/[/?#&]/)[0] || 'urlshorty.app'
                  }/xdsah1`,
                  'xdsah1',
                  globalLinkFormat,
                  globalAppendTag,
                  'HTTZ2F',
                  globalCustomPrefix
                )}
              </strong>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-extrabold text-[#0369a1] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={globalDomainDefault}
                  onChange={(e) => setGlobalDomainDefault(e.target.checked)}
                  className="w-4 h-4 accent-[#0284c7]"
                />
                Set as Default
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-extrabold text-[#6d28d9] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={globalDailySubdomain}
                  onChange={(e) => setGlobalDailySubdomain(e.target.checked)}
                  className="w-4 h-4 accent-[#7c3aed]"
                />
                🔄 Daily Auto-Subdomain Rotation (Changes Every Day)
              </label>
              <span className="text-[11px] font-semibold text-[#475569]">
                Tip: Paste plain domains OR full search.app / translate.google.com links—format auto-detects!
              </span>
            </div>
          </form>

          {globalDomains.length === 0 ? (
            <div className="text-xs text-[#b45309] bg-[#fffbeb] border border-dashed border-[#fcd34d] rounded-2xl p-5 text-center font-semibold">
              No Global Custom Domains added yet.{' '}
              {disallowHostDomain
                ? 'Add at least one custom domain above so users can generate links without exposing your hosting domain.'
                : 'Add a domain above to share it with all users.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {globalDomains.map((dom) => {
                const activeHost = dom.effectiveDomain || dom.domain;
                const prevCount = Array.isArray(dom.previousSubdomains)
                  ? dom.previousSubdomains.length
                  : 0;
                const domFormat: DomainLinkFormat = dom.linkFormat || 'search_app';
                const domTag =
                  dom.appendQueryTag !== undefined
                    ? Boolean(dom.appendQueryTag)
                    : domFormat !== 'direct';
                const activeSample = buildFormattedLinkPreview(
                  `https://${activeHost}/xdsah1`,
                  'xdsah1',
                  domFormat,
                  domTag,
                  'HTTZ2F',
                  dom.customPrefix
                );
                return (
                  <div
                    key={dom.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border border-[#e2e8f0] bg-[#f8fafc]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-code text-sm font-black text-[#0f172a]">
                          https://{activeHost}
                        </span>
                        <span className="bg-[#f3e8ff] text-[#7e22ce] border border-[#d8b4fe] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                          GLOBAL • ALL USERS
                        </span>
                        <span className="bg-[#e0e7ff] text-[#3730a3] border border-[#a5b4fc] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                          {getDomainFormatBadgeLabel(domFormat)}
                          {domTag ? ' + ?TAG' : ''}
                        </span>
                        {dom.dailySubdomainEnabled && (
                          <span className="bg-[#eef2ff] text-[#4338ca] border border-[#c7d2fe] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            🔄 DAILY AUTO-SUBDOMAIN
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
                      <div className="font-mono-code text-[11px] font-bold mt-1 space-y-0.5">
                        <div className="text-[#4338ca] break-all">
                          ✨ Active Output: {activeSample}
                        </div>
                        <div className="text-[#047857] break-all">
                          ⚡ Direct: https://{activeHost}/xdsah1
                        </div>
                      </div>
                      <div className="text-[11px] text-[#64748b] mt-0.5">
                        Base: <strong>*.{dom.domain}</strong>
                        {dom.dailySubdomainEnabled && dom.activeSubdomainDate
                          ? ` • Active Date: ${dom.activeSubdomainDate}`
                          : ''}
                        {prevCount > 0 ? ` • ${prevCount} past subdomain(s) 100% live` : ''} •{' '}
                        {dom.dnsDetail} • Added {fmtDate(dom.createdAt)}
                      </div>
                      {((dom.nameservers && dom.nameservers.length > 0) || dom.providerDetail) && (
                        <div className="mt-2 p-2.5 rounded-xl border border-[#c7d2fe] bg-white space-y-1.5">
                          {dom.nameservers && dom.nameservers.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10.5px] font-extrabold text-[#4338ca]">
                                Nameservers ({dom.provider === 'vercel' ? 'Vercel' : 'Cloudflare'}):
                              </span>
                              {dom.nameservers.map((ns) => (
                                <button
                                  key={ns}
                                  type="button"
                                  onClick={() => onCopy(ns)}
                                  title="Click to copy Nameserver"
                                  className="font-mono-code text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[#eef2ff] text-[#3730a3] border border-[#c7d2fe] hover:bg-[#e0e7ff] cursor-pointer"
                                >
                                  {ns} 📋
                                </button>
                              ))}
                            </div>
                          )}
                          {dom.providerDetail && (
                            <div
                              className={`text-[10.5px] font-semibold ${
                                dom.providerStatus === 'error'
                                  ? 'text-[#dc2626]'
                                  : dom.providerStatus === 'connected'
                                  ? 'text-[#047857]'
                                  : 'text-[#b45309]'
                              }`}
                            >
                              {dom.providerDetail}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={domFormat}
                        onChange={(e) =>
                          void onUpdateGlobalDomainFormat(dom.id, {
                            linkFormat: e.target.value as DomainLinkFormat,
                          })
                        }
                        title="Change Link Output Format for this domain"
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
                          void onUpdateGlobalDomainFormat(dom.id, {
                            appendQueryTag: !domTag,
                          })
                        }
                        title="Toggle random ?TAG suffix"
                        className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer ${
                          domTag
                            ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]'
                            : 'border-[#cbd5e1] bg-white text-[#64748b]'
                        }`}
                      >
                        {domTag ? '🏷️ ?TAG: ON' : '🏷️ ?TAG: OFF'}
                      </button>
                      {domainAutoConnect.provider !== 'none' && (
                        <button
                          type="button"
                          disabled={provisioningGlobalId === dom.id}
                          onClick={async () => {
                            setProvisioningGlobalId(dom.id);
                            try {
                              await onProvisionGlobalDomain(dom.id);
                            } finally {
                              setProvisioningGlobalId(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#a5b4fc] bg-[#e0e7ff] text-[#3730a3] font-bold text-[11px] cursor-pointer hover:bg-[#c7d2fe] disabled:opacity-60"
                        >
                          {provisioningGlobalId === dom.id
                            ? 'Syncing...'
                            : '⚡ Sync / Get NS'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={rotatingGlobalId === dom.id}
                        onClick={async () => {
                          setRotatingGlobalId(dom.id);
                          try {
                            await onRotateGlobalSubdomain(dom.id);
                          } finally {
                            setRotatingGlobalId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#d8b4fe] bg-[#f3e8ff] text-[#6d28d9] font-bold text-[11px] cursor-pointer hover:bg-[#e9d5ff] disabled:opacity-60"
                      >
                        {rotatingGlobalId === dom.id ? 'Rotating...' : '🔄 Rotate Subdomain'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onToggleDailySubdomain(dom.id)}
                        className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer ${
                          dom.dailySubdomainEnabled
                            ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]'
                            : 'border-[#cbd5e1] bg-white text-[#475569]'
                        }`}
                      >
                        {dom.dailySubdomainEnabled ? 'Daily: ON' : 'Daily: OFF'}
                      </button>
                      <button
                        type="button"
                        disabled={verifyingGlobalId === dom.id}
                        onClick={async () => {
                          setVerifyingGlobalId(dom.id);
                          try {
                            await onVerifyGlobalDomain(dom.id);
                          } finally {
                            setVerifyingGlobalId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] font-bold text-[11px] cursor-pointer hover:bg-[#e0f2fe] disabled:opacity-60"
                      >
                        {verifyingGlobalId === dom.id ? 'Checking...' : 'Verify DNS'}
                      </button>
                      {!dom.isDefault && (
                        <button
                          type="button"
                          onClick={() => void onSetDefaultGlobalDomain(dom.id)}
                          className="px-3 py-1.5 rounded-lg border border-[#c7d2fe] bg-[#eef2ff] text-[#4338ca] font-bold text-[11px] cursor-pointer hover:bg-[#e0e7ff]"
                        >
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteGlobalDomain(dom.id)}
                        className="px-3 py-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] font-bold text-[11px] cursor-pointer hover:bg-[#fee2e2]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* LIVE NOTICE BANNER & DATABASE BACKUP/RESTORE ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-[22px]">
        {/* Live Announcement / Notice Banner Control */}
        <form
          onSubmit={handleSaveNoticeForm}
          className="lg:col-span-7 bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-[17px] font-black text-[#0f172a]">
                📢 Live Admin Notice Banner
              </h3>
              <p className="text-xs text-[#64748b]">
                Broadcast real-time updates, offers, or alerts to every logged-in user dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNoticeEnabled((v) => !v)}
              className={`px-3.5 py-1.5 rounded-full border text-xs font-extrabold cursor-pointer ${
                noticeEnabled
                  ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                  : 'bg-[#f1f5f9] text-[#64748b] border-[#cbd5e1]'
              }`}
            >
              {noticeEnabled ? '● Notice: ON' : '○ Notice: OFF'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-3">
            <div className="sm:col-span-7">
              <label className="block text-xs font-bold text-[#334155] mb-1">Banner Title</label>
              <input
                type="text"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="e.g. Important Update / Offer"
                className="w-full px-3.5 py-2 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-[#334155] mb-1">Banner Style</label>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'purple', label: 'Purple', cls: 'bg-[#f3e8ff] text-[#7e22ce] border-[#d8b4fe]' },
                    { id: 'amber', label: 'Amber', cls: 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]' },
                    { id: 'green', label: 'Green', cls: 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]' },
                    { id: 'red', label: 'Alert', cls: 'bg-[#fef2f2] text-[#dc2626] border-[#fecaca]' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setNoticeTone(t.id)}
                    className={`flex-1 py-2 px-1.5 rounded-lg border text-[11px] font-extrabold cursor-pointer ${
                      noticeTone === t.id
                        ? `${t.cls} ring-2 ring-[#7c3aed]/35`
                        : 'bg-white text-[#64748b] border-[#cbd5e1]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mb-3">
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Announcement Message
            </label>
            <textarea
              rows={2}
              value={noticeMessage}
              onChange={(e) => setNoticeMessage(e.target.value)}
              placeholder="Write your announcement message for all VIP users..."
              className="w-full px-3.5 py-2 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingNotice}
              className="px-5 py-2.5 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#7c3aed] to-[#ec4899] shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {savingNotice ? 'Saving...' : 'Save & Publish Notice'}
            </button>
          </div>
        </form>

        {/* One-Click Database Backup & Restore */}
        <div className="lg:col-span-5 bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <h3 className="text-[17px] font-black text-[#0f172a] mb-1">
              💾 Database Backup &amp; Restore
            </h3>
            <p className="text-xs text-[#64748b] mb-3.5">
              Download a full JSON snapshot of users, links, redeem codes, ad rules, and notices, or
              restore from a previous backup.
            </p>

            <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-2xl p-3.5 mb-3.5 flex flex-wrap gap-2 justify-between items-center text-xs">
              <span className="font-bold text-[#475569]">Current Snapshot:</span>
              <span className="font-extrabold text-[#0f172a]">
                {users.length} Users • {links.length} Links • {codes.length} Codes
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void onDownloadDistZip()}
              className="w-full py-2.5 px-4 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#2563eb] to-[#7c3aed] shadow-sm hover:opacity-95 cursor-pointer"
            >
              📦 Download Built dist.zip (cPanel / Node)
            </button>

            <button
              type="button"
              onClick={() => void onDownloadBackup()}
              className="w-full py-2.5 px-4 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#059669] to-[#10b981] shadow-sm hover:opacity-95 cursor-pointer"
            >
              ⬇ Download Full JSON Backup
            </button>

            <label className="block w-full text-center py-2.5 px-4 rounded-xl font-extrabold text-xs text-[#6d28d9] bg-[#f5f3ff] border border-[#ddd6fe] hover:bg-[#ede9fe] cursor-pointer">
              ⬆ Upload JSON Backup to Restore
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleSelectBackupFile(e)}
                className="hidden"
              />
            </label>

            {restoreErr && (
              <div className="bg-[#fef2f2] border border-[#fecaca] text-[#dc2626] rounded-xl px-3 py-2 text-[11.5px] font-bold">
                {restoreErr}
              </div>
            )}

            {pendingRestore && (
              <div className="bg-[#fffbeb] border border-[#fde68a] rounded-xl p-3 text-xs">
                <div className="font-extrabold text-[#92400e] mb-0.5">
                  Ready to restore: {pendingRestore.fileName}
                </div>
                <div className="text-[11px] text-[#b45309] mb-2">{pendingRestore.summary}</div>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    className="px-3 py-1.5 rounded-lg border border-[#cbd5e1] bg-white text-[#475569] font-bold text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={restoringDb}
                    onClick={() => void handleConfirmRestore()}
                    className="px-3.5 py-1.5 rounded-lg bg-[#dc2626] text-white font-extrabold text-[11px] cursor-pointer hover:opacity-90 disabled:opacity-60"
                  >
                    {restoringDb ? 'Restoring...' : 'Confirm Overwrite Restore'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BACKGROUND AUTO HEALTH MONITOR & TELEGRAM ALERTS */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (savingMonitor) return;
          setSavingMonitor(true);
          try {
            await onSaveHealthMonitor({
              enabled: monitorEnabled,
              intervalMinutes: monitorInterval,
              telegramBotToken: tgTokenInput.trim() || undefined,
              telegramChatId: tgChatInput.trim(),
            });
            setTgTokenInput('');
          } finally {
            setSavingMonitor(false);
          }
        }}
        className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] mb-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h3 className="text-[17px] font-black text-[#0f172a]">
              🤖 Background Auto Health-Check &amp; Telegram Alerts
            </h3>
            <p className="text-xs text-[#64748b]">
              Automatically scans every destination URL in the background on schedule, flags broken URLs in red, and sends Telegram alerts before traffic hits dead links.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMonitorEnabled((v) => !v)}
              className={`px-3.5 py-1.5 rounded-full border text-xs font-extrabold cursor-pointer ${
                monitorEnabled
                  ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                  : 'bg-[#f1f5f9] text-[#64748b] border-[#cbd5e1]'
              }`}
            >
              {monitorEnabled ? '● Auto Monitor: ON' : '○ Auto Monitor: OFF'}
            </button>
            <button
              type="button"
              disabled={runningSweep}
              onClick={async () => {
                if (runningSweep) return;
                setRunningSweep(true);
                try {
                  await onRunHealthSweepNow();
                } finally {
                  setRunningSweep(false);
                }
              }}
              className="px-3.5 py-1.5 rounded-xl border border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] font-extrabold text-xs cursor-pointer hover:bg-[#e0f2fe] disabled:opacity-60"
            >
              {runningSweep ? 'Scanning...' : '🔍 Run Sweep Now'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-3">
          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Check Interval (Minutes)
            </label>
            <select
              value={monitorInterval}
              onChange={(e) => setMonitorInterval(Number.parseInt(e.target.value, 10) || 5)}
              className="w-full px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] font-bold bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            >
              <option value={1}>Every 1 minute</option>
              <option value={5}>Every 5 minutes</option>
              <option value={15}>Every 15 minutes</option>
              <option value={30}>Every 30 minutes</option>
              <option value={60}>Every 60 minutes</option>
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Telegram Bot Token {healthMonitor.hasTelegramToken ? '(Saved — leave blank to keep)' : '(Optional)'}
            </label>
            <input
              type="password"
              value={tgTokenInput}
              onChange={(e) => setTgTokenInput(e.target.value)}
              placeholder={healthMonitor.hasTelegramToken ? '••••••••••••••••••••' : '123456789:ABCdef...'}
              className="w-full font-mono-code px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-[#334155] mb-1">
              Telegram Chat ID (Optional)
            </label>
            <input
              type="text"
              value={tgChatInput}
              onChange={(e) => setTgChatInput(e.target.value)}
              placeholder="-1001234567890"
              className="w-full font-mono-code px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            />
          </div>

          <div className="md:col-span-2 flex items-end gap-1.5">
            <button
              type="submit"
              disabled={savingMonitor}
              className="w-full py-2.5 px-3 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {savingMonitor ? 'Saving...' : 'Save Monitor'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f8fafc] border border-[#e2e8f0] rounded-2xl px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[#475569] font-semibold">
            <span>
              Last Auto Sweep:{' '}
              <strong className="text-[#0f172a]">
                {healthMonitor.lastSweepAt
                  ? new Date(healthMonitor.lastSweepAt).toLocaleTimeString()
                  : 'Pending first cycle'}
              </strong>
            </span>
            <span>
              Checked: <strong className="text-[#0f172a]">{healthMonitor.lastSweepCheckedUrls || 0} URL(s)</strong>
            </span>
            <span>
              Broken:{' '}
              <strong
                className={
                  (healthMonitor.lastSweepBrokenUrls || 0) > 0
                    ? 'text-[#dc2626]'
                    : 'text-[#047857]'
                }
              >
                {healthMonitor.lastSweepBrokenUrls || 0}
              </strong>
            </span>
          </div>
          {healthMonitor.telegramConfigured && (
            <button
              type="button"
              disabled={testingTg}
              onClick={async () => {
                if (testingTg) return;
                setTestingTg(true);
                try {
                  await onTestTelegramAlert();
                } finally {
                  setTestingTg(false);
                }
              }}
              className="px-3 py-1 rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] font-extrabold text-[11px] cursor-pointer hover:bg-[#d1fae5] disabled:opacity-60"
            >
              {testingTg ? 'Sending...' : '📨 Send Test Telegram Alert'}
            </button>
          )}
        </div>
      </form>

      {/* REDEEM CODE GENERATOR */}
      <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] mb-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
        <h3 className="text-[17px] font-black text-[#0f172a] mb-1">
          🔑 Redeem Code Generator (Admin Only)
        </h3>
        <p className="text-xs text-[#64748b] mb-4">
          Generate VIP voucher codes for 7, 15, or 30 days and copy them privately.
        </p>

        <form onSubmit={handleGenerateCodes} className="mb-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-end">
            <div className="lg:col-span-4">
              <label className="block text-xs font-bold text-[#334155] mb-1.5">
                Validity Duration (Days)
              </label>
              <div className="flex gap-1.5 items-center">
                {[7, 15, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setPlanDays(d)}
                    className={`px-2.5 py-2 rounded-lg border font-bold text-[11px] cursor-pointer ${
                      planDays === d
                        ? 'bg-[#7c3aed] text-white border-[#7c3aed]'
                        : 'bg-white text-[#1e293b] border-[#cbd5e1] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={planDays}
                  onChange={(e) =>
                    setPlanDays(Math.max(1, Number.parseInt(e.target.value, 10) || 7))
                  }
                  className="w-[68px] px-2 py-2 text-center font-extrabold border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
                />
              </div>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-bold text-[#334155] mb-1.5">Batch Qty</label>
              <input
                type="number"
                min={1}
                max={25}
                value={codeQty}
                onChange={(e) =>
                  setCodeQty(Math.min(25, Math.max(1, Number.parseInt(e.target.value, 10) || 1)))
                }
                className="w-full px-3 py-2 text-center font-extrabold border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
              />
            </div>
            <div className="lg:col-span-4">
              <label className="block text-xs font-bold text-[#334155] mb-1.5">
                Custom Prefix / Code (Optional)
              </label>
              <input
                type="text"
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                placeholder="e.g. VIP-PROMO-30D"
                className="w-full font-mono-code uppercase px-3.5 py-[11px] border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
              />
            </div>
            <div className="lg:col-span-2">
              <button
                type="submit"
                className="w-full py-[11px] px-4 rounded-xl font-extrabold text-[13px] text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.25)] hover:opacity-95 cursor-pointer"
              >
                + Generate
              </button>
            </div>
          </div>
        </form>

        <div className="overflow-x-auto border border-[#f1f5f9] rounded-2xl">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Voucher Code
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Duration
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Status
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Redeemed By
                </th>
                <th className="text-right px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {codes.map((c) => (
                <tr key={c.id} className="border-b border-[#f1f5f9] last:border-b-0">
                  <td className="px-3.5 py-3 align-middle">
                    <span className="font-mono-code font-bold text-[#6d28d9] text-xs">{c.code}</span>
                  </td>
                  <td className="px-3.5 py-3 align-middle">
                    <strong>{c.days} Days VIP</strong>
                  </td>
                  <td className="px-3.5 py-3 align-middle">
                    {c.isUsed ? (
                      <span className="bg-[#f1f5f9] text-[#64748b] px-2 py-[3px] rounded-full text-[10px] font-extrabold">
                        USED
                      </span>
                    ) : (
                      <span className="bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] px-2 py-[3px] rounded-full text-[10px] font-extrabold">
                        ACTIVE
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-3 align-middle text-[#64748b]">{c.usedBy || '—'}</td>
                  <td className="px-3.5 py-3 align-middle text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onCopy(c.code)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#7c3aed] bg-[#7c3aed] text-white font-bold text-[11px] mr-1 cursor-pointer hover:opacity-90"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteCode(c.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] font-bold text-[11px] cursor-pointer hover:bg-[#fee2e2]"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ENHANCED USER MANAGEMENT */}
      <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] mb-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="bg-[#f3e8ff] text-[#7e22ce] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wide">
                Access &amp; VIP Control
              </span>
              <span className="bg-[#ecfdf5] text-[#047857] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                {userCounts.active} Active
              </span>
              {userCounts.banned > 0 && (
                <span className="bg-[#fef2f2] text-[#dc2626] text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-[#fecaca]">
                  {userCounts.banned} Banned
                </span>
              )}
            </div>
            <h3 className="text-[18px] font-black text-[#0f172a]">
              👥 User Management, Ban Control &amp; Hidden Ad Stats
            </h3>
            <p className="text-xs text-[#64748b] mt-0.5">
              Ban or unban users with custom reasons, revoke active sessions, extend VIP validity, or
              inspect per-user ad impressions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-[#f1f5f9] p-1 rounded-xl gap-1">
              {(
                [
                  { id: 'ALL', label: `All (${userCounts.all})` },
                  { id: 'ACTIVE', label: `Active (${userCounts.active})` },
                  { id: 'BANNED', label: `Banned (${userCounts.banned})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-all ${
                    userFilter === f.id
                      ? f.id === 'BANNED'
                        ? 'bg-[#dc2626] text-white shadow-sm'
                        : 'bg-white text-[#0f172a] shadow-sm'
                      : 'text-[#64748b] hover:text-[#0f172a]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search user email or name..."
              className="w-[220px] px-3.5 py-2 border border-[#cbd5e1] rounded-xl text-[12.5px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-[#e2e8f0] rounded-2xl">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                <th className="text-left px-4 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  User Profile
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Account Status
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Links / Clicks
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Admin Ad (Today / All)
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  VIP Validity
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Session Token
                </th>
                <th className="text-right px-4 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Manage User
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-[#94a3b8]">
                    <div className="font-bold text-sm text-[#475569]">No matching users found</div>
                    <div className="text-[11px] mt-1">
                      Try changing the filter tab or clearing your search query.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const uLinks = links.filter(
                    (l) => l.userEmail.toLowerCase() === u.email.toLowerCase()
                  );
                  const uClicks = uLinks.reduce((s, l) => s + (l.clicks || 0), 0);
                  const uAdmAll = uLinks.reduce((s, l) => s + (l.adminClicks || 0), 0);
                  const uAdmToday = uLinks.reduce(
                    (s, l) => s + (l.adminTodayDate === today ? l.adminTodayShows || 0 : 0),
                    0
                  );
                  const dLeft = daysLeft(u.planExpiresAt);

                  return (
                    <tr
                      key={u.id}
                      className={`border-b border-[#f1f5f9] last:border-b-0 transition-colors ${
                        u.isBanned ? 'bg-[#fef2f2]/45' : 'hover:bg-[#f8fafc]/70'
                      }`}
                    >
                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs text-white shrink-0 shadow-sm ${
                              u.isBanned
                                ? 'bg-[#dc2626]'
                                : u.role === 'admin'
                                ? 'bg-gradient-to-br from-[#581c87] to-[#ec4899]'
                                : 'bg-gradient-to-br from-[#7c3aed] to-[#f97316]'
                            }`}
                          >
                            {getInitials(u.name, u.email)}
                          </div>
                          <div>
                            <div className="font-black text-[#0f172a] flex items-center gap-1.5 flex-wrap">
                              <span>{u.name}</span>
                              {u.role === 'admin' && (
                                <span className="bg-[#f3e8ff] text-[#7e22ce] text-[9.5px] px-1.5 py-0.5 rounded-md font-extrabold">
                                  ADMIN
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#64748b] font-mono-code">
                              {u.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3.5 py-3.5 align-middle">
                        {u.isBanned ? (
                          <div>
                            <span className="inline-flex items-center gap-1 bg-[#fee2e2] text-[#dc2626] border border-[#fecaca] px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">
                              ● BANNED
                            </span>
                            {u.banReason && (
                              <div
                                className="text-[10.5px] text-[#b91c1c] mt-1 max-w-[190px] truncate"
                                title={u.banReason}
                              >
                                {u.banReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] px-2.5 py-0.5 rounded-full text-[10px] font-extrabold">
                            ● ACTIVE
                          </span>
                        )}
                      </td>

                      <td className="px-3.5 py-3.5 align-middle">
                        <div className="flex items-center gap-2">
                          <span className="bg-[#f1f5f9] text-[#0f172a] px-2 py-0.5 rounded-md font-extrabold text-xs">
                            {uLinks.length} links
                          </span>
                          <span className="bg-[#f5f3ff] text-[#7c3aed] px-2 py-0.5 rounded-md font-extrabold text-xs">
                            {uClicks} clicks
                          </span>
                        </div>
                      </td>

                      <td className="px-3.5 py-3.5 align-middle">
                        <span className="bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] px-2.5 py-1 rounded-lg font-extrabold text-[11px] whitespace-nowrap">
                          Today: {uAdmToday} • All: {uAdmAll}
                        </span>
                      </td>

                      <td className="px-3.5 py-3.5 align-middle">
                        <span
                          className={`border px-2.5 py-[3px] rounded-full text-[10px] font-extrabold whitespace-nowrap ${
                            dLeft > 0
                              ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                              : 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]'
                          }`}
                        >
                          {dLeft > 0 ? `VIP (${dLeft}d)` : 'Expired'}
                        </span>
                        <div className="text-[10px] text-[#94a3b8] mt-0.5">
                          {fmtDate(u.planExpiresAt)}
                        </div>
                      </td>

                      <td className="px-3.5 py-3.5 align-middle">
                        {u.sessionToken ? (
                          <span className="bg-[#f0f9ff] text-[#0369a1] border border-[#bae6fd] px-2 py-[3px] rounded-md font-mono-code text-[10.5px] font-bold whitespace-nowrap">
                            ● {u.sessionToken.slice(0, 10)}...
                          </span>
                        ) : (
                          <span className="bg-[#f1f5f9] text-[#64748b] px-2 py-[3px] rounded-md text-[10.5px] font-bold whitespace-nowrap">
                            Revoked / Offline
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => openVipModal(u)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#7c3aed] bg-[#7c3aed] text-white font-extrabold text-[11px] cursor-pointer hover:opacity-90"
                          >
                            Edit VIP
                          </button>
                          <button
                            type="button"
                            onClick={() => void onAddUserDays(u.id, 7)}
                            className="px-2 py-1.5 rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] font-bold text-[11px] cursor-pointer hover:bg-[#d1fae5]"
                          >
                            +7d
                          </button>
                          <button
                            type="button"
                            onClick={() => void onAddUserDays(u.id, 30)}
                            className="px-2 py-1.5 rounded-lg border border-[#ddd6fe] bg-white text-[#6d28d9] font-bold text-[11px] cursor-pointer hover:bg-[#f5f3ff]"
                          >
                            +30d
                          </button>
                          {u.role !== 'admin' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void onRevokeUserToken(u.id)}
                                className="px-2.5 py-1.5 rounded-lg border border-[#fde68a] bg-[#fffbeb] text-[#b45309] font-bold text-[11px] cursor-pointer hover:bg-[#fef3c7]"
                              >
                                Revoke
                              </button>
                              {u.isBanned ? (
                                <button
                                  type="button"
                                  onClick={() => void onToggleBanUser(u.id)}
                                  className="px-3 py-1.5 rounded-lg border border-[#059669] bg-[#059669] text-white font-extrabold text-[11px] cursor-pointer hover:opacity-90"
                                >
                                  Unban
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBanReason(BAN_PRESETS[0]);
                                    setBanModalUser(u);
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] font-extrabold text-[11px] cursor-pointer hover:bg-[#fee2e2]"
                                >
                                  Ban
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(u)}
                                className="px-2.5 py-1.5 rounded-lg border border-[#e2e8f0] bg-white text-[#64748b] font-bold text-[11px] cursor-pointer hover:bg-[#fef2f2] hover:text-[#dc2626] hover:border-[#fecaca]"
                              >
                                Del
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* GLOBAL LIVE TRAFFIC ACTIVITY LOG (ADMIN) */}
      <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] mb-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h3 className="text-[17px] font-black text-[#0f172a]">
              ⚡ Global Live Traffic Activity Log (All Users)
            </h3>
            <p className="text-xs text-[#64748b]">
              Monitor real-time visitor hits across every link including owner, country, device,
              failover switches, and ad triggers.
            </p>
          </div>
          <span className="bg-[#f3e8ff] text-[#6d28d9] border border-[#ddd6fe] px-2.5 py-1 rounded-full text-[10.5px] font-extrabold">
            {adminRecentHits.length} Latest Event(s)
          </span>
        </div>

        {adminRecentHits.length === 0 ? (
          <div className="text-xs text-[#94a3b8] bg-[#f8fafc] border border-dashed border-[#cbd5e1] rounded-2xl p-6 text-center">
            No live traffic hits recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#f1f5f9] rounded-2xl">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr>
                  <th className="text-left px-3.5 py-2.5 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                    Time
                  </th>
                  <th className="text-left px-3.5 py-2.5 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                    Owner &amp; Short Link
                  </th>
                  <th className="text-left px-3.5 py-2.5 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                    Country &amp; Device
                  </th>
                  <th className="text-left px-3.5 py-2.5 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                    Destination
                  </th>
                  <th className="text-right px-3.5 py-2.5 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                    Flags
                  </th>
                </tr>
              </thead>
              <tbody>
                {adminRecentHits.map((hit) => (
                  <tr key={hit.id} className="border-b border-[#f1f5f9] last:border-b-0">
                    <td className="px-3.5 py-2.5 text-[#64748b] whitespace-nowrap">
                      {new Date(hit.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="font-mono-code font-bold text-[#6d28d9] mr-1.5">
                        /{hit.shortKey}
                      </span>
                      <span className="text-[11px] text-[#64748b]">({hit.ownerEmail})</span>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="font-bold text-[#0f172a] mr-1.5">{hit.country}</span>
                      <span className="bg-[#f1f5f9] text-[#475569] px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase">
                        {hit.device === 'mobile' ? '📱 Mobile' : '🖥 Desktop'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono-code text-[11px] text-[#334155] max-w-[260px] truncate">
                      {hit.targetUrl}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap space-x-1">
                      {hit.failoverUsed && (
                        <span className="bg-[#fffbeb] text-[#b45309] border border-[#fde68a] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                          ⚡ Failover
                        </span>
                      )}
                      {hit.adTriggered && (
                        <span className="bg-[#f3e8ff] text-[#6d28d9] border border-[#ddd6fe] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                          ★ Ad Shown
                        </span>
                      )}
                      {!hit.failoverUsed && !hit.adTriggered && (
                        <span className="bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                          ● OK
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* BAN USER MODAL */}
      {banModalUser && (
        <div
          className="fixed inset-0 bg-[#0f172a]/60 flex items-center justify-center p-4 z-60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBanModalUser(null);
          }}
        >
          <form
            onSubmit={handleConfirmBan}
            className="bg-white rounded-[22px] max-w-[460px] w-full p-6 shadow-[0_24px_60px_rgba(0,0,0,0.25)] border border-[#fecaca]"
          >
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#fee2e2] text-[#dc2626] font-black flex items-center justify-center">
                  !
                </div>
                <div>
                  <h4 className="text-[16px] font-black text-[#0f172a]">Ban User Account</h4>
                  <div className="text-[11px] text-[#64748b] font-mono-code">
                    {banModalUser.name} ({banModalUser.email})
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBanModalUser(null)}
                className="px-2.5 py-1 rounded-lg border border-[#cbd5e1] text-xs font-bold cursor-pointer hover:bg-[#f1f5f9]"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#64748b] mb-3 leading-relaxed">
              Banning this user immediately revokes their active session token and blocks console
              access until unbanned.
            </p>

            <div className="flex flex-wrap gap-1.5 mb-3">
              {BAN_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBanReason(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border cursor-pointer ${
                    banReason === preset
                      ? 'bg-[#fee2e2] text-[#dc2626] border-[#fca5a5]'
                      : 'bg-[#f8fafc] text-[#475569] border-[#e2e8f0] hover:bg-[#f1f5f9]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <label className="block text-xs font-bold text-[#334155] mb-1.5">
              Suspension Reason (Shown to User)
            </label>
            <input
              type="text"
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Enter ban reason..."
              className="w-full px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#dc2626] focus:bg-white mb-4"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanModalUser(null)}
                className="px-4 py-2 rounded-xl border border-[#cbd5e1] bg-white text-[#1e293b] font-bold text-xs cursor-pointer hover:bg-[#f1f5f9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#dc2626] text-white font-extrabold text-xs cursor-pointer hover:opacity-90"
              >
                Confirm Ban User
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE USER CONFIRM MODAL */}
      {confirmDeleteUser && (
        <div
          className="fixed inset-0 bg-[#0f172a]/60 flex items-center justify-center p-4 z-60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteUser(null);
          }}
        >
          <div className="bg-white rounded-[22px] max-w-[420px] w-full p-6 shadow-[0_24px_60px_rgba(0,0,0,0.25)] border border-[#e2e8f0]">
            <h4 className="text-[16px] font-black text-[#0f172a] mb-1.5">Delete User Account?</h4>
            <p className="text-xs text-[#64748b] leading-relaxed mb-4">
              This will permanently remove <strong>{confirmDeleteUser.name}</strong> (
              <span className="font-mono-code">{confirmDeleteUser.email}</span>) and their generated
              links from the database.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="px-4 py-2 rounded-xl border border-[#cbd5e1] bg-white text-[#1e293b] font-bold text-xs cursor-pointer hover:bg-[#f1f5f9]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = confirmDeleteUser.id;
                  setConfirmDeleteUser(null);
                  void onDeleteUser(targetId);
                }}
                className="px-5 py-2 rounded-xl bg-[#dc2626] text-white font-extrabold text-xs cursor-pointer hover:opacity-90"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT USER VIP MODAL */}
      {vipModalUser && (
        <div
          className="fixed inset-0 bg-[#0f172a]/60 flex items-center justify-center p-4 z-60"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVipModalUser(null);
          }}
        >
          <form
            onSubmit={handleSaveVip}
            className="bg-white rounded-[22px] max-w-[460px] w-full p-6 shadow-[0_24px_60px_rgba(0,0,0,0.25)] border border-[#e9d5ff]"
          >
            <div className="flex justify-between items-center mb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7c3aed] to-[#f97316] text-white font-black flex items-center justify-center text-sm">
                  👑
                </div>
                <div>
                  <h4 className="text-[16px] font-black text-[#0f172a]">Edit User VIP Validity</h4>
                  <div className="text-[11px] text-[#64748b] font-mono-code">
                    {vipModalUser.name} ({vipModalUser.email})
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVipModalUser(null)}
                className="px-2.5 py-1 rounded-lg border border-[#cbd5e1] text-xs font-bold cursor-pointer hover:bg-[#f1f5f9]"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-3 mb-4 flex justify-between items-center text-xs">
              <span className="text-[#64748b] font-semibold">Current Status:</span>
              <span className="font-extrabold text-[#0f172a]">
                {daysLeft(vipModalUser.planExpiresAt) > 0
                  ? `VIP (${daysLeft(vipModalUser.planExpiresAt)} Days Left)`
                  : 'Expired (0 Days)'}
              </span>
            </div>

            <div className="mb-3.5">
              <label className="block text-xs font-bold text-[#334155] mb-1.5">
                VIP Days Remaining (Decrease or Increase)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVipDaysInput((d) => Math.max(0, d - 1))}
                  className="w-10 h-10 rounded-xl border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] font-black text-base cursor-pointer hover:bg-[#fee2e2]"
                >
                  −
                </button>
                <input
                  type="number"
                  min={0}
                  max={3650}
                  value={vipDaysInput}
                  onChange={(e) =>
                    setVipDaysInput(
                      Math.max(0, Math.min(3650, Number.parseInt(e.target.value, 10) || 0))
                    )
                  }
                  className="flex-1 px-3.5 py-2 text-center font-black text-base border border-[#cbd5e1] rounded-xl bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setVipDaysInput((d) => Math.min(3650, d + 1))}
                  className="w-10 h-10 rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] font-black text-base cursor-pointer hover:bg-[#d1fae5]"
                >
                  +
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {[-15, -7, -1].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => setVipDaysInput((d) => Math.max(0, d + delta))}
                    className="px-2.5 py-1 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] font-bold text-[11px] cursor-pointer hover:bg-[#fee2e2]"
                  >
                    {delta}d
                  </button>
                ))}
                {[1, 7, 15, 30].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => setVipDaysInput((d) => Math.min(3650, d + delta))}
                    className="px-2.5 py-1 rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] font-bold text-[11px] cursor-pointer hover:bg-[#d1fae5]"
                  >
                    +{delta}d
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setVipDaysInput(0)}
                  className="px-2.5 py-1 rounded-lg border border-[#fde68a] bg-[#fffbeb] text-[#b45309] font-bold text-[11px] cursor-pointer hover:bg-[#fef3c7]"
                >
                  0d (Expire)
                </button>
              </div>
            </div>

            <div className="mb-3.5">
              <label className="block text-xs font-bold text-[#334155] mb-1.5">
                VIP Plan Label (Optional)
              </label>
              <input
                type="text"
                value={vipPlanNameInput}
                onChange={(e) => setVipPlanNameInput(e.target.value)}
                placeholder="e.g. 30 Days VIP Pass"
                className="w-full px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
              />
            </div>

            <div className="bg-[#f5f3ff] border border-[#e9d5ff] rounded-xl px-3.5 py-2.5 text-[11.5px] font-bold text-[#6b21a8] mb-4 flex justify-between items-center">
              <span>New VIP Expiry:</span>
              <span>
                {vipDaysInput <= 0
                  ? 'Expired Now (0d)'
                  : `${fmtDate(Date.now() + vipDaysInput * 86400000)} (${vipDaysInput}d)`}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVipModalUser(null)}
                className="px-4 py-2 rounded-xl border border-[#cbd5e1] bg-white text-[#1e293b] font-bold text-xs cursor-pointer hover:bg-[#f1f5f9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingVip}
                className="px-5 py-2 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.25)] hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {savingVip ? 'Saving...' : 'Save VIP'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
