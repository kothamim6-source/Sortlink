import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type RouteMode = 'live_redirect' | 'live_redirect_tag';
export type NoticeTone = 'purple' | 'amber' | 'green' | 'red';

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
}

export interface UrlHealthStatus {
  status: 'healthy' | 'broken';
  reason: string;
  statusCode?: number;
  checkedAt: number;
}

export interface ServerHitLog {
  id: string;
  linkId: string;
  ownerEmail: string;
  shortKey: string;
  targetUrl: string;
  country: string;
  device: 'mobile' | 'desktop';
  adTriggered: boolean;
  failoverUsed: boolean;
  brokenUrlsFound?: string[];
  timestamp: number;
}

export interface ServerLink {
  id: string;
  userEmail: string;
  userName: string;
  shortKey: string;
  routeMode: RouteMode;
  urlPool: string[];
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
  deviceStats?: { mobile: number; desktop: number };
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

export interface LinkProDatabase {
  users: ServerUser[];
  links: ServerLink[];
  codes: ServerCode[];
  adConfig: ServerAdConfig;
  noticeBanner: ServerNoticeBanner;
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

export interface LinkProAnalytics {
  last7Days: DailyClickPoint[];
  devices: { mobile: number; desktop: number };
  topCountries: CountryStatPoint[];
}

function resolveAppRoot(): string {
  const cwd = process.cwd();
  if (
    fs.existsSync(path.join(cwd, 'package.json')) ||
    fs.existsSync(path.join(cwd, 'dist')) ||
    fs.existsSync(path.join(cwd, 'cpanel_dist'))
  ) {
    return cwd;
  }
  try {
    const thisFile = fileURLToPath(import.meta.url);
    const thisDir = path.dirname(thisFile);
    if (
      fs.existsSync(path.join(thisDir, 'package.json')) ||
      fs.existsSync(path.join(thisDir, 'dist')) ||
      fs.existsSync(path.join(thisDir, 'cpanel_dist'))
    ) {
      return thisDir;
    }
    const parentDir = path.dirname(thisDir);
    if (
      fs.existsSync(path.join(parentDir, 'package.json')) ||
      fs.existsSync(path.join(parentDir, 'dist')) ||
      fs.existsSync(path.join(parentDir, 'cpanel_dist'))
    ) {
      return parentDir;
    }
    return thisDir;
  } catch {
    return cwd;
  }
}

export const appRoot = resolveAppRoot();

const dbFilePath = process.env.LINKPRO_DB_PATH
  ? path.resolve(process.env.LINKPRO_DB_PATH)
  : path.join(appRoot, 'data', 'linkpro-db.json');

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
    .split(/[\s|\n\r,]+/)
    .map(normalizeUrl)
    .filter(Boolean);
  return Array.from(new Set(parts));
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

export async function checkDestinationUrlHealth(rawUrl: string): Promise<UrlHealthStatus> {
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
      signal: AbortSignal.timeout(2500),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    if (res.body) {
      try {
        await res.body.cancel();
      } catch {
        // ignore cancel errors
      }
    }
    return res;
  };

  try {
    let res = await probe('HEAD');
    if (res.status === 405 || res.status === 501 || res.status === 403 || res.status === 400) {
      res = await probe('GET');
    }

    if (res.status >= 200 && res.status < 400) {
      return {
        status: 'healthy',
        reason: `HTTP ${res.status}`,
        statusCode: res.status,
        checkedAt,
      };
    }

    const reasonMap: Record<number, string> = {
      403: 'HTTP 403 Disabled / Forbidden',
      404: 'HTTP 404 Not Found',
      410: 'HTTP 410 Removed',
      451: 'HTTP 451 Unavailable',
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
  const countries: Record<string, number> = {};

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
    .slice(0, 6)
    .map(([country, clicks]) => ({ country, clicks }));

  return {
    last7Days,
    devices: { mobile, desktop },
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

  const normalized: LinkProDatabase = {
    users: Array.isArray(parsed.users) ? parsed.users.filter((u) => u && typeof u.email === 'string') : fallback.users,
    links: Array.isArray(parsed.links) ? parsed.links.filter((l) => l && typeof l.shortKey === 'string') : fallback.links,
    codes: Array.isArray(parsed.codes) ? parsed.codes.filter((c) => c && typeof c.code === 'string') : fallback.codes,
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
    recentHits: [],
  };
}

function loadDatabase(): LinkProDatabase {
  const fallback = createInitialDb();
  try {
    const dir = path.dirname(dbFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(dbFilePath)) {
      saveDatabase(fallback);
      return fallback;
    }
    const raw = fs.readFileSync(dbFilePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LinkProDatabase>;
    return normalizeDatabaseObject(parsed, fallback);
  } catch (err) {
    console.warn('LinkPro DB load fallback:', err);
    return fallback;
  }
}

export const db: LinkProDatabase = loadDatabase();

export function replaceDatabase(
  candidate: unknown,
  currentAdminToken?: string | null
):
  | { ok: true; counts: { users: number; links: number; codes: number } }
  | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object') {
    return { ok: false, error: 'Invalid backup file format.' };
  }
  const obj = candidate as { database?: unknown } & Partial<LinkProDatabase>;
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
  db.adConfig = nextDb.adConfig;
  db.noticeBanner = nextDb.noticeBanner;
  db.recentHits = nextDb.recentHits;

  saveDatabase(db);
  return {
    ok: true,
    counts: {
      users: db.users.length,
      links: db.links.length,
      codes: db.codes.length,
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
    const tmp = `${dbFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(targetDb, null, 2), 'utf-8');
    fs.renameSync(tmp, dbFilePath);
  } catch (err) {
    console.error('Failed to save LinkPro DB:', err);
  }
}

export function sanitizeUserForClient(u: ServerUser) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    planName: u.planName,
    planExpiresAt: u.planExpiresAt,
    createdAt: u.createdAt,
    isBanned: u.isBanned,
    banReason: u.banReason || '',
    sessionToken: u.sessionToken,
    rotateEnabled: u.rotateEnabled !== false,
  };
}

export function serializeLinkForClient(l: ServerLink, baseUrl: string) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const directShortUrl = `${cleanBase}/${encodeURIComponent(l.shortKey)}`;
  return {
    ...l,
    shortUrl: `https://search.app/?link=${directShortUrl}`,
  };
}
