import { Image as ImageIcon, Lock, UploadCloud, X } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import {
  buildFormattedLinkPreview,
  daysLeft,
  doesLinkFormatSupportCustomImage,
  fmtDate,
  getDomainFormatBadgeLabel,
  parseMultiUrls,
  parseUrlPool,
  randId,
  resolveMainHitUrl,
  todayKey,
} from '../../linkpro/storage';
import type {
  DeviceRedirectRules,
  DomainLinkFormat,
  GeneratorMode,
  GeoRedirectRule,
  LinkFilter,
  LinkProAnalytics,
  LinkProBrandSecurityConfig,
  LinkProCustomDomain,
  LinkProHitLog,
  LinkProLink,
  LinkProUser,
  RouteMode,
  UtmConfig,
} from '../../linkpro/types';
import { DEFAULT_UTM_CONFIG, TargetingRulesPanel } from './TargetingRulesPanel';

interface LinkStudioTabProps {
  user: LinkProUser;
  links: LinkProLink[];
  customDomains: LinkProCustomDomain[];
  brandSecurity?: LinkProBrandSecurityConfig;
  analytics: LinkProAnalytics;
  recentHits: LinkProHitLog[];
  rotateEnabled: boolean;
  onToggleGlobalRotate: () => void | Promise<void>;
  onGoToPlans: () => void;
  onGoToTeamDomains: () => void;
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
    customDomain?: string;
    autoRotateDomain?: boolean;
    freshSubdomainPerLink?: boolean;
    naturalBlogSlug?: boolean;
    deepNewsPath?: boolean;
    outputFormat?: DomainLinkFormat;
    urlWeights?: Record<string, number>;
    geoRules?: GeoRedirectRule[];
    deviceRules?: DeviceRedirectRules;
    blockBots?: boolean;
    fbBridgeEnabled?: boolean;
    inAppBreakout?: boolean;
    isImageCard?: boolean;
    utmConfig?: UtmConfig;
    botRedirectUrl?: string;
    ogTitle?: string;
    ogDescription?: string;
    ogImage?: string;
  }) => Promise<boolean>;
  onUploadImage?: (file: File) => Promise<string | null>;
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
  customDomains,
  brandSecurity,
  analytics,
  recentHits,
  rotateEnabled,
  onToggleGlobalRotate,
  onGoToPlans,
  onGoToTeamDomains,
  onCreateLinks,
  onUploadImage,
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
  const [selectedDomain, setSelectedDomain] = useState('');
  const [domainDirty, setDomainDirty] = useState(false);
  const [urlWeights, setUrlWeights] = useState<Record<string, number>>({});
  const [showWeights, setShowWeights] = useState(false);
  const [geoRules, setGeoRules] = useState<GeoRedirectRule[]>([]);
  const [deviceRules, setDeviceRules] = useState<DeviceRedirectRules>({});
  const [blockBots, setBlockBots] = useState(true);
  const [fbBridgeEnabled, setFbBridgeEnabled] = useState(false);
  const [inAppBreakout, setInAppBreakout] = useState(false);
  const [utmConfig, setUtmConfig] = useState<UtmConfig>(DEFAULT_UTM_CONFIG);
  const [botRedirectUrl, setBotRedirectUrl] = useState('');
  const [ogTitle, setOgTitle] = useState('');
  const [ogDescription, setOgDescription] = useState('');
  const [ogImage, setOgImage] = useState('');
  const [uploadingCardImg, setUploadingCardImg] = useState(false);
  const studioImgInputRef = useRef<HTMLInputElement | null>(null);
  const [freshSubdomainPerLink, setFreshSubdomainPerLink] = useState(false);
  const [slugStyle, setSlugStyle] = useState<'deep_news' | 'blog' | 'short'>('deep_news');
  const [showTargeting, setShowTargeting] = useState(false);
  const [selectedDropdownId, setSelectedDropdownId] = useState('');
  const [filterMode, setFilterMode] = useState<LinkFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [checkingLinkId, setCheckingLinkId] = useState<string | null>(null);
  const [checkingAll, setCheckingAll] = useState(false);
  const [fallbackPreviewSlug] = useState(() => randId(7));

  const handleStudioImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (isImageLockedByFormat) {
      onShowToast('Image upload is locked for Search.app, Google Redirect, and Auto-Mix. Switch to Direct, Share.google, or Translate.', true);
      return;
    }
    if (!file || !onUploadImage || uploadingCardImg) return;
    setUploadingCardImg(true);
    try {
      const uploaded = await onUploadImage(file);
      if (uploaded) {
        setOgImage(uploaded);
      }
    } finally {
      setUploadingCardImg(false);
    }
  };
  type LinkStudioOutputMode =
    | 'auto'
    | 'auto_mix'
    | 'share_google'
    | 'search_app'
    | 'google_translate_auto'
    | 'google_translate'
    | 'google_url'
    | 'direct';
  const [linkFormatMode, setLinkFormatMode] = useState<LinkStudioOutputMode>(() => {
    try {
      const saved =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('linkpro_output_format_v3')
          : null;
      if (
        saved === 'auto' ||
        saved === 'auto_mix' ||
        saved === 'share_google' ||
        saved === 'search_app' ||
        saved === 'google_translate_auto' ||
        saved === 'google_translate' ||
        saved === 'google_url' ||
        saved === 'direct'
      ) {
        return saved;
      }
      return 'auto';
    } catch {
      return 'auto';
    }
  });

  const handleChangeLinkFormat = (next: LinkStudioOutputMode) => {
    setLinkFormatMode(next);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('linkpro_output_format_v3', next);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const getPrimaryShareUrl = (item: LinkProLink): string => {
    const hasImg = Boolean(item.isImageCard || item.ogImage?.trim());
    if (
      hasImg &&
      (linkFormatMode === 'auto' ||
        linkFormatMode === 'auto_mix' ||
        linkFormatMode === 'google_url')
    ) {
      if (linkFormatMode === 'google_url' || linkFormatMode === 'auto_mix') {
        return item.directUrl || item.shortUrl;
      }
      if (
        !item.domainFormat ||
        item.domainFormat === 'direct' ||
        item.domainFormat === 'auto_mix' ||
        item.domainFormat === 'google_url'
      ) {
        return item.directUrl || item.shortUrl;
      }
    }
    if (linkFormatMode === 'direct') return item.directUrl || item.shortUrl;
    if (linkFormatMode === 'share_google') return item.shareGoogleUrl || item.shortUrl;
    if (linkFormatMode === 'search_app') return item.searchAppUrl || item.shortUrl;
    if (linkFormatMode === 'google_translate') return item.translateUrl || item.shortUrl;
    if (linkFormatMode === 'google_translate_auto') {
      return item.translateAutoUrl || item.translateUrl || item.shortUrl;
    }
    if (linkFormatMode === 'google_url') return item.googleUrl || item.shortUrl;
    return item.shortUrl;
  };

  const getAltShareUrl = (item: LinkProLink): string => {
    if (linkFormatMode === 'direct') return item.shortUrl;
    return item.directUrl || item.shortUrl;
  };

  const workspaceEmail = (user.workspaceOwnerEmail || user.email).toLowerCase();
  const canCreateLinks = user.teamPermissions?.canCreateLinks !== false;
  const canDeleteLinks = user.teamPermissions?.canDeleteLinks !== false;

  const disallowHostDomain = brandSecurity?.disallowHostDomainForLinks !== false;

  const usableDomains = useMemo(() => {
    const healthy = customDomains.filter((d) => d.dnsStatus !== 'error');
    return healthy.length > 0 ? healthy : customDomains;
  }, [customDomains]);

  const defaultWorkspaceDomain = useMemo(() => {
    if (usableDomains.length >= 2) return '__auto__';
    const wsDefault = usableDomains.find((d) => !d.isGlobal && d.isDefault);
    if (wsDefault) return wsDefault.effectiveDomain || wsDefault.domain;
    const globalDefault = usableDomains.find((d) => d.isGlobal && d.isDefault);
    if (globalDefault) return globalDefault.effectiveDomain || globalDefault.domain;
    if (disallowHostDomain) {
      const first = usableDomains[0];
      return first ? first.effectiveDomain || first.domain : '';
    }
    return '';
  }, [usableDomains, disallowHostDomain]);

  const effectiveDomain = useMemo(() => {
    const chosen = domainDirty ? selectedDomain : defaultWorkspaceDomain;
    if (!chosen) return defaultWorkspaceDomain;
    if (chosen === '__auto__' && customDomains.length > 0) return '__auto__';
    return customDomains.some((d) => (d.effectiveDomain || d.domain) === chosen)
      ? chosen
      : defaultWorkspaceDomain;
  }, [domainDirty, selectedDomain, defaultWorkspaceDomain, customDomains]);

  const myLinks = useMemo(
    () =>
      links
        .filter((l) => (l.workspaceOwner || l.userEmail).toLowerCase() === workspaceEmail)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [links, workspaceEmail]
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
        (l.directUrl && l.directUrl.toLowerCase().includes(q)) ||
        (l.destinationUrl && l.destinationUrl.toLowerCase().includes(q)) ||
        (l.campaignTag && l.campaignTag.toLowerCase().includes(q)) ||
        (l.shortKey && l.shortKey.toLowerCase().includes(q)) ||
        (l.customDomain && l.customDomain.toLowerCase().includes(q));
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
  const singlePoolUrls = useMemo(() => parseUrlPool(destUrl), [destUrl]);
  const weightPoolUrls = genMode === 'bulk' ? bulkDetectedUrls : singlePoolUrls;

  const previewBaseOrigin = useMemo(() => {
    if (effectiveDomain === '__auto__') {
      const first = usableDomains[0];
      const host = first ? first.effectiveDomain || first.domain : '';
      return host ? `https://${host}` : typeof window !== 'undefined' ? window.location.origin : '';
    }
    return effectiveDomain
      ? `https://${effectiveDomain}`
      : typeof window !== 'undefined'
      ? window.location.origin
      : '';
  }, [effectiveDomain, usableDomains]);

  const previewSlugExample = useMemo(() => {
    const cleanCustom = customSlug
      .trim()
      .split('/')
      .map((s) => s.replace(/[^a-zA-Z0-9-_]/g, ''))
      .filter(Boolean)
      .join('/');
    if (cleanCustom) return cleanCustom;
    if (slugStyle === 'deep_news') return 'news/2026/12/daily-guide-insights-a8k2';
    if (slugStyle === 'blog') return 'daily-guide-insights-a8k2';
    return fallbackPreviewSlug;
  }, [customSlug, slugStyle, fallbackPreviewSlug]);

  const activePreviewDomainRecord = useMemo(() => {
    if (effectiveDomain === '__auto__') return usableDomains[0];
    if (effectiveDomain) {
      return customDomains.find((d) => (d.effectiveDomain || d.domain) === effectiveDomain);
    }
    return usableDomains.find((d) => d.isDefault) || usableDomains[0];
  }, [effectiveDomain, usableDomains, customDomains]);

  const resolvedStudioFormat: DomainLinkFormat =
    linkFormatMode === 'auto'
      ? activePreviewDomainRecord?.linkFormat || 'direct'
      : linkFormatMode;

  const isImageLockedByFormat = !doesLinkFormatSupportCustomImage(resolvedStudioFormat);
  const imageLockReason = isImageLockedByFormat
    ? `Image is locked for ${getDomainFormatBadgeLabel(resolvedStudioFormat)} because Google shows a Redirect Notice page without image previews. Switch to ⚡ Direct, 🔗 Share.google, 🔍 Search.app, or 🌐 Translate to attach an image.`
    : '';

  const linkPreviewText = useMemo(() => {
    if (disallowHostDomain && !effectiveDomain) {
      return '⚠ Hosting domain is blocked — Admin must add Global Custom Domains first (or add one in Team & Domains).';
    }
    if (!singlePoolUrls.length) {
      return effectiveDomain === '__auto__' && customDomains.length >= 2
        ? `Link Preview → Auto-Rotating across ${customDomains.length} custom domains (each uses its configured format)`
        : 'Link Preview → Enter a Main URL above';
    }
    const slug = previewSlugExample;
    const target = resolveMainHitUrl(singlePoolUrls, routeMode, slug, 0, rotateEnabled);
    const directPreview = `${previewBaseOrigin}/${slug}`;
    const hasImg = !isImageLockedByFormat && Boolean(ogImage.trim());
    const domFmt: DomainLinkFormat =
      activePreviewDomainRecord?.linkFormat || 'direct';
    const domTag =
      hasImg && domFmt === 'direct'
        ? false
        : activePreviewDomainRecord?.appendQueryTag !== undefined
        ? Boolean(activePreviewDomainRecord.appendQueryTag)
        : domFmt !== 'direct';
    const effectiveFmt: DomainLinkFormat =
      linkFormatMode === 'auto' ? domFmt : linkFormatMode;
    const previewLink = buildFormattedLinkPreview(
      directPreview,
      slug,
      effectiveFmt,
      linkFormatMode === 'auto' ? domTag : effectiveFmt !== 'direct',
      'HTTZ2F',
      activePreviewDomainRecord?.customPrefix
    );
    const rotateNote =
      effectiveDomain === '__auto__' && customDomains.length >= 2
        ? ` [Auto-Rotating ${customDomains.length} Domains]`
        : '';
    return `Working ${getDomainFormatBadgeLabel(effectiveFmt)}${rotateNote} → ${previewLink} (Main: ${target})`;
  }, [
    singlePoolUrls,
    previewSlugExample,
    routeMode,
    rotateEnabled,
    previewBaseOrigin,
    disallowHostDomain,
    effectiveDomain,
    linkFormatMode,
    customDomains.length,
    activePreviewDomainRecord,
    ogImage,
    isImageLockedByFormat,
  ]);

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

  const handleEqualizeWeights = () => {
    if (!weightPoolUrls.length) return;
    const base = Math.max(1, Math.floor(100 / weightPoolUrls.length));
    let rem = Math.max(0, 100 - base * weightPoolUrls.length);
    const next: Record<string, number> = {};
    for (const u of weightPoolUrls) {
      const extra = rem > 0 ? 1 : 0;
      if (rem > 0) rem -= 1;
      next[u] = base + extra;
    }
    setUrlWeights(next);
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateLinks) {
      onShowToast('Your team role does not have permission to create links.', true);
      return;
    }
    if (isVipLocked) {
      onShowToast('Active VIP subscription required! Redeem a VIP code to unlock link creation.', true);
      onGoToPlans();
      return;
    }
    if (creating) return;

    const cleanWeights: Record<string, number> = {};
    if (weightPoolUrls.length >= 2 && (showWeights || Object.keys(urlWeights).length > 0)) {
      const defW = Math.max(1, Math.round(100 / weightPoolUrls.length));
      for (const u of weightPoolUrls) {
        const w = Number(urlWeights[u]);
        cleanWeights[u] = Number.isFinite(w) && w > 0 ? Math.min(1000, Math.round(w)) : defW;
      }
    }

    setCreating(true);
    try {
      const autoRot = effectiveDomain === '__auto__';
      const hasAttachedImg = !isImageLockedByFormat && Boolean(ogImage.trim());
      const submittedFormat =
        linkFormatMode === 'auto'
          ? hasAttachedImg
            ? 'direct'
            : undefined
          : hasAttachedImg && linkFormatMode === 'auto_mix'
          ? 'direct'
          : linkFormatMode;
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
        customDomain: autoRot ? undefined : effectiveDomain || undefined,
        autoRotateDomain: autoRot,
        freshSubdomainPerLink,
        naturalBlogSlug: slugStyle === 'blog',
        deepNewsPath: slugStyle === 'deep_news',
        outputFormat: submittedFormat,
        urlWeights: Object.keys(cleanWeights).length > 0 ? cleanWeights : undefined,
        geoRules,
        deviceRules,
        blockBots,
        fbBridgeEnabled,
        inAppBreakout,
        isImageCard: hasAttachedImg || undefined,
        utmConfig,
        botRedirectUrl,
        ogTitle: isImageLockedByFormat ? '' : ogTitle,
        ogDescription: isImageLockedByFormat ? '' : ogDescription,
        ogImage: isImageLockedByFormat ? '' : ogImage,
      });
      if (ok) {
        setDestUrl('');
        setBulkUrls('');
        setCustomSlug('');
        setNote('');
        setQty(1);
        setUrlWeights({});
        setShowWeights(false);
        setGeoRules([]);
        setDeviceRules({});
        setBlockBots(true);
        setFbBridgeEnabled(false);
        setInAppBreakout(false);
        setUtmConfig({ ...DEFAULT_UTM_CONFIG });
        setBotRedirectUrl('');
        setOgTitle('');
        setOgDescription('');
        setOgImage('');
        setShowTargeting(false);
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
    if (act === 'copy') onCopy(getPrimaryShareUrl(item));
    else if (act === 'open') void onHitMain(item.id);
    else if (act === 'rotate') void onToggleItemRotate(item.id);
    else if (act === 'delete') {
      if (!canDeleteLinks) {
        onShowToast('Your team role does not allow deleting links.', true);
        return;
      }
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
      const header =
        'Primary Link,Direct Link (FB Fast),Share.google Wrapper,Search.app Wrapper,Google Translate (sl=auto),Google Translate (?u=),Google Redirect,Main Destination URL,Campaign Tag,Clicks,Status,Created Date';
      const rows = filteredLinks.map(
        (r) =>
          `"${getPrimaryShareUrl(r)}","${r.directUrl || r.shortUrl}","${r.shareGoogleUrl || r.shortUrl}","${r.searchAppUrl || r.shortUrl}","${r.translateAutoUrl || r.translateUrl || r.shortUrl}","${r.translateUrl || r.shortUrl}","${r.googleUrl || r.shortUrl}","${r.destinationUrl}","${r.campaignTag || 'general'}",${r.clicks || 0},"${r.status}","${fmtDate(r.createdAt)}"`
      );
      out = [header, ...rows].join('\n');
      mime = 'text/csv;charset=utf-8';
    } else {
      out = filteredLinks
        .map((r) => `${getPrimaryShareUrl(r)} -> ${r.destinationUrl}`)
        .join('\n');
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
        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.3)] bg-gradient-to-br from-[#7e22ce] via-[#6d28d9] to-[#4f46e5] border border-purple-500/20">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Today Clicks</span>
            <span>↗</span>
          </div>
          <div className="text-[28px] font-black leading-[1.15] tabular-nums">{stats.todayClicks}</div>
          <div className="text-[11px] opacity-85 mt-2">Your link clicks today</div>
        </div>

        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.3)] bg-gradient-to-br from-[#d97706] via-[#ea580c] to-[#dc2626] border border-orange-500/20">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Total Clicks</span>
            <span>✦</span>
          </div>
          <div className="text-[28px] font-black leading-[1.15] tabular-nums">{stats.totalClicks}</div>
          <div className="text-[11px] opacity-85 mt-2">All-time link clicks</div>
        </div>

        <div className="rounded-[18px] p-5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.3)] bg-gradient-to-br from-[#047857] via-[#059669] to-[#10b981] border border-emerald-500/20">
          <div className="text-xs font-bold opacity-90 mb-2 flex justify-between">
            <span>Rotate Status</span>
            <span>🔄</span>
          </div>
          <div className="text-xl font-black leading-[1.4]">
            {rotateEnabled ? 'ROTATING ON' : 'ROTATING OFF'}
          </div>
          <div className="text-[11px] opacity-85 mt-2">Top Geo: {topGeo}</div>
        </div>

        <div className="rounded-[18px] p-5 bg-[#0f172a] text-slate-100 border border-slate-800 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
          <div className="text-xs font-bold text-slate-400 mb-2 flex justify-between">
            <span>Account Status</span>
            <span>👑</span>
          </div>
          <div
            className={`text-[18px] font-black ${
              isVipLocked ? 'text-red-400' : 'text-slate-50'
            }`}
          >
            {user.role === 'admin'
              ? 'VIP Admin'
              : isVipLocked
              ? 'Subscription Required'
              : `VIP (${dLeft}d Left)`}
          </div>
          <div className="text-[11px] text-slate-400 mt-2 flex justify-between items-center">
            <span className="truncate mr-2">{user.planName}</span>
            <button
              type="button"
              onClick={onGoToPlans}
              className="bg-transparent border-none text-indigo-400 font-extrabold text-[11px] cursor-pointer whitespace-nowrap hover:underline"
            >
              Redeem Code →
            </button>
          </div>
        </div>
      </div>

      {/* VIP EXPIRY LOCK BANNER */}
      {isVipLocked && (
        <div className="bg-red-950/45 border border-red-800/80 rounded-[20px] p-5 mb-[22px] flex flex-wrap items-center justify-between gap-4 shadow-[0_6px_18px_rgba(0,0,0,0.35)]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white font-black flex items-center justify-center shrink-0">
              🔒
            </div>
            <div>
              <div className="text-[15px] font-black text-red-200">
                VIP Subscription Required — Link Studio Locked
              </div>
              <p className="text-xs text-red-300/90 mt-0.5 leading-relaxed">
                Paid VIP membership is required to create or edit links (0 days remaining). Existing
                links continue redirecting normally. Redeem an Admin VIP voucher code to unlock
                immediately.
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
        className={`overflow-hidden bg-[#0f172a] border border-slate-800 rounded-[24px] mb-[22px] shadow-[0_14px_38px_rgba(0,0,0,0.35)] ${
          isVipLocked ? 'opacity-75' : ''
        }`}
      >
        {/* Top Colorful Prism Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#4f46e5] via-[#ec4899] via-[#f97316] to-[#10b981]" />

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGenMode('bulk')}
                className={`px-4 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer transition-all duration-200 ${
                  genMode === 'bulk'
                    ? 'bg-gradient-to-r from-[#7c3aed] via-[#ec4899] to-[#f97316] text-white shadow-[0_8px_18px_rgba(236,72,153,0.28)]'
                    : 'bg-[#0b1120] border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                Multi-Link (10–40+) → 1 Smart Link
              </button>
              <button
                type="button"
                onClick={() => setGenMode('single')}
                className={`px-4 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer transition-all duration-200 ${
                  genMode === 'single'
                    ? 'bg-gradient-to-r from-[#4f46e5] via-[#0284c7] to-[#06b6d4] text-white shadow-[0_8px_18px_rgba(79,70,229,0.28)]'
                    : 'bg-[#0b1120] border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                + Single Link
              </button>
              <button
                type="button"
                onClick={() => void onToggleGlobalRotate()}
                className={`px-3.5 py-2 rounded-xl font-extrabold text-[11px] border cursor-pointer transition-colors ${
                  rotateEnabled
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70 hover:bg-emerald-900/60'
                    : 'bg-amber-950/60 text-amber-300 border-amber-700/70 hover:bg-amber-900/60'
                }`}
              >
                {rotateEnabled ? '🔄 Link Rotate: ON' : '⏸ Link Rotate: OFF'}
              </button>
              <div
                className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-800 bg-[#0b1120] p-0.5"
                title="Choose output format: Domain Default, Auto-Mix Rotation, Share.google, Search.app, Google Translate, Google Redirect, or Direct"
              >
                {(
                  [
                    { id: 'auto', label: '✨ Domain Format', active: 'bg-[#4f46e5]' },
                    { id: 'auto_mix', label: '🎲 Auto-Mix', active: 'bg-[#db2777]' },
                    { id: 'share_google', label: '🔗 Share.google', active: 'bg-[#0d9488]' },
                    { id: 'search_app', label: '🔍 Search.app', active: 'bg-[#7c3aed]' },
                    { id: 'google_translate_auto', label: '🌐 Translate (sl=auto)', active: 'bg-[#0284c7]' },
                    { id: 'google_translate', label: '🌐 Translate (?u=)', active: 'bg-[#0369a1]' },
                    { id: 'google_url', label: '🔗 Google Redirect (Notice)', active: 'bg-[#d97706]' },
                    { id: 'direct', label: '⚡ Direct', active: 'bg-[#059669]' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeLinkFormat(opt.id)}
                    className={`px-2 py-1.5 rounded-lg text-[10.5px] font-extrabold cursor-pointer transition-all ${
                      linkFormatMode === opt.id
                        ? `${opt.active} text-white shadow-sm`
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {linkFormatMode === 'google_url' && (
              <div className="w-full px-3.5 py-2 rounded-xl border border-amber-800/80 bg-amber-950/50 text-amber-200 text-[11px] font-semibold">
                ⚠️ Google shows a &quot;Redirect Notice&quot; page on google.com/url?q= links that external websites cannot skip. Use ⚡ Direct, 🔗 Share.google, or 🔍 Search.app for automatic redirect.
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-extrabold text-indigo-300">Domain:</span>
              <select
                value={effectiveDomain}
                onChange={(e) => {
                  setSelectedDomain(e.target.value);
                  setDomainDirty(true);
                }}
                className="min-w-[190px] px-3 py-2.5 border border-emerald-700/60 rounded-xl text-[12.5px] font-bold bg-[#0b1120] text-emerald-300 outline-none focus:border-emerald-500 transition-all"
              >
                {customDomains.length > 0 && (
                  <option value="__auto__">🎲 Auto-Rotate Working Domains ({usableDomains.length})</option>
                )}
                {!disallowHostDomain && <option value="">Default Server Domain</option>}
                {disallowHostDomain && customDomains.length === 0 && (
                  <option value="">No Custom Domain Added Yet</option>
                )}
                {customDomains.map((dom) => {
                  const hostVal = dom.effectiveDomain || dom.domain;
                  return (
                    <option key={dom.id} value={hostVal}>
                      🌐 {hostVal}
                      {dom.dailySubdomainEnabled ? ' [Daily Auto]' : ''}
                      {dom.isGlobal ? ' [Global]' : ''}
                      {dom.isDefault ? ' (Default)' : ''}
                      {dom.dnsStatus === 'verified' ? ' ✓' : dom.dnsStatus === 'error' ? ' ⚠ DNS Error' : ''}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                onClick={() => setFreshSubdomainPerLink((v) => !v)}
                title="Generate a unique random subdomain (e.g. blog-x8k2m.domain.xyz) per link using wildcard DNS"
                className={`px-2.5 py-2 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-all ${
                  freshSubdomainPerLink
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70'
                    : 'bg-[#0b1120] text-slate-400 border-slate-700'
                }`}
              >
                {freshSubdomainPerLink ? '🎲 Fresh Sub/Link: ON' : 'Same Sub/Link'}
              </button>
              <div
                className="inline-flex items-center rounded-xl border border-indigo-800/70 bg-[#0b1120] p-0.5"
                title="Choose URL path structure: Deep News Path (/news/2026/12/...), Blog Slug, or Short Code"
              >
                {(
                  [
                    { id: 'deep_news', label: '🗞️ News Path' },
                    { id: 'blog', label: '📰 Blog Slug' },
                    { id: 'short', label: '⚡ Short' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSlugStyle(st.id)}
                    className={`px-2 py-1.5 rounded-lg text-[10.5px] font-extrabold cursor-pointer transition-all ${
                      slugStyle === st.id
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-indigo-300 hover:bg-slate-800'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onGoToTeamDomains}
                className="px-2.5 py-2.5 rounded-xl border border-indigo-800/70 bg-indigo-950/50 text-indigo-300 font-extrabold text-[11px] hover:bg-indigo-900/50 cursor-pointer"
                title="Add Custom Domain or Team Member"
              >
                + Domain
              </button>
              <select
                value={routeMode}
                onChange={(e) => setRouteMode(e.target.value as RouteMode)}
                className="min-w-[200px] px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] font-bold bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500 transition-all"
              >
                <option value="live_redirect">Live Redirect Link (No 404)</option>
                <option value="live_redirect_tag">Live Redirect + Click Tag</option>
              </select>
            </div>
          </div>

          {/* All Links Dropdown */}
          <div className="bg-[#0b1120] border border-slate-800 rounded-2xl px-4 py-3.5 mb-5 flex flex-wrap items-center gap-2.5">
            <div className="text-xs font-extrabold text-indigo-300 whitespace-nowrap">
              All Links Dropdown:
            </div>
            <select
              value={selectedDropdownId}
              onChange={(e) => setSelectedDropdownId(e.target.value)}
              className="flex-1 min-w-[220px] px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] font-bold bg-[#0f172a] text-slate-100 outline-none focus:border-indigo-500"
            >
              <option value="">-- All {myLinks.length} Generated Link(s) --</option>
              {myLinks.map((l) => {
                const rotTxt =
                  rotateEnabled && l.rotateItem !== false ? 'ROTATING ON' : 'ROTATING OFF';
                return (
                  <option key={l.id} value={l.id}>
                    [{rotTxt}] {getPrimaryShareUrl(l)} → {l.destinationUrl} ({l.clicks || 0} clicks)
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => handleDropdownAction('copy')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#6366f1] to-[#7c3aed] text-white font-extrabold text-[11px] shadow-sm hover:brightness-110 cursor-pointer"
            >
              Copy Link
            </button>
            <button
              type="button"
              onClick={() => handleDropdownAction('open')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#f97316] text-white font-extrabold text-[11px] shadow-sm hover:brightness-110 cursor-pointer"
            >
              Hit Main Link
            </button>
            <button
              type="button"
              onClick={() => handleDropdownAction('rotate')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#10b981] to-[#059669] text-white font-extrabold text-[11px] shadow-sm hover:brightness-110 cursor-pointer"
            >
              Rotate Status
            </button>
            <button
              type="button"
              onClick={() => handleDropdownAction('delete')}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#ef4444] to-[#dc2626] text-white font-extrabold text-[11px] shadow-sm hover:brightness-110 cursor-pointer"
            >
              Delete
            </button>
          </div>

          {genMode === 'single' ? (
            <div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 mb-4">
                <div className="lg:col-span-5">
                  <label className="block text-xs font-extrabold text-sky-300 mb-1.5">
                    Main Destination URL (Use | to rotate multiple URLs){' '}
                    <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={destUrl}
                    onChange={(e) => setDestUrl(e.target.value)}
                    placeholder="https://your-main-site.com/1 | https://your-main-site.com/2"
                    className="w-full px-3.5 py-3 border border-slate-700 rounded-xl text-[13px] font-medium bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                  />
                </div>
                <div className="lg:col-span-4">
                  <label className="block text-xs font-extrabold text-violet-300 mb-1.5">
                    Custom Code / Tag (Optional)
                  </label>
                  <input
                    type="text"
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    placeholder="e.g. offer-1"
                    className="w-full font-mono-code px-3.5 py-3 border border-slate-700 rounded-xl text-[13px] font-medium bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className="block text-xs font-extrabold text-amber-300 mb-1.5">
                    Campaign Tag (Optional)
                  </label>
                  <input
                    type="text"
                    value={campaignTag}
                    onChange={(e) => setCampaignTag(e.target.value)}
                    placeholder="e.g. fb-post"
                    className="w-full px-3.5 py-3 border border-slate-700 rounded-xl text-[13px] font-medium bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-extrabold text-indigo-300 mr-1">
                    Quantity (1-50):
                  </span>
                  {[1, 5, 10, 20].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleQtyChange(preset)}
                      className={`px-3 py-1.5 rounded-lg border font-extrabold text-[11px] cursor-pointer transition-all ${
                        qty === preset
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                          : 'bg-[#0b1120] text-slate-300 border-slate-700 hover:bg-slate-800'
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
                    className="w-[68px] px-2 py-1.5 text-center font-extrabold border border-slate-700 rounded-xl text-[13px] bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="text-[11.5px] font-extrabold text-indigo-300 bg-indigo-950/50 border border-indigo-800/70 px-3 py-1.5 rounded-xl break-all">
                  {linkPreviewText}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-4">
              <div className="lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-extrabold text-indigo-300">
                    Paste 10–40+ Links → Generates 1 Smart Healthy Link (1 URL per line, space,
                    comma or | separated) <span className="text-red-400">*</span>
                  </label>
                  <span
                    className={`px-3 py-1 rounded-lg text-[11px] font-extrabold border ${
                      bulkDetectedUrls.length > 0
                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70'
                        : 'bg-[#0b1120] text-slate-400 border-slate-700'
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
                    'https://your-site.com/link-1\nhttps://your-site.com/link-2\nhttps://your-site.com/link-3\n... (paste 10, 30, 40 or more links here — generates 1 unified Smart Link)'
                  }
                  className="w-full font-mono-code px-4 py-3 border border-slate-700 rounded-2xl text-[13px] bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                />
                {bulkDetectedUrls.length > 0 && (() => {
                  const directPreview = `${previewBaseOrigin}/${previewSlugExample}`;
                  const hasImg = !isImageLockedByFormat && Boolean(ogImage.trim());
                  const domFmt: DomainLinkFormat =
                    activePreviewDomainRecord?.linkFormat || 'direct';
                  const domTag =
                    hasImg && domFmt === 'direct'
                      ? false
                      : activePreviewDomainRecord?.appendQueryTag !== undefined
                      ? Boolean(activePreviewDomainRecord.appendQueryTag)
                      : domFmt !== 'direct';
                  const effectiveFmt: DomainLinkFormat =
                    linkFormatMode === 'auto' ? domFmt : linkFormatMode;
                  const previewLink = buildFormattedLinkPreview(
                    directPreview,
                    previewSlugExample,
                    effectiveFmt,
                    linkFormatMode === 'auto' ? domTag : effectiveFmt !== 'direct',
                    'HTTZ2F',
                    activePreviewDomainRecord?.customPrefix
                  );
                  return (
                    <div className="mt-2 bg-emerald-950/50 border border-emerald-800/70 text-emerald-300 px-3.5 py-2 rounded-xl text-[11.5px] font-extrabold break-all">
                      {getDomainFormatBadgeLabel(effectiveFmt)} Smart Link Preview → {previewLink}{' '}
                      (Auto-failover across {bulkDetectedUrls.length} destination URLs)
                    </div>
                  );
                })()}
              </div>
              <div className="lg:col-span-4 space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-sky-300 mb-1">
                    Custom Code / Slug (Optional)
                  </label>
                  <input
                    type="text"
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    placeholder="e.g. smart-offer"
                    className="w-full font-mono-code px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] font-medium bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-amber-300 mb-1">
                    Batch Campaign Tag
                  </label>
                  <input
                    type="text"
                    value={bulkTag}
                    onChange={(e) => setBulkTag(e.target.value)}
                    placeholder="e.g. multi-smart"
                    className="w-full px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] font-medium bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                  />
                </div>
                <div className="bg-[#0b1120] border border-slate-800 text-slate-300 px-3.5 py-3 rounded-2xl text-[11.5px] leading-relaxed">
                  Generates <strong className="text-white">1 unified short link</strong> from all pasted URLs. Visitors
                  always open a <strong className="text-emerald-400">healthy/working</strong> URL.
                  Disabled or broken URLs appear in <strong className="text-red-400">red</strong>{' '}
                  on your dashboard so you can delete or replace them anytime.
                </div>
              </div>
            </div>
          )}

          {/* Optional A/B Split Traffic Weights (%) */}
          {weightPoolUrls.length >= 2 && (
            <div className="mb-3">
              <button
                type="button"
                onClick={() => setShowWeights((v) => !v)}
                className="w-full flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-indigo-800/70 bg-indigo-950/40 text-indigo-200 font-extrabold text-xs cursor-pointer hover:bg-indigo-950/60 transition-all"
              >
                <span>
                  ⚖️ A/B Split Traffic Weights (%) — {weightPoolUrls.length} URLs{' '}
                  {Object.keys(urlWeights).length > 0 ? '(Custom Split Configured)' : '(Equal Split)'}
                </span>
                <span>{showWeights ? '▲ Hide Split Weights' : '▼ Customize % Split'}</span>
              </button>

              {showWeights && (
                <div className="mt-2.5 p-3.5 rounded-2xl border border-slate-800 bg-[#0b1120]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="text-[11px] font-bold text-slate-400">
                      Set higher numbers for URLs that should receive more traffic (e.g. 70 / 30 or 50 / 30 / 20):
                    </div>
                    <button
                      type="button"
                      onClick={handleEqualizeWeights}
                      className="px-2.5 py-1 rounded-lg border border-indigo-800 bg-indigo-950/60 text-indigo-300 font-extrabold text-[10.5px] cursor-pointer hover:bg-indigo-900/60"
                    >
                      Reset Equal Split
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
                    {(() => {
                      const defW = Math.max(1, Math.round(100 / weightPoolUrls.length));
                      const totalW = weightPoolUrls.reduce(
                        (s, u) => s + Math.max(1, Number(urlWeights[u] || defW)),
                        0
                      );
                      return weightPoolUrls.map((u, idx) => {
                        const w = Math.max(1, Number(urlWeights[u] || defW));
                        const pct = totalW > 0 ? Math.round((w / totalW) * 100) : 0;
                        return (
                          <div
                            key={`${idx}_${u}`}
                            className="flex flex-wrap items-center justify-between gap-2 bg-[#0f172a] border border-slate-800 rounded-xl px-3 py-1.5"
                          >
                            <div className="min-w-0 flex-1 font-mono-code text-[11px] text-slate-300 truncate">
                              <span className="font-extrabold text-indigo-400 mr-1.5">#{idx + 1}</span>
                              {u}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="number"
                                min={1}
                                max={1000}
                                value={w}
                                onChange={(e) => {
                                  const nextVal = Math.min(
                                    1000,
                                    Math.max(1, Number.parseInt(e.target.value, 10) || 1)
                                  );
                                  setUrlWeights((prev) => ({ ...prev, [u]: nextVal }));
                                }}
                                className="w-16 px-2 py-1 border border-slate-700 rounded-lg text-center font-black text-xs text-slate-100 bg-[#0b1120] outline-none focus:border-indigo-500"
                              />
                              <span className="min-w-[42px] text-right font-extrabold text-[11px] text-indigo-400 tabular-nums">
                                {pct}%
                              </span>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional Preview Image (FB Comment & WhatsApp Channel Card) */}
          <div
            className={`mb-3 rounded-xl border px-3.5 py-2.5 ${
              isImageLockedByFormat
                ? 'border-amber-800/70 bg-amber-950/20'
                : 'border-slate-800 bg-[#0b1120]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 shrink-0">
                {!isImageLockedByFormat && ogImage.trim() ? (
                  <div className="w-12 h-7 rounded-md overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                    <img
                      src={ogImage.trim()}
                      alt="Card preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : isImageLockedByFormat ? (
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-indigo-400 shrink-0" />
                )}
                <span className="text-[11.5px] font-extrabold text-slate-200 whitespace-nowrap">
                  {isImageLockedByFormat ? 'Preview Image (Locked):' : 'Preview Image (Optional):'}
                </span>
              </div>

              {onUploadImage && (
                <>
                  <input
                    ref={studioImgInputRef}
                    type="file"
                    accept="image/*"
                    disabled={isImageLockedByFormat}
                    onChange={(e) => void handleStudioImageUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingCardImg || isImageLockedByFormat}
                    onClick={() => studioImgInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-700/70 bg-indigo-950/60 text-indigo-200 font-bold text-[11px] hover:bg-indigo-900/60 cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isImageLockedByFormat ? (
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                    ) : (
                      <UploadCloud className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isImageLockedByFormat
                        ? 'Locked (Use Direct / Share.google / Search.app / Translate)'
                        : uploadingCardImg
                        ? 'Resizing & Uploading...'
                        : ogImage.trim()
                        ? 'Change Image'
                        : 'Upload Any Size (Auto 1200×630)'}
                    </span>
                  </button>
                </>
              )}

              <input
                type="text"
                disabled={isImageLockedByFormat}
                value={isImageLockedByFormat ? '' : ogImage}
                onChange={(e) => setOgImage(e.target.value)}
                placeholder={
                  isImageLockedByFormat
                    ? '🔒 Locked — switch to Direct, Share.google, Search.app, or Translate to attach an image'
                    : 'Or paste image URL (https://...) — shows on FB & WhatsApp'
                }
                className="flex-1 min-w-[200px] font-mono-code px-3 py-1.5 border border-slate-700 rounded-lg text-[11.5px] bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
              />

              <input
                type="text"
                maxLength={100}
                disabled={isImageLockedByFormat}
                value={isImageLockedByFormat ? '' : ogTitle}
                onChange={(e) => setOgTitle(e.target.value)}
                placeholder={isImageLockedByFormat ? 'Locked for this format' : 'Optional card headline...'}
                className="w-full sm:w-[210px] px-3 py-1.5 border border-slate-700 rounded-lg text-[11.5px] bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
              />

              {!isImageLockedByFormat && ogImage.trim() && (
                <button
                  type="button"
                  onClick={() => setOgImage('')}
                  title="Remove preview image"
                  className="p-1.5 rounded-lg border border-red-900/70 bg-red-950/60 text-red-300 hover:bg-red-900/70 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {isImageLockedByFormat && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200/95">
                <span>{imageLockReason}</span>
                <button
                  type="button"
                  onClick={() => handleChangeLinkFormat('direct')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10.5px] hover:bg-emerald-500 cursor-pointer shrink-0"
                >
                  ⚡ Switch to Direct (Unlock Image)
                </button>
              </div>
            )}
          </div>

          {/* Optional Geo-Targeting, Device/OS Targeting & Bot Shield */}
          <div className="mb-4">
            <button
              type="button"
              onClick={() => setShowTargeting((v) => !v)}
              className="w-full flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0b1120] text-slate-200 font-extrabold text-xs cursor-pointer hover:bg-slate-800/80 transition-all"
            >
              <span>
                🎯 Geo, Device, Breakout, Auto UTM &amp; FB Safe Shield{' '}
                {(geoRules.length > 0 ||
                  Object.values(deviceRules).some(Boolean) ||
                  blockBots ||
                  inAppBreakout ||
                  utmConfig.enabled) &&
                  `(${geoRules.length} Geo • ${
                    Object.values(deviceRules).filter(Boolean).length
                  } Device${inAppBreakout ? ' • 🚀 Breakout ON' : ''}${
                    utmConfig.enabled ? ' • 🏷️ UTM ON' : ''
                  }${blockBots ? ' • 🛡️ Shield ON' : ''})`}
              </span>
              <span className="text-indigo-400">{showTargeting ? '▲ Hide Rules' : '▼ Optional Rules'}</span>
            </button>

            {showTargeting && (
              <div className="mt-3">
                <TargetingRulesPanel
                  geoRules={geoRules}
                  onChangeGeoRules={setGeoRules}
                  deviceRules={deviceRules}
                  onChangeDeviceRules={setDeviceRules}
                  blockBots={blockBots}
                  onChangeBlockBots={setBlockBots}
                  fbBridgeEnabled={fbBridgeEnabled}
                  onChangeFbBridgeEnabled={setFbBridgeEnabled}
                  inAppBreakout={inAppBreakout}
                  onChangeInAppBreakout={setInAppBreakout}
                  utmConfig={utmConfig}
                  onChangeUtmConfig={setUtmConfig}
                  botRedirectUrl={botRedirectUrl}
                  onChangeBotRedirectUrl={setBotRedirectUrl}
                  ogTitle={ogTitle}
                  onChangeOgTitle={setOgTitle}
                  ogDescription={ogDescription}
                  onChangeOgDescription={setOgDescription}
                  ogImage={ogImage}
                  onChangeOgImage={setOgImage}
                  onUploadOgImage={onUploadImage}
                  imageLockReason={imageLockReason}
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3 items-center">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note (e.g. Campaign note)..."
              className="flex-1 min-w-[220px] px-4 py-3 border border-slate-700 rounded-xl text-[13px] font-medium bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
            />
            <button
              type="submit"
              disabled={creating || isVipLocked || !canCreateLinks}
              className="py-3.5 px-7 rounded-xl font-extrabold text-[13.5px] text-white bg-gradient-to-r from-[#4f46e5] via-[#ec4899] to-[#f97316] shadow-[0_10px_24px_rgba(236,72,153,0.3)] hover:brightness-105 hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50 disabled:hover:translate-y-0 cursor-pointer"
            >
              {isVipLocked
                ? '🔒 VIP Subscription Required — Unlock in Plans'
                : !canCreateLinks
                ? '🔒 Create Disabled by Team Owner'
                : createBtnLabel}
            </button>
          </div>
        </div>
      </form>

      {/* REAL VISITOR ANALYTICS: 7-DAY CLICK CHART + DEVICE & COUNTRY BREAKDOWN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-[22px]">
        <div className="lg:col-span-7 bg-[#0f172a] border border-slate-800 rounded-[22px] p-[22px] shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-[16px] font-black text-slate-50">
                📊 7-Day Real Click Analytics
              </h3>
              <p className="text-[11px] text-slate-400">
                Daily redirect volume across your active short links
              </p>
            </div>
            <span className="bg-indigo-950/60 text-indigo-300 border border-indigo-800/70 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold tabular-nums">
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
                  <stop offset="0%" stopColor="#818cf8" />
                  <stop offset="100%" stopColor="#ec4899" />
                </linearGradient>
              </defs>
              <line x1="12" y1="115" x2="408" y2="115" stroke="#1e293b" strokeWidth="1.5" />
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
                      fill={pt.clicks > 0 ? 'url(#lpBarGrad)' : '#1e293b'}
                    />
                    <text
                      x={x + barW / 2}
                      y={Math.max(14, y - 6)}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="800"
                      fill={pt.clicks > 0 ? '#f8fafc' : '#64748b'}
                    >
                      {pt.clicks}
                    </text>
                    <text
                      x={x + barW / 2}
                      y="134"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#94a3b8"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#0f172a] border border-slate-800 rounded-[22px] p-[22px] shadow-[0_8px_24px_rgba(0,0,0,0.3)] flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-[16px] font-black text-slate-50 mb-1">
              📱 Device &amp; 🌍 Top Countries
            </h3>
            <p className="text-[11px] text-slate-400 mb-3">
              Live User-Agent &amp; IP/Header visitor detection
            </p>

            {/* Device split */}
            <div className="bg-[#0b1120] border border-slate-800 rounded-2xl p-3.5 mb-3">
              <div className="flex justify-between text-[11.5px] font-extrabold mb-2 tabular-nums">
                <span className="text-indigo-400">
                  📱 Mobile: {analytics.devices?.mobile || 0} ({mobilePct}%)
                </span>
                <span className="text-emerald-400">
                  🖥 Desktop: {analytics.devices?.desktop || 0} ({desktopPct}%)
                </span>
              </div>
              <svg viewBox="0 0 300 12" className="w-full h-3 rounded-full overflow-hidden mb-2.5">
                <rect x="0" y="0" width="300" height="12" rx="6" fill="#1e293b" />
                {totalDeviceClicks > 0 && (
                  <>
                    <rect
                      x="0"
                      y="0"
                      width={Math.round((mobilePct / 100) * 300)}
                      height="12"
                      fill="#818cf8"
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
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                <span className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-md text-emerald-400">
                  🤖 Android: {analytics.devices?.android || 0}
                </span>
                <span className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-md text-slate-200">
                  🍎 iOS: {analytics.devices?.ios || 0}
                </span>
                <span className="bg-amber-950/60 border border-amber-800/70 px-2 py-0.5 rounded-md text-amber-300">
                  🛡️ Bots Blocked: {analytics.botsBlocked || 0}
                </span>
              </div>
              {Array.isArray(analytics.browsers) && analytics.browsers.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <span className="font-extrabold text-slate-400 uppercase text-[9.5px]">
                    Browsers:
                  </span>
                  {analytics.browsers.map((b) => (
                    <span
                      key={b.browser}
                      className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded-md font-bold text-slate-300"
                    >
                      {b.browser}: {b.clicks}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Country list */}
          <div>
            <div className="text-[11px] font-extrabold uppercase text-slate-400 mb-2">
              Top Visitor Locations
            </div>
            {(analytics.topCountries || []).length === 0 ? (
              <div className="text-xs text-slate-400 bg-[#0b1120] border border-dashed border-slate-700 rounded-xl p-3 text-center">
                No visitor traffic recorded yet. Open any short link to see real Geo &amp; Device
                stats.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {(() => {
                  const totalCountryClicks = analytics.topCountries.reduce(
                    (sum, item) => sum + (item.clicks || 0),
                    0
                  );
                  return analytics.topCountries.map((c) => {
                    const pct =
                      totalCountryClicks > 0
                        ? Math.round(((c.clicks || 0) / totalCountryClicks) * 100)
                        : 0;
                    return (
                      <span
                        key={c.country}
                        className="inline-flex items-center gap-1.5 bg-[#0b1120] border border-slate-800 px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold text-slate-100"
                      >
                        <span>{c.country}</span>
                        <span className="bg-indigo-950/70 text-indigo-300 px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums">
                          {c.clicks} ({pct}%)
                        </span>
                      </span>
                    );
                  });
                })()}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BROKEN DESTINATION URL ALERT */}
      {brokenLinksList.length > 0 && (
        <div className="bg-red-950/45 border border-red-800/80 rounded-[20px] p-4 mb-[22px] shadow-[0_6px_16px_rgba(0,0,0,0.3)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-red-600 text-white font-black text-xs flex items-center justify-center">
                !
              </span>
              <div>
                <div className="text-[14px] font-black text-red-200">
                  ⚠ {brokenLinksList.length} Link(s) Have Broken / Disabled Destination URLs
                </div>
                <div className="text-[11px] text-red-300/90">
                  Visitors are automatically redirected to working backup URLs. Click Edit &amp;
                  Replace to fix any broken URL.
                </div>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            {brokenLinksList.map((bl) => {
              const totalPool = bl.urlPool && bl.urlPool.length > 0 ? bl.urlPool.length : 1;
              const brokenItems = bl.brokenUrls || [];
              const healthyRem = Math.max(0, totalPool - brokenItems.length);
              return (
                <div
                  key={bl.id}
                  className="bg-[#140c10] border border-red-900/70 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-code font-black text-indigo-300">
                        /{bl.shortKey}
                      </span>
                      <span className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                        ✓ {healthyRem}/{totalPool} Healthy Active
                      </span>
                      <span className="bg-red-950/80 text-red-300 border border-red-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                        ✕ {brokenItems.length} Broken / Disabled
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {brokenItems.map((bUrl) => (
                        <span
                          key={bUrl}
                          className="font-mono-code text-[10.5px] font-bold text-red-300 bg-red-950/70 border border-red-800/80 px-2 py-0.5 rounded-lg break-all"
                        >
                          ✕ {bUrl} ({bl.urlHealth?.[bUrl]?.reason || 'Disabled / Unreachable'})
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEditItem(bl)}
                    className="px-3.5 py-2 rounded-lg bg-red-600 text-white font-extrabold text-[11px] cursor-pointer hover:bg-red-500 whitespace-nowrap"
                  >
                    Edit / Delete or Replace
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* GENERATED LINKS TABLE CARD */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-[22px] p-[22px] mb-[22px] shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-[17px] font-black text-slate-50">Your Generated Links</h3>
            <p className="text-[11.5px] text-slate-400">
              Showing {filteredLinks.length} of {myLinks.length} links • Link Rotate:{' '}
              {rotateEnabled ? 'ROTATING ON' : 'ROTATING OFF'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-800 bg-[#0b1120] p-0.5">
              {(
                [
                  { id: 'auto', label: '✨ Domain Format', active: 'bg-[#4f46e5]' },
                  { id: 'share_google', label: '🔗 Share.google', active: 'bg-[#0d9488]' },
                  { id: 'search_app', label: '🔍 Search.app', active: 'bg-[#7c3aed]' },
                  { id: 'google_translate_auto', label: '🌐 Translate (sl=auto)', active: 'bg-[#0284c7]' },
                  { id: 'google_translate', label: '🌐 Translate (?u=)', active: 'bg-[#0369a1]' },
                  { id: 'google_url', label: '🔗 Google Redirect', active: 'bg-[#d97706]' },
                  { id: 'direct', label: '⚡ Direct', active: 'bg-[#059669]' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeLinkFormat(opt.id)}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-extrabold cursor-pointer transition-all ${
                    linkFormatMode === opt.id
                      ? `${opt.active} text-white shadow-sm`
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={checkingAll || myLinks.length === 0}
              onClick={() => void handleRunCheckAll()}
              className="px-3 py-2 rounded-lg border border-sky-800/70 bg-sky-950/60 text-sky-300 font-extrabold text-[11px] hover:bg-sky-900/60 disabled:opacity-50 cursor-pointer"
            >
              {checkingAll ? 'Checking All...' : '🔍 Check All Health'}
            </button>
            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as LinkFilter)}
              className="px-3.5 py-2 border border-slate-700 rounded-xl text-[13px] font-bold bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500"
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
              className="w-[190px] px-3.5 py-2 border border-slate-700 rounded-xl text-[13px] bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={() => handleExport('txt')}
              className="px-2.5 py-2 rounded-lg border border-indigo-500 bg-indigo-600 text-white font-bold text-[11px] hover:bg-indigo-500 cursor-pointer"
            >
              TXT
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="px-2.5 py-2 rounded-lg border border-emerald-700/70 bg-emerald-950/60 text-emerald-300 font-bold text-[11px] hover:bg-emerald-900/60 cursor-pointer"
            >
              CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-800 rounded-2xl">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                <th className="text-left px-3.5 py-3 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                  Generated Link &amp; Main Destination
                </th>
                <th className="text-left px-3.5 py-3 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                  Rotate Status
                </th>
                <th className="text-left px-3.5 py-3 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                  Campaign Tag
                </th>
                <th className="text-left px-3.5 py-3 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                  Your Clicks
                </th>
                <th className="text-left px-3.5 py-3 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                  Status
                </th>
                <th className="text-right px-3.5 py-3 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredLinks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center p-8 text-slate-400">
                    <strong className="text-slate-200">No links found</strong>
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
                      className={`border-b border-slate-800/80 last:border-b-0 ${
                        hasBroken ? 'bg-red-950/25' : 'hover:bg-slate-800/35'
                      }`}
                    >
                      <td className="px-3.5 py-3 max-w-[360px] align-middle">
                        {(() => {
                          const primaryShareUrl = getPrimaryShareUrl(item);
                          const altShareUrl = getAltShareUrl(item);
                          const hasImg = Boolean(item.isImageCard || item.ogImage?.trim());
                          const rawResolvedFmt: DomainLinkFormat =
                            linkFormatMode === 'auto' || linkFormatMode === 'auto_mix'
                              ? item.domainFormat || 'direct'
                              : linkFormatMode;
                          const resolvedFmt: DomainLinkFormat =
                            hasImg &&
                            (linkFormatMode === 'auto_mix' ||
                              rawResolvedFmt === 'auto_mix' ||
                              rawResolvedFmt === 'google_url')
                              ? 'direct'
                              : rawResolvedFmt;
                          const isDirectMode = resolvedFmt === 'direct';
                          const isTranslateMode =
                            resolvedFmt === 'google_translate' ||
                            resolvedFmt === 'google_translate_auto';
                          return (
                            <>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <a
                                  href={primaryShareUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`font-mono-code font-bold text-xs break-all no-underline hover:underline ${
                                    isDirectMode
                                      ? 'text-emerald-400'
                                      : isTranslateMode
                                      ? 'text-sky-400'
                                      : 'text-indigo-400'
                                  }`}
                                >
                                  {primaryShareUrl}
                                </a>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold border ${
                                    isDirectMode
                                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/70'
                                      : isTranslateMode
                                      ? 'bg-sky-950/60 text-sky-300 border-sky-800/70'
                                      : 'bg-indigo-950/60 text-indigo-300 border-indigo-800/70'
                                  }`}
                                >
                                  {getDomainFormatBadgeLabel(resolvedFmt)}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                {item.customDomain && (
                                  <span className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/70 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold">
                                    🌐 {item.customDomain}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onCopy(altShareUrl)}
                                  className="text-[10px] font-bold text-sky-400 hover:underline cursor-pointer break-all text-left"
                                >
                                  {isDirectMode
                                    ? `Copy Wrapped (${altShareUrl})`
                                    : `Copy Direct (${altShareUrl})`}
                                </button>
                              </div>
                            </>
                          );
                        })()}
                        <div className="font-mono-code text-[11px] text-slate-300 mt-0.5 break-all">
                          Main Hit: {item.destinationUrl}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>
                            Pool: {poolCount} URL(s) • {Math.max(0, poolCount - brokenList.length)} Healthy • {fmtDate(item.createdAt)}
                          </span>
                          {item.userEmail.toLowerCase() !== user.email.toLowerCase() && (
                            <span className="bg-slate-800 text-slate-200 border border-slate-700 px-1.5 py-0.5 rounded-md font-bold">
                              👤 {item.userName}
                            </span>
                          )}
                          {poolCount > 1 &&
                            item.urlWeights &&
                            Object.keys(item.urlWeights).length > 0 && (
                              <span className="bg-purple-950/60 text-purple-300 border border-purple-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                                ⚖️ A/B Split
                              </span>
                            )}
                          {Array.isArray(item.geoRules) && item.geoRules.length > 0 && (
                            <span className="bg-indigo-950/60 text-indigo-300 border border-indigo-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                              🌍 {item.geoRules.length} Geo Rule(s)
                            </span>
                          )}
                          {item.deviceRules && Object.values(item.deviceRules).some(Boolean) && (
                            <span className="bg-sky-950/60 text-sky-300 border border-sky-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                              📱 {Object.values(item.deviceRules).filter(Boolean).length} Device Rule(s)
                            </span>
                          )}
                          {item.blockBots && (
                            <span className="bg-amber-950/60 text-amber-300 border border-amber-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                              🛡️ FB &amp; Bot Shield{item.botsBlocked ? ` (${item.botsBlocked} blocked)` : ''}
                            </span>
                          )}
                          {item.blockBots && item.fbBridgeEnabled === true && (
                            <span className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                              🧬 Safe Bridge
                            </span>
                          )}
                          {item.inAppBreakout && (
                            <span className="bg-teal-950/60 text-teal-300 border border-teal-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                              🚀 Breakout
                            </span>
                          )}
                          {item.utmConfig?.enabled && (
                            <span className="bg-purple-950/60 text-purple-300 border border-purple-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                              🏷️ UTM
                            </span>
                          )}
                          {item.isImageCard && (
                            <span className="bg-pink-950/60 text-pink-300 border border-pink-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                              🖼️ Image Card
                            </span>
                          )}
                          {hasBroken && (
                            <span className="bg-red-950/70 text-red-300 border border-red-800/70 px-1.5 py-0.5 rounded-md font-extrabold">
                              ⚠ {brokenList.length} Disabled / Broken
                            </span>
                          )}
                        </div>
                        {poolCount > 1 &&
                          ((item.urlWeights && Object.keys(item.urlWeights).length > 0) ||
                            (item.urlClickStats && Object.keys(item.urlClickStats).length > 0)) && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {(item.urlPool || []).slice(0, 6).map((u, uIdx) => {
                                const wMap = item.urlWeights || {};
                                const wTotal = (item.urlPool || []).reduce(
                                  (s, x) => s + Math.max(1, Number(wMap[x] || 1)),
                                  0
                                );
                                const wPct =
                                  wTotal > 0
                                    ? Math.round((Math.max(1, Number(wMap[u] || 1)) / wTotal) * 100)
                                    : 0;
                                const uClicks = Number(item.urlClickStats?.[u] || 0);
                                return (
                                  <span
                                    key={`${item.id}_w_${uIdx}`}
                                    title={u}
                                    className="bg-[#0b1120] border border-slate-800 rounded-md px-1.5 py-0.5 text-[9.5px] font-bold text-slate-300 tabular-nums"
                                  >
                                    #{uIdx + 1}: {wPct}% ({uClicks}c)
                                  </span>
                                );
                              })}
                              {(item.urlPool?.length || 0) > 6 && (
                                <span className="text-[9.5px] font-bold text-slate-500 px-1">
                                  +{(item.urlPool?.length || 0) - 6} more
                                </span>
                              )}
                            </div>
                          )}
                        {hasBroken && (
                          <div className="mt-1.5 space-y-1">
                            {brokenList.map((bUrl) => (
                              <div
                                key={bUrl}
                                className="bg-red-950/60 border border-red-800/70 rounded-lg px-2 py-1 text-[10.5px] font-mono-code font-bold text-red-300 break-all flex items-center justify-between gap-2"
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
                              ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/70'
                              : 'bg-amber-950/60 text-amber-300 border-amber-800/70'
                          }`}
                        >
                          {isRot ? '🔄 ROTATING ON' : '⏸ ROTATING OFF'}
                        </button>
                      </td>
                      <td className="px-3.5 py-3 align-middle">
                        <span className="bg-slate-800/90 text-slate-300 border border-slate-700 px-2 py-1 rounded-lg text-[10.5px] font-bold">
                          #{item.campaignTag || 'general'}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 align-middle tabular-nums">
                        <div className="text-sm font-black text-slate-100">{item.clicks || 0}</div>
                        {item.lastCountry && (
                          <div className="text-[10px] text-slate-400">{item.lastCountry}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 align-middle">
                        {hasBroken ? (
                          <span className="bg-red-950/70 text-red-300 border border-red-800/70 px-2.5 py-1 rounded-full text-[10px] font-extrabold whitespace-nowrap">
                            ● FAILOVER ({brokenList.length} BAD)
                          </span>
                        ) : (
                          <span className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/70 px-2.5 py-1 rounded-full text-[10px] font-extrabold whitespace-nowrap">
                            ● {item.status || 'ACTIVE'}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 align-middle text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onCopy(getPrimaryShareUrl(item))}
                          className={`px-2.5 py-1.5 rounded-lg border text-white font-bold text-[11px] mr-1 cursor-pointer hover:brightness-110 ${
                            linkFormatMode === 'direct'
                              ? 'border-emerald-600 bg-emerald-600'
                              : 'border-indigo-500 bg-indigo-600'
                          }`}
                        >
                          {linkFormatMode === 'direct' ? '⚡ Copy Direct' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onCopy(getAltShareUrl(item))}
                          title={
                            linkFormatMode === 'direct'
                              ? 'Copy Search.app wrapper URL'
                              : 'Copy Direct subdomain URL (FB Fast)'
                          }
                          className="px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 font-bold text-[10.5px] mr-1 cursor-pointer hover:bg-slate-800"
                        >
                          {linkFormatMode === 'direct' ? 'Search.app' : '⚡ Direct'}
                        </button>
                        <button
                          type="button"
                          disabled={checkingLinkId === item.id}
                          onClick={() => void handleRunHealthCheck(item.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-sky-800/70 bg-sky-950/60 text-sky-300 font-bold text-[11px] mr-1 cursor-pointer hover:bg-sky-900/60 disabled:opacity-60"
                        >
                          {checkingLinkId === item.id ? 'Checking...' : 'Check'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onHitMain(item.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-amber-800/70 bg-amber-950/60 text-amber-300 font-bold text-[11px] mr-1 cursor-pointer hover:bg-amber-900/60"
                        >
                          Hit Main
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditItem(item)}
                          className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] mr-1 cursor-pointer ${
                            hasBroken
                              ? 'border-red-600 bg-red-600 text-white hover:bg-red-500'
                              : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {hasBroken ? 'Replace Broken' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          disabled={!canDeleteLinks}
                          onClick={() => void onDeleteItem(item.id)}
                          title={
                            !canDeleteLinks
                              ? 'Delete permission disabled for your team role'
                              : 'Delete link'
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-red-900/70 bg-red-950/60 text-red-300 font-bold text-[11px] cursor-pointer hover:bg-red-900/70 disabled:opacity-40 disabled:cursor-not-allowed"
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
      <div className="bg-[#0f172a] border border-slate-800 rounded-[22px] p-[22px] mb-[22px] shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h3 className="text-[17px] font-black text-slate-50">
              ⚡ Live Traffic Activity Log (Recent Hits)
            </h3>
            <p className="text-xs text-slate-400">
              Real-time log of latest clicks showing Country, Device, Target URL &amp; Failover
              status
            </p>
          </div>
          <span className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/70 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold tabular-nums">
            ● {recentHits.length} Recent Hit(s)
          </span>
        </div>

        {recentHits.length === 0 ? (
          <div className="text-xs text-slate-400 bg-[#0b1120] border border-dashed border-slate-700 rounded-2xl p-6 text-center">
            No live visitor clicks logged yet. Share or test any link to see real-time hit logs.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-800 rounded-2xl">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr>
                  <th className="text-left px-3.5 py-2.5 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                    Time
                  </th>
                  <th className="text-left px-3.5 py-2.5 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                    Short Link
                  </th>
                  <th className="text-left px-3.5 py-2.5 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                    Country &amp; Device
                  </th>
                  <th className="text-left px-3.5 py-2.5 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                    Routed Destination
                  </th>
                  <th className="text-right px-3.5 py-2.5 bg-[#0b1120] text-slate-400 text-[10.5px] font-extrabold uppercase border-b border-slate-800">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentHits.map((hit) => (
                  <tr key={hit.id} className="border-b border-slate-800/80 last:border-b-0 hover:bg-slate-800/35">
                    <td className="px-3.5 py-2.5 text-slate-400 whitespace-nowrap tabular-nums">
                      {new Date(hit.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono-code font-bold text-indigo-300 whitespace-nowrap">
                      /{hit.shortKey}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="font-bold text-slate-100 mr-1.5">{hit.country}</span>
                      <span className="bg-slate-800 text-slate-300 border border-slate-700 px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase mr-1">
                        {hit.os === 'android'
                          ? '🤖 Android'
                          : hit.os === 'ios'
                          ? '🍎 iOS'
                          : hit.device === 'mobile'
                          ? '📱 Mobile'
                          : '🖥 Desktop'}
                      </span>
                      {hit.browser && (
                        <span className="bg-indigo-950/60 text-indigo-300 border border-indigo-800/70 px-1.5 py-0.5 rounded text-[10px] font-bold">
                          {hit.browser}
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono-code text-[11px] text-slate-300 max-w-[300px] truncate">
                      {hit.targetUrl}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                        {hit.inAppBreakoutUsed && (
                          <span className="bg-teal-950/60 text-teal-300 border border-teal-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            🚀 Breakout
                          </span>
                        )}
                        {hit.utmApplied && (
                          <span className="bg-purple-950/60 text-purple-300 border border-purple-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            🏷️ UTM
                          </span>
                        )}
                        {hit.routeSource === 'bot_blocked' ? (
                          <span className="bg-red-950/70 text-red-300 border border-red-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            🛡️ Bot Blocked
                          </span>
                        ) : hit.routeSource === 'geo' ? (
                          <span className="bg-indigo-950/60 text-indigo-300 border border-indigo-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            🌍 Geo: {hit.routeDetail}
                          </span>
                        ) : hit.routeSource === 'device' ? (
                          <span className="bg-sky-950/60 text-sky-300 border border-sky-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase">
                            📱 {hit.routeDetail}
                          </span>
                        ) : hit.failoverUsed ? (
                          <span className="bg-amber-950/60 text-amber-300 border border-amber-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            ⚡ Failover Switch
                          </span>
                        ) : hit.routeSource === 'pool' && hit.routeDetail === 'split' ? (
                          <span className="bg-purple-950/60 text-purple-300 border border-purple-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            ⚖️ A/B Split
                          </span>
                        ) : (
                          <span className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                            ● OK
                          </span>
                        )}
                      </div>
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
