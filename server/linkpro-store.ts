import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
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

function resolveExternalMirrorDir(): string {
  const custom = process.env.LINKPRO_BACKUP_DIR ? path.resolve(process.env.LINKPRO_BACKUP_DIR) : '';
  if (custom) return custom;
  try {
    const home = os.homedir();
    if (home) {
      return path.join(home, '.1920-linkpro-store');
    }
  } catch {
    // ignore homedir errors
  }
  return '';
}

export const externalMirrorDir = resolveExternalMirrorDir();

const dbFilePath = process.env.LINKPRO_DB_PATH
  ? path.resolve(process.env.LINKPRO_DB_PATH)
  : path.join(appRoot, 'data', 'linkpro-db.json');

export const uploadsDir = process.env.LINKPRO_UPLOADS_DIR
  ? path.resolve(process.env.LINKPRO_UPLOADS_DIR)
  : process.env.LINKPRO_DB_PATH
  ? path.join(path.dirname(dbFilePath), 'uploads')
  : path.join(appRoot, 'data', 'uploads');

export const mirrorUploadsDir = externalMirrorDir
  ? path.join(externalMirrorDir, 'uploads')
  : '';

const dbBackupFilePath = `${dbFilePath.replace(/\.json$/i, '')}.bak.json`;
const dbSafeFilePath = `${dbFilePath.replace(/\.json$/i, '')}.safe.json`;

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
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  try {
    const [salt, originalHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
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
    .split(/[\s|;\n\r]+|,(?=\s*(?:https?:\/\/|[a-z0-9-]+\.[a-z]{2,}))/i)
    .map((s) => s.trim().replace(/^["'\s<>]+|["'\s<>,;]+$/g, ''))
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
  const normalizedRaw: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const nk = normalizeUrl(k);
    if (nk && normalizedRaw[nk] === undefined) {
      normalizedRaw[nk] = v;
    }
  }
  const out: Record<string, number> = {};
  for (const url of pool) {
    const val = raw[url] ?? normalizedRaw[url];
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
  const pool: Array<Exclude<DomainLinkFormat, 'auto_mix'>> = [
    'direct',
    'share_google',
    'search_app',
  ];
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
    /^https?:\/\/search\.app\/(?:fdl\/?)?\?(?:[^#]*?&)?link=([^#\s]+)/i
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
    if (/[?&](?:t=)?[A-Za-z0-9_-]{4,12}(?:&|$)/.test(targetForHost)) {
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
    if (/[?&](?:t=)?[A-Za-z0-9_-]{4,12}(?:&|$)/.test(raw)) {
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
    if (/[?&](?:t=)?[A-Za-z0-9_-]{4,12}(?:&|$)/.test(targetForHost) || /[?&](?:t=)?[A-Za-z0-9_-]{4,12}(?:&|$)/.test(raw)) {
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
    if (/[?&](?:t=)?[A-Za-z0-9_-]{4,12}(?:&|$)/.test(targetForHost)) {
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

export function doesLinkFormatSupportCustomImage(format?: DomainLinkFormat): boolean {
  return format !== 'google_url';
}

function encodeInnerQuerySeparators(rawUrl: string): string {
  return encodeURIComponent(String(rawUrl || '').trim());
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
      ? `${directShortUrl}${directShortUrl.includes('?') ? '&' : '?'}t=${cleanTag}`
      : directShortUrl;
  const paramSafeTaggedUrl = encodeInnerQuerySeparators(taggedDirectUrl);
  const cleanDirectSafe = encodeInnerQuerySeparators(directShortUrl);
  const outerTagSuffix = appendQueryTag && cleanTag ? `&t=${cleanTag}` : '';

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
    return `https://translate.google.com/translate?u=${cleanDirectSafe}${outerTagSuffix}`;
  }
  if (resolvedFormat === 'google_translate_auto') {
    return `https://translate.google.com/translate?sl=auto&tl=en&hl=en&u=${cleanDirectSafe}${outerTagSuffix}`;
  }
  if (resolvedFormat === 'google_url') {
    return `https://www.google.com/url?q=${cleanDirectSafe}${outerTagSuffix}`;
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
      return `${prefix}${cleanDirectSafe}${outerTagSuffix}`;
    }
    if (prefix.includes('?') || prefix.endsWith('=')) {
      return `${prefix}${paramSafeTaggedUrl}`;
    }
    const cleanOrigin = prefix.replace(/\/+$/, '');
    const slugPath = encodeShortKeyPath(shortKey);
    const suffixTag = appendQueryTag && cleanTag ? `?t=${cleanTag}` : '';
    return `${cleanOrigin}/${slugPath}${suffixTag}`;
  }
  return `https://search.app/fdl?link=${cleanDirectSafe}${outerTagSuffix}`;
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

function isWildcardKnownBroken(d: ServerCustomDomain): boolean {
  const detail = d.dnsDetail || '';
  return (
    d.dnsStatus === 'error' ||
    /Wildcard \* DNS record is missing|hit HTTP \d+ on another server|Add \*\.\S+|unreachable|TLS\/proxy error|Error 1016|HTTP 530/i.test(
      detail
    )
  );
}

export function ensureDailySubdomainFresh(d: ServerCustomDomain, forceRotate = false): boolean {
  if (!d.dailySubdomainEnabled) return false;
  if (isPlatformSubdomainHost(d.domain) || isAlreadySubdomainHost(d.domain)) {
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
  if (
    d.dailySubdomainEnabled &&
    d.activeSubdomain &&
    !isPlatformSubdomainHost(base) &&
    !isAlreadySubdomainHost(base) &&
    !isWildcardKnownBroken(d)
  ) {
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

const TWO_LEVEL_PUBLIC_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'me.uk',
  'ac.uk',
  'com.bd',
  'net.bd',
  'org.bd',
  'edu.bd',
  'gov.bd',
  'com.au',
  'net.au',
  'org.au',
  'com.br',
  'com.pk',
  'co.in',
  'net.in',
  'org.in',
  'co.jp',
  'co.za',
  'com.ng',
  'com.sg',
  'com.my',
  'com.tr',
  'com.mx',
  'com.ar',
]);

export function isAlreadySubdomainHost(host: string): boolean {
  const parts = (host || '').toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return false;
  if (parts.length === 3) {
    const lastTwo = `${parts[1]}.${parts[2]}`;
    return !TWO_LEVEL_PUBLIC_SUFFIXES.has(lastTwo);
  }
  return true;
}

export function allocateFreshLinkSubdomainHost(d: ServerCustomDomain): string {
  const base = normalizeCustomDomain(d.domain) || d.domain.toLowerCase();
  if (
    isPlatformSubdomainHost(base) ||
    isAlreadySubdomainHost(base) ||
    isWildcardKnownBroken(d)
  ) {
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

async function validatePublicHttpHost(rawUrl: string): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return 'Malformed URL';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'Unsupported protocol';
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return 'Blocked local host';
  }
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      return 'Blocked private IP';
    }
    return null;
  }
  try {
    const lookups = await dns.promises.lookup(host, { all: true });
    if (!lookups.length || lookups.some((entry) => isPrivateOrBlockedIp(entry.address))) {
      return 'Blocked or unresolved host';
    }
    return null;
  } catch {
    return 'DNS / Domain unreachable';
  }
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

  const probe = async (targetUrl: string, method: 'HEAD' | 'GET', hopTimeoutMs: number) => {
    const res = await fetch(targetUrl, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.max(400, hopTimeoutMs)),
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

  let currentUrl = normalized;
  const visited = new Set<string>([currentUrl]);
  const maxHops = 3;

  for (let hop = 0; hop <= maxHops; hop++) {
    const hostErr = await validatePublicHttpHost(currentUrl);
    if (hostErr) {
      return {
        status: 'broken',
        reason: hop > 0 ? `Redirect target: ${hostErr}` : hostErr,
        checkedAt,
      };
    }

    const hopTimeout = hop === 0 ? timeoutMs : Math.min(timeoutMs, 1400);
    try {
      let res: globalThis.Response;
      let bodySnippet = '';

      try {
        ({ res, bodySnippet } = await probe(currentUrl, 'HEAD', hopTimeout));
      } catch (headErr) {
        // Many servers drop/reset HEAD requests while GET works fine; retry with GET unless timed out
        if (headErr instanceof Error && headErr.name === 'TimeoutError') {
          throw headErr;
        }
        ({ res, bodySnippet } = await probe(currentUrl, 'GET', hopTimeout));
      }

      if (
        res.status === 405 ||
        res.status === 501 ||
        res.status === 403 ||
        res.status === 400 ||
        res.status === 406 ||
        res.status === 429 ||
        res.status === 503
      ) {
        ({ res, bodySnippet } = await probe(currentUrl, 'GET', hopTimeout));
      }

      if (res.status >= 300 && res.status < 400) {
        const loc = (res.headers.get('location') || '').trim();
        if (loc && hop < maxHops) {
          try {
            const nextUrl = new URL(loc, currentUrl).toString();
            const safeNext = normalizeUrl(nextUrl);
            if (safeNext && !visited.has(safeNext)) {
              visited.add(safeNext);
              currentUrl = safeNext;
              continue;
            }
          } catch {
            // malformed redirect Location
          }
        }
        return {
          status: 'healthy',
          reason: `HTTP ${res.status}`,
          statusCode: res.status,
          checkedAt,
        };
      }

      if (res.status >= 200 && res.status < 300) {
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
        520: 'HTTP 520 Web Server Error',
        521: 'HTTP 521 Origin Server Down',
        522: 'HTTP 522 Origin Timeout',
        523: 'HTTP 523 Origin Unreachable',
        524: 'HTTP 524 Origin Timeout',
        525: 'HTTP 525 SSL Handshake Failed',
        526: 'HTTP 526 Invalid SSL',
        530: 'HTTP 530 Origin DNS Error',
      };
      const baseReason = reasonMap[res.status] || `HTTP ${res.status} Error`;
      return {
        status: 'broken',
        reason: hop > 0 ? `Redirect → ${baseReason}` : baseReason,
        statusCode: res.status,
        checkedAt,
      };
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'TimeoutError'
          ? 'Request Timeout'
          : 'Connection Failed / Offline';
      return {
        status: 'broken',
        reason: hop > 0 ? `Redirect → ${msg}` : msg,
        checkedAt,
      };
    }
  }

  return { status: 'healthy', reason: 'HTTP 3xx Redirect', checkedAt };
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

  const now = Date.now();
  const rawUsers = Array.isArray(parsed.users) ? parsed.users : fallback.users;
  const seenEmails = new Set<string>();
  const cleanUsers: ServerUser[] = [];
  for (let i = 0; i < rawUsers.length; i++) {
    const u = rawUsers[i];
    if (!u || typeof u.email !== 'string') continue;
    const cleanEmail = u.email.trim().toLowerCase().slice(0, 120);
    if (!cleanEmail || seenEmails.has(cleanEmail)) continue;
    seenEmails.add(cleanEmail);
    const isAdminUser = u.role === 'admin' || cleanEmail === 'admin';
    const rawHash = typeof u.passwordHash === 'string' ? u.passwordHash.trim() : '';
    const validHash = rawHash.includes(':') && rawHash.split(':')[1]?.length > 0
      ? rawHash
      : hashPassword(
          isAdminUser ? process.env.LINKPRO_ADMIN_PASSWORD || 'lol123' : randToken()
        );
    const cleanTeamOwner =
      typeof u.teamOwnerEmail === 'string' && u.teamOwnerEmail.trim()
        ? u.teamOwnerEmail.trim().toLowerCase().slice(0, 120)
        : undefined;
    cleanUsers.push({
      ...u,
      id:
        typeof u.id === 'string' && u.id.trim()
          ? u.id.trim()
          : `usr_${now}_${i}_${randId(4)}`,
      email: isAdminUser ? 'admin' : cleanEmail,
      passwordHash: validHash,
      name:
        typeof u.name === 'string' && u.name.trim()
          ? u.name.trim().slice(0, 80)
          : cleanEmail.split('@')[0] || cleanEmail,
      role: isAdminUser ? 'admin' : 'user',
      planName:
        typeof u.planName === 'string' && u.planName.trim()
          ? u.planName.trim()
          : isAdminUser
          ? 'VIP Lifetime Admin'
          : 'No Active Subscription',
      planExpiresAt: Number.isFinite(Number(u.planExpiresAt)) ? Number(u.planExpiresAt) : 0,
      createdAt:
        Number.isFinite(Number(u.createdAt)) && Number(u.createdAt) > 0
          ? Number(u.createdAt)
          : now,
      isBanned: isAdminUser ? false : Boolean(u.isBanned),
      sessionToken:
        typeof u.sessionToken === 'string' && u.sessionToken.trim()
          ? u.sessionToken.trim()
          : null,
      rotateEnabled: u.rotateEnabled !== false,
      ...(cleanTeamOwner ? { teamOwnerEmail: cleanTeamOwner } : {}),
    });
  }

  const rawDomains = Array.isArray(parsed.customDomains)
    ? parsed.customDomains
    : fallback.customDomains;
  const seenDomains = new Set<string>();
  const cleanDomains: ServerCustomDomain[] = [];
  for (let i = 0; i < rawDomains.length; i++) {
    const d = rawDomains[i];
    if (!d || typeof d.domain !== 'string') continue;
    const cleanDomain =
      normalizeCustomDomain(d.domain) || d.domain.trim().toLowerCase().replace(/^https?:\/\//i, '').split(/[/?#:]/)[0];
    if (!cleanDomain || seenDomains.has(cleanDomain)) continue;
    seenDomains.add(cleanDomain);
    const wsOwner =
      typeof d.workspaceOwner === 'string' && d.workspaceOwner.trim()
        ? d.workspaceOwner.trim().toLowerCase()
        : d.isGlobal
        ? '__global__'
        : 'admin';
    cleanDomains.push({
      ...d,
      id:
        typeof d.id === 'string' && d.id.trim()
          ? d.id.trim()
          : `dom_${now}_${i}_${randId(4)}`,
      domain: cleanDomain,
      workspaceOwner: wsOwner,
      addedByEmail:
        typeof d.addedByEmail === 'string' && d.addedByEmail.trim()
          ? d.addedByEmail.trim().toLowerCase()
          : 'admin',
      addedByName:
        typeof d.addedByName === 'string' && d.addedByName.trim()
          ? d.addedByName.trim()
          : 'Admin',
      isDefault: Boolean(d.isDefault),
      isGlobal: Boolean(d.isGlobal || wsOwner === '__global__'),
      previousSubdomains: Array.isArray(d.previousSubdomains)
        ? d.previousSubdomains.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
        : [],
      dnsStatus:
        d.dnsStatus === 'verified' || d.dnsStatus === 'error' ? d.dnsStatus : 'pending',
      dnsDetail: typeof d.dnsDetail === 'string' ? d.dnsDetail : '',
      createdAt:
        Number.isFinite(Number(d.createdAt)) && Number(d.createdAt) > 0
          ? Number(d.createdAt)
          : now,
    });
  }

  const rawLinks = Array.isArray(parsed.links) ? parsed.links : fallback.links;
  const seenLinkIds = new Set<string>();
  const cleanLinks: ServerLink[] = [];
  for (let i = 0; i < rawLinks.length; i++) {
    const l = rawLinks[i];
    if (!l || typeof l.shortKey !== 'string') continue;
    const cleanSlug = l.shortKey.trim().replace(/^\/+|\/+$/g, '');
    if (!cleanSlug) continue;

    let linkId =
      typeof l.id === 'string' && l.id.trim()
        ? l.id.trim()
        : `lnk_${now}_${i}_${randId(4)}`;
    if (seenLinkIds.has(linkId)) {
      linkId = `lnk_${now}_${i}_${randId(4)}`;
    }
    seenLinkIds.add(linkId);

    const rawPool = Array.isArray(l.urlPool)
      ? l.urlPool.map((u) => normalizeUrl(String(u || ''))).filter(Boolean)
      : [];
    const fallbackDestPool =
      typeof l.destinationUrl === 'string' ? parseMultiUrls(l.destinationUrl) : [];
    const mergedPool = Array.from(new Set(rawPool.length > 0 ? rawPool : fallbackDestPool));
    const normalizedDest =
      (typeof l.destinationUrl === 'string' ? normalizeUrl(l.destinationUrl) : '') ||
      mergedPool[0] ||
      '';
    if (!mergedPool.length && !normalizedDest) continue;
    const finalPool = mergedPool.length > 0 ? mergedPool : [normalizedDest];

    const cleanUserEmail =
      typeof l.userEmail === 'string' && l.userEmail.trim()
        ? l.userEmail.trim().toLowerCase()
        : 'admin';
    const cleanWorkspaceOwner =
      typeof l.workspaceOwner === 'string' && l.workspaceOwner.trim()
        ? l.workspaceOwner.trim().toLowerCase()
        : undefined;
    const cleanOgImage = sanitizeOgImageInput(l.ogImage);
    const cleanCustomDomain =
      typeof l.customDomain === 'string' && l.customDomain.trim()
        ? normalizeCustomDomain(l.customDomain)
        : '';
    const cleanGeoRules = sanitizeGeoRules(l.geoRules);
    const cleanDeviceRules = sanitizeDeviceRules(l.deviceRules);
    const cleanUtm = sanitizeUtmConfig(l.utmConfig);
    const cleanWeights = sanitizeUrlWeights(l.urlWeights, finalPool);
    const cleanBotRedirect =
      typeof l.botRedirectUrl === 'string' ? normalizeUrl(l.botRedirectUrl) : '';

    cleanLinks.push({
      ...l,
      id: linkId,
      userEmail: cleanUserEmail,
      userName:
        typeof l.userName === 'string' && l.userName.trim()
          ? l.userName.trim()
          : cleanUserEmail.split('@')[0] || cleanUserEmail,
      ...(cleanWorkspaceOwner ? { workspaceOwner: cleanWorkspaceOwner } : {}),
      customDomain: cleanCustomDomain,
      shortKey: cleanSlug,
      queryTag:
        typeof l.queryTag === 'string' && l.queryTag.trim()
          ? l.queryTag.trim()
          : deriveDeterministicTag(`${linkId}:${cleanSlug}`),
      routeMode: l.routeMode === 'live_redirect_tag' ? 'live_redirect_tag' : 'live_redirect',
      urlPool: finalPool,
      urlWeights: cleanWeights,
      urlClickStats:
        l.urlClickStats && typeof l.urlClickStats === 'object' ? l.urlClickStats : {},
      rotateItem: l.rotateItem !== false,
      destinationUrl: normalizedDest || finalPool[0],
      campaignTag:
        typeof l.campaignTag === 'string' && l.campaignTag.trim()
          ? l.campaignTag.trim().slice(0, 40)
          : 'general',
      note: typeof l.note === 'string' ? l.note.slice(0, 160) : '',
      status: typeof l.status === 'string' && l.status.trim() ? l.status : 'ACTIVE',
      clicks: Math.max(0, Number(l.clicks) || 0),
      todayClicks: Math.max(0, Number(l.todayClicks) || 0),
      userTodayDate: typeof l.userTodayDate === 'string' ? l.userTodayDate : todayKey(),
      adminClicks: Math.max(0, Number(l.adminClicks) || 0),
      adminTodayShows: Math.max(0, Number(l.adminTodayShows) || 0),
      adminTodayDate: typeof l.adminTodayDate === 'string' ? l.adminTodayDate : todayKey(),
      cycleCounter: Math.max(0, Number(l.cycleCounter) || 0),
      lastCountry: typeof l.lastCountry === 'string' ? l.lastCountry : null,
      geoRules: cleanGeoRules,
      deviceRules: cleanDeviceRules,
      blockBots: l.blockBots !== false,
      fbBridgeEnabled: Boolean(l.fbBridgeEnabled),
      inAppBreakout: Boolean(l.inAppBreakout),
      isImageCard: Boolean(l.isImageCard) || Boolean(cleanOgImage),
      ...(cleanUtm ? { utmConfig: cleanUtm } : {}),
      botRedirectUrl: cleanBotRedirect,
      ogTitle: typeof l.ogTitle === 'string' ? l.ogTitle.trim().slice(0, 100) : '',
      ogDescription:
        typeof l.ogDescription === 'string' ? l.ogDescription.trim().slice(0, 220) : '',
      ogImage: cleanOgImage,
      botsBlocked: Math.max(0, Number(l.botsBlocked) || 0),
      brokenUrls: Array.isArray(l.brokenUrls)
        ? l.brokenUrls.map((u) => String(u || '').trim()).filter(Boolean)
        : [],
      createdAt:
        Number.isFinite(Number(l.createdAt)) && Number(l.createdAt) > 0
          ? Number(l.createdAt)
          : now,
    });
  }

  const normalized: LinkProDatabase = {
    users: cleanUsers,
    links: cleanLinks,
    codes: Array.isArray(parsed.codes)
      ? parsed.codes.filter((c) => c && typeof c.code === 'string')
      : fallback.codes,
    customDomains: cleanDomains,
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

function scoreDatabaseRichness(d: LinkProDatabase | null | undefined): number {
  if (!d) return -1;
  const extraUsers = Array.isArray(d.users)
    ? d.users.filter((u) => u && u.email !== 'admin' && u.role !== 'admin').length
    : 0;
  const domainsCount = Array.isArray(d.customDomains) ? d.customDomains.length : 0;
  const linksCount = Array.isArray(d.links) ? d.links.length : 0;
  const codesCount = Array.isArray(d.codes) ? d.codes.length : 0;
  return extraUsers * 1000 + domainsCount * 1000 + linksCount * 100 + codesCount * 5;
}

function readAndNormalizeDbFile(filePath: string, fallback: LinkProDatabase): LinkProDatabase | null {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) return null;
  const parsed = JSON.parse(raw) as Partial<LinkProDatabase>;
  return normalizeDatabaseObject(parsed, fallback);
}

function collectCandidateDbPaths(): string[] {
  const paths: string[] = [dbFilePath, dbBackupFilePath, dbSafeFilePath];
  if (externalMirrorDir) {
    paths.push(
      path.join(externalMirrorDir, 'linkpro-db.json'),
      path.join(externalMirrorDir, 'linkpro-db.bak.json'),
      path.join(externalMirrorDir, 'linkpro-db.safe.json')
    );
  }
  let thisDir = '';
  try {
    thisDir = path.dirname(fileURLToPath(import.meta.url));
  } catch {
    thisDir = '';
  }
  const extraRoots = [process.cwd(), thisDir, thisDir ? path.dirname(thisDir) : ''].filter(Boolean);
  for (const root of extraRoots) {
    paths.push(
      path.join(root, 'data', 'linkpro-db.json'),
      path.join(root, 'data', 'linkpro-db.bak.json'),
      path.join(root, 'data', 'linkpro-db.safe.json')
    );
  }
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const p of paths) {
    const resolved = path.resolve(p);
    if (!seen.has(resolved)) {
      seen.add(resolved);
      unique.push(resolved);
    }
  }
  return unique;
}

function writeFileAtomicSafe(filePath: string, serialized: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, serialized, 'utf-8');
  fs.renameSync(tmp, filePath);
}

function loadDatabase(): LinkProDatabase {
  const fallback = createInitialDb();
  const dir = path.dirname(dbFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let primaryLoaded: LinkProDatabase | null = null;
  try {
    primaryLoaded = readAndNormalizeDbFile(dbFilePath, fallback);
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

  const primaryScore = scoreDatabaseRichness(primaryLoaded);
  let bestDb: LinkProDatabase | null = primaryLoaded;
  let bestScore = primaryScore;
  let bestPath = primaryLoaded ? path.resolve(dbFilePath) : '';

  const candidates = collectCandidateDbPaths();
  for (const candPath of candidates) {
    if (candPath === path.resolve(dbFilePath)) continue;
    try {
      const cand = readAndNormalizeDbFile(candPath, fallback);
      if (!cand) continue;
      const candScore = scoreDatabaseRichness(cand);
      // Recover from backup/mirror if primary failed OR if primary was reset empty while backup still holds users/domains/links
      if (!bestDb || (bestScore <= 15 && candScore > bestScore)) {
        bestDb = cand;
        bestScore = candScore;
        bestPath = candPath;
      }
    } catch {
      // ignore unreadable secondary candidate
    }
  }

  if (bestDb) {
    if (bestPath !== path.resolve(dbFilePath)) {
      dbRecoveredFromBackup = true;
      console.warn('Restored LinkPro DB cleanly from persistent backup:', bestPath);
      try {
        writeFileAtomicSafe(dbFilePath, JSON.stringify(bestDb, null, 2));
      } catch {
        // ignore write error during boot
      }
    }
    return bestDb;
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
    new Set(
      [
        uploadsDir,
        mirrorUploadsDir,
        path.join(appRoot, 'data', 'uploads'),
        path.join(process.cwd(), 'data', 'uploads'),
      ].filter(Boolean)
    )
  );
  let totalBytes = 0;
  const maxTotalBytes = 56 * 1024 * 1024;
  const tryAddMediaFile = (fileName: string, dir: string) => {
    if (out[fileName] || !SAFE_BACKUP_MEDIA_RE.test(fileName)) return;
    const fullPath = path.join(dir, fileName);
    if (!fs.existsSync(fullPath)) return;
    try {
      const st = fs.statSync(fullPath);
      if (!st.isFile() || st.size <= 0 || st.size > 6 * 1024 * 1024) return;
      if (totalBytes + st.size > maxTotalBytes) return;
      out[fileName] = fs.readFileSync(fullPath).toString('base64');
      totalBytes += st.size;
    } catch {
      // skip unreadable media file
    }
  };

  // Prioritize images actively used by generated links so Image Cards never lose thumbnails
  for (const link of db.links || []) {
    const img = typeof link.ogImage === 'string' ? link.ogImage.trim() : '';
    const relMatch = img.match(/^\/media\/([a-zA-Z0-9._-]{4,140})$/);
    const fullMatch = img.match(/^https?:\/\/[^/]+(?:\/[^?#]*)?\/media\/([a-zA-Z0-9._-]{4,140})(?:[?#].*)?$/i);
    const fileName = relMatch?.[1] || fullMatch?.[1] || '';
    if (!fileName) continue;
    for (const dir of dirs) {
      if (out[fileName]) break;
      tryAddMediaFile(fileName, dir);
    }
  }

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const fileName of entries) {
      tryAddMediaFile(fileName, dir);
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
    data?: unknown;
    backup?: unknown;
    mediaFiles?: unknown;
  } & Partial<LinkProDatabase>;
  const root =
    obj.database && typeof obj.database === 'object'
      ? (obj.database as Partial<LinkProDatabase>)
      : obj.data && typeof obj.data === 'object'
      ? (obj.data as Partial<LinkProDatabase>)
      : obj.backup && typeof obj.backup === 'object'
      ? (obj.backup as Partial<LinkProDatabase>)
      : obj;

  if (!Array.isArray(root.users) || (!Array.isArray(root.links) && !Array.isArray(root.customDomains))) {
    return {
      ok: false,
      error: 'Backup JSON must include users and links (or customDomains) arrays.',
    };
  }

  const normalizedInput: Partial<LinkProDatabase> = {
    ...root,
    links: Array.isArray(root.links) ? root.links : [],
    codes: Array.isArray(root.codes) ? root.codes : [],
    customDomains: Array.isArray(root.customDomains) ? root.customDomains : [],
  };

  const fallback = createInitialDb();
  const nextDb = normalizeDatabaseObject(normalizedInput, fallback);

  // Preserve the currently logged-in admin session token so restoring doesn't kick admin out
  const restoredAdmin =
    nextDb.users.find((u) => currentAdminToken && u.sessionToken === currentAdminToken) ||
    nextDb.users.find((u) => u.role === 'admin' || u.email === 'admin');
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
        if (mirrorUploadsDir) {
          try {
            if (!fs.existsSync(mirrorUploadsDir)) {
              fs.mkdirSync(mirrorUploadsDir, { recursive: true });
            }
            fs.writeFileSync(path.join(mirrorUploadsDir, cleanName), buf);
          } catch {
            // ignore external mirror write error
          }
        }
        restoredMediaCount += 1;
      }
    } catch (mediaErr) {
      console.error('Failed to restore uploaded media files:', mediaErr);
    }
  }

  saveDatabase(db, { allowShrinkBackup: true });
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

export function saveDatabase(
  targetDb: LinkProDatabase = db,
  options?: { allowShrinkBackup?: boolean }
): void {
  try {
    const serialized = JSON.stringify(targetDb, null, 2);
    writeFileAtomicSafe(dbFilePath, serialized);

    const hasMeaningfulState =
      (Array.isArray(targetDb.customDomains) && targetDb.customDomains.length > 0) ||
      (Array.isArray(targetDb.links) && targetDb.links.length > 0) ||
      (Array.isArray(targetDb.users) && targetDb.users.length > 1);

    // Never overwrite existing backups/mirrors with an empty initial DB unless explicitly requested
    if (hasMeaningfulState || options?.allowShrinkBackup) {
      writeFileAtomicSafe(dbBackupFilePath, serialized);
      writeFileAtomicSafe(dbSafeFilePath, serialized);
      if (externalMirrorDir) {
        try {
          writeFileAtomicSafe(path.join(externalMirrorDir, 'linkpro-db.json'), serialized);
          writeFileAtomicSafe(path.join(externalMirrorDir, 'linkpro-db.bak.json'), serialized);
          writeFileAtomicSafe(path.join(externalMirrorDir, 'linkpro-db.safe.json'), serialized);
        } catch {
          // ignore if external home mirror directory is non-writable
        }
      }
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
  const hasImageCard = Boolean(l.isImageCard || (l.ogImage && l.ogImage.trim()));
  const configuredFormat: DomainLinkFormat = l.linkFormat
    ? sanitizeDomainLinkFormat(l.linkFormat)
    : hasImageCard
    ? 'direct'
    : matchedDomainRecord?.linkFormat
    ? sanitizeDomainLinkFormat(matchedDomainRecord.linkFormat)
    : 'direct';
  const customPrefix = matchedDomainRecord?.customPrefix || '';
  const domainFormat: DomainLinkFormat =
    hasImageCard && (configuredFormat === 'auto_mix' || configuredFormat === 'google_url')
      ? 'direct'
      : configuredFormat === 'auto_mix'
      ? pickAutoMixConcreteFormat(`${l.id || ''}:${l.shortKey}`, Boolean(customPrefix))
      : configuredFormat;
  const appendQueryTag =
    hasImageCard && domainFormat === 'direct'
      ? false
      : matchedDomainRecord?.appendQueryTag !== undefined
      ? Boolean(matchedDomainRecord.appendQueryTag)
      : domainFormat !== 'direct';
  const wrapperTagEnabled =
    matchedDomainRecord?.appendQueryTag !== undefined
      ? Boolean(matchedDomainRecord.appendQueryTag)
      : true;

  const directForShareGoogle = encodeInnerQuerySeparators(directShortUrl);
  const outerWrapperTag = wrapperTagEnabled && queryTag ? `&t=${queryTag}` : '';
  const shareGoogleUrl = `https://share.google/?link=${directForShareGoogle}${outerWrapperTag}`;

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
    searchAppUrl: `https://search.app/fdl?link=${directForShareGoogle}${outerWrapperTag}`,
    translateUrl: `https://translate.google.com/translate?u=${directForShareGoogle}${outerWrapperTag}`,
    translateAutoUrl: `https://translate.google.com/translate?sl=auto&tl=en&hl=en&u=${directForShareGoogle}${outerWrapperTag}`,
    googleUrl: `https://www.google.com/url?q=${directForShareGoogle}${outerWrapperTag}`,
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
