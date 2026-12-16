import type { DomainLinkFormat, LinkProAdConfig, LinkProState, RouteMode } from './types';

function encodeShortKeyPathClient(shortKey: string): string {
  return (shortKey || '')
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export function doesLinkFormatSupportCustomImage(format?: DomainLinkFormat): boolean {
  return format !== 'search_app' && format !== 'google_url' && format !== 'auto_mix';
}

function encodeInnerQuerySeparatorsClient(rawUrl: string): string {
  return encodeURIComponent(String(rawUrl || '').trim());
}

export function buildFormattedLinkPreview(
  directShortUrl: string,
  shortKey: string,
  format: DomainLinkFormat,
  appendQueryTag: boolean,
  queryTag = 'HTTZ2F',
  customPrefix?: string
): string {
  const cleanTag = (queryTag || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const taggedDirectUrl =
    appendQueryTag && cleanTag
      ? `${directShortUrl}${directShortUrl.includes('?') ? '&' : '?'}${cleanTag}`
      : directShortUrl;
  const paramSafeTaggedUrl = encodeInnerQuerySeparatorsClient(taggedDirectUrl);

  const cleanDirectSafe = encodeInnerQuerySeparatorsClient(directShortUrl);
  const outerTagSuffix = appendQueryTag && cleanTag ? `&${cleanTag}` : '';

  const effectiveFormat: DomainLinkFormat =
    format === 'auto_mix' ? 'direct' : format;

  if (effectiveFormat === 'direct') {
    return taggedDirectUrl;
  }
  if (effectiveFormat === 'share_google') {
    return `https://share.google/?link=${cleanDirectSafe}${outerTagSuffix}`;
  }
  if (effectiveFormat === 'google_translate') {
    return `https://translate.google.com/translate?u=${cleanDirectSafe}${outerTagSuffix}`;
  }
  if (effectiveFormat === 'google_translate_auto') {
    return `https://translate.google.com/translate?sl=auto&tl=en&hl=en&u=${cleanDirectSafe}${outerTagSuffix}`;
  }
  if (effectiveFormat === 'google_url') {
    return `https://www.google.com/url?q=${cleanDirectSafe}${outerTagSuffix}`;
  }
  if (effectiveFormat === 'custom' && customPrefix?.trim()) {
    const rawPrefix = customPrefix.trim();
    const prefix = /^https?:\/\//i.test(rawPrefix) ? rawPrefix : `https://${rawPrefix}`;
    if (prefix.includes('{url}') || prefix.includes('{slug}') || prefix.includes('{tag}')) {
      return prefix
        .replace(/\{url\}/g, paramSafeTaggedUrl)
        .replace(/\{slug\}/g, encodeShortKeyPathClient(shortKey))
        .replace(/\{tag\}/g, cleanTag);
    }
    if (prefix.includes('?') && appendQueryTag && cleanTag) {
      return `${prefix}${cleanDirectSafe}${outerTagSuffix}`;
    }
    if (prefix.includes('?') || prefix.endsWith('=')) {
      return `${prefix}${paramSafeTaggedUrl}`;
    }
    const cleanOrigin = prefix.replace(/\/+$/, '');
    const slugPath = encodeShortKeyPathClient(shortKey);
    const suffixTag = appendQueryTag && cleanTag ? `?${cleanTag}` : '';
    return `${cleanOrigin}/${slugPath}${suffixTag}`;
  }
  if (effectiveFormat === 'search_app') {
    return `https://search.app/?link=${cleanDirectSafe}${outerTagSuffix}`;
  }
  return taggedDirectUrl;
}

export function getDomainFormatBadgeLabel(format?: DomainLinkFormat): string {
  if (format === 'share_google') return '🔗 Share.google';
  if (format === 'google_translate_auto') return '🌐 Translate (sl=auto)';
  if (format === 'google_translate') return '🌐 Translate (?u=)';
  if (format === 'google_url') return '🔗 Google Redirect';
  if (format === 'auto_mix') return '🎲 Auto-Mix Rotate';
  if (format === 'search_app') return '🔍 Search.app';
  if (format === 'custom') return '🧩 Custom Prefix';
  return '⚡ Direct (FB Fast)';
}

export const DB_KEY = 'linkpro_1920_live_redirect_v11';

export const GEO_LIST = [
  'United States 🇺🇸',
  'United Kingdom 🇬🇧',
  'Bangladesh 🇧🇩',
  'Saudi Arabia 🇸🇦',
  'Canada 🇨🇦',
  'Germany 🇩🇪',
];

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function randId(len = 10): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export function randToken(): string {
  return `tok_${randId(16)}`;
}

export function randCode(days: number): string {
  const p = Math.random().toString(36).substring(2, 6).toUpperCase();
  const n = Math.floor(1000 + Math.random() * 9000);
  return `VIP-${days}D-${p}${n}`;
}

export function fmtDate(ts: number | null | undefined): string {
  if (!ts) return 'N/A';
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function daysLeft(exp: number | null | undefined): number {
  if (!exp) return 0;
  const d = exp - Date.now();
  return d > 0 ? Math.ceil(d / 86400000) : 0;
}

export function normalizeUrl(raw: string | null | undefined): string {
  const t = (raw || '').trim();
  if (!t) return '';
  return t.startsWith('http://') || t.startsWith('https://') ? t : `https://${t}`;
}

export function parseUrlPool(raw: string | null | undefined): string[] {
  return (raw || '')
    .split('|')
    .map(normalizeUrl)
    .filter(Boolean);
}

export function parseMultiUrls(raw: string | null | undefined): string[] {
  const parts = (raw || '')
    .split(/[\s|;\n\r]+|,(?=\s*(?:https?:\/\/|[a-z0-9-]+\.[a-z]{2,}))/i)
    .map((s) => s.trim().replace(/^["'\s<>]+|["'\s<>,;]+$/g, ''))
    .filter(Boolean)
    .map((s) => {
      if (/^javascript:/i.test(s) || /^data:/i.test(s) || /^vbscript:/i.test(s)) return '';
      return normalizeUrl(s);
    })
    .filter(Boolean);
  return Array.from(new Set(parts));
}

export function encodeB64Url(url: string): string {
  try {
    return window
      .btoa(unescape(encodeURIComponent(url)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function getBasePageUrl(): string {
  if (typeof window === 'undefined') return '/';
  return window.location.origin + window.location.pathname;
}

export function resolveMainHitUrl(
  pool: string[] | undefined,
  mode: RouteMode,
  slug: string,
  clickIndex: number,
  rotateOn: boolean
): string {
  const list = Array.isArray(pool) && pool.length > 0 ? pool : ['https://example.com'];
  const chosen = rotateOn ? list[clickIndex % list.length] : list[0];
  if (mode === 'live_redirect_tag') {
    const sep = chosen.includes('?') ? '&' : '?';
    return `${chosen}${sep}ref=${encodeURIComponent(`${slug || 'lnk'}_${clickIndex + 1}`)}`;
  }
  return chosen;
}

export function buildWorkingRedirectLink(
  mainTargetUrl: string,
  slug: string,
  index: number,
  adConfig: LinkProAdConfig
): string {
  const base = getBasePageUrl();
  const encMain = encodeB64Url(mainTargetUrl);
  const sponsorUrl = normalizeUrl(adConfig.adsterraUrl || '');
  const interval = Math.max(1, Number.parseInt(String(adConfig.clickInterval), 10) || 3);
  const triggerAd = Boolean(adConfig.enabled && sponsorUrl && (index + 1) % interval === 0);
  const adPart = triggerAd ? `&ad=${encodeB64Url(sponsorUrl)}` : '';
  const idPart = slug ? `&id=${encodeURIComponent(slug)}` : '';
  return `${base}?go=${encMain}${idPart}${adPart}`;
}

export function defaultState(): LinkProState {
  const now = Date.now();
  return {
    users: [
      {
        id: 'usr_admin',
        email: 'admin',
        password: 'lol123',
        name: 'Super Admin',
        role: 'admin',
        planName: 'VIP Lifetime Admin',
        planExpiresAt: now + 3650 * 86400000,
        createdAt: now - 86400000 * 5,
        isBanned: false,
        sessionToken: 'tok_admin_1920',
      },
    ],
    links: [],
    codes: [
      {
        id: 'c1',
        code: 'VIP-7D-2026',
        days: 7,
        planLabel: '7 Days VIP Pass',
        isUsed: false,
        usedBy: null,
        usedAt: null,
        createdAt: now - 86400000,
      },
      {
        id: 'c2',
        code: 'VIP-15D-PRO88',
        days: 15,
        planLabel: '15 Days VIP Pass',
        isUsed: false,
        usedBy: null,
        usedAt: null,
        createdAt: now - 43200000,
      },
      {
        id: 'c3',
        code: 'VIP-30D-GOLD99',
        days: 30,
        planLabel: '30 Days VIP Pass',
        isUsed: false,
        usedBy: null,
        usedAt: null,
        createdAt: now - 21600000,
      },
    ],
    rotateEnabled: true,
    adConfig: {
      enabled: true,
      adsterraUrl: 'https://www.profitablecpmrate.com/sponsor-smartlink-vip',
      clickInterval: 3,
      todayDate: todayKey(),
      todayAdShows: 0,
      lifetimeAdShows: 0,
    },
    session: null,
  };
}

export function loadState(): LinkProState {
  const base = defaultState();
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<LinkProState>;
    const merged: LinkProState = {
      ...base,
      ...parsed,
      users: Array.isArray(parsed.users) ? parsed.users : base.users,
      links: Array.isArray(parsed.links) ? parsed.links : base.links,
      codes: Array.isArray(parsed.codes) ? parsed.codes : base.codes,
      adConfig: { ...base.adConfig, ...(parsed.adConfig || {}) },
    };
    if (merged.adConfig.todayDate !== todayKey()) {
      merged.adConfig.todayDate = todayKey();
      merged.adConfig.todayAdShows = 0;
    }
    const adm = merged.users.find((u) => u.role === 'admin' || u.email === 'admin');
    if (adm) {
      adm.email = 'admin';
      adm.password = 'lol123';
      adm.isBanned = false;
    }
    return merged;
  } catch {
    return base;
  }
}

export function saveState(state: LinkProState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}
