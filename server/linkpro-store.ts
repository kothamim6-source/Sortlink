import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type RouteMode = 'live_redirect' | 'live_redirect_tag';
export type NoticeTone = 'purple' | 'amber' | 'green' | 'red';

export type TeamRole = 'owner' | 'manager' | 'member';

export interface TeamPermissions {
  canCreateLinks: boolean;
  canEditLinks: boolean;
  canDeleteLinks: boolean;
  canManageDomains: boolean;
}

export interface ServerUser {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: 'admin' | 'user';
  planName: string;
  planExpiresAt: number;
  createdAt: number;
  isBanned: boolean;
  banReason?: string;
  sessionToken: string | null;
  rotateEnabled: boolean;
  teamOwnerEmail?: string;
  teamRole?: TeamRole;
  teamPermissions?: TeamPermissions;
}

export type DomainLinkFormat =
  | 'direct'
  | 'share_google'
  | 'search_app'
  | 'google_translate'
  | 'google_translate_auto'
  | 'google_url'
  | 'auto_mix'
  | 'custom';

export interface ServerCustomDomain {
  id: string;
  domain: string;
  workspaceOwner: string;
  addedByEmail: string;
  addedByName: string;
  isDefault: boolean;
  isGlobal?: boolean;
  dailySubdomainEnabled?: boolean;
  activeSubdomain?: string;
  activeSubdomainDate?: string;
  subdomainSeed?: number;
  previousSubdomains?: string[];
  linkFormat?: DomainLinkFormat;
  customPrefix?: string;
  appendQueryTag?: boolean;
  provider?: 'manual' | 'cloudflare' | 'vercel';
  providerStatus?: 'connected' | 'pending' | 'error';
  providerDetail?: string;
  nameservers?: string[];
  providerZoneId?: string;
  dnsStatus: 'pending' | 'verified' | 'error';
  dnsDetail: string;
  lastCheckedAt?: number;
  createdAt: number;
}

export interface UrlHealthStatus {
  status: 'healthy' | 'broken';
  reason: string;
  statusCode?: number;
  checkedAt: number;
}

export type DeviceTarget = 'android' | 'ios' | 'desktop';

export interface GeoRedirectRule {
  countryCode: string;
  url: string;
}

export type DeviceRedirectRules = Partial<Record<DeviceTarget, string>>;

export interface UtmConfig {
  enabled: boolean;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
}

export interface ServerHitLog {
  id: string;
  linkId: string;
  ownerEmail: string;
  shortKey: string;
  targetUrl: string;
  country: string;
  device: 'mobile' | 'desktop';
  os?: DeviceTarget;
  browser?: string;
  routeSource?: 'geo' | 'device' | 'pool' | 'bot_blocked';
  routeDetail?: string;
  adTriggered: boolean;
  failoverUsed: boolean;
  inAppBreakoutUsed?: boolean;
  utmApplied?: boolean;
  brokenUrlsFound?: string[];
  timestamp: number;
}

export interface ServerLink {
  id: string;
  userEmail: string;
  userName: string;
  workspaceOwner?: string;
  customDomain?: string;
  linkFormat?: DomainLinkFormat;
  shortKey: string;
  queryTag?: string;
  routeMode: RouteMode;
  urlPool: string[];
  urlWeights?: Record<string, number>;
  urlClickStats?: Record<string, number>;
  rotateItem: boolean;
  destinationUrl: string;
  campaignTag: string;
  note: string;
  status: string;
  clicks: number;
  todayClicks: number;
  userTodayDate: string;
  adminClicks: number;
  adminTodayShows: number;
  adminTodayDate: string;
  cycleCounter: number;
  lastCountry: string | null;
  dailyHistory?: Record<string, number>;
  countryStats?: Record<string, number>;
  deviceStats?: { mobile: number; desktop: number; android?: number; ios?: number };
  browserStats?: Record<string, number>;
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
  botsBlocked?: number;
  brokenUrls?: string[];
  urlHealth?: Record<string, UrlHealthStatus>;
  lastHealthCheckAt?: number;
  createdAt: number;
}

export interface ServerCode {
  id: string;
  code: string;
  days: number;
  planLabel: string;
  isUsed: boolean;
  usedBy: string | null;
  usedAt: number | null;
  createdAt: number;
}

export interface ServerAdConfig {
  enabled: boolean;
  adsterraUrl: string;
  adUrls?: string[];
  adRotationIndex?: number;
  clickInterval: number;
  todayDate: string;
  todayAdShows: number;
  lifetimeAdShows: number;
}

export interface ServerNoticeBanner {
  enabled: boolean;
  title: string;
  message: string;
  tone: NoticeTone;
  updatedAt: number;
}

export interface ServerHealthMonitorConfig {
  enabled: boolean;
  intervalMinutes: number;
  lastSweepAt: number;
  lastSweepCheckedLinks: number;
  lastSweepCheckedUrls: number;
  lastSweepBrokenUrls: number;
  telegramBotToken: string;
  telegramChatId: string;
}

export interface ServerBrandSecurityConfig {
  hideDashboardOnCustomDomains: boolean;
  rootAction: 'blank' | 'redirect';
  rootRedirectUrl: string;
  disallowHostDomainForLinks: boolean;
}

export type DomainAutoConnectProvider = 'none' | 'cloudflare' | 'vercel';

export interface ServerDomainAutoConnectConfig {
  provider: DomainAutoConnectProvider;
  originUrl: string;
  cloudflareApiToken: string;
  cloudflareAccountId: string;
  vercelApiToken: string;
  vercelTeamId: string;
  vercelProjectId: string;
  vercelProjectName: string;
  lastConnectedAt: number;
  lastStatusMessage: string;
}

export interface LinkProDatabase {
  users: ServerUser[];
  links: ServerLink[];
  codes: ServerCode[];
  customDomains: ServerCustomDomain[];
  adConfig: ServerAdConfig;
  noticeBanner: ServerNoticeBanner;
  healthMonitor: ServerHealthMonitorConfig;
  brandSecurity: ServerBrandSecurityConfig;
  domainAutoConnect: ServerDomainAutoConnectConfig;
  domainRotationIndex?: number;
  formatRotationIndex?: number;
  recentHits: ServerHitLog[];
}

export interface DailyClickPoint {
  date: string;
  label: string;
  clicks: number;
}

export interface CountryStatPoint {
  country: string;
  clicks: number;
}

export interface BrowserStatPoint {
  browser: string;
  clicks: number;
}

export interface LinkProAnalytics {
  last7Days: DailyClickPoint[];
  devices: { mobile: number; desktop: number; android: number; ios: number };
  browsers: BrowserStatPoint[];
  botsBlocked: number;
  topCountries: CountryStatPoint[];
}

function resolveAppRoot(): string {
  const candidates: string[] = [];
  const cwd = process.cwd();
  let thisDir = '';
  try {
    const thisFile = fileURLToPath(import.meta.url);
    thisDir = path.dirname(thisFile);
  } catch {
    thisDir = '';
  }

  for (const dir of [thisDir, cwd, thisDir ? path.dirname(thisDir) : '']) {
    if (dir && !candidates.includes(dir)) {
      candidates.push(dir);
    }
  }

  // 1. Always prefer the directory that already contains persisted data
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, 'data', 'linkpro-db.json')) ||
      fs.existsSync(path.join(dir, 'data', 'linkpro-db.bak.json'))
    ) {
      return dir;
    }
  }

  // 2. Otherwise prefer the directory containing server/app files (thisDir first for cPanel Passenger)
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, 'cpanel_dist')) ||
      fs.existsSync(path.join(dir, 'server.mjs')) ||
      fs.existsSync(path.join(dir, 'package.json')) ||
      fs.existsSync(path.join(dir, 'dist'))
    ) {
      return dir;
    }
  }

  return thisDir || cwd;
}

export const appRoot = resolveAppRoot();

const dbFilePath = process.env.LINKPRO_DB_PATH
  ? path.resolve(process.env.LINKPRO_DB_PATH)
  : path.join(appRoot, 'data', 'linkpro-db.json');

export const uploadsDir = process.env.LINKPRO_UPLOADS_DIR
  ? path.resolve(process.env.LINKPRO_UPLOADS_DIR)
  : process.env.LINKPRO_DB_PATH
  ? path.join(path.dirname(dbFilePath), 'uploads')
  : path.join(appRoot, 'data', 'uploads');

const dbBackupFilePath = `${dbFilePath.replace(/\.json$/i, '')}.bak.json`;

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function isoDateKey(ts = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function randId(len = 10): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return out;
}

export function randToken(): string {
  return `tok_${crypto.randomBytes(12).toString('hex')}`;
}

export function randCode(days: number): string {
  const p = crypto.randomBytes(2).toString('hex').toUpperCase();
  const n = crypto.randomInt(1000, 9999);
  return `VIP-${days}D-${p}${n}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function normalizeUrl(raw: string | null | undefined): string {
  const t = (raw || '').trim();
  if (!t) return '';
  if (/^javascript:/i.test(t) || /^data:/i.test(t) || /^vbscript:/i.test(t)) {
    return '';
  }
  const withProto = t.startsWith('http://') || t.startsWith('https://') ? t : `https://${t}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function parseUrlPool(raw: string | null | undefined): string[] {
  return (raw || '')
    .split('|')
    .map(normalizeUrl)
    .filter(Boolean);
}

export function parseMultiUrls(raw: string | null | undefined): string[] {
  const parts = (raw || '')
    .split(/[\s|\n\r]+|,(?=\s*https?:\/\/)/i)
    .map(normalizeUrl)
    .filter(Boolean);
  return Array.from(new Set(parts));
}

export function sanitizeGeoRules(input: unknown): GeoRedirectRule[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: GeoRedirectRule[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const rawCc = String((item as { countryCode?: unknown }).countryCode || '')
      .trim()
      .toUpperCase();
    const rawUrl = String((item as { url?: unknown }).url || '');
    if (!/^[A-Z]{2}$/.test(rawCc) || seen.has(rawCc)) continue;
    const cleanUrl = normalizeUrl(rawUrl);
    if (!cleanUrl) continue;
    seen.add(rawCc);
    out.push({ countryCode: rawCc, url: cleanUrl });
    if (out.length >= 40) break;
  }
  return out;
}

export function sanitizeDeviceRules(input: unknown): DeviceRedirectRules {
  if (!input || typeof input !== 'object') return {};
  const obj = input as Record<string, unknown>;
  const out: DeviceRedirectRules = {};
  for (const key of ['android', 'ios', 'desktop'] as const) {
    if (typeof obj[key] === 'string') {
      const clean = normalizeUrl(obj[key] as string);
      if (clean) out[key] = clean;
    }
  }
  return out;
}

export function sanitizeUrlWeights(input: unknown, pool: string[]): Record<string, number> {
  if (!input || typeof input !== 'object' || !pool.length) return {};
  const raw = input as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const url of pool) {
    const val = raw[url];
    const num = Number.parseInt(String(val ?? ''), 10);
    if (Number.isFinite(num) && num >= 1 && num <= 1000) {
      out[url] = num;
    }
  }
  return out;
}

export function sanitizeOgImageInput(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\/media\/[a-zA-Z0-9._-]{4,140}$/.test(trimmed)) {
    return trimmed;
  }
  return normalizeUrl(trimmed);
}

export function sanitizeUtmConfig(input: unknown): UtmConfig | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const obj = input as Record<string, unknown>;
  const enabled = Boolean(obj.enabled);
  const cleanField = (val: unknown) =>
    typeof val === 'string' ? val.trim().slice(0, 80) : '';
  const utmSource = cleanField(obj.utmSource);
  const utmMedium = cleanField(obj.utmMedium);
  const utmCampaign = cleanField(obj.utmCampaign);
  const utmContent = cleanField(obj.utmContent);
  const utmTerm = cleanField(obj.utmTerm);
  if (!enabled && !utmSource && !utmMedium && !utmCampaign && !utmContent && !utmTerm) {
    return undefined;
  }
  return {
    enabled,
    utmSource,
    utmMedium,
    utmCampaign,
    utmContent,
    utmTerm,
  };
}

export function applyUtmParams(
  targetUrl: string,
  utm: UtmConfig | undefined,
  ctx: {
    slug: string;
    campaign: string;
    country: string;
    device: string;
    os: string;
    browser: string;
    domain: string;
  }
): { url: string; applied: boolean } {
  if (!utm?.enabled || !targetUrl) {
    return { url: targetUrl, applied: false };
  }
  const replaceMacros = (val: string) =>
    val
      .replace(/\{slug\}/gi, ctx.slug || '')
      .replace(/\{campaign\}/gi, ctx.campaign || 'general')
      .replace(/\{country\}/gi, ctx.country || 'XX')
      .replace(/\{device\}/gi, ctx.device || 'desktop')
      .replace(/\{os\}/gi, ctx.os || 'desktop')
      .replace(/\{browser\}/gi, (ctx.browser || 'other').toLowerCase())
      .replace(/\{domain\}/gi, ctx.domain || '');

  try {
    const parsed = new URL(targetUrl);
    let changed = false;
    const pairs: Array<[string, string | undefined]> = [
      ['utm_source', utm.utmSource],
      ['utm_medium', utm.utmMedium],
      ['utm_campaign', utm.utmCampaign],
      ['utm_content', utm.utmContent],
      ['utm_term', utm.utmTerm],
    ];
    for (const [paramKey, rawVal] of pairs) {
      if (!rawVal || !rawVal.trim()) continue;
      const expanded = replaceMacros(rawVal.trim());
      if (expanded) {
        parsed.searchParams.set(paramKey, expanded);
        changed = true;
      }
    }
    return { url: parsed.toString(), applied: changed };
  } catch {
    return { url: targetUrl, applied: false };
  }
}

export function isPlatformSubdomainHost(raw: string | null | undefined): boolean {
  const host = (raw || '').trim().toLowerCase();
  if (!host) return false;
  return (
    host.endsWith('.workers.dev') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.onrender.com') ||
    host.endsWith('.herokuapp.com') ||
    host.endsWith('.trycloudflare.com')
  );
}

export function normalizeCustomDomain(raw: string | null | undefined): string {
  let val = (raw || '').trim().toLowerCase();
  if (!val) return '';
  val = val.replace(/^https?:\/\//i, '');
  val = val.split(/[/?#]/)[0] || '';
  val = val.split(':')[0] || '';
  val = val.replace(/^\*\./, '');
  val = val.replace(/\.+$/, '');
  if (!val || val.length < 3 || val.length > 253) return '';
  if (
    val === 'localhost' ||
    val.endsWith('.localhost') ||
    val.endsWith('.local') ||
    val.endsWith('.internal') ||
    net.isIP(val)
  ) {
    return '';
  }
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(val)) {
    return '';
  }
  return val;
}

export function sanitizeDomainLinkFormat(raw: unknown): DomainLinkFormat {
  if (
    raw === 'direct' ||
    raw === 'share_google' ||
    raw === 'search_app' ||
    raw === 'google_translate' ||
    raw === 'google_translate_auto' ||
    raw === 'google_url' ||
    raw === 'auto_mix' ||
    raw === 'custom'
  ) {
    return raw;
  }
  return 'direct';
}

export function sanitizeCustomPrefix(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return '';
  if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed) || /^vbscript:/i.test(trimmed)) {
    return '';
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function encodeShortKeyPath(shortKey: string): string {
  return (shortKey || '')
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export function deriveDeterministicTag(seed: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const digest = crypto.createHash('sha256').update(seed || 'linkpro').digest();
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars.charAt(digest[i] % chars.length);
  }
  return out;
}

export function pickAutoMixConcreteFormat(
  indexOrSeed: number | string,
  hasCustomPrefix = false
): Exclude<DomainLinkFormat, 'auto_mix'> {
  const pool: Array<Exclude<DomainLinkFormat, 'auto_mix'>> = ['direct', 'share_google'];
  if (hasCustomPrefix) {
    pool.push('custom');
  }
  if (typeof indexOrSeed === 'number' && Number.isFinite(indexOrSeed)) {
    return pool[Math.abs(Math.trunc(indexOrSeed)) % pool.length];
  }
  const digest = crypto.createHash('sha256').update(String(indexOrSeed || 'mix')).digest();
  return pool[digest[0] % pool.length];
}

export function parseDomainSubmission(
  rawInput: string,
  fallbackFormat?: DomainLinkFormat,
  fallbackCustomPrefix?: string,
  fallbackAppendQueryTag?: boolean
): {
  domain: string;
  linkFormat: DomainLinkFormat;
  customPrefix: string;
  appendQueryTag: boolean;
} {
  const raw = (rawInput || '').trim();
  const baseFormat = fallbackFormat || 'direct';
  const basePrefix = sanitizeCustomPrefix(fallbackCustomPrefix);
  const baseTag =
    fallbackAppendQueryTag === undefined
      ? baseFormat !== 'direct'
      : Boolean(fallbackAppendQueryTag);

  if (!raw) {
    return { domain: '', linkFormat: baseFormat, customPrefix: basePrefix, appendQueryTag: baseTag };
  }

  let detectedFormat: DomainLinkFormat = baseFormat;
  let detectedPrefix = basePrefix;
  let detectedTag = baseTag;
  let targetForHost = raw;

  const translateMatch = raw.match(
    /^https?:\/\/translate\.google\.com\/translate\?([^#\s]*)/i
  );
  const translateUrlParamMatch = raw.match(
    /^https?:\/\/translate\.google\.com\/translate\?(?:[^#]*?&)?u=([^#\s]+)/i
  );
  const shareGoogleMatch = raw.match(
    /^https?:\/\/(?:www\.)?share\.google\/\?(?:[^#]*?&)?link=([^#\s&]+)/i
  );
  const searchAppMatch = raw.match(
    /^https?:\/\/search\.app\/\?(?:[^#]*?&)?link=([^#\s]+)/i
  );
  const googleUrlMatch = raw.match(
    /^https?:\/\/(?:www\.)?google\.com\/url\?(?:[^#]*?&)?(?:q|url)=([^#\s&]+)/i
  );

  if (translateUrlParamMatch?.[1]) {
    const queryPart = translateMatch?.[1] || '';
    detectedFormat = /(?:^|&)sl=auto(?:&|$)/i.test(queryPart)
      ? 'google_translate_auto'
      : 'google_translate';
    detectedPrefix = '';
    try {
      targetForHost = decodeURIComponent(translateUrlParamMatch[1]);
    } catch {
      targetForHost = translateUrlParamMatch[1];
    }
    if (/[?&][A-Za-z0-9_-]{4,12}(?:&|$)/.test(targetForHost)) {
      detectedTag = true;
    }
  } else if (shareGoogleMatch?.[1]) {
    detectedFormat = 'share_google';
    detectedPrefix = '';
    try {
      targetForHost = decodeURIComponent(shareGoogleMatch[1]);
    } catch {
      targetForHost = shareGoogleMatch[1];
    }
    if (/[?&][A-Za-z0-9_-]{4,12}(?:&|$)/.test(raw)) {
      detectedTag = true;
    }
  } else if (searchAppMatch?.[1]) {
    detectedFormat = 'search_app';
    detectedPrefix = '';
    try {
      targetForHost = decodeURIComponent(searchAppMatch[1]);
    } catch {
      targetForHost = searchAppMatch[1];
    }
    if (/[?&][A-Za-z0-9_-]{4,12}(?:&|$)/.test(targetForHost)) {
      detectedTag = true;
    }
  } else if (googleUrlMatch?.[1]) {
    detectedFormat = 'google_url';
    detectedPrefix = '';
    try {
      targetForHost = decodeURIComponent(googleUrlMatch[1]);
    } catch {
      targetForHost = googleUrlMatch[1];
    }
    if (/[?&][A-Za-z0-9_-]{4,12}(?:&|$)/.test(targetForHost)) {
      detectedTag = true;
    }
  }

  const cleanDomain = normalizeCustomDomain(targetForHost);
  return {
    domain: cleanDomain,
    linkFormat: detectedFormat,
    customPrefix: detectedFormat === 'custom' ? detectedPrefix : '',
    appendQueryTag: detectedTag,
  };
}

function encodeInnerQuerySeparators(rawUrl: string): string {
  const qIdx = rawUrl.indexOf('?');
  if (qIdx === -1) return rawUrl;
  const base = rawUrl.slice(0, qIdx + 1);
  const query = rawUrl.slice(qIdx + 1).replace(/&/g, '%26');
  return `${base}${query}`;
}

export function buildFormattedShortUrl(
  directShortUrl: string,
  shortKey: string,
  format: DomainLinkFormat,
  appendQueryTag: boolean,
  queryTag: string,
  customPrefix?: string
): string {
  const cleanTag = (queryTag || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const taggedDirectUrl =
    appendQueryTag && cleanTag
      ? `${directShortUrl}${directShortUrl.includes('?') ? '&' : '?'}${cleanTag}`
      : directShortUrl;
  const paramSafeTaggedUrl = encodeInnerQuerySeparators(taggedDirectUrl);
  const cleanDirectSafe = encodeInnerQuerySeparators(directShortUrl);
  const outerTagSuffix = appendQueryTag && cleanTag ? `&${cleanTag}` : '';

  const resolvedFormat =
    format === 'auto_mix'
      ? pickAutoMixConcreteFormat(shortKey || taggedDirectUrl, Boolean(customPrefix))
      : format;

  if (resolvedFormat === 'direct') {
    return taggedDirectUrl;
  }
  if (resolvedFormat === 'share_google') {
    return `https://share.google/?link=${cleanDirectSafe}${outerTagSuffix}`;
  }
  if (resolvedFormat === 'google_translate') {
    return `https://translate.google.com/translate?u=${paramSafeTaggedUrl}`;
  }
  if (resolvedFormat === 'google_translate_auto') {
    return `https://translate.google.com/translate?sl=auto&tl=en&hl=en&u=${paramSafeTaggedUrl}`;
  }
  if (resolvedFormat === 'google_url') {
    return `https://www.google.com/url?q=${paramSafeTaggedUrl}`;
  }
  if (resolvedFormat === 'custom' && customPrefix) {
    const prefix = sanitizeCustomPrefix(customPrefix);
    if (prefix.includes('{url}') || prefix.includes('{slug}') || prefix.includes('{tag}')) {
      return prefix
        .replace(/\{url\}/g, paramSafeTaggedUrl)
        .replace(/\{slug\}/g, encodeShortKeyPath(shortKey))
        .replace(/\{tag\}/g, cleanTag);
    }
    if (prefix.includes('?') && appendQueryTag && cleanTag) {
      return `${prefix}${encodeInnerQuerySeparators(`${directShortUrl}${directShortUrl.includes('?') ? '&' : '?'}${cleanTag}`)}`;
    }
    if (prefix.includes('?') || prefix.endsWith('=')) {
      return `${prefix}${paramSafeTaggedUrl}`;
    }
    const cleanOrigin = prefix.replace(/\/+$/, '');
    const slugPath = encodeShortKeyPath(shortKey);
    const suffixTag = appendQueryTag && cleanTag ? `?${cleanTag}` : '';
    return `${cleanOrigin}/${slugPath}${suffixTag}`;
  }
  return `https://search.app/?link=${paramSafeTaggedUrl}`;
}

export function generateSubdomainLabel(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  const alnum = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = letters.charAt(crypto.randomInt(0, letters.length));
  for (let i = 0; i < 5; i++) {
    out += alnum.charAt(crypto.randomInt(0, alnum.length));
  }
  return out;
}

export function ensureDailySubdomainFresh(d: ServerCustomDomain, forceRotate = false): boolean {
  if (!d.dailySubdomainEnabled) return false;
  if (isPlatformSubdomainHost(d.domain)) {
    d.dailySubdomainEnabled = false;
    d.activeSubdomain = '';
    return false;
  }
  const today = isoDateKey();
  if (!forceRotate && d.activeSubdomain && d.activeSubdomainDate === today) {
    return false;
  }
  const prev = (d.activeSubdomain || '').trim().toLowerCase();
  if (prev) {
    const history = Array.isArray(d.previousSubdomains) ? d.previousSubdomains : [];
    if (!history.includes(prev)) {
      d.previousSubdomains = [prev, ...history].slice(0, 60);
    }
  }
  let next = generateSubdomainLabel();
  let tries = 0;
  while (next === prev && tries < 5) {
    next = generateSubdomainLabel();
    tries += 1;
  }
  d.activeSubdomain = next;
  d.activeSubdomainDate = today;
  d.subdomainSeed = (d.subdomainSeed || 0) + 1;
  return true;
}

export function refreshAllDailySubdomains(): boolean {
  let changed = false;
  for (const d of db.customDomains || []) {
    if (ensureDailySubdomainFresh(d, false)) {
      changed = true;
    }
  }
  return changed;
}

export function getEffectiveDomainHost(d: ServerCustomDomain): string {
  const changed = ensureDailySubdomainFresh(d, false);
  if (changed) {
    saveDatabase();
  }
  const base = normalizeCustomDomain(d.domain) || d.domain.toLowerCase();
  if (d.dailySubdomainEnabled && d.activeSubdomain) {
    return `${d.activeSubdomain}.${base}`;
  }
  return base;
}

export function generateNaturalBlogSlug(): string {
  const prefixes = [
    'daily-guide',
    'latest-update',
    'helpful-tips',
    'community-post',
    'tech-digest',
    'smart-insights',
    'featured-notes',
    'trend-review',
  ];
  const topics = [
    'resources',
    'overview',
    'checklist',
    'highlights',
    'edition',
    'summary',
    'article',
    'insights',
  ];
  const p = prefixes[crypto.randomInt(0, prefixes.length)];
  const t = topics[crypto.randomInt(0, topics.length)];
  const suffix = randId(4).toLowerCase();
  return `${p}-${t}-${suffix}`;
}

export function generateDeepNewsPathSlug(): string {
  const sections = ['news', 'article', 'blog', 'post', 'stories', 'digest'];
  const sec = sections[crypto.randomInt(0, sections.length)];
  const now = new Date();
  const yr = String(now.getUTCFullYear());
  const mo = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${sec}/${yr}/${mo}/${generateNaturalBlogSlug()}`;
}

export function allocateFreshLinkSubdomainHost(d: ServerCustomDomain): string {
  const base = normalizeCustomDomain(d.domain) || d.domain.toLowerCase();
  if (!d.dailySubdomainEnabled || isPlatformSubdomainHost(base)) {
    return getEffectiveDomainHost(d);
  }
  const prefixes = ['blog', 'news', 'post', 'tips', 'read', 'info', 'hub', 'feed', 'note'];
  const tag = prefixes[crypto.randomInt(0, prefixes.length)];
  const label = `${tag}-${generateSubdomainLabel()}`;
  const history = Array.isArray(d.previousSubdomains) ? d.previousSubdomains : [];
  if (!history.includes(label)) {
    d.previousSubdomains = [label, ...history].slice(0, 80);
  }
  return `${label}.${base}`;
}

export function matchesCustomDomainRecord(host: string, d: ServerCustomDomain): boolean {
  const cleanHost = normalizeCustomDomain(host);
  const base = normalizeCustomDomain(d.domain);
  if (!cleanHost || !base) return false;
  return cleanHost === base || cleanHost.endsWith(`.${base}`);
}

export function serializeCustomDomainForClient(d: ServerCustomDomain) {
  return {
    ...d,
    effectiveDomain: getEffectiveDomainHost(d),
  };
}

export function getWorkspaceOwnerEmail(
  user: Pick<ServerUser, 'email' | 'teamOwnerEmail'>
): string {
  return (user.teamOwnerEmail || user.email).trim().toLowerCase();
}

export function getLinkWorkspaceEmail(
  link: Pick<ServerLink, 'userEmail' | 'workspaceOwner'>
): string {
  return (link.workspaceOwner || link.userEmail).trim().toLowerCase();
}

export function collectAllLinkUrls(link: Pick<ServerLink, 'urlPool' | 'destinationUrl' | 'geoRules' | 'deviceRules'>): string[] {
  const set = new Set<string>();
  const pool = Array.isArray(link.urlPool) && link.urlPool.length > 0 ? link.urlPool : [link.destinationUrl];
  for (const u of pool) {
    if (u) set.add(u);
  }
  if (Array.isArray(link.geoRules)) {
    for (const r of link.geoRules) {
      if (r?.url) set.add(r.url);
    }
  }
  if (link.deviceRules && typeof link.deviceRules === 'object') {
    for (const u of Object.values(link.deviceRules)) {
      if (u) set.add(u);
    }
  }
  return Array.from(set);
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').toLowerCase();
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    if (
      clean === '::' ||
      clean === '::1' ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80') ||
      clean.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

export async function checkDestinationUrlHealth(
  rawUrl: string,
  timeoutMs = 2500
): Promise<UrlHealthStatus> {
  const checkedAt = Date.now();
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) {
    return { status: 'broken', reason: 'Invalid URL', checkedAt };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { status: 'broken', reason: 'Malformed URL', checkedAt };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { status: 'broken', reason: 'Unsupported protocol', checkedAt };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { status: 'broken', reason: 'Blocked local host', checkedAt };
  }

  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      return { status: 'broken', reason: 'Blocked private IP', checkedAt };
    }
  } else {
    try {
      const lookups = await dns.promises.lookup(host, { all: true });
      if (!lookups.length || lookups.some((entry) => isPrivateOrBlockedIp(entry.address))) {
        return { status: 'broken', reason: 'Blocked or unresolved host', checkedAt };
      }
    } catch {
      return { status: 'broken', reason: 'DNS / Domain unreachable', checkedAt };
    }
  }

  const probe = async (method: 'HEAD' | 'GET') => {
    const res = await fetch(normalized, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.max(400, timeoutMs)),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Upgrade-Insecure-Requests': '1',
      },
    });
    let bodySnippet = '';
    if (method === 'GET' && (res.status === 403 || res.status === 503) && res.body) {
      try {
        const reader = res.body.getReader();
        const { value } = await reader.read();
        if (value) {
          bodySnippet = Buffer.from(value).toString('utf-8', 0, Math.min(value.length, 2048));
        }
        await reader.cancel().catch(() => undefined);
      } catch {
        // ignore stream peek errors
      }
    } else if (res.body) {
      try {
        await res.body.cancel();
      } catch {
        // ignore cancel errors
      }
    }
    return { res, bodySnippet };
  };

  try {
    let { res, bodySnippet } = await probe('HEAD');
    if (
      res.status === 405 ||
      res.status === 501 ||
      res.status === 403 ||
      res.status === 400 ||
      res.status === 406 ||
      res.status === 429 ||
      res.status === 503
    ) {
      ({ res, bodySnippet } = await probe('GET'));
    }

    if (res.status >= 200 && res.status < 400) {
      return {
        status: 'healthy',
        reason: `HTTP ${res.status}`,
        statusCode: res.status,
        checkedAt,
      };
    }

    const cfMitigated = (res.headers.get('cf-mitigated') || '').toLowerCase();
    const serverHeader = (res.headers.get('server') || '').toLowerCase();
    const hasChallengeMarker =
      cfMitigated === 'challenge' ||
      /cloudflare|ddos-guard|sucuri|akamai|imperva/i.test(serverHeader) ||
      /just a moment|challenge-platform|cf-chl|ddos-guard|imunify360/i.test(bodySnippet);

    // Cloudflare/WAF/Bot-Fight protections return 403/401/406/429 (or 503 JS challenge)
    // to server-side fetch probes even when the page loads 100% normally in real browsers.
    if (
      res.status === 403 ||
      res.status === 401 ||
      res.status === 406 ||
      res.status === 429 ||
      (res.status === 503 && hasChallengeMarker)
    ) {
      return {
        status: 'healthy',
        reason: hasChallengeMarker
          ? `HTTP ${res.status} (WAF / Bot Shield — Live)`
          : `HTTP ${res.status} (Protected — Live in Browsers)`,
        statusCode: res.status,
        checkedAt,
      };
    }

    const reasonMap: Record<number, string> = {
      404: 'HTTP 404 Not Found',
      410: 'HTTP 410 Removed',
      451: 'HTTP 451 Unavailable',
      500: 'HTTP 500 Server Error',
      502: 'HTTP 502 Bad Gateway',
      503: 'HTTP 503 Service Unavailable',
      504: 'HTTP 504 Gateway Timeout',
      521: 'HTTP 521 Origin Server Down',
      522: 'HTTP 522 Origin Timeout',
      523: 'HTTP 523 Origin Unreachable',
    };
    return {
      status: 'broken',
      reason: reasonMap[res.status] || `HTTP ${res.status} Error`,
      statusCode: res.status,
      checkedAt,
    };
  } catch (err) {
    const msg = err instanceof Error && err.name === 'TimeoutError'
      ? 'Request Timeout'
      : 'Connection Failed / Offline';
    return { status: 'broken', reason: msg, checkedAt };
  }
}

export async function checkUrlsHealthBatch(
  urls: string[],
  concurrency = 10
): Promise<Record<string, UrlHealthStatus>> {
  const unique = Array.from(new Set(urls.filter(Boolean)));
  const results: Record<string, UrlHealthStatus> = {};
  for (let i = 0; i < unique.length; i += concurrency) {
    const slice = unique.slice(i, i + concurrency);
    const settled = await Promise.all(
      slice.map(async (u) => {
        const status = await checkDestinationUrlHealth(u);
        return [u, status] as const;
      })
    );
    for (const [u, status] of settled) {
      results[u] = status;
    }
  }
  return results;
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

export function computeAnalytics(links: ServerLink[]): LinkProAnalytics {
  const now = Date.now();
  const todayIso = isoDateKey(now);
  const legacyTodayKey = todayKey();
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const daysMap: Record<string, number> = {};
  const last7Keys: { date: string; label: string }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const ts = now - offset * 86400000;
    const d = new Date(ts);
    const key = isoDateKey(ts);
    daysMap[key] = 0;
    last7Keys.push({
      date: key,
      label: offset === 0 ? 'Today' : `${shortMonths[d.getMonth()]} ${d.getDate()}`,
    });
  }

  let mobile = 0;
  let desktop = 0;
  let android = 0;
  let ios = 0;
  let botsBlocked = 0;
  const countries: Record<string, number> = {};
  const browserMap: Record<string, number> = {};

  for (const link of links) {
    if (link.dailyHistory && typeof link.dailyHistory === 'object') {
      for (const item of last7Keys) {
        daysMap[item.date] += Number(link.dailyHistory[item.date] || 0);
      }
    } else if (link.userTodayDate === legacyTodayKey && (link.todayClicks || 0) > 0) {
      daysMap[todayIso] += link.todayClicks || 0;
    }

    if (link.deviceStats && typeof link.deviceStats === 'object') {
      mobile += Number(link.deviceStats.mobile || 0);
      desktop += Number(link.deviceStats.desktop || 0);
      android += Number(link.deviceStats.android || 0);
      ios += Number(link.deviceStats.ios || 0);
    }

    botsBlocked += Number(link.botsBlocked || 0);

    if (link.browserStats && typeof link.browserStats === 'object') {
      for (const [br, count] of Object.entries(link.browserStats)) {
        if (!br) continue;
        browserMap[br] = (browserMap[br] || 0) + Number(count || 0);
      }
    }

    if (link.countryStats && typeof link.countryStats === 'object') {
      for (const [country, count] of Object.entries(link.countryStats)) {
        if (!country) continue;
        countries[country] = (countries[country] || 0) + Number(count || 0);
      }
    } else if (link.lastCountry && (link.clicks || 0) > 0) {
      countries[link.lastCountry] = (countries[link.lastCountry] || 0) + (link.clicks || 0);
    }
  }

  const last7Days: DailyClickPoint[] = last7Keys.map((item) => ({
    date: item.date,
    label: item.label,
    clicks: daysMap[item.date] || 0,
  }));

  const topCountries: CountryStatPoint[] = Object.entries(countries)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([country, clicks]) => ({ country, clicks }));

  const browsers: BrowserStatPoint[] = Object.entries(browserMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([browser, clicks]) => ({ browser, clicks }));

  return {
    last7Days,
    devices: { mobile, desktop, android, ios },
    browsers,
    botsBlocked,
    topCountries,
  };
}

function normalizeDatabaseObject(
  parsed: Partial<LinkProDatabase>,
  fallback: LinkProDatabase
): LinkProDatabase {
  const rawAdConfig = {
    ...fallback.adConfig,
    ...(parsed.adConfig && typeof parsed.adConfig === 'object' ? parsed.adConfig : {}),
  };

  const parsedUrls = Array.isArray(rawAdConfig.adUrls)
    ? rawAdConfig.adUrls.map((u) => normalizeUrl(String(u))).filter(Boolean)
    : parseMultiUrls(rawAdConfig.adsterraUrl);
  const safeUrls = parsedUrls.length
    ? Array.from(new Set(parsedUrls))
    : fallback.adConfig.adUrls || ['https://www.profitablecpmrate.com/sponsor-smartlink-vip'];

  const rawNotice =
    parsed.noticeBanner && typeof parsed.noticeBanner === 'object' ? parsed.noticeBanner : {};
  const toneVal = (rawNotice as Partial<ServerNoticeBanner>).tone;
  const safeTone: NoticeTone =
    toneVal === 'amber' || toneVal === 'green' || toneVal === 'red' ? toneVal : 'purple';

  const rawMonitor =
    parsed.healthMonitor && typeof parsed.healthMonitor === 'object'
      ? (parsed.healthMonitor as Partial<ServerHealthMonitorConfig>)
      : {};
  const rawBrand =
    parsed.brandSecurity && typeof parsed.brandSecurity === 'object'
      ? (parsed.brandSecurity as Partial<ServerBrandSecurityConfig>)
      : {};
  const rawAuto =
    parsed.domainAutoConnect && typeof parsed.domainAutoConnect === 'object'
      ? (parsed.domainAutoConnect as Partial<ServerDomainAutoConnectConfig>)
      : {};
  const safeProvider: DomainAutoConnectProvider =
    rawAuto.provider === 'cloudflare' || rawAuto.provider === 'vercel'
      ? rawAuto.provider
      : 'none';

  const normalized: LinkProDatabase = {
    users: Array.isArray(parsed.users) ? parsed.users.filter((u) => u && typeof u.email === 'string') : fallback.users,
    links: Array.isArray(parsed.links) ? parsed.links.filter((l) => l && typeof l.shortKey === 'string') : fallback.links,
    codes: Array.isArray(parsed.codes) ? parsed.codes.filter((c) => c && typeof c.code === 'string') : fallback.codes,
    customDomains: Array.isArray(parsed.customDomains)
      ? parsed.customDomains.filter((d) => d && typeof d.domain === 'string')
      : fallback.customDomains,
    adConfig: {
      enabled: rawAdConfig.enabled !== false,
      adUrls: safeUrls,
      adsterraUrl: safeUrls.join('\n'),
      adRotationIndex: Math.max(0, Number.parseInt(String(rawAdConfig.adRotationIndex || 0), 10) || 0),
      clickInterval: Math.max(1, Math.min(100, Number.parseInt(String(rawAdConfig.clickInterval || 3), 10) || 3)),
      todayDate: typeof rawAdConfig.todayDate === 'string' ? rawAdConfig.todayDate : todayKey(),
      todayAdShows: Math.max(0, Number(rawAdConfig.todayAdShows || 0)),
      lifetimeAdShows: Math.max(0, Number(rawAdConfig.lifetimeAdShows || 0)),
    },
    noticeBanner: {
      enabled: Boolean((rawNotice as Partial<ServerNoticeBanner>).enabled),
      title:
        typeof (rawNotice as Partial<ServerNoticeBanner>).title === 'string'
          ? (rawNotice as Partial<ServerNoticeBanner>).title!.slice(0, 100)
          : '',
      message:
        typeof (rawNotice as Partial<ServerNoticeBanner>).message === 'string'
          ? (rawNotice as Partial<ServerNoticeBanner>).message!.slice(0, 500)
          : '',
      tone: safeTone,
      updatedAt: Number((rawNotice as Partial<ServerNoticeBanner>).updatedAt) || Date.now(),
    },
    healthMonitor: {
      enabled: rawMonitor.enabled !== false,
      intervalMinutes: Math.max(
        1,
        Math.min(120, Number.parseInt(String(rawMonitor.intervalMinutes ?? 5), 10) || 5)
      ),
      lastSweepAt: Math.max(0, Number(rawMonitor.lastSweepAt) || 0),
      lastSweepCheckedLinks: Math.max(0, Number(rawMonitor.lastSweepCheckedLinks) || 0),
      lastSweepCheckedUrls: Math.max(0, Number(rawMonitor.lastSweepCheckedUrls) || 0),
      lastSweepBrokenUrls: Math.max(0, Number(rawMonitor.lastSweepBrokenUrls) || 0),
      telegramBotToken:
        typeof rawMonitor.telegramBotToken === 'string'
          ? rawMonitor.telegramBotToken.trim().slice(0, 120)
          : '',
      telegramChatId:
        typeof rawMonitor.telegramChatId === 'string'
          ? rawMonitor.telegramChatId.trim().slice(0, 64)
          : '',
    },
    brandSecurity: {
      hideDashboardOnCustomDomains: rawBrand.hideDashboardOnCustomDomains !== false,
      rootAction: rawBrand.rootAction === 'redirect' ? 'redirect' : 'blank',
      rootRedirectUrl:
        typeof rawBrand.rootRedirectUrl === 'string'
          ? normalizeUrl(rawBrand.rootRedirectUrl)
          : '',
      disallowHostDomainForLinks: rawBrand.disallowHostDomainForLinks !== false,
    },
    domainAutoConnect: {
      provider: safeProvider,
      originUrl:
        typeof rawAuto.originUrl === 'string' ? normalizeUrl(rawAuto.originUrl) : '',
      cloudflareApiToken:
        typeof rawAuto.cloudflareApiToken === 'string'
          ? rawAuto.cloudflareApiToken.trim().slice(0, 200)
          : '',
      cloudflareAccountId:
        typeof rawAuto.cloudflareAccountId === 'string'
          ? rawAuto.cloudflareAccountId.trim().slice(0, 80)
          : '',
      vercelApiToken:
        typeof rawAuto.vercelApiToken === 'string'
          ? rawAuto.vercelApiToken.trim().slice(0, 200)
          : '',
      vercelTeamId:
        typeof rawAuto.vercelTeamId === 'string'
          ? rawAuto.vercelTeamId.trim().slice(0, 80)
          : '',
      vercelProjectId:
        typeof rawAuto.vercelProjectId === 'string'
          ? rawAuto.vercelProjectId.trim().slice(0, 80)
          : '',
      vercelProjectName:
        typeof rawAuto.vercelProjectName === 'string' && rawAuto.vercelProjectName.trim()
          ? rawAuto.vercelProjectName.trim().slice(0, 64)
          : 'linkpro-domain-proxy',
      lastConnectedAt: Math.max(0, Number(rawAuto.lastConnectedAt) || 0),
      lastStatusMessage:
        typeof rawAuto.lastStatusMessage === 'string'
          ? rawAuto.lastStatusMessage.slice(0, 240)
          : '',
    },
    domainRotationIndex: Math.max(
      0,
      Number.parseInt(String(parsed.domainRotationIndex ?? 0), 10) || 0
    ),
    formatRotationIndex: Math.max(
      0,
      Number.parseInt(String(parsed.formatRotationIndex ?? 0), 10) || 0
    ),
    recentHits: Array.isArray(parsed.recentHits)
      ? parsed.recentHits
          .filter((h) => h && typeof h.shortKey === 'string' && typeof h.timestamp === 'number')
          .slice(0, 150)
      : [],
  };

  if (normalized.adConfig.todayDate !== todayKey()) {
    normalized.adConfig.todayDate = todayKey();
    normalized.adConfig.todayAdShows = 0;
  }

  const hasAdmin = normalized.users.some((u) => u.role === 'admin' || u.email === 'admin');
  if (!hasAdmin) {
    normalized.users.unshift(fallback.users[0]);
  } else {
    const adm = normalized.users.find((u) => u.role === 'admin' || u.email === 'admin');
    if (adm) {
      adm.email = 'admin';
      adm.role = 'admin';
      adm.isBanned = false;
      if (!adm.passwordHash || !adm.passwordHash.includes(':')) {
        adm.passwordHash = hashPassword(process.env.LINKPRO_ADMIN_PASSWORD || 'lol123');
      }
    }
  }

  // Clear legacy false-positive 403/401/406/429 WAF broken flags from cached link health
  for (const l of normalized.links) {
    if (!l.urlHealth || typeof l.urlHealth !== 'object') continue;
    let changed = false;
    for (const [u, st] of Object.entries(l.urlHealth)) {
      if (
        st &&
        st.status === 'broken' &&
        (st.statusCode === 403 ||
          st.statusCode === 401 ||
          st.statusCode === 406 ||
          st.statusCode === 429 ||
          /HTTP (?:403|401|406|429)\b/i.test(st.reason || ''))
      ) {
        l.urlHealth[u] = {
          status: 'healthy',
          reason: `HTTP ${st.statusCode || 403} (WAF / Browser Check — Live)`,
          statusCode: st.statusCode || 403,
          checkedAt: st.checkedAt || Date.now(),
        };
        changed = true;
      }
    }
    if (changed) {
      l.brokenUrls = Object.entries(l.urlHealth)
        .filter(([, st]) => st?.status === 'broken')
        .map(([u]) => u);
    }
  }

  return normalized;
}

function createInitialDb(): LinkProDatabase {
  const now = Date.now();
  const adminPassword = process.env.LINKPRO_ADMIN_PASSWORD || 'lol123';
  const defaultAdUrl = 'https://www.profitablecpmrate.com/sponsor-smartlink-vip';
  return {
    users: [
      {
        id: 'usr_admin',
        email: 'admin',
        passwordHash: hashPassword(adminPassword),
        name: 'Super Admin',
        role: 'admin',
        planName: 'VIP Lifetime Admin',
        planExpiresAt: now + 3650 * 86400000,
        createdAt: now - 86400000 * 5,
        isBanned: false,
        sessionToken: 'tok_admin_1920',
        rotateEnabled: true,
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
    customDomains: [],
    adConfig: {
      enabled: true,
      adsterraUrl: defaultAdUrl,
      adUrls: [defaultAdUrl],
      adRotationIndex: 0,
      clickInterval: 3,
      todayDate: todayKey(),
      todayAdShows: 0,
      lifetimeAdShows: 0,
    },
    noticeBanner: {
      enabled: false,
      title: 'System Notice',
      message: '',
      tone: 'purple',
      updatedAt: now,
    },
    healthMonitor: {
      enabled: true,
      intervalMinutes: 5,
      lastSweepAt: 0,
      lastSweepCheckedLinks: 0,
      lastSweepCheckedUrls: 0,
      lastSweepBrokenUrls: 0,
      telegramBotToken: '',
      telegramChatId: '',
    },
    brandSecurity: {
      hideDashboardOnCustomDomains: true,
      rootAction: 'blank',
      rootRedirectUrl: '',
      disallowHostDomainForLinks: true,
    },
    domainAutoConnect: {
      provider: 'none',
      originUrl: '',
      cloudflareApiToken: '',
      cloudflareAccountId: '',
      vercelApiToken: '',
      vercelTeamId: '',
      vercelProjectId: '',
      vercelProjectName: 'linkpro-domain-proxy',
      lastConnectedAt: 0,
      lastStatusMessage: '',
    },
    domainRotationIndex: 0,
    formatRotationIndex: 0,
    recentHits: [],
  };
}

let dbRecoveredFromBackup = false;
let dbLoadHadCorruptFile = false;

function readAndNormalizeDbFile(filePath: string, fallback: LinkProDatabase): LinkProDatabase | null {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Partial<LinkProDatabase>;
  return normalizeDatabaseObject(parsed, fallback);
}

function loadDatabase(): LinkProDatabase {
  const fallback = createInitialDb();
  const dir = path.dirname(dbFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  try {
    const loaded = readAndNormalizeDbFile(dbFilePath, fallback);
    if (loaded) {
      return loaded;
    }
  } catch (err) {
    dbLoadHadCorruptFile = true;
    console.error('Primary LinkPro DB unreadable, attempting backup restore:', err);
    try {
      if (fs.existsSync(dbFilePath)) {
        const corruptCopy = path.join(dir, `linkpro-db.corrupt-${Date.now()}.json`);
        fs.copyFileSync(dbFilePath, corruptCopy);
      }
    } catch {
      // ignore archive error
    }
  }

  try {
    const restored = readAndNormalizeDbFile(dbBackupFilePath, fallback);
    if (restored) {
      dbRecoveredFromBackup = true;
      console.warn('Restored LinkPro DB cleanly from rolling backup:', dbBackupFilePath);
      try {
        const tmp = `${dbFilePath}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(restored, null, 2), 'utf-8');
        fs.renameSync(tmp, dbFilePath);
      } catch {
        // ignore write error during boot
      }
      return restored;
    }
  } catch (bakErr) {
    console.error('Backup LinkPro DB unreadable:', bakErr);
  }

  if (!dbLoadHadCorruptFile && !fs.existsSync(dbFilePath)) {
    saveDatabase(fallback);
  }
  return fallback;
}

export const db: LinkProDatabase = loadDatabase();

const SAFE_BACKUP_MEDIA_RE = /^[a-zA-Z0-9._-]{4,140}\.(?:png|jpe?g|webp|gif)$/i;

export function collectBackupMediaFiles(): Record<string, string> {
  const out: Record<string, string> = {};
  const dirs = Array.from(
    new Set([
      uploadsDir,
      path.join(appRoot, 'data', 'uploads'),
      path.join(process.cwd(), 'data', 'uploads'),
    ])
  );
  let totalBytes = 0;
  const maxTotalBytes = 42 * 1024 * 1024;
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const fileName of entries) {
      if (out[fileName] || !SAFE_BACKUP_MEDIA_RE.test(fileName)) continue;
      const fullPath = path.join(dir, fileName);
      try {
        const st = fs.statSync(fullPath);
        if (!st.isFile() || st.size <= 0 || st.size > 6 * 1024 * 1024) continue;
        if (totalBytes + st.size > maxTotalBytes) continue;
        out[fileName] = fs.readFileSync(fullPath).toString('base64');
        totalBytes += st.size;
      } catch {
        // skip unreadable media file
      }
    }
  }
  return out;
}

export function replaceDatabase(
  candidate: unknown,
  currentAdminToken?: string | null
):
  | {
      ok: true;
      counts: {
        users: number;
        links: number;
        codes: number;
        customDomains: number;
        mediaFiles: number;
      };
    }
  | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object') {
    return { ok: false, error: 'Invalid backup file format.' };
  }
  const obj = candidate as {
    database?: unknown;
    mediaFiles?: unknown;
  } & Partial<LinkProDatabase>;
  const root =
    obj.database && typeof obj.database === 'object'
      ? (obj.database as Partial<LinkProDatabase>)
      : obj;

  if (!Array.isArray(root.users) || !Array.isArray(root.links) || !Array.isArray(root.codes)) {
    return {
      ok: false,
      error: 'Backup JSON must include users, links, and codes arrays.',
    };
  }

  const fallback = createInitialDb();
  const nextDb = normalizeDatabaseObject(root, fallback);

  // Preserve the currently logged-in admin session token so restoring doesn't kick admin out
  const restoredAdmin = nextDb.users.find((u) => u.role === 'admin' || u.email === 'admin');
  if (restoredAdmin && currentAdminToken) {
    restoredAdmin.sessionToken = currentAdminToken;
  }

  db.users = nextDb.users;
  db.links = nextDb.links;
  db.codes = nextDb.codes;
  db.customDomains = nextDb.customDomains;
  db.adConfig = nextDb.adConfig;
  db.noticeBanner = nextDb.noticeBanner;
  db.healthMonitor = nextDb.healthMonitor;
  db.brandSecurity = nextDb.brandSecurity;
  db.domainAutoConnect = nextDb.domainAutoConnect;
  db.domainRotationIndex = nextDb.domainRotationIndex;
  db.formatRotationIndex = nextDb.formatRotationIndex;
  db.recentHits = nextDb.recentHits;

  let restoredMediaCount = 0;
  if (obj.mediaFiles && typeof obj.mediaFiles === 'object' && !Array.isArray(obj.mediaFiles)) {
    try {
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }
      for (const [rawName, rawB64] of Object.entries(
        obj.mediaFiles as Record<string, unknown>
      )) {
        const cleanName = path.basename(String(rawName || '').trim());
        if (!SAFE_BACKUP_MEDIA_RE.test(cleanName) || typeof rawB64 !== 'string' || !rawB64.trim()) {
          continue;
        }
        const strippedB64 = rawB64.replace(/^data:[^;]+;base64,/i, '').trim();
        const buf = Buffer.from(strippedB64, 'base64');
        if (!buf.length || buf.length > 6 * 1024 * 1024) continue;
        fs.writeFileSync(path.join(uploadsDir, cleanName), buf);
        restoredMediaCount += 1;
      }
    } catch (mediaErr) {
      console.error('Failed to restore uploaded media files:', mediaErr);
    }
  }

  saveDatabase(db);
  return {
    ok: true,
    counts: {
      users: db.users.length,
      links: db.links.length,
      codes: db.codes.length,
      customDomains: db.customDomains.length,
      mediaFiles: restoredMediaCount,
    },
  };
}

export function pushHitLog(entry: ServerHitLog): void {
  if (!Array.isArray(db.recentHits)) {
    db.recentHits = [];
  }
  db.recentHits.unshift(entry);
  if (db.recentHits.length > 150) {
    db.recentHits.length = 150;
  }
}

export function saveDatabase(targetDb: LinkProDatabase = db): void {
  try {
    const dir = path.dirname(dbFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const serialized = JSON.stringify(targetDb, null, 2);
    const tmp = `${dbFilePath}.tmp`;
    fs.writeFileSync(tmp, serialized, 'utf-8');
    fs.renameSync(tmp, dbFilePath);

    // Keep rolling backup whenever DB has meaningful state so restarts never wipe domains/links
    const hasMeaningfulState =
      (Array.isArray(targetDb.customDomains) && targetDb.customDomains.length > 0) ||
      (Array.isArray(targetDb.links) && targetDb.links.length > 0) ||
      (Array.isArray(targetDb.users) && targetDb.users.length > 1) ||
      !dbLoadHadCorruptFile ||
      dbRecoveredFromBackup;
    if (hasMeaningfulState) {
      const bakTmp = `${dbBackupFilePath}.tmp`;
      fs.writeFileSync(bakTmp, serialized, 'utf-8');
      fs.renameSync(bakTmp, dbBackupFilePath);
    }
  } catch (err) {
    console.error('Failed to save LinkPro DB:', err);
  }
}

export function sanitizeUserForClient(u: ServerUser, owner?: ServerUser | null) {
  const effectiveOwner =
    owner ||
    (u.teamOwnerEmail
      ? db.users.find((x) => x.email.toLowerCase() === u.teamOwnerEmail!.toLowerCase())
      : undefined);
  const workspaceOwnerEmail = getWorkspaceOwnerEmail(u);
  const teamRole: TeamRole = u.teamOwnerEmail ? u.teamRole || 'member' : 'owner';
  const defaultPerms: TeamPermissions =
    teamRole === 'owner'
      ? { canCreateLinks: true, canEditLinks: true, canDeleteLinks: true, canManageDomains: true }
      : teamRole === 'manager'
      ? { canCreateLinks: true, canEditLinks: true, canDeleteLinks: true, canManageDomains: true }
      : { canCreateLinks: true, canEditLinks: true, canDeleteLinks: false, canManageDomains: false };

  const effectiveExpiresAt = effectiveOwner
    ? Math.max(Number(u.planExpiresAt) || 0, Number(effectiveOwner.planExpiresAt) || 0)
    : u.planExpiresAt;
  const effectivePlanName = effectiveOwner
    ? `Team (${effectiveOwner.planName})`
    : u.planName;

  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    planName: effectivePlanName,
    planExpiresAt: effectiveExpiresAt,
    createdAt: u.createdAt,
    isBanned: u.isBanned || Boolean(effectiveOwner?.isBanned),
    banReason: u.banReason || effectiveOwner?.banReason || '',
    sessionToken: u.sessionToken,
    rotateEnabled: u.rotateEnabled !== false,
    teamOwnerEmail: u.teamOwnerEmail || '',
    workspaceOwnerEmail,
    teamRole,
    teamPermissions: u.teamPermissions ? { ...defaultPerms, ...u.teamPermissions } : defaultPerms,
  };
}

export function serializeLinkForClient(l: ServerLink, baseUrl: string) {
  if (refreshAllDailySubdomains()) {
    saveDatabase();
  }
  const globalDefault =
    (db.customDomains || []).find((d) => (d.isGlobal || d.workspaceOwner === '__global__') && d.isDefault) ||
    (db.customDomains || []).find((d) => d.isGlobal || d.workspaceOwner === '__global__');
  const cleanDomain = l.customDomain
    ? normalizeCustomDomain(l.customDomain)
    : db.brandSecurity?.disallowHostDomainForLinks && globalDefault
    ? getEffectiveDomainHost(globalDefault)
    : '';

  const matchedDomainRecord = cleanDomain
    ? (db.customDomains || []).find((d) => matchesCustomDomainRecord(cleanDomain, d))
    : globalDefault;

  const cleanBase = cleanDomain ? `https://${cleanDomain}` : baseUrl.replace(/\/+$/, '');
  const directShortUrl = `${cleanBase}/${encodeShortKeyPath(l.shortKey)}`;

  const queryTag =
    (typeof l.queryTag === 'string' && l.queryTag.trim()) ||
    deriveDeterministicTag(`${l.id || ''}:${l.shortKey}`);
  const configuredFormat: DomainLinkFormat = l.linkFormat
    ? sanitizeDomainLinkFormat(l.linkFormat)
    : matchedDomainRecord?.linkFormat
    ? sanitizeDomainLinkFormat(matchedDomainRecord.linkFormat)
    : 'direct';
  const customPrefix = matchedDomainRecord?.customPrefix || '';
  const domainFormat: DomainLinkFormat =
    configuredFormat === 'auto_mix'
      ? pickAutoMixConcreteFormat(`${l.id || ''}:${l.shortKey}`, Boolean(customPrefix))
      : configuredFormat;
  const appendQueryTag =
    matchedDomainRecord?.appendQueryTag !== undefined
      ? Boolean(matchedDomainRecord.appendQueryTag)
      : domainFormat !== 'direct';
  const wrapperTagEnabled =
    matchedDomainRecord?.appendQueryTag !== undefined
      ? Boolean(matchedDomainRecord.appendQueryTag)
      : true;

  const taggedForWrapper = encodeInnerQuerySeparators(
    wrapperTagEnabled ? `${directShortUrl}?${queryTag}` : directShortUrl
  );
  const directForShareGoogle = encodeInnerQuerySeparators(directShortUrl);
  const shareGoogleUrl =
    wrapperTagEnabled && queryTag
      ? `https://share.google/?link=${directForShareGoogle}&${queryTag}`
      : `https://share.google/?link=${directForShareGoogle}`;

  const formattedShortUrl = buildFormattedShortUrl(
    directShortUrl,
    l.shortKey,
    domainFormat,
    appendQueryTag,
    queryTag,
    customPrefix
  );

  return {
    ...l,
    queryTag,
    customDomain: cleanDomain || '',
    domainFormat,
    directUrl: directShortUrl,
    shareGoogleUrl,
    searchAppUrl: `https://search.app/?link=${taggedForWrapper}`,
    translateUrl: `https://translate.google.com/translate?u=${taggedForWrapper}`,
    translateAutoUrl: `https://translate.google.com/translate?sl=auto&tl=en&hl=en&u=${taggedForWrapper}`,
    googleUrl: `https://www.google.com/url?q=${taggedForWrapper}`,
    shortUrl: formattedShortUrl,
  };
}

export function sanitizeHealthMonitorForClient(
  cfg: ServerHealthMonitorConfig,
  isAdmin: boolean
) {
  return {
    enabled: cfg.enabled !== false,
    intervalMinutes: cfg.intervalMinutes || 5,
    lastSweepAt: cfg.lastSweepAt || 0,
    lastSweepCheckedLinks: cfg.lastSweepCheckedLinks || 0,
    lastSweepCheckedUrls: cfg.lastSweepCheckedUrls || 0,
    lastSweepBrokenUrls: cfg.lastSweepBrokenUrls || 0,
    telegramConfigured: Boolean(cfg.telegramBotToken && cfg.telegramChatId),
    ...(isAdmin
      ? {
          telegramChatId: cfg.telegramChatId || '',
          hasTelegramToken: Boolean(cfg.telegramBotToken),
        }
      : {}),
  };
}

export function sanitizeDomainAutoConnectForClient(cfg: ServerDomainAutoConnectConfig) {
  return {
    provider: cfg.provider || 'none',
    originUrl: cfg.originUrl || '',
    hasCloudflareToken: Boolean(cfg.cloudflareApiToken),
    cloudflareAccountId: cfg.cloudflareAccountId || '',
    hasVercelToken: Boolean(cfg.vercelApiToken),
    vercelTeamId: cfg.vercelTeamId || '',
    vercelProjectId: cfg.vercelProjectId || '',
    vercelProjectName: cfg.vercelProjectName || 'linkpro-domain-proxy',
    lastConnectedAt: cfg.lastConnectedAt || 0,
    lastStatusMessage: cfg.lastStatusMessage || '',
  };
}
