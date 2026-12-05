import React, { useMemo, useState } from 'react';
import {
  daysLeft,
  fmtDate,
  parseMultiUrls,
  parseUrlPool,
  randId,
  resolveMainHitUrl,
  todayKey,
} from '../../linkpro/storage';
import type {
  GeneratorMode,
  LinkFilter,
  LinkProAnalytics,
  LinkProHitLog,
  LinkProLink,
  LinkProUser,
  RouteMode,
} from '../../linkpro/types';

interface LinkStudioTabProps {
  user: LinkProUser;
  links: LinkProLink[];
  analytics: LinkProAnalytics;
  recentHits: LinkProHitLog[];
  rotateEnabled: boolean;
  onToggleGlobalRotate: () => void | Promise<void>;
  onGoToPlans: () => void;
  onCreateLinks: (payload: {
    genMode: GeneratorMode;
    rawDest: string;
    bulkUrls: string;
    customSlug: string;
    campaignTag: string;
    bulkTag: string;
    note: string;
    routeMode: RouteMode;
    qty: number;
  }) => Promise<boolean>;
  onCopy: (val: string) => void;
  onHitMain: (linkId: string) => void | Promise<void>;
  onCheckHealth: (linkId: string) => void | Promise<void>;
  onCheckAllHealth: () => void | Promise<void>;
  onToggleItemRotate: (linkId: string) => void | Promise<void>;
  onEditItem: (link: LinkProLink) => void;
  onDeleteItem: (linkId: string) => void | Promise<void>;
  onShowToast: (msg: string, isErr?: boolean) => void;
}

export const LinkStudioTab: React.FC<LinkStudioTabProps> = ({
  user,
  links,
  analytics,
  recentHits,
  rotateEnabled,
  onToggleGlobalRotate,
  onGoToPlans,
  onCreateLinks,
  onCopy,
  onHitMain,
  onCheckHealth,
  onCheckAllHealth,
  onToggleItemRotate,
  onEditItem,
  onDeleteItem,
  onShowToast,
}) => {
  const [genMode, setGenMode] = useState<GeneratorMode>('bulk');
  const [routeMode, setRouteMode] = useState<RouteMode>('live_redirect');
  const [destUrl, setDestUrl] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [campaignTag, setCampaignTag] = useState('');
  const [qty, setQty] = useState(1);
  const [bulkUrls, setBulkUrls] = useState('');
  const [bulkTag, setBulkTag] = useState('');
  const [note, setNote] = useState('');
  const [selectedDropdownId, setSelectedDropdownId] = useState('');
  const [filterMode, setFilterMode] = useState<LinkFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [checkingLinkId, setCheckingLinkId] = useState<string | null>(null);
  const [checkingAll, setCheckingAll] = useState(false);
  const [fallbackPreviewSlug] = useState(() => randId(7));

  const myLinks = useMemo(
    () =>
      links
        .filter((l) => l.userEmail.toLowerCase() === user.email.toLowerCase())
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [links, user.email]
  );

  const stats = useMemo(() => {
    const today = todayKey();
    let todayClicks = 0;
    let totalClicks = 0;
    const geos: Record<string, number> = {};
    for (const l of myLinks) {
      const tc = l.userTodayDate === today ? l.todayClicks || 0 : 0;
      todayClicks += tc;
      totalClicks += l.clicks || 0;
      if (l.lastCountry) {
        geos[l.lastCountry] = (geos[l.lastCountry] || 0) + (l.clicks || 1);
      }
    }
    const topGeo =
      Object.entries(geos).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Waiting for traffic...';
    return { todayClicks, totalClicks, topGeo };
  }, [myLinks]);

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myLinks.filter((l) => {
      const matchQ =
        !q ||
        (l.shortUrl && l.shortUrl.toLowerCase().includes(q)) ||
        (l.destinationUrl && l.destinationUrl.toLowerCase().includes(q)) ||
        (l.campaignTag && l.campaignTag.toLowerCase().includes(q)) ||
        (l.shortKey && l.shortKey.toLowerCase().includes(q));
      const isRot = rotateEnabled && l.rotateItem !== false;
      const hasBroken = Array.isArray(l.brokenUrls) && l.brokenUrls.length > 0;
      const matchF =
        filterMode === 'ALL' ||
        (filterMode === 'ROTATING' && isRot) ||
        (filterMode === 'HIGH' && (l.clicks || 0) >= 10) ||
        (filterMode === 'BROKEN' && hasBroken);
      return matchQ && matchF;
    });
  }, [myLinks, searchQuery, filterMode, rotateEnabled]);

  const bulkDetectedUrls = useMemo(() => parseMultiUrls(bulkUrls), [bulkUrls]);

  const linkPreviewText = useMemo(() => {
    const pool = parseUrlPool(destUrl);
    if (!pool.length) {
      return 'Link Preview → Enter a Main URL above';
    }
    const slug = customSlug.trim().replace(/[^a-zA-Z0-9-_]/g, '') || fallbackPreviewSlug;
    const target = resolveMainHitUrl(pool, routeMode, slug, 0, rotateEnabled);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `Working Link → https://search.app/?link=${origin}/${slug} (Main: ${target})`;
  }, [destUrl, customSlug, fallbackPreviewSlug, routeMode, rotateEnabled]);

  const topGeo = analytics.topCountries[0]?.country || stats.topGeo;
  const dLeft = daysLeft(user.planExpiresAt);
  const isVipLocked = user.role !== 'admin' && dLeft <= 0;

  const maxDayClicks = Math.max(
    1,
    ...(analytics.last7Days || []).map((d) => Number(d.clicks || 0))
  );
  const totalDeviceClicks =
    (analytics.devices?.mobile || 0) + (analytics.devices?.desktop || 0);
  const mobilePct =
    totalDeviceClicks > 0
      ? Math.round(((analytics.devices?.mobile || 0) / totalDeviceClicks) * 100)
      : 0;
  const desktopPct = totalDeviceClicks > 0 ? 100 - mobilePct : 0;

  const handleQtyChange = (val: number | string) => {
    const num = Math.min(50, Math.max(1, Number.parseInt(String(val), 10) || 1));
    setQty(num);
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVipLocked) {
      onShowToast('VIP membership expired! Redeem a VIP code to unlock link creation.', true);
      onGoToPlans();
      return;
    }
    if (creating) return;
    setCreating(true);
    try {
      const ok = await onCreateLinks({
        genMode,
        rawDest: destUrl,
        bulkUrls,
        customSlug,
        campaignTag,
        bulkTag,
        note,
        routeMode,
        qty,
      });
      if (ok) {
        setDestUrl('');
        setBulkUrls('');
        setCustomSlug('');
        setNote('');
        setQty(1);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDropdownAction = (act: 'copy' | 'open' | 'rotate' | 'delete') => {
    if (!selectedDropdownId) {
      onShowToast('Please select a link from the dropdown first.', true);
      return;
    }
    const item = myLinks.find((l) => l.id === selectedDropdownId);
    if (!item) {
      onShowToast('Selected link no longer exists.', true);
      return;
    }
    if (act === 'copy') onCopy(item.shortUrl);
    else if (act === 'open') void onHitMain(item.id);
    else if (act === 'rotate') void onToggleItemRotate(item.id);
    else if (act === 'delete') {
      void onDeleteItem(item.id);
      setSelectedDropdownId('');
    }
  };

  const handleExport = (fmt: 'txt' | 'csv') => {
    if (!filteredLinks.length) {
      onShowToast('No links available to export.', true);
      return;
    }
    let out = '';
    let mime = 'text/plain;charset=utf-8';
    if (fmt === 'csv') {
      const header = 'Generated Link,Main Destination URL,Campaign Tag,Clicks,Status,Created Date';
      const rows = filteredLinks.map(
        (r) =>
          `"${r.shortUrl}","${r.destinationUrl}","${r.campaignTag || 'general'}",${r.clicks || 0},"${r.status}","${fmtDate(r.createdAt)}"`
      );
      out = [header, ...rows].join('\n');
      mime = 'text/csv;charset=utf-8';
    } else {
      out = filteredLinks.map((r) => `${r.shortUrl} -> ${r.destinationUrl}`).join('\n');
    }
    const blob = new Blob([out], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `19-20_LinkPro_Export.${fmt}`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast(`Exported ${filteredLinks.length} links as ${fmt.toUpperCase()}!`);
  };

  const brokenLinksList = useMemo(
    () => myLinks.filter((l) => Array.isArray(l.brokenUrls) && l.brokenUrls.length > 0),
    [myLinks]
  );

  const handleRunHealthCheck = async (linkId: string) => {
    if (checkingLinkId) return;
    setCheckingLinkId(linkId);
    try {
      await onCheckHealth(linkId);
    } finally {
      setCheckingLinkId(null);
    }
  };

  const handleRunCheckAll = async () => {
    if (checkingAll) return;
    setCheckingAll(true);
    try {
      await onCheckAllHealth();
    } finally {
      setCheckingAll(false);
    }
  };

  const createBtnLabel = creating
    ? 'Checking & Creating...'
    : genMode === 'bulk'
    ? `✦ Create 1 Smart Link (${bulkDetectedUrls.length || 0} URLs)`
    : qty > 1
    ? `✦ Create Link (${qty}x)`
    : '✦ Create Link';

  return (
    <div>
      {/* KPI GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-[22px]">
        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_20px_rgba(15,23,42,0.06)] bg-gradient-to-br from-[#9333ea] via-[#7e22ce] to-[#6366f1]">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Today Clicks</span>
            <span>↗</span>
          </div>
          <div className="text-[28px] font-black leading-[1.15]">{stats.todayClicks}</div>
          <div className="text-[11px] opacity-85 mt-2">Your link clicks today</div>
        </div>

        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_20px_rgba(15,23,42,0.06)] bg-gradient-to-br from-[#f59e0b] via-[#f97316] to-[#ef4444]">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Total Clicks</span>
            <span>✦</span>
          </div>
          <div className="text-[28px] font-black leading-[1.15]">{stats.totalClicks}</div>
          <div className="text-[11px] opacity-85 mt-2">All-time link clicks</div>
        </div>

        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_20px_rgba(15,23,42,0.06)] bg-gradient-to-br from-[#059669] via-[#10b981] to-[#34d399]">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Rotate Status</span>
            <span>🔄</span>
          </div>
          <div className="text-xl font-black leading-[1.4]">
            {rotateEnabled ? 'ROTATING ON' : 'ROTATING OFF'}
          </div>
          <div className="text-[11px] opacity-85 mt-2">Top Geo: {topGeo}</div>
        </div>

        <div className="rounded-[18px] p-5 bg-white text-[#0f172a] border border-[#e2e8f0] shadow-[0_8px_20px_rgba(15,23,42,0.06)]">
          <div className="text-xs font-bold text-[#475569] mb-2 flex justify-between">
            <span>Account Status</span>
            <span>👑</span>
          </div>
          <div
            className={`text-[18px] font-black ${
              isVipLocked ? 'text-[#dc2626]' : 'text-[#0f172a]'
            }`}
          >
            {user.role === 'admin'
              ? 'VIP Admin'
              : isVipLocked
              ? 'VIP Expired (Locked)'
              : `VIP (${dLeft}d Left)`}
          </div>
          <div className="text-[11px] text-[#64748b] mt-2 flex justify-between items-center">
            <span className="truncate mr-2">{user.planName}</span>
            <button
              type="button"
              onClick={onGoToPlans}
              className="bg-transparent border-none text-[#7c3aed] font-extrabold text-[11px] cursor-pointer whitespace-nowrap hover:underline"
            >
              Redeem Code →
            </button>
          </div>
        </div>
      </div>

      {/* VIP EXPIRY LOCK BANNER */}
      {isVipLocked && (
        <div className="bg-gradient-to-r from-[#fef2f2] via-[#fff7ed] to-[#fffbeb] border border-[#fca5a5] rounded-[20px] p-5 mb-[22px] flex flex-wrap items-center justify-between gap-4 shadow-[0_6px_18px_rgba(220,38,38,0.08)]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#dc2626] text-white font-black flex items-center justify-center shrink-0">
              🔒
            </div>
            <div>
              <div className="text-[15px] font-black text-[#991b1b]">
                VIP Membership Expired — Link Studio Locked
              </div>
              <p className="text-xs text-[#7f1d1d] mt-0.5 leading-relaxed">
                Creating or editing redirect links is paused because your VIP validity reached 0
                days. Existing short links still redirect visitors. Redeem a VIP voucher code to
                unlock immediately.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToPlans}
            className="px-5 py-2.5 rounded-xl font-extrabold text-xs text-white bg-gradient-to-r from-[#dc2626] to-[#ea580c] shadow-sm hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            Redeem VIP Code →
          </button>
        </div>
      )}

      {/* GENERATOR CARD */}
      <form
        onSubmit={handleSubmitCreate}
        className={`overflow-hidden bg-gradient-to-br from-white via-[#faf5ff]/75 to-[#fff7ed]/75 border-2 border-[#ddd6fe] rounded-[24px] mb-[22px] shadow-[0_14px_38px_rgba(124,58,237,0.1)] ${
          isVipLocked ? 'opacity-75' : ''
        }`}
      >
        {/* Top Colorful Prism Accent Strip */}
        <div className="h-2 w-full bg-gradient-to-r from-[#4f46e5] via-[#ec4899] via-[#f97316] to-[#10b981]" />

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGenMode('bulk')}
                className={`px-4 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer transition-all duration-200 ${
                  genMode === 'bulk'
                    ? 'bg-gradient-to-r from-[#7c3aed] via-[#ec4899] to-[#f97316] text-white shadow-[0_8px_18px_rgba(236,72,153,0.28)]'
                    : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0] hover:text-[#0f172a]'
                }`}
              >
                Multi-Link (10–20+) → 1 Smart Link
              </button>
              <button
                type="button"
                onClick={() => setGenMode('single')}
                className={`px-4 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer transition-all duration-200 ${
                  genMode === 'single'
                    ? 'bg-gradient-to-r from-[#4f46e5] via-[#0284c7] to-[#06b6d4] text-white shadow-[0_8px_18px_rgba(79,70,229,0.28)]'
                    : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0] hover:text-[#0f172a]'
                }`}
              >
                + Single Link
              </button>
              <button
                type="button"
                onClick={() => void onToggleGlobalRotate()}
                className={`px-3.5 py-2 rounded-xl font-extrabold text-[11px] border-2 cursor-pointer transition-colors ${
                  rotateEnabled
                    ? 'bg-gradient-to-r from-[#ecfdf5] to-[#d1fae5] text-[#047857] border-[#6ee7b7]'
                    : 'bg-gradient-to-r from-[#fffbeb] to-[#fef3c7] text-[#b45309] border-[#fcd34d]'
                }`}
              >
                {rotateEnabled ? '🔄 Link Rotate: ON' : '⏸ Link Rotate: OFF'}
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold text-[#4338ca]">Redirect Mode:</span>
              <select
                value={routeMode}
                onChange={(e) => setRouteMode(e.target.value as RouteMode)}
                className="min-w-[220px] px-3.5 py-2.5 border-2 border-[#c7d2fe] rounded-xl text-[13px] font-bold bg-[#eef2ff]/80 text-[#1e1b4b] outline-none focus:border-[#4f46e5] focus:bg-white transition-all"
              >
                <option value="live_redirect">Live Redirect Link (No 404)</option>
                <option value="live_redirect_tag">Live Redirect + Click Tag</option>
              </select>
            </div>
          </div>

          {/* All Links Dropdown */}
          <div className="bg-gradient-to-r from-[#eef2ff]/90 via-[#f5f3ff]/90 to-[#fdf2f8]/90 border border-[#c4b5fd] rounded-2xl px-4 py-3.5 mb-5 flex flex-wrap items-center gap-2.5 shadow-sm">
            <div className="text-xs font-extrabold text-[#4c1d95] whitespace-nowrap">
              All Links Dropdown:
            </div>
            <select
              value={selectedDropdownId}
              onChange={(e) => setSelectedDropdownId(e.target.value)}
              className="flex-1 min-w-[220px] px-3.5 py-2.5 border border-[#c4b5fd] rounded-xl text-[13px] font-bold bg-white text-[#0f172a] outline-none focus:border-[#7c3aed]"
            >
              <option value="">-- All {myLinks.length} Generated Link(s) --</option>
              {myLinks.map((l) => {
                const rotTxt =
                  rotateEnabled && l.rotateItem !== false ? 'ROTATING ON' : 'ROTATING OFF';
                return (
                  <option key={l.id} value={l.id}>
                    [{rotTxt}] {l.shortUrl} → {l.destinationUrl} ({l.clicks || 0} clicks)
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => handleDropdownAction('copy')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#6366f1] to-[#7c3aed] text-white font-extrabold text-[11px] shadow-sm hover:brightness-105 cursor-pointer"
            >
              Copy Link
            </button>
            <button
              type="button"
              onClick={() => handleDropdownAction('open')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white font-extrabold text-[11px] shadow-sm hover:brightness-105 cursor-pointer"
            >
              Hit Main Link
            </button>
            <button
              type="button"
              onClick={() => handleDropdownAction('rotate')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#10b981] to-[#059669] text-white font-extrabold text-[11px] shadow-sm hover:brightness-105 cursor-pointer"
            >
              Rotate Status
            </button>
            <button
              type="button"
              onClick={() => handleDropdownAction('delete')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#ef4444] to-[#dc2626] text-white font-extrabold text-[11px] shadow-sm hover:brightness-105 cursor-pointer"
            >
              Delete
            </button>
          </div>

          {genMode === 'single' ? (
            <div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 mb-4">
                <div className="lg:col-span-5">
                  <label className="block text-xs font-extrabold text-[#0369a1] mb-1.5">
                    Main Destination URL (Use | to rotate multiple URLs){' '}
                    <span className="text-[#ef4444]">*</span>
                  </label>
                  <input
                    type="text"
                    value={destUrl}
                    onChange={(e) => setDestUrl(e.target.value)}
                    placeholder="https://your-main-site.com/1 | https://your-main-site.com/2"
                    className="w-full px-3.5 py-3 border-2 border-[#bae6fd] rounded-xl text-[13px] font-medium bg-[#f0f9ff]/75 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#0284c7] focus:bg-white focus:ring-4 focus:ring-[#0284c7]/15 transition-all"
                  />
                </div>
                <div className="lg:col-span-4">
                  <label className="block text-xs font-extrabold text-[#6d28d9] mb-1.5">
                    Custom Code / Tag (Optional)
                  </label>
                  <input
                    type="text"
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    placeholder="e.g. offer-1"
                    className="w-full font-mono-code px-3.5 py-3 border-2 border-[#ddd6fe] rounded-xl text-[13px] font-medium bg-[#f5f3ff]/75 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#7c3aed] focus:bg-white focus:ring-4 focus:ring-[#7c3aed]/15 transition-all"
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className="block text-xs font-extrabold text-[#b45309] mb-1.5">
                    Campaign Tag (Optional)
                  </label>
                  <input
                    type="text"
                    value={campaignTag}
                    onChange={(e) => setCampaignTag(e.target.value)}
                    placeholder="e.g. fb-post"
                    className="w-full px-3.5 py-3 border-2 border-[#fde68a] rounded-xl text-[13px] font-medium bg-[#fffbeb]/75 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#d97706] focus:bg-white focus:ring-4 focus:ring-[#d97706]/15 transition-all"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-extrabold text-[#4338ca] mr-1">
                    Quantity (1-50):
                  </span>
                  {[1, 5, 10, 20].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleQtyChange(preset)}
                      className={`px-3 py-1.5 rounded-lg border-2 font-extrabold text-[11px] cursor-pointer transition-all ${
                        qty === preset
                          ? 'bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] text-white border-[#6366f1] shadow-sm'
                          : 'bg-white text-[#1e293b] border-[#c7d2fe] hover:bg-[#eef2ff]'
                      }`}
                    >
                      {preset}x
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={qty}
                    onChange={(e) => handleQtyChange(e.target.value)}
                    className="w-[68px] px-2 py-1.5 text-center font-extrabold border-2 border-[#c7d2fe] rounded-xl text-[13px] bg-[#eef2ff]/60 text-[#0f172a] outline-none focus:border-[#4f46e5] focus:bg-white"
                  />
                </div>
                <div className="text-[11.5px] font-extrabold text-[#6d28d9] bg-[#f5f3ff] border border-[#ddd6fe] px-3 py-1.5 rounded-xl break-all">
                  {linkPreviewText}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-4">
              <div className="lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-extrabold text-[#5b21b6]">
                    Paste 10–20+ Links → Generates 1 Smart Healthy Link (1 URL per line, space,
                    comma or | separated) <span className="text-[#ef4444]">*</span>
                  </label>
                  <span
                    className={`px-3 py-1 rounded-lg text-[11px] font-extrabold border ${
                      bulkDetectedUrls.length > 0
                        ? 'bg-gradient-to-r from-[#ecfdf5] to-[#d1fae5] text-[#047857] border-[#6ee7b7]'
                        : 'bg-[#f1f5f9] text-[#64748b] border-[#e2e8f0]'
                    }`}
                  >
                    {bulkDetectedUrls.length} URL(s) detected → 1 Smart Link
                  </span>
                </div>
                <textarea
                  rows={6}
                  value={bulkUrls}
                  onChange={(e) => setBulkUrls(e.target.value)}
                  placeholder={
                    'https://your-site.com/link-1\nhttps://your-site.com/link-2\nhttps://your-site.com/link-3\n... (paste 10, 20, or more links here)'
                  }
                  className="w-full font-mono-code px-4 py-3 border-2 border-[#c4b5fd] rounded-2xl text-[13px] bg-gradient-to-br from-[#f5f3ff]/80 to-[#eef2ff]/60 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#7c3aed] focus:bg-white focus:ring-4 focus:ring-[#7c3aed]/15 transition-all"
                />
                {bulkDetectedUrls.length > 0 && (
                  <div className="mt-2 bg-gradient-to-r from-[#ecfdf5] via-[#f0f9ff] to-[#f5f3ff] border border-[#a7f3d0] text-[#065f46] px-3.5 py-2 rounded-xl text-[11.5px] font-extrabold break-all">
                    Smart Link Preview → https://search.app/?link=
                    {typeof window !== 'undefined' ? window.location.origin : ''}/
                    {customSlug.trim().replace(/[^a-zA-Z0-9-_]/g, '') || fallbackPreviewSlug}{' '}
                    (Auto-picks healthy URL from {bulkDetectedUrls.length} destination(s))
                  </div>
                )}
              </div>
              <div className="lg:col-span-4 space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-[#0369a1] mb-1">
                    Custom Code / Slug (Optional)
                  </label>
                  <input
                    type="text"
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    placeholder="e.g. smart-offer"
                    className="w-full font-mono-code px-3.5 py-2.5 border-2 border-[#bae6fd] rounded-xl text-[13px] font-medium bg-[#f0f9ff]/75 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#0284c7] focus:bg-white focus:ring-4 focus:ring-[#0284c7]/15 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-[#b45309] mb-1">
                    Batch Campaign Tag
                  </label>
                  <input
                    type="text"
                    value={bulkTag}
                    onChange={(e) => setBulkTag(e.target.value)}
                    placeholder="e.g. multi-smart"
                    className="w-full px-3.5 py-2.5 border-2 border-[#fde68a] rounded-xl text-[13px] font-medium bg-[#fffbeb]/75 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#d97706] focus:bg-white focus:ring-4 focus:ring-[#d97706]/15 transition-all"
                  />
                </div>
                <div className="bg-gradient-to-br from-[#eef2ff] via-[#f5f3ff] to-[#fdf2f8] border border-[#c4b5fd] text-[#4c1d95] px-3.5 py-3 rounded-2xl text-[11.5px] leading-relaxed shadow-sm">
                  Generates <strong>1 unified short link</strong> from all pasted URLs. Visitors
                  always open a <strong className="text-[#047857]">healthy/working</strong> URL.
                  Disabled or broken URLs appear in <strong className="text-[#dc2626]">red</strong>{' '}
                  on your dashboard so you can delete or replace them anytime.
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 items-center">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note (e.g. Campaign note)..."
              className="flex-1 min-w-[220px] px-4 py-3 border-2 border-[#fecdd3] rounded-xl text-[13px] font-medium bg-[#fff1f2]/50 text-[#0f172a] placeholder:text-[#64748b] outline-none focus:border-[#e11d48] focus:bg-white focus:ring-4 focus:ring-[#e11d48]/15 transition-all"
            />
            <button
              type="submit"
              disabled={creating || isVipLocked}
              className="py-3.5 px-7 rounded-xl font-extrabold text-[13.5px] text-white bg-gradient-to-r from-[#4f46e5] via-[#ec4899] to-[#f97316] shadow-[0_10px_24px_rgba(236,72,153,0.3)] hover:brightness-105 hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50 disabled:hover:translate-y-0 cursor-pointer"
            >
              {isVipLocked ? '🔒 VIP Expired — Unlock in Plans' : createBtnLabel}
            </button>
          </div>
        </div>
      </form>

      {/* REAL VISITOR ANALYTICS: 7-DAY CLICK CHART + DEVICE & COUNTRY BREAKDOWN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-[22px]">
        <div className="lg:col-span-7 bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-[16px] font-black text-[#0f172a]">
                📊 7-Day Real Click Analytics
              </h3>
              <p className="text-[11px] text-[#64748b]">
                Daily redirect volume across your active short links
              </p>
            </div>
            <span className="bg-[#f5f3ff] text-[#6d28d9] border border-[#e9d5ff] px-2.5 py-1 rounded-full text-[10.5px] font-extrabold">
              Last 7 Days:{' '}
              {(analytics.last7Days || []).reduce((s, d) => s + (d.clicks || 0), 0)} clicks
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 420 150"
              className="w-full min-w-[300px] h-[165px]"
              role="img"
              aria-label="Last 7 days click chart"
            >
              <defs>
                <linearGradient id="lpBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#9333ea" />
                  <stop offset="100%" stopColor="#ec4899" />
                </linearGradient>
              </defs>
              <line x1="12" y1="115" x2="408" y2="115" stroke="#e2e8f0" strokeWidth="1.5" />
              {(analytics.last7Days || []).map((pt, idx) => {
                const slotW = 400 / 7;
                const barW = 28;
                const x = 14 + idx * slotW + (slotW - barW) / 2;
                const ratio = pt.clicks > 0 ? Math.max(0.08, pt.clicks / maxDayClicks) : 0.04;
                const barH = Math.round(ratio * 84);
                const y = 115 - barH;
                return (
                  <g key={pt.date}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx="6"
                      fill={pt.clicks > 0 ? 'url(#lpBarGrad)' : '#e2e8f0'}
                    />
                    <text
                      x={x + barW / 2}
                      y={Math.max(14, y - 6)}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="800"
                      fill={pt.clicks > 0 ? '#0f172a' : '#94a3b8'}
                    >
                      {pt.clicks}
                    </text>
                    <text
                      x={x + barW / 2}
                      y="134"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#64748b"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-[16px] font-black text-[#0f172a] mb-1">
              📱 Device &amp; 🌍 Top Countries
            </h3>
            <p className="text-[11px] text-[#64748b] mb-3">
              Live User-Agent &amp; IP/Header visitor detection
            </p>

            {/* Device split */}
            <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-2xl p-3.5 mb-3">
              <div className="flex justify-between text-[11.5px] font-extrabold mb-2">
                <span className="text-[#7c3aed]">
                  📱 Mobile: {analytics.devices?.mobile || 0} ({mobilePct}%)
                </span>
                <span className="text-[#059669]">
                  🖥 Desktop: {analytics.devices?.desktop || 0} ({desktopPct}%)
                </span>
              </div>
              <svg viewBox="0 0 300 12" className="w-full h-3 rounded-full overflow-hidden">
                <rect x="0" y="0" width="300" height="12" rx="6" fill="#e2e8f0" />
                {totalDeviceClicks > 0 && (
                  <>
                    <rect
                      x="0"
                      y="0"
                      width={Math.round((mobilePct / 100) * 300)}
                      height="12"
                      fill="#7c3aed"
                    />
                    <rect
                      x={Math.round((mobilePct / 100) * 300)}
                      y="0"
                      width={300 - Math.round((mobilePct / 100) * 300)}
                      height="12"
                      fill="#10b981"
                    />
                  </>
                )}
              </svg>
            </div>
          </div>

          {/* Country list */}
          <div>
            <div className="text-[11px] font-extrabold uppercase text-[#64748b] mb-2">
              Top Visitor Locations
            </div>
            {(analytics.topCountries || []).length === 0 ? (
              <div className="text-xs text-[#94a3b8] bg-[#f8fafc] border border-dashed border-[#cbd5e1] rounded-xl p-3 text-center">
                No visitor traffic recorded yet. Open any short link to see real Geo &amp; Device
                stats.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {analytics.topCountries.map((c) => (
                  <span
                    key={c.country}
                    className="inline-flex items-center gap-1.5 bg-[#f8fafc] border border-[#e2e8f0] px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold text-[#0f172a]"
                  >
                    <span>{c.country}</span>
                    <span className="bg-[#f3e8ff] text-[#6d28d9] px-1.5 py-0.5 rounded-md text-[10px] font-black">
                      {c.clicks}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BROKEN DESTINATION URL ALERT */}
      {brokenLinksList.length > 0 && (
        <div className="bg-[#fef2f2] border border-[#fca5a5] rounded-[20px] p-4 mb-[22px] shadow-[0_6px_16px_rgba(220,38,38,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#dc2626] text-white font-black text-xs flex items-center justify-center">
                !
              </span>
              <div>
                <div className="text-[14px] font-black text-[#991b1b]">
                  ⚠ {brokenLinksList.length} Link(s) Have Broken / Disabled Destination URLs
                </div>
                <div className="text-[11px] text-[#b91c1c]">
                  Visitors are automatically redirected to working backup URLs. Click Edit &amp;
                  Replace to fix any broken URL.
                </div>
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            {brokenLinksList.map((bl) => (
              <div
                key={bl.id}
                className="bg-white/90 border border-[#fecaca] rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-mono-code font-bold text-[#6d28d9] mr-2">
                    /{bl.shortKey}
                  </span>
                  <span className="text-[#dc2626] font-bold">
                    Broken: {(bl.brokenUrls || []).join(', ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onEditItem(bl)}
                  className="px-3 py-1.5 rounded-lg bg-[#dc2626] text-white font-extrabold text-[11px] cursor-pointer hover:opacity-90 whitespace-nowrap"
                >
                  Replace Broken URL
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GENERATED LINKS TABLE CARD */}
      <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] mb-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-[17px] font-black text-[#0f172a]">Your Generated Links</h3>
            <p className="text-[11.5px] text-[#64748b]">
              Showing {filteredLinks.length} of {myLinks.length} links • Link Rotate:{' '}
              {rotateEnabled ? 'ROTATING ON' : 'ROTATING OFF'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <button
              type="button"
              disabled={checkingAll || myLinks.length === 0}
              onClick={() => void handleRunCheckAll()}
              className="px-3 py-2 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] font-extrabold text-[11px] hover:bg-[#e0f2fe] disabled:opacity-50 cursor-pointer"
            >
              {checkingAll ? 'Checking All...' : '🔍 Check All Health'}
            </button>
            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as LinkFilter)}
              className="px-3.5 py-2 border border-[#cbd5e1] rounded-xl text-[13px] font-bold bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            >
              <option value="ALL">All Links ({myLinks.length})</option>
              <option value="BROKEN">Has Broken / Disabled ({brokenLinksList.length})</option>
              <option value="ROTATING">Rotating Only</option>
              <option value="HIGH">10+ Clicks</option>
            </select>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search link, tag..."
              className="w-[190px] px-3.5 py-2 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            />
            <button
              type="button"
              onClick={() => handleExport('txt')}
              className="px-2.5 py-2 rounded-lg border border-[#7c3aed] bg-[#7c3aed] text-white font-bold text-[11px] hover:opacity-90 cursor-pointer"
            >
              TXT
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="px-2.5 py-2 rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] text-[#047857] font-bold text-[11px] hover:bg-[#d1fae5] cursor-pointer"
            >
              CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#f1f5f9] rounded-2xl">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Generated Link &amp; Main Destination
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Rotate Status
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Campaign Tag
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Your Clicks
                </th>
                <th className="text-left px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Status
                </th>
                <th className="text-right px-3.5 py-3 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredLinks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center p-8 text-[#94a3b8]">
                    <strong>No links found</strong>
                    <br />
                    <span className="text-[11px]">
                      Enter a main destination URL above to create a working redirect link.
                    </span>
                  </td>
                </tr>
              ) : (
                filteredLinks.map((item) => {
                  const isRot = rotateEnabled && item.rotateItem !== false;
                  const poolCount =
                    item.urlPool && item.urlPool.length > 0 ? item.urlPool.length : 1;
                  const brokenList = Array.isArray(item.brokenUrls) ? item.brokenUrls : [];
                  const hasBroken = brokenList.length > 0;
                  return (
                    <tr
                      key={item.id}
                      className={`border-b border-[#f1f5f9] last:border-b-0 ${
                        hasBroken ? 'bg-[#fef2f2]/35' : ''
                      }`}
                    >
                      <td className="px-3.5 py-3 max-w-[360px] align-middle">
                        <a
                          href={item.shortUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono-code font-bold text-[#6d28d9] text-xs break-all no-underline hover:underline"
                        >
                          {item.shortUrl}
                        </a>
                        <div className="font-mono-code text-[11px] text-[#475569] mt-0.5 break-all">
                          Main Hit: {item.destinationUrl}
                        </div>
                        <div className="text-[10px] text-[#94a3b8] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>
                            Pool: {poolCount} URL(s) • {Math.max(0, poolCount - brokenList.length)} Healthy • {fmtDate(item.createdAt)}
                          </span>
                          {hasBroken && (
                            <span className="bg-[#fee2e2] text-[#dc2626] border border-[#fecaca] px-1.5 py-0.5 rounded-md font-extrabold">
                              ⚠ {brokenList.length} Disabled / Broken
                            </span>
                          )}
                        </div>
                        {hasBroken && (
                          <div className="mt-1.5 space-y-1">
                            {brokenList.map((bUrl) => (
                              <div
                                key={bUrl}
                                className="bg-[#fef2f2] border border-[#f87171] rounded-lg px-2 py-1 text-[10.5px] font-mono-code font-bold text-[#dc2626] break-all flex items-center justify-between gap-2"
                              >
                                <span>
                                  ✕ {bUrl} ({item.urlHealth?.[bUrl]?.reason || 'Disabled / Broken'})
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 align-middle">
                        <button
                          type="button"
                          onClick={() => void onToggleItemRotate(item.id)}
                          className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer whitespace-nowrap ${
                            isRot
                              ? 'bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]'
                              : 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]'
                          }`}
                        >
                          {isRot ? '🔄 ROTATING ON' : '⏸ ROTATING OFF'}
                        </button>
                      </td>
                      <td className="px-3.5 py-3 align-middle">
                        <span className="bg-[#f1f5f9] text-[#334155] px-2 py-1 rounded-lg text-[10.5px] font-bold">
                          #{item.campaignTag || 'general'}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 align-middle">
                        <div className="text-sm font-black text-[#0f172a]">{item.clicks || 0}</div>
                        {item.lastCountry && (
                          <div className="text-[10px] text-[#64748b]">{item.lastCountry}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 align-middle">
                        {hasBroken ? (
                          <span className="bg-[#fef2f2] text-[#dc2626] border border-[#fecaca] px-2.5 py-1 rounded-full text-[10px] font-extrabold whitespace-nowrap">
                            ● FAILOVER ({brokenList.length} BAD)
                          </span>
                        ) : (
                          <span className="bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] px-2.5 py-1 rounded-full text-[10px] font-extrabold whitespace-nowrap">
                            ● {item.status || 'ACTIVE'}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 align-middle text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onCopy(item.shortUrl)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#7c3aed] bg-[#7c3aed] text-white font-bold text-[11px] mr-1 cursor-pointer hover:opacity-90"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          disabled={checkingLinkId === item.id}
                          onClick={() => void handleRunHealthCheck(item.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] font-bold text-[11px] mr-1 cursor-pointer hover:bg-[#e0f2fe] disabled:opacity-60"
                        >
                          {checkingLinkId === item.id ? 'Checking...' : 'Check'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onHitMain(item.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#fed7aa] bg-[#fff7ed] text-[#c2410c] font-bold text-[11px] mr-1 cursor-pointer hover:bg-[#ffedd5]"
                        >
                          Hit Main
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] mr-1 cursor-pointer ${
                            hasBroken
                              ? 'border-[#dc2626] bg-[#dc2626] text-white hover:opacity-90'
                              : 'border-[#cbd5e1] bg-white text-[#1e293b] hover:bg-[#f1f5f9]'
                          }`}
                        >
                          {hasBroken ? 'Replace Broken' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteItem(item.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#dc2626] font-bold text-[11px] cursor-pointer hover:bg-[#fee2e2]"
                        >
                          Del
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* LIVE TRAFFIC ACTIVITY LOG (FEATURE 6) */}
      <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] mb-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h3 className="text-[17px] font-black text-[#0f172a]">
              ⚡ Live Traffic Activity Log (Recent Hits)
            </h3>
            <p className="text-xs text-[#64748b]">
              Real-time log of latest clicks showing Country, Device, Target URL &amp; Failover
              status
            </p>
          </div>
          <span className="bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] px-2.5 py-1 rounded-full text-[10.5px] font-extrabold">
            ● {recentHits.length} Recent Hit(s)
          </span>
        </div>

        {recentHits.length === 0 ? (
          <div className="text-xs text-[#94a3b8] bg-[#f8fafc] border border-dashed border-[#cbd5e1] rounded-2xl p-6 text-center">
            No live visitor clicks logged yet. Share or test any link to see real-time hit logs.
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
                    Short Link
                  </th>
                  <th className="text-left px-3.5 py-2.5 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                    Country &amp; Device
                  </th>
                  <th className="text-left px-3.5 py-2.5 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                    Routed Destination
                  </th>
                  <th className="text-right px-3.5 py-2.5 bg-[#f8fafc] text-[#64748b] text-[10.5px] font-extrabold uppercase border-b border-[#e2e8f0]">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentHits.map((hit) => (
                  <tr key={hit.id} className="border-b border-[#f1f5f9] last:border-b-0">
                    <td className="px-3.5 py-2.5 text-[#64748b] whitespace-nowrap">
                      {new Date(hit.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono-code font-bold text-[#6d28d9] whitespace-nowrap">
                      /{hit.shortKey}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="font-bold text-[#0f172a] mr-1.5">{hit.country}</span>
                      <span className="bg-[#f1f5f9] text-[#475569] px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase">
                        {hit.device === 'mobile' ? '📱 Mobile' : '🖥 Desktop'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono-code text-[11px] text-[#334155] max-w-[300px] truncate">
                      {hit.targetUrl}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      {hit.failoverUsed ? (
                        <span className="bg-[#fffbeb] text-[#b45309] border border-[#fde68a] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                          ⚡ Failover Switch
                        </span>
                      ) : (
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
    </div>
  );
};
