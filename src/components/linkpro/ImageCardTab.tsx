import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Link2,
  Pencil,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import {
  buildFormattedLinkPreview,
  daysLeft,
  doesLinkFormatSupportCustomImage,
  fmtDate,
  getDomainFormatBadgeLabel,
  parseMultiUrls,
  randId,
} from '../../linkpro/storage';
import type {
  DeviceRedirectRules,
  DomainLinkFormat,
  GeneratorMode,
  GeoRedirectRule,
  LinkProBrandSecurityConfig,
  LinkProCustomDomain,
  LinkProLink,
  LinkProUser,
  RouteMode,
  UtmConfig,
} from '../../linkpro/types';

interface ImageCardTabProps {
  user: LinkProUser;
  links: LinkProLink[];
  customDomains: LinkProCustomDomain[];
  brandSecurity?: LinkProBrandSecurityConfig;
  onGoToPlans: () => void;
  onGoToTeamDomains: () => void;
  onUploadImage: (file: File) => Promise<string | null>;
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
  }) => Promise<LinkProLink[] | null>;
  onCopy: (val: string) => void;
  onHitMain: (linkId: string) => void | Promise<void>;
  onCheckHealth: (linkId: string) => void | Promise<void>;
  onEditItem: (link: LinkProLink) => void;
  onDeleteItem: (linkId: string) => void | Promise<void>;
  onShowToast: (msg: string, isErr?: boolean) => void;
}

export const ImageCardTab: React.FC<ImageCardTabProps> = ({
  user,
  links,
  customDomains,
  brandSecurity,
  onGoToPlans,
  onGoToTeamDomains,
  onUploadImage,
  onCreateLinks,
  onCopy,
  onHitMain,
  onEditItem,
  onDeleteItem,
  onShowToast,
}) => {
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [imgLoadError, setImgLoadError] = useState(false);

  const [destInput, setDestInput] = useState('');
  const [cardTitle, setCardTitle] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [selectedDomain, setSelectedDomain] = useState('');
  const [domainDirty, setDomainDirty] = useState(false);

  type ImageOutputMode =
    | 'direct'
    | 'share_google'
    | 'search_app'
    | 'auto'
    | 'auto_mix'
    | 'google_translate_auto'
    | 'google_translate'
    | 'google_url';
  const [outputMode, setOutputMode] = useState<ImageOutputMode>('direct');
  const [slugStyle, setSlugStyle] = useState<'deep_news' | 'blog' | 'short'>('deep_news');
  const [freshSubdomainPerLink, setFreshSubdomainPerLink] = useState(false);

  const [previewPlatform, setPreviewPlatform] = useState<'facebook' | 'twitter'>('facebook');
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastCreatedLink, setLastCreatedLink] = useState<LinkProLink | null>(null);
  const [sampleSlug] = useState(() => randId(5));

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const workspaceEmail = (user.workspaceOwnerEmail || user.email).toLowerCase();
  const canCreateLinks = user.teamPermissions?.canCreateLinks !== false;
  const canDeleteLinks = user.teamPermissions?.canDeleteLinks !== false;
  const disallowHostDomain = brandSecurity?.disallowHostDomainForLinks !== false;
  const dLeft = daysLeft(user.planExpiresAt);
  const isVipLocked = user.role !== 'admin' && dLeft <= 0;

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

  const activePreviewDomainRecord = useMemo(() => {
    if (effectiveDomain === '__auto__' || !effectiveDomain) {
      return (
        usableDomains.find((d) => !d.isGlobal && d.isDefault) ||
        usableDomains.find((d) => d.isGlobal && d.isDefault) ||
        usableDomains[0]
      );
    }
    return customDomains.find((d) => (d.effectiveDomain || d.domain) === effectiveDomain);
  }, [effectiveDomain, usableDomains, customDomains]);

  const previewHostLabel = useMemo(() => {
    if (effectiveDomain === '__auto__') {
      const first = usableDomains[0];
      return first ? first.effectiveDomain || first.domain : window.location.host;
    }
    if (effectiveDomain) return effectiveDomain;
    return typeof window !== 'undefined' ? window.location.host : 'your-domain.com';
  }, [effectiveDomain, usableDomains]);

  const previewSlugPath = useMemo(() => {
    const clean = customSlug.trim().replace(/^\/+|\/+$/g, '');
    if (clean) return clean;
    if (slugStyle === 'deep_news') return `news/2026/12/update-${sampleSlug}`;
    if (slugStyle === 'blog') return `daily-guide-${sampleSlug}`;
    return sampleSlug;
  }, [customSlug, slugStyle, sampleSlug]);

  const previewShareUrl = useMemo(() => {
    const directSample = `https://${previewHostLabel}/${previewSlugPath}`;
    const resolvedFmt: DomainLinkFormat =
      outputMode === 'auto' || outputMode === 'auto_mix' || outputMode === 'google_url'
        ? 'direct'
        : outputMode;
    return buildFormattedLinkPreview(
      directSample,
      previewSlugPath,
      resolvedFmt,
      resolvedFmt !== 'direct',
      'HTTZ2F',
      activePreviewDomainRecord?.customPrefix
    );
  }, [previewHostLabel, previewSlugPath, activePreviewDomainRecord, outputMode]);

  const getShareUrlByMode = (item: LinkProLink): string => {
    if (outputMode === 'direct' || outputMode === 'auto' || outputMode === 'auto_mix' || outputMode === 'google_url') {
      return item.directUrl || item.shortUrl;
    }
    if (outputMode === 'share_google') return item.shareGoogleUrl || item.shortUrl;
    if (outputMode === 'search_app') return item.searchAppUrl || item.shortUrl;
    if (outputMode === 'google_translate') return item.translateUrl || item.shortUrl;
    if (outputMode === 'google_translate_auto') {
      return item.translateAutoUrl || item.translateUrl || item.shortUrl;
    }
    return item.directUrl || item.shortUrl;
  };

  const detectedDestUrls = useMemo(() => parseMultiUrls(destInput), [destInput]);

  const imageCardLinks = useMemo(
    () =>
      links
        .filter(
          (l) =>
            (l.workspaceOwner || l.userEmail).toLowerCase() === workspaceEmail &&
            (Boolean(l.isImageCard) || Boolean(l.ogImage && l.ogImage.trim()))
        )
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [links, workspaceEmail]
  );

  const handleFilePicked = async (file: File | undefined) => {
    if (!file || uploading) return;
    setUploading(true);
    setImgLoadError(false);
    try {
      const uploaded = await onUploadImage(file);
      if (uploaded) {
        setImageUrl(uploaded);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleCopyWithFeedback = (val: string, id: string) => {
    onCopy(val);
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateLinks) {
      onShowToast('Your team role does not have permission to create links.', true);
      return;
    }
    if (isVipLocked) {
      onShowToast('Active VIP subscription required! Redeem a VIP code to create Image Card links.', true);
      onGoToPlans();
      return;
    }
    if (creating) return;

    if (!imageUrl.trim()) {
      onShowToast('Please upload a picture or paste an image URL first.', true);
      return;
    }
    if (!detectedDestUrls.length) {
      onShowToast('Please enter a valid destination URL.', true);
      return;
    }

    setCreating(true);
    try {
      const autoRot = effectiveDomain === '__auto__';
      const created = await onCreateLinks({
        genMode: detectedDestUrls.length > 1 ? 'bulk' : 'single',
        rawDest: detectedDestUrls.join(' | '),
        bulkUrls: detectedDestUrls.join('\n'),
        customSlug: customSlug.trim(),
        campaignTag: 'image-card',
        bulkTag: 'image-card',
        note: cardTitle.trim() ? `Image Card: ${cardTitle.trim()}` : 'Image Card Link',
        routeMode: 'live_redirect',
        qty: 1,
        customDomain: autoRot ? undefined : effectiveDomain || undefined,
        autoRotateDomain: autoRot,
        freshSubdomainPerLink,
        naturalBlogSlug: slugStyle === 'blog',
        deepNewsPath: slugStyle === 'deep_news',
        outputFormat:
          outputMode === 'auto' || outputMode === 'auto_mix' || outputMode === 'google_url'
            ? 'direct'
            : outputMode,
        inAppBreakout: false,
        isImageCard: true,
        ogTitle: cardTitle.trim(),
        ogDescription: '',
        ogImage: imageUrl.trim(),
      });

      if (created && created.length > 0) {
        setLastCreatedLink(created[0]);
        setImageUrl('');
        setDestInput('');
        setCardTitle('');
        setCustomSlug('');
        setImgLoadError(false);
      }
    } finally {
      setCreating(false);
    }
  };

  const resolvedPreviewSrc = imageUrl.trim();
  const effectiveHeadline = cardTitle.trim() || 'Featured Photo & Story';

  return (
    <div className="space-y-6">
      {/* Intro Line */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-slate-400">
          Upload a picture, enter your destination link, and generate a clickable image card on
          your added domains.
        </p>
        <div className="text-xs font-medium text-slate-400 tabular-nums shrink-0">
          {customDomains.length} domain{customDomains.length === 1 ? '' : 's'} ·{' '}
          <span className="font-semibold text-slate-100">{imageCardLinks.length} saved</span>
        </div>
      </div>

      {/* VIP SUBSCRIPTION LOCK BANNER */}
      {isVipLocked && (
        <div className="bg-red-950/45 border border-red-800/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-red-200">
              🔒 VIP Subscription Required to Create Image Cards
            </div>
            <p className="text-xs text-red-300/90 mt-0.5">
              Free accounts cannot generate links. Redeem an Admin VIP code in Plans to unlock Image Card Studio.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToPlans}
            className="px-4 py-2 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-[#dc2626] to-[#ea580c] cursor-pointer whitespace-nowrap"
          >
            Redeem VIP Code →
          </button>
        </div>
      )}

      {/* Recently Created Link Banner */}
      {lastCreatedLink && (
        <div className="bg-emerald-950/50 border border-emerald-800/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Image Card Link ready to share</span>
            </div>
            <div className="font-mono-code text-xs font-semibold text-emerald-200 break-all mt-1">
              {getShareUrlByMode(lastCreatedLink)}
            </div>
            {lastCreatedLink.directUrl &&
              getShareUrlByMode(lastCreatedLink) !== lastCreatedLink.directUrl && (
                <div className="font-mono-code text-[11px] text-sky-300 break-all mt-0.5">
                  FB Card Direct: {lastCreatedLink.directUrl}
                </div>
              )}
            <div className="text-[11px] text-emerald-400/90 mt-0.5 truncate">
              → {lastCreatedLink.destinationUrl}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() =>
                handleCopyWithFeedback(getShareUrlByMode(lastCreatedLink), 'latest')
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-xs cursor-pointer hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              {copiedId === 'latest' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
            {lastCreatedLink.directUrl &&
              getShareUrlByMode(lastCreatedLink) !== lastCreatedLink.directUrl && (
                <button
                  type="button"
                  onClick={() =>
                    handleCopyWithFeedback(lastCreatedLink.directUrl!, 'latest-direct')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white font-semibold text-xs cursor-pointer hover:bg-indigo-500 transition-colors whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedId === 'latest-direct' ? 'Copied FB' : 'Copy FB Direct'}</span>
                </button>
              )}
            <button
              type="button"
              onClick={() => setLastCreatedLink(null)}
              aria-label="Dismiss banner"
              className="p-2 rounded-xl border border-emerald-800 bg-emerald-950/80 text-emerald-300 hover:bg-emerald-900/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Two-Column Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Core Form */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className={`lg:col-span-7 bg-[#0f172a] border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5 shadow-[0_10px_30px_rgba(0,0,0,0.3)] ${
            isVipLocked ? 'opacity-75' : ''
          }`}
        >
          {/* 1. Picture Upload / URL */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[13px] font-semibold text-slate-100">
                1. Picture <span className="text-red-400">*</span>
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setImgLoadError(false);
                  }}
                  className="text-xs font-medium text-red-400 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleFilePicked(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border border-dashed p-5 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-indigo-400 bg-indigo-950/50'
                  : 'border-slate-700 bg-[#0b1120] hover:border-slate-500 hover:bg-[#11192d]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void handleFilePicked(f);
                }}
                className="hidden"
              />
              {uploading ? (
                <div className="py-3 text-xs font-semibold text-indigo-300">
                  Uploading picture...
                </div>
              ) : resolvedPreviewSrc ? (
                <div className="flex items-center gap-3.5 text-left">
                  <div className="w-20 h-14 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 shrink-0 flex items-center justify-center">
                    {!imgLoadError ? (
                      <img
                        src={resolvedPreviewSrc}
                        alt="Uploaded cover preview"
                        referrerPolicy="no-referrer"
                        onError={() => setImgLoadError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Picture ready — tap to change</span>
                    </div>
                    <div className="font-mono-code text-[11px] text-slate-400 truncate mt-0.5">
                      {resolvedPreviewSrc}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 py-1">
                  <div className="w-10 h-10 rounded-full bg-slate-800/90 border border-slate-700 flex items-center justify-center text-indigo-300">
                    <UploadCloud className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[13px] font-semibold text-slate-100">
                      Upload a picture or tap to browse
                    </div>
                    <div className="text-[11.5px] text-slate-400 mt-0.5">
                      Any size or format (auto-resized to 1200×630 for FB &amp; WhatsApp Channel)
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  setImgLoadError(false);
                }}
                placeholder="Or paste image URL (https://...)"
                className="w-full font-mono-code pl-9 pr-3.5 py-2.5 border border-slate-700 rounded-xl text-[12.5px] bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          {/* 2. Destination Link */}
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[13px] font-semibold text-slate-100">
                2. Destination Link (Any URL, Google Search / Translate / Rotating Pool){' '}
                <span className="text-red-400">*</span>
              </label>
              {detectedDestUrls.length > 1 && (
                <span className="text-[11px] font-medium text-emerald-400 tabular-nums">
                  {detectedDestUrls.length} backup URLs
                </span>
              )}
            </div>
            <textarea
              rows={2}
              value={destInput}
              onChange={(e) => setDestInput(e.target.value)}
              placeholder="https://your-real-link.com/landing (or paste Google Search, Google Translate, or multiple URLs separated by | or new lines)"
              className="w-full font-mono-code px-3.5 py-2.5 border border-slate-700 rounded-xl text-[12.5px] bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {/* 3. Card Headline */}
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <label className="block text-[13px] font-semibold text-slate-100">
              3. Headline <span className="font-normal text-slate-500">(Optional)</span>
            </label>
            <input
              type="text"
              maxLength={100}
              value={cardTitle}
              onChange={(e) => setCardTitle(e.target.value)}
              placeholder="Title shown under the picture on Facebook or X"
              className="w-full px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {/* 4. Added Domain Selection */}
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[13px] font-semibold text-slate-100">
                4. Domain <span className="text-red-400">*</span>
              </label>
              <button
                type="button"
                onClick={onGoToTeamDomains}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Domain</span>
              </button>
            </div>
            <div className="relative">
              <Globe className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={effectiveDomain}
                onChange={(e) => {
                  setSelectedDomain(e.target.value);
                  setDomainDirty(true);
                }}
                className="w-full pl-10 pr-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] font-medium bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500"
              >
                {customDomains.length > 0 && (
                  <option value="__auto__">
                    Auto-Rotate Working Domains ({usableDomains.length})
                  </option>
                )}
                {!disallowHostDomain && <option value="">Default Server Domain</option>}
                {disallowHostDomain && customDomains.length === 0 && (
                  <option value="">No Domain Added — Click Add Domain</option>
                )}
                {customDomains.map((dom) => {
                  const hostVal = dom.effectiveDomain || dom.domain;
                  return (
                    <option key={dom.id} value={hostVal}>
                      {hostVal}
                      {dom.dailySubdomainEnabled ? ' (Daily)' : ''}
                      {dom.isDefault ? ' · Default' : ''}
                      {dom.dnsStatus === 'error' ? ' · DNS Error' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* 5. Output Link Format & Path Style */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-[13px] font-semibold text-slate-100">
                5. Output Link Format &amp; Path Style
              </label>
              <button
                type="button"
                onClick={() => setFreshSubdomainPerLink((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  freshSubdomainPerLink
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70'
                    : 'bg-[#0b1120] text-slate-400 border-slate-700'
                }`}
              >
                {freshSubdomainPerLink ? '🎲 Fresh Sub/Link: ON' : 'Same Sub/Link'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1120] p-1">
              {(
                [
                  { id: 'direct', label: '⚡ Direct (FB + X Card)', active: 'bg-emerald-600' },
                  { id: 'share_google', label: '🔗 Share.google (FB + X)', active: 'bg-teal-600' },
                  { id: 'search_app', label: '🔍 Search.app (FB + X)', active: 'bg-violet-600' },
                  { id: 'google_translate_auto', label: '🌐 Translate (sl=auto)', active: 'bg-sky-600' },
                  { id: 'google_translate', label: '🌐 Translate (?u=)', active: 'bg-cyan-700' },
                  { id: 'auto_mix', label: '🎲 Auto-Mix (FB + X)', active: 'bg-pink-600' },
                  { id: 'auto', label: '✨ Domain Format', active: 'bg-indigo-600' },
                  { id: 'google_url', label: '🔒 Google Redirect (No Image)', active: 'bg-amber-600' },
                ] as const
              ).map((opt) => {
                const lockedOpt =
                  opt.id !== 'auto' && !doesLinkFormatSupportCustomImage(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={lockedOpt}
                    title={
                      lockedOpt
                        ? 'Locked: Google hides custom preview images on this wrapper format'
                        : opt.label
                    }
                    onClick={() => {
                      if (!lockedOpt) setOutputMode(opt.id);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                      lockedOpt
                        ? 'opacity-45 cursor-not-allowed text-slate-500 bg-slate-900/60'
                        : outputMode === opt.id
                        ? `${opt.active} text-white shadow-sm cursor-pointer`
                        : 'text-slate-400 hover:text-slate-100 cursor-pointer'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] text-emerald-300/90 bg-emerald-950/40 border border-emerald-800/60 rounded-xl px-3 py-2">
              ✅ For <strong>100% Facebook PC + Mobile Photo Card Previews</strong>, always share the{' '}
              <strong>⚡ Direct (FB Direct)</strong> URL. Google wrappers (<strong>Share.google</strong>,{' '}
              <strong>Search.app</strong>, <strong>Translate</strong>) redirect cleanly on click, while Google
              domains hide custom images on social previews.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="inline-flex items-center rounded-xl border border-slate-800 bg-[#0b1120] p-1">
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
                    className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-all ${
                      slugStyle === st.id
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value)}
                placeholder="Custom slug (optional, e.g. viral-story)"
                className="w-full font-mono-code px-3 py-2 border border-slate-700 rounded-xl text-xs bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creating || isVipLocked || !canCreateLinks}
            className="w-full py-3.5 px-6 rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-[#4f46e5] via-[#7c3aed] to-[#6366f1] shadow-[0_10px_24px_rgba(79,70,229,0.28)] hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
          >
            {isVipLocked
              ? 'VIP Subscription Required — Redeem Code in Plans'
              : !canCreateLinks
              ? 'Link Creation Disabled'
              : creating
              ? 'Creating Image Card Link...'
              : 'Create Image Card Link'}
          </button>
        </form>

        {/* Right: Live Social Preview */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 bg-[#0f172a] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-[0_10px_30px_rgba(0,0,0,0.3)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Card Preview</h3>
              <p className="text-[11.5px] text-slate-400">How your link appears when shared</p>
            </div>
            <div className="inline-flex rounded-xl bg-[#0b1120] border border-slate-800 p-1 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewPlatform('facebook')}
                className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer whitespace-nowrap transition-all ${
                  previewPlatform === 'facebook'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Facebook
              </button>
              <button
                type="button"
                onClick={() => setPreviewPlatform('twitter')}
                className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer whitespace-nowrap transition-all ${
                  previewPlatform === 'twitter'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                X / Twitter
              </button>
            </div>
          </div>

          {previewPlatform === 'facebook' ? (
            <div className="rounded-xl border border-slate-800 overflow-hidden bg-[#18191a]">
              <div className="aspect-[1200/630] bg-[#0b1120] relative flex items-center justify-center overflow-hidden">
                {resolvedPreviewSrc && !imgLoadError ? (
                  <img
                    src={resolvedPreviewSrc}
                    alt={effectiveHeadline}
                    referrerPolicy="no-referrer"
                    onError={() => setImgLoadError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center px-6 flex flex-col items-center gap-2">
                    <div className="w-11 h-11 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-medium text-slate-400">
                      Upload a picture to preview card
                    </div>
                  </div>
                )}
              </div>
              <div className="p-3.5 bg-[#242526] border-t border-slate-800">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400 truncate">
                  {previewHostLabel}
                </div>
                <div className="text-[14px] font-bold text-slate-100 leading-snug mt-0.5 line-clamp-2">
                  {effectiveHeadline}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-800 overflow-hidden bg-[#0b1120]">
              <div className="aspect-[1200/630] bg-[#090d16] relative flex items-center justify-center overflow-hidden">
                {resolvedPreviewSrc && !imgLoadError ? (
                  <img
                    src={resolvedPreviewSrc}
                    alt={effectiveHeadline}
                    referrerPolicy="no-referrer"
                    onError={() => setImgLoadError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center px-6 flex flex-col items-center gap-2">
                    <div className="w-11 h-11 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-medium text-slate-400">
                      Upload a picture to preview card
                    </div>
                  </div>
                )}
                <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded bg-black/80 text-slate-100 text-[10.5px] font-medium border border-white/10">
                  {previewHostLabel}
                </span>
              </div>
              <div className="p-3.5 border-t border-slate-800">
                <div className="text-[13.5px] font-semibold text-slate-100 line-clamp-1">
                  {effectiveHeadline}
                </div>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-800 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-400">Generated Link Preview</span>
              <span className="text-[10.5px] font-semibold text-indigo-300">
                {getDomainFormatBadgeLabel(
                  outputMode === 'auto' ? 'direct' : outputMode
                )}
              </span>
            </div>
            <div className="font-mono-code text-[11.5px] font-semibold text-emerald-400 break-all">
              {previewShareUrl}
            </div>
          </div>
        </div>
      </div>

      {/* Saved Image Cards Table */}
      <div className="bg-[#0f172a] border border-slate-800 rounded-2xl overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.3)]">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-100">Saved Image Card Links</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Copy and share directly on Facebook, X, or WhatsApp
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-300 tabular-nums">
            {imageCardLinks.length} total
          </span>
        </div>

        {imageCardLinks.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-11 h-11 rounded-full bg-slate-800 text-slate-400 border border-slate-700 flex items-center justify-center mx-auto mb-3">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-100">No Image Card Links yet</div>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Upload a picture and enter your destination URL above to generate your first card
              link.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#0b1120] border-b border-slate-800 text-slate-400 text-[11px] font-semibold">
                  <th className="text-left px-4 py-3">Picture &amp; Headline</th>
                  <th className="text-left px-4 py-3">Share Link &amp; Destination</th>
                  <th className="text-right px-4 py-3">Clicks</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {imageCardLinks.map((item) => {
                  const shareUrl = getShareUrlByMode(item);
                  const directCardUrl = item.directUrl || item.shortUrl;
                  return (
                    <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="w-16 h-11 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 shrink-0 flex items-center justify-center">
                            {item.ogImage ? (
                              <img
                                src={item.ogImage}
                                alt={item.ogTitle || 'Card cover'}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-slate-500" />
                            )}
                          </div>
                          <div className="min-w-0 max-w-[220px]">
                            <div className="font-semibold text-slate-100 truncate">
                              {item.ogTitle || 'Image Card Link'}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {fmtDate(item.createdAt)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-middle max-w-[340px]">
                        <a
                          href={shareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono-code font-semibold text-emerald-400 break-all no-underline hover:underline"
                        >
                          {shareUrl}
                        </a>
                        {directCardUrl !== shareUrl && (
                          <div className="font-mono-code text-[10.5px] text-sky-400 mt-0.5 break-all">
                            FB Direct: {directCardUrl}
                          </div>
                        )}
                        <div className="font-mono-code text-[11px] text-slate-400 mt-0.5 truncate">
                          → {item.destinationUrl}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-middle text-right tabular-nums">
                        <div className="text-sm font-bold text-slate-100">{item.clicks || 0}</div>
                        {item.lastCountry && (
                          <div className="text-[11px] text-slate-400">{item.lastCountry}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyWithFeedback(shareUrl, item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold text-[11px] cursor-pointer hover:bg-indigo-500"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                          </button>
                          {directCardUrl !== shareUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyWithFeedback(directCardUrl, `${item.id}-fb`)
                              }
                              title="Copy Direct URL for Facebook Image Card Preview"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold text-[11px] cursor-pointer hover:bg-emerald-600"
                            >
                              <span>{copiedId === `${item.id}-fb` ? 'Copied' : 'FB Direct'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onHitMain(item.id)}
                            title="Open destination"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 font-medium text-[11px] cursor-pointer hover:bg-slate-800"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            title="Edit card"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 font-medium text-[11px] cursor-pointer hover:bg-slate-800"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={!canDeleteLinks}
                            onClick={() => void onDeleteItem(item.id)}
                            title="Delete card"
                            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-red-900/70 bg-red-950/60 text-red-300 cursor-pointer hover:bg-red-900/70 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
