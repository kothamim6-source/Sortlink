import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  allocateFreshLinkSubdomainHost,
  appRoot,
  applyUtmParams,
  checkDestinationUrlHealth,
  checkUrlsHealthBatch,
  collectAllLinkUrls,
  collectBackupMediaFiles,
  computeAnalytics,
  db,
  doesLinkFormatSupportCustomImage,
  encodeShortKeyPath,
  ensureDailySubdomainFresh,
  generateDeepNewsPathSlug,
  generateNaturalBlogSlug,
  getEffectiveDomainHost,
  getLinkWorkspaceEmail,
  getWorkspaceOwnerEmail,
  hashPassword,
  isAlreadySubdomainHost,
  isPlatformSubdomainHost,
  isoDateKey,
  matchesCustomDomainRecord,
  mirrorUploadsDir,
  normalizeCustomDomain,
  normalizeUrl,
  parseDomainSubmission,
  parseMultiUrls,
  parseUrlPool,
  pickAutoMixConcreteFormat,
  pushHitLog,
  randCode,
  randId,
  randToken,
  refreshAllDailySubdomains,
  replaceDatabase,
  resolveMainHitUrl,
  sanitizeCustomPrefix,
  sanitizeDeviceRules,
  sanitizeDomainAutoConnectForClient,
  sanitizeDomainLinkFormat,
  sanitizeGeoRules,
  sanitizeHealthMonitorForClient,
  sanitizeOgImageInput,
  sanitizeUrlWeights,
  sanitizeUserForClient,
  sanitizeUtmConfig,
  saveDatabase,
  serializeCustomDomainForClient,
  serializeLinkForClient,
  todayKey,
  uploadsDir,
  verifyPassword,
  type DeviceRedirectRules,
  type DeviceTarget,
  type DomainAutoConnectProvider,
  type DomainLinkFormat,
  type GeoRedirectRule,
  type NoticeTone,
  type RouteMode,
  type ServerCustomDomain,
  type ServerLink,
  type ServerUser,
  type TeamPermissions,
  type TeamRole,
  type UrlHealthStatus,
} from './server/linkpro-store.ts';
import {
  provisionDomainOnProvider,
  verifyAndSetupProvider,
} from './server/domain-autoconnect.ts';

const rawPort = process.env.PORT;
const PORT: number | string = rawPort && /^\d+$/.test(rawPort) ? Number(rawPort) : rawPort || 3000;

interface RateBucket {
  count: number;
  resetAt: number;
}

function createRateLimiter(windowMs: number, max: number, message: string) {
  const buckets = new Map<string, RateBucket>();
  let lastPrune = Date.now();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now - lastPrune > windowMs) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
      lastPrune = now;
    }
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const cur = buckets.get(key);
    if (!cur || cur.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (cur.count >= max) {
      res.status(429).json({ error: message });
      return;
    }
    cur.count += 1;
    next();
  };
}

const authLimiter = createRateLimiter(
  10 * 60 * 1000,
  40,
  'Too many authentication attempts. Please try again in a few minutes.'
);

interface AuthedRequest extends Request {
  authUser?: ServerUser;
  baseMountPrefix?: string;
}

function getRequestBaseUrl(req: AuthedRequest): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string' && forwardedProto.trim()
      ? forwardedProto.split(',')[0].trim()
      : req.protocol || 'http';
  const host = req.get('host') || `localhost:${PORT}`;
  const prefix = req.baseMountPrefix || '';
  return `${proto}://${host}${prefix}`;
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractAuthFailure(
  req: Request
):
  | { ok: true; user: ServerUser }
  | { ok: false; status: number; code: string; email?: string; error: string } {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return { ok: false, status: 401, code: 'NO_TOKEN', error: 'Sign in required.' };
  }
  const token = header.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, code: 'NO_TOKEN', error: 'Sign in required.' };
  }
  const emailHintHeader = req.headers['x-linkpro-email'];
  const emailHint =
    typeof emailHintHeader === 'string' ? emailHintHeader.trim().toLowerCase() : '';

  const userByToken = db.users.find((u) => u.sessionToken === token);
  if (userByToken) {
    const owner = userByToken.teamOwnerEmail
      ? db.users.find((u) => u.email.toLowerCase() === userByToken.teamOwnerEmail!.toLowerCase())
      : undefined;
    if (userByToken.isBanned || owner?.isBanned) {
      return {
        ok: false,
        status: 403,
        code: 'ACCOUNT_BANNED',
        email: userByToken.email,
        error:
          userByToken.banReason ||
          owner?.banReason ||
          'Account Suspended by 19-20 LinkPro Admin. Access to this workspace has been restricted.',
      };
    }
    return { ok: true, user: userByToken };
  }

  if (emailHint) {
    const hintedUser = db.users.find((u) => u.email.toLowerCase() === emailHint);
    if (hintedUser?.isBanned) {
      return {
        ok: false,
        status: 403,
        code: 'ACCOUNT_BANNED',
        email: hintedUser.email,
        error:
          hintedUser.banReason ||
          'Account Suspended by 19-20 LinkPro Admin. Access to this workspace has been restricted.',
      };
    }
    if (hintedUser) {
      return {
        ok: false,
        status: 401,
        code: 'TOKEN_REVOKED',
        email: hintedUser.email,
        error: 'Your active session token was revoked by 19-20 LinkPro Admin. Please sign in again.',
      };
    }
  }

  return {
    ok: false,
    status: 401,
    code: 'SESSION_EXPIRED',
    error: 'Session expired. Please sign in again.',
  };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const result = extractAuthFailure(req);
  if (!result.ok) {
    res.status(result.status).json({
      error: result.error,
      code: result.code,
      email: result.email || '',
    });
    return;
  }
  req.authUser = result.user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    next();
  });
}

const regionDisplayNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function countryCodeToFlag(cc: string): string {
  if (!/^[A-Z]{2}$/.test(cc)) return '🌐';
  return String.fromCodePoint(127397 + cc.charCodeAt(0), 127397 + cc.charCodeAt(1));
}

function formatCountryCode(cc: string): string {
  const upper = cc.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper) || upper === 'XX' || upper === 'T1') {
    return 'Direct / Unknown 🌐';
  }
  const flag = countryCodeToFlag(upper);
  const name = regionDisplayNames?.of(upper) || upper;
  return `${name} ${flag}`;
}

const geoIpCache = new Map<string, { code: string; label: string; expiresAt: number }>();

function normalizeCandidateIp(raw: string): string {
  let clean = raw.trim().replace(/^\[|\]$/g, '');
  if (!clean) return '';
  if (clean.includes('.') && clean.includes(':') && !clean.startsWith('::ffff:')) {
    // Strip IPv4:port
    clean = clean.split(':')[0] || clean;
  }
  clean = clean.replace(/^::ffff:/i, '');
  return net.isIP(clean) ? clean : '';
}

function isPublicClientIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a >= 224) return false;
    return true;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (
      lower === '::' ||
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('ff')
    ) {
      return false;
    }
    return true;
  }
  return false;
}

function extractClientPublicIp(req: Request): string {
  const candidates: string[] = [];
  const pushVal = (val: unknown) => {
    if (typeof val === 'string' && val.trim()) {
      for (const part of val.split(',')) {
        const ip = normalizeCandidateIp(part);
        if (ip) candidates.push(ip);
      }
    }
  };

  pushVal(req.headers['cf-connecting-ip']);
  pushVal(req.headers['true-client-ip']);
  pushVal(req.headers['x-real-ip']);
  pushVal(req.headers['x-client-ip']);
  pushVal(req.headers['x-forwarded-for']);
  pushVal(req.ip);
  pushVal(req.socket?.remoteAddress);

  return candidates.find((ip) => isPublicClientIp(ip)) || '';
}

async function lookupCountryByIp(ip: string): Promise<{ code: string; label: string } | null> {
  const now = Date.now();
  const cached = geoIpCache.get(ip);
  if (cached && cached.expiresAt > now) {
    return { code: cached.code, label: cached.label };
  }

  let countryCode = '';
  try {
    const res = await fetch(
      `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`,
      { signal: AbortSignal.timeout(1200) }
    );
    if (res.ok) {
      const data = (await res.json()) as { success?: boolean; country_code?: string };
      if (data?.success !== false && typeof data?.country_code === 'string') {
        countryCode = data.country_code.trim().toUpperCase();
      }
    }
  } catch {
    // try secondary GeoIP provider
  }

  if (!/^[A-Z]{2}$/.test(countryCode)) {
    try {
      const res = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, {
        signal: AbortSignal.timeout(1200),
      });
      if (res.ok) {
        const data = (await res.json()) as { country?: string };
        if (typeof data?.country === 'string') {
          countryCode = data.country.trim().toUpperCase();
        }
      }
    } catch {
      // ignore fallback lookup errors
    }
  }

  if (
    /^[A-Z]{2}$/.test(countryCode) &&
    countryCode !== 'XX' &&
    countryCode !== 'T1' &&
    countryCode !== 'ZZ'
  ) {
    const label = formatCountryCode(countryCode);
    if (geoIpCache.size >= 5000) {
      const oldestKey = geoIpCache.keys().next().value;
      if (oldestKey) geoIpCache.delete(oldestKey);
    }
    geoIpCache.set(ip, { code: countryCode, label, expiresAt: now + 24 * 60 * 60 * 1000 });
    return { code: countryCode, label };
  }

  return null;
}

async function detectCountryGeo(
  req: Request,
  options?: { skipExternalLookup?: boolean }
): Promise<{ code: string; label: string }> {
  const headerVal =
    (typeof req.headers['cf-ipcountry'] === 'string' && req.headers['cf-ipcountry']) ||
    (typeof req.headers['x-vercel-ip-country'] === 'string' && req.headers['x-vercel-ip-country']) ||
    (typeof req.headers['x-appengine-country'] === 'string' && req.headers['x-appengine-country']) ||
    (typeof req.headers['x-country-code'] === 'string' && req.headers['x-country-code']) ||
    (typeof req.headers['cloudfront-viewer-country'] === 'string' &&
      req.headers['cloudfront-viewer-country']) ||
    (typeof req.headers['x-geo-country'] === 'string' && req.headers['x-geo-country']) ||
    (typeof req.headers['fly-country'] === 'string' && req.headers['fly-country']) ||
    '';

  const cc = headerVal.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cc) && cc !== 'XX' && cc !== 'T1' && cc !== 'ZZ') {
    return { code: cc, label: formatCountryCode(cc) };
  }

  if (options?.skipExternalLookup) {
    return { code: '', label: 'Direct / Unknown 🌐' };
  }

  const publicIp = extractClientPublicIp(req);
  if (publicIp) {
    const resolved = await lookupCountryByIp(publicIp);
    if (resolved) {
      return resolved;
    }
  }

  if (!publicIp) {
    const acceptLang =
      typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'] : '';
    const regionMatch = acceptLang.match(/[a-z]{2,3}[-_]([A-Z]{2})\b/i);
    if (regionMatch?.[1]) {
      const langCc = regionMatch[1].toUpperCase();
      return { code: langCc, label: formatCountryCode(langCc) };
    }
  }

  return { code: '', label: 'Direct / Unknown 🌐' };
}

function detectDetailedDevice(req: Request): {
  deviceType: 'mobile' | 'desktop';
  os: DeviceTarget;
  browser: string;
} {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isAndroid = /android/i.test(ua);
  const isMobile =
    isIos ||
    isAndroid ||
    /mobile|blackberry|iemobile|opera mini|windows phone/i.test(ua);

  const os: DeviceTarget = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';

  let browser = 'Other';
  if (/edg\//i.test(ua) || /edgios|edga/i.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';

  return {
    deviceType: isMobile ? 'mobile' : 'desktop',
    os,
    browser,
  };
}

function isSocialPreviewCrawler(req: Request): boolean {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';
  const purposeHdr = `${String(req.headers['x-purpose'] || '')} ${String(req.headers['purpose'] || '')} ${String(req.headers['sec-purpose'] || '')}`;
  if (/\bpreview\b/i.test(purposeHdr) && !/\bprerender\b/i.test(purposeHdr) && !/fban\/|fbav\/|fb_iab/i.test(ua)) {
    return true;
  }
  if (!ua) return false;
  if (
    /facebookexternalhit|facebookplatform|facebookcatalog|facebookbot|facebot|fbexternal|adsbot-facebook|facebook-domain-verification|facebook(?:crawler|fetcher|scraper|preview)|meta-externalagent|meta-externalfetcher|meta-externalads|meta-external|meta-webindexer|metainspector|meta-crawler|externalhit|visionutils|instagrambot|threadsbot|twitterbot|linkedinbot|telegrambot|discordbot|slackbot|pinterest|embedly|quora link preview|vkshare|skypeuripreview|applebot|redditbot|bingpreview|line-poker|viber|zalo|kakaotalk|snapchat|signal/i.test(
      ua
    )
  ) {
    return true;
  }
  if (/^whatsapp\b|whatsapp\//i.test(ua)) {
    return true;
  }
  if (/whatsapp/i.test(ua) && !/chrome\/|safari\/|firefox\/|edg\/|fban\/|fb_iab/i.test(ua)) {
    return true;
  }
  if (/\b(facebook|meta)\b/i.test(ua) && !/chrome\/|safari\/|firefox\/|edg\/|fban\/|fbav\/|fb_iab|fb4a|fbios|messenger/i.test(ua)) {
    return true;
  }
  return false;
}

function isInAppBrowserUserAgent(req: Request): boolean {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';
  if (!ua || isSocialPreviewCrawler(req)) return false;
  return /fban\/|fbav\/|fb_iab|fbios|fb4a|fbop|fblite|messengerlite|messengerforios|fbmessenger|tiktok|bytedancewebview|musical_ly|trill|snapchat|line\/|micromessenger|(?:instagram|facebook)(?=.*(?:mozilla\/|mobile|applewebkit))/i.test(
    ua
  );
}

function isGoogleProxyRequest(req: Request): boolean {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';
  const referer = typeof req.headers['referer'] === 'string' ? req.headers['referer'] : '';
  const via = typeof req.headers['via'] === 'string' ? req.headers['via'] : '';
  const fwdHost =
    typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : '';
  const translateHeaderKeys = Object.keys(req.headers).filter((k) =>
    /^x-(?:goog-)?translate/i.test(k)
  );
  const hasTranslateQuery = Boolean(
    req.query?._x_tr_sl || req.query?._x_tr_tl || req.query?._x_tr_hl || req.query?._x_tr_pto
  );
  if (
    /googletranslate|translate\.google|google-read-aloud|feedfetcher-google|mediapartners-google/i.test(
      ua
    )
  ) {
    return true;
  }
  if (
    hasTranslateQuery ||
    translateHeaderKeys.length > 0 ||
    /translate\.google|translate\.goog|search\.app/i.test(`${referer} ${via} ${fwdHost}`) ||
    /\bgoogle\b/i.test(via)
  ) {
    return true;
  }
  return false;
}

function isBotUserAgent(req: Request): boolean {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';
  if (!ua) return true;
  if (isSocialPreviewCrawler(req)) return true;
  if (isGoogleProxyRequest(req)) return false;
  if (isInAppBrowserUserAgent(req)) return false;
  if (
    /bot\b|crawler|spider|slurp|adsbot|bingpreview|headlesschrome|phantomjs|selenium|webdriver|puppeteer|playwright|python-requests|python-urllib|aiohttp|scrapy|curl\/|wget\/|go-http-client|httpunit|nutch|phpcrawl|msnbot|yandex|baiduspider|duckduckbot|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot|barkrowler|dataforseobot/i.test(
      ua
    )
  ) {
    return true;
  }
  return false;
}

function getWorkspaceOwnerUser(user: ServerUser): ServerUser | undefined {
  if (!user.teamOwnerEmail) return user;
  return db.users.find((u) => u.email.toLowerCase() === user.teamOwnerEmail!.toLowerCase());
}

function isVipActive(user: ServerUser): boolean {
  if (user.role === 'admin') return true;
  if (user.teamOwnerEmail) {
    const owner = getWorkspaceOwnerUser(user);
    if (!owner || owner.isBanned) return false;
    return (
      owner.role === 'admin' ||
      (Number(owner.planExpiresAt) || 0) > Date.now() ||
      (Number(user.planExpiresAt) || 0) > Date.now()
    );
  }
  return (Number(user.planExpiresAt) || 0) > Date.now();
}

function hasTeamPermission(user: ServerUser, perm: keyof TeamPermissions): boolean {
  if (user.role === 'admin' || !user.teamOwnerEmail) return true;
  const sanitized = sanitizeUserForClient(user);
  return Boolean(sanitized.teamPermissions[perm]);
}

function canManageTeam(user: ServerUser): boolean {
  if (user.role === 'admin' || !user.teamOwnerEmail) return true;
  return user.teamRole === 'manager';
}

async function probeEndpointHealth(host: string): Promise<{
  reachable: boolean;
  verifiedApp: boolean;
  status: number;
  isCloudflare1016?: boolean;
  isCloudflare1000?: boolean;
  error?: string;
}> {
  for (const proto of ['https', 'http'] as const) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), proto === 'https' ? 3500 : 2500);
    try {
      const resp = await fetch(`${proto}://${host}/api/health`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': '19-20-LinkPro-DNS-Verifier/1.0',
        },
        redirect: 'manual',
        signal: controller.signal,
      });
      const text = await resp.text().catch(() => '');
      let parsed: { ok?: unknown; service?: unknown } | null = null;
      try {
        parsed = JSON.parse(text) as { ok?: unknown; service?: unknown };
      } catch {
        parsed = null;
      }
      if (resp.ok && parsed?.ok === true && parsed?.service === '19-20-linkpro') {
        return { reachable: true, verifiedApp: true, status: resp.status };
      }
      const isCloudflare1016 =
        resp.status === 530 || /error\s*1016|origin dns error/i.test(text);
      const isCloudflare1000 =
        resp.status === 403 && /prohibited ip|errorcode:\s*1000/i.test(text);
      return {
        reachable: true,
        verifiedApp: false,
        status: resp.status,
        isCloudflare1016,
        isCloudflare1000,
      };
    } catch (err) {
      if (proto === 'http') {
        return {
          reachable: false,
          verifiedApp: false,
          status: 0,
          error: err instanceof Error ? err.message : 'Unreachable',
        };
      }
    } finally {
      clearTimeout(timer);
    }
  }
  return { reachable: false, verifiedApp: false, status: 0 };
}

async function probeDomainDns(
  domain: string,
  expectedOriginHost?: string,
  requireWildcard = false
): Promise<{
  dnsStatus: 'verified' | 'pending' | 'error';
  dnsDetail: string;
}> {
  const timeoutPromise = <T>(p: Promise<T>, ms = 2500): Promise<T> =>
    Promise.race([
      p,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), ms)),
    ]);

  try {
    const [cnames, ipv4] = await Promise.all([
      timeoutPromise(dns.promises.resolveCname(domain)).catch(() => [] as string[]),
      timeoutPromise(dns.promises.resolve4(domain)).catch(() => [] as string[]),
    ]);

    const hasCname = Array.isArray(cnames) && cnames.length > 0;
    const hasIpv4 = Array.isArray(ipv4) && ipv4.length > 0;

    if (!hasCname && !hasIpv4) {
      return {
        dnsStatus: 'error',
        dnsDetail:
          'No DNS A or CNAME record found for this domain yet. Point DNS records to your hosting server first.',
      };
    }

    const dnsSummary = hasCname ? `CNAME → ${cnames[0]}` : `A → ${ipv4[0]}`;
    const wildcardHost = `dnsprobe-${randId(4)}.${domain}`;
    const skipWildcardProbe = isPlatformSubdomainHost(domain);

    const [rootHttp, wildcardCnames, wildcardIpv4] = await Promise.all([
      probeEndpointHealth(domain),
      skipWildcardProbe
        ? Promise.resolve([] as string[])
        : timeoutPromise(dns.promises.resolveCname(wildcardHost)).catch(() => [] as string[]),
      skipWildcardProbe
        ? Promise.resolve([] as string[])
        : timeoutPromise(dns.promises.resolve4(wildcardHost)).catch(() => [] as string[]),
    ]);
    const hasWildcardDns = wildcardCnames.length > 0 || wildcardIpv4.length > 0;

    if (rootHttp.verifiedApp) {
      if (skipWildcardProbe) {
        return {
          dnsStatus: 'verified',
          dnsDetail: `Live & Connected (${dnsSummary}) — Worker/Edge Proxy Host`,
        };
      }
      if (hasWildcardDns) {
        const wildHttp = await probeEndpointHealth(wildcardHost);
        if (wildHttp.verifiedApp) {
          return {
            dnsStatus: 'verified',
            dnsDetail: `Live & Connected (${dnsSummary}) — Wildcard * Subdomains Active`,
          };
        }
        return {
          dnsStatus: 'error',
          dnsDetail: `Root ${domain} is connected, BUT *.${domain} subdomains hit ${
            wildHttp.reachable
              ? `HTTP ${wildHttp.status || '404'} on another server`
              : `unreachable (${wildHttp.error || 'TLS/proxy error'})`
          }! In Cloudflare DNS, set * record to Proxied (🟠) AND add Worker Route *.${domain}/*`,
        };
      }
      if (requireWildcard) {
        return {
          dnsStatus: 'error',
          dnsDetail: `Root ${domain} is connected, BUT *.${domain} Wildcard DNS record is missing — Daily Subdomains will fail until * (Proxied 🟠) & route *.${domain}/* are added.`,
        };
      }
      return {
        dnsStatus: 'verified',
        dnsDetail: `Live & Connected (${dnsSummary}) — Add *.${domain} Wildcard record for Daily Subdomains`,
      };
    }

    if (rootHttp.reachable && !rootHttp.verifiedApp) {
      if (rootHttp.status === 530 || rootHttp.isCloudflare1016) {
        return {
          dnsStatus: 'error',
          dnsDetail: `Cloudflare Error 1016 / HTTP 530 Origin DNS Error (${dnsSummary}) — Point Cloudflare DNS to an A record with your hosting server IP (not a cross-domain CNAME) and add ${domain} as an Alias/Addon domain in cPanel.`,
        };
      }
      if (rootHttp.isCloudflare1000) {
        return {
          dnsStatus: 'error',
          dnsDetail: `Cloudflare Error 1000: DNS points to prohibited Cloudflare IP (${dnsSummary}) — Change the DNS record in Cloudflare to your hosting server IPv4 A record instead of pointing to a Cloudflare IP/CNAME.`,
        };
      }
      return {
        dnsStatus: 'error',
        dnsDetail: `DNS resolves (${dnsSummary}), but HTTP ${rootHttp.status || 'response'} is from another server/parking page — NOT connected to this app.`,
      };
    }

    // Fallback if same-host outbound HTTP loopback is blocked by server firewall:
    const cleanExpected = (expectedOriginHost || '').replace(/:\d+$/, '').trim().toLowerCase();
    if (
      cleanExpected &&
      cleanExpected !== domain.toLowerCase() &&
      cleanExpected !== 'localhost' &&
      cleanExpected !== '127.0.0.1' &&
      !cleanExpected.endsWith('.run.app') &&
      !cleanExpected.endsWith('.googleusercontent.com')
    ) {
      const originIps = await timeoutPromise(dns.promises.resolve4(cleanExpected)).catch(
        () => [] as string[]
      );
      if (hasIpv4 && originIps.some((ip) => ipv4.includes(ip))) {
        return {
          dnsStatus: 'verified',
          dnsDetail: `Server IP matched (${dnsSummary})${
            hasWildcardDns
              ? ' — Wildcard * DNS resolved'
              : ` — Add *.${domain} Wildcard record for subdomains`
          }`,
        };
      }
    }

    return {
      dnsStatus: 'error',
      dnsDetail: `DNS resolves (${dnsSummary}), but /api/health is NOT reachable or NOT pointed to this 19-20 LinkPro server.`,
    };
  } catch {
    return {
      dnsStatus: 'error',
      dnsDetail: 'DNS lookup failed or unreachable. Check domain spelling and DNS records.',
    };
  }
}

const activeBackgroundSweeps = new Set<string>();

async function refreshLinkPoolHealthBackground(linkId: string): Promise<void> {
  if (activeBackgroundSweeps.has(linkId)) return;
  activeBackgroundSweeps.add(linkId);
  try {
    const target = db.links.find((l) => l.id === linkId);
    if (!target) return;
    const poolSnapshot = collectAllLinkUrls(target);
    const results = await checkUrlsHealthBatch(poolSnapshot, 10);

    const latest = db.links.find((l) => l.id === linkId);
    if (!latest) return;
    const currentPool = collectAllLinkUrls(latest);

    const mergedHealth: Record<string, UrlHealthStatus> = {
      ...(latest.urlHealth && typeof latest.urlHealth === 'object' ? latest.urlHealth : {}),
    };
    const nextBroken: string[] = [];
    for (const u of currentPool) {
      if (results[u]) {
        mergedHealth[u] = results[u];
      }
      if (mergedHealth[u]?.status === 'broken') {
        nextBroken.push(u);
      }
    }
    latest.urlHealth = mergedHealth;
    latest.brokenUrls = nextBroken;
    latest.lastHealthCheckAt = Date.now();
    const poolUrls =
      Array.isArray(latest.urlPool) && latest.urlPool.length > 0
        ? latest.urlPool
        : [latest.destinationUrl];
    const firstHealthy = poolUrls.find((u) => mergedHealth[u]?.status !== 'broken');
    if (firstHealthy && nextBroken.includes(latest.destinationUrl)) {
      latest.destinationUrl = resolveMainHitUrl(
        [firstHealthy],
        latest.routeMode || 'live_redirect',
        latest.shortKey,
        latest.clicks || 0,
        false
      );
    }
    saveDatabase();
  } catch (err) {
    console.warn('Background link health sweep error:', err);
  } finally {
    activeBackgroundSweeps.delete(linkId);
  }
}

let autoSweepRunning = false;

async function sendTelegramAlert(text: string): Promise<{ ok: boolean; error?: string }> {
  const token = (db.healthMonitor?.telegramBotToken || '').trim();
  const chatId = (db.healthMonitor?.telegramChatId || '').trim();
  if (!token || !chatId) {
    return { ok: false, error: 'Telegram Bot Token or Chat ID is not configured.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 3800),
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      return { ok: false, error: `Telegram HTTP ${resp.status}: ${errBody.slice(0, 120)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Telegram request failed' };
  } finally {
    clearTimeout(timer);
  }
}

async function runFullHealthSweep(force = false): Promise<{
  checkedLinks: number;
  checkedUrls: number;
  brokenUrls: number;
  newlyBroken: Array<{ shortKey: string; url: string; reason: string }>;
}> {
  if (autoSweepRunning) {
    return {
      checkedLinks: db.healthMonitor.lastSweepCheckedLinks || 0,
      checkedUrls: db.healthMonitor.lastSweepCheckedUrls || 0,
      brokenUrls: db.healthMonitor.lastSweepBrokenUrls || 0,
      newlyBroken: [],
    };
  }
  if (!force && !db.healthMonitor.enabled) {
    return { checkedLinks: 0, checkedUrls: 0, brokenUrls: 0, newlyBroken: [] };
  }

  autoSweepRunning = true;
  try {
    const allUrls = new Set<string>();
    for (const l of db.links) {
      for (const u of collectAllLinkUrls(l)) {
        allUrls.add(u);
      }
    }

    const urlArray = Array.from(allUrls);
    const results = urlArray.length > 0 ? await checkUrlsHealthBatch(urlArray, 10) : {};
    const now = Date.now();
    let totalBrokenInstances = 0;
    const newlyBroken: Array<{ shortKey: string; url: string; reason: string }> = [];

    for (const l of db.links) {
      const prevBroken = new Set(Array.isArray(l.brokenUrls) ? l.brokenUrls : []);
      const linkUrls = collectAllLinkUrls(l);
      const mergedHealth: Record<string, UrlHealthStatus> = {
        ...(l.urlHealth && typeof l.urlHealth === 'object' ? l.urlHealth : {}),
      };
      const nextBroken: string[] = [];
      for (const u of linkUrls) {
        if (results[u]) {
          mergedHealth[u] = results[u];
        }
        if (mergedHealth[u]?.status === 'broken') {
          nextBroken.push(u);
          if (!prevBroken.has(u)) {
            newlyBroken.push({
              shortKey: l.shortKey,
              url: u,
              reason: mergedHealth[u]?.reason || 'Unreachable',
            });
          }
        }
      }
      l.urlHealth = mergedHealth;
      l.brokenUrls = nextBroken;
      l.lastHealthCheckAt = now;
      const poolUrls =
        Array.isArray(l.urlPool) && l.urlPool.length > 0 ? l.urlPool : [l.destinationUrl];
      const firstHealthy = poolUrls.find((u) => mergedHealth[u]?.status !== 'broken');
      if (firstHealthy && nextBroken.includes(l.destinationUrl)) {
        l.destinationUrl = resolveMainHitUrl(
          [firstHealthy],
          l.routeMode || 'live_redirect',
          l.shortKey,
          l.clicks || 0,
          false
        );
      }
      totalBrokenInstances += nextBroken.length;
    }

    db.healthMonitor.lastSweepAt = now;
    db.healthMonitor.lastSweepCheckedLinks = db.links.length;
    db.healthMonitor.lastSweepCheckedUrls = urlArray.length;
    db.healthMonitor.lastSweepBrokenUrls = totalBrokenInstances;
    saveDatabase();

    if (
      newlyBroken.length > 0 &&
      db.healthMonitor.telegramBotToken &&
      db.healthMonitor.telegramChatId
    ) {
      const lines = newlyBroken
        .slice(0, 10)
        .map((item) => `• /${item.shortKey}: ${item.url} (${item.reason})`);
      const msg =
        `🚨 19-20 LinkPro Auto Health Alert\n` +
        `${newlyBroken.length} URL(s) went down (auto-failover active):\n\n` +
        lines.join('\n') +
        (newlyBroken.length > 10 ? `\n...and ${newlyBroken.length - 10} more.` : '');
      void sendTelegramAlert(msg);
    }

    return {
      checkedLinks: db.links.length,
      checkedUrls: urlArray.length,
      brokenUrls: totalBrokenInstances,
      newlyBroken,
    };
  } finally {
    autoSweepRunning = false;
  }
}

function extractRequestHostname(req: Request): string {
  const raw = String(
    req.headers['x-linkpro-host'] || req.headers['x-forwarded-host'] || req.get('host') || ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();
  return raw.replace(/:\d+$/, '');
}

function isGlobalCustomDomain(d: ServerCustomDomain): boolean {
  return Boolean(d.isGlobal || d.workspaceOwner === '__global__');
}

function getWorkspaceAndGlobalDomains(workspaceEmail: string) {
  if (refreshAllDailySubdomains()) {
    saveDatabase();
  }
  const list = db.customDomains || [];
  const globals = list.filter((d) => isGlobalCustomDomain(d));
  const workspace = list.filter(
    (d) => !isGlobalCustomDomain(d) && d.workspaceOwner.toLowerCase() === workspaceEmail
  );
  return [...globals, ...workspace].map((d) => serializeCustomDomainForClient(d));
}

function pickDefaultDomainForWorkspace(workspaceEmail: string): string {
  const available = getWorkspaceAndGlobalDomains(workspaceEmail);
  const nonError = available.filter((d) => d.dnsStatus !== 'error');
  const pool = nonError.length > 0 ? nonError : available;
  const wsDefault = pool.find((d) => !isGlobalCustomDomain(d) && d.isDefault);
  if (wsDefault) return wsDefault.effectiveDomain;
  const globalDefault = pool.find((d) => isGlobalCustomDomain(d) && d.isDefault);
  if (globalDefault) return globalDefault.effectiveDomain;
  const firstGlobal = pool.find((d) => isGlobalCustomDomain(d));
  if (firstGlobal) return firstGlobal.effectiveDomain;
  const firstWs = pool[0];
  return firstWs ? firstWs.effectiveDomain : '';
}

function isPrimaryConsoleHost(hostname: string): boolean {
  if (!hostname) return true;
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.googleusercontent.com')
  ) {
    return true;
  }
  return false;
}

function isCustomDomainStealthRequest(req: Request): boolean {
  if (!db.brandSecurity?.hideDashboardOnCustomDomains) return false;
  const host = extractRequestHostname(req);
  if (isPrimaryConsoleHost(host)) return false;
  return (db.customDomains || []).some((d) => matchesCustomDomainRecord(host, d));
}

function sendCustomDomainStealthResponse(req: Request, res: Response): void {
  if (req.path.startsWith('/api/')) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  const redirectTarget = db.brandSecurity?.rootRedirectUrl
    ? normalizeUrl(db.brandSecurity.rootRedirectUrl)
    : '';
  if (db.brandSecurity?.rootAction === 'redirect' && redirectTarget) {
    res.redirect(302, redirectTarget);
    return;
  }
  res
    .status(404)
    .type('html')
    .send(
      '<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>404 Not Found</title></head><body style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#475569;"><div style="text-align:center;padding:24px;"><h1 style="font-size:20px;margin:0 0 6px;color:#0f172a;">404 — Link Not Found</h1><p style="font-size:13px;margin:0;">This short link is unavailable or invalid.</p></div></body></html>'
    );
}

async function recordLinkHit(link: ServerLink, req: Request) {
  const now = Date.now();
  const today = todayKey();
  const isoToday = isoDateKey();
  if (db.adConfig.todayDate !== today) {
    db.adConfig.todayDate = today;
    db.adConfig.todayAdShows = 0;
  }

  const isHeadReq = req.method === 'HEAD';
  const socialCrawlerHit = isSocialPreviewCrawler(req);
  const googleProxyHit = isGoogleProxyRequest(req) && !socialCrawlerHit;
  const botHit = !googleProxyHit && isBotUserAgent(req);
  const hasCustomSocialCard = Boolean(
    link.isImageCard || (link.ogImage && link.ogImage.trim()) || (link.ogTitle && link.ogTitle.trim())
  );

  const geo = await detectCountryGeo(req, {
    skipExternalLookup: isHeadReq || socialCrawlerHit || (link.blockBots && botHit),
  });
  const det = detectDetailedDevice(req);

  if (
    (!googleProxyHit && link.blockBots && isBotUserAgent(req)) ||
    (socialCrawlerHit && hasCustomSocialCard) ||
    (isHeadReq && hasCustomSocialCard)
  ) {
    if (link.blockBots && !isHeadReq) {
      link.botsBlocked = (link.botsBlocked || 0) + 1;
    }
    const safeBotUrl =
      socialCrawlerHit && hasCustomSocialCard
        ? ''
        : !(link.isImageCard || (link.ogImage && link.ogImage.trim())) && link.botRedirectUrl
        ? normalizeUrl(link.botRedirectUrl)
        : '';
    const socialPreview = socialCrawlerHit || (hasCustomSocialCard && !safeBotUrl);
    if (!isHeadReq) {
      pushHitLog({
        id: `hit_${now}_${randId(4)}`,
        linkId: link.id,
        ownerEmail: link.userEmail,
        shortKey: link.shortKey,
        targetUrl:
          safeBotUrl ||
          (socialPreview
            ? link.isImageCard
              ? 'Image Card OpenGraph (200 OK)'
              : 'Safe OpenGraph Card (200 OK)'
            : 'Blocked (403 Bot Shield)'),
        country: geo.label,
        device: det.deviceType,
        os: det.os,
        browser: det.browser,
        routeSource: 'bot_blocked',
        routeDetail: socialPreview
          ? link.isImageCard
            ? 'Social Image Card Preview'
            : 'FB / Social Safe Cloaker'
          : 'Bot Shield',
        adTriggered: false,
        failoverUsed: false,
        timestamp: now,
      });
      saveDatabase();
    }
    return {
      botBlocked: true,
      socialPreview,
      botRedirectUrl: safeBotUrl,
      mainHitUrl: safeBotUrl || '',
      sponsorUrl: '',
      triggerAd: false,
      failoverUsed: false,
      inAppBreakoutUsed: false,
      utmApplied: false,
    };
  }

  if (req.method === 'HEAD') {
    const pool =
      Array.isArray(link.urlPool) && link.urlPool.length > 0
        ? link.urlPool
        : [link.destinationUrl];
    return {
      botBlocked: false,
      socialPreview: false,
      botRedirectUrl: '',
      mainHitUrl: pool[0] || link.destinationUrl,
      sponsorUrl: '',
      triggerAd: false,
      failoverUsed: false,
      inAppBreakoutUsed: false,
      utmApplied: false,
    };
  }

  const owner = db.users.find((u) => u.email.toLowerCase() === link.userEmail.toLowerCase());
  const ownerRotate = owner ? owner.rotateEnabled !== false : true;
  const isRotating = ownerRotate && link.rotateItem !== false;

  if (link.userTodayDate !== today) {
    link.userTodayDate = today;
    link.todayClicks = 0;
  }
  const prevClicks = link.clicks || 0;
  link.clicks = prevClicks + 1;
  link.todayClicks = (link.todayClicks || 0) + 1;

  link.lastCountry = geo.label;

  link.countryStats =
    link.countryStats && typeof link.countryStats === 'object' ? link.countryStats : {};
  link.countryStats[geo.label] = (link.countryStats[geo.label] || 0) + 1;

  link.deviceStats =
    link.deviceStats && typeof link.deviceStats === 'object'
      ? link.deviceStats
      : { mobile: 0, desktop: 0, android: 0, ios: 0 };
  link.deviceStats[det.deviceType] = (link.deviceStats[det.deviceType] || 0) + 1;
  if (det.os === 'android') {
    link.deviceStats.android = (link.deviceStats.android || 0) + 1;
  } else if (det.os === 'ios') {
    link.deviceStats.ios = (link.deviceStats.ios || 0) + 1;
  }

  link.browserStats =
    link.browserStats && typeof link.browserStats === 'object' ? link.browserStats : {};
  link.browserStats[det.browser] = (link.browserStats[det.browser] || 0) + 1;

  link.dailyHistory =
    link.dailyHistory && typeof link.dailyHistory === 'object' ? link.dailyHistory : {};
  link.dailyHistory[isoToday] = (link.dailyHistory[isoToday] || 0) + 1;

  // Keep dailyHistory compact (last 35 days)
  const historyKeys = Object.keys(link.dailyHistory).sort();
  if (historyKeys.length > 35) {
    for (const oldKey of historyKeys.slice(0, historyKeys.length - 35)) {
      delete link.dailyHistory[oldKey];
    }
  }

  const prevHealthSweepAt = link.lastHealthCheckAt || 0;
  const brokenSet = new Set(Array.isArray(link.brokenUrls) ? link.brokenUrls : []);
  const healthMap =
    link.urlHealth && typeof link.urlHealth === 'object' ? { ...link.urlHealth } : {};
  for (const [u, st] of Object.entries(healthMap)) {
    if (st?.status === 'broken') {
      brokenSet.add(u);
    }
  }
  const skippedBroken: string[] = [];

  const pool =
    Array.isArray(link.urlPool) && link.urlPool.length > 0
      ? link.urlPool
      : [link.destinationUrl];
  const hasMultipleBackups = pool.length > 1;
  const BROKEN_RECHECK_MS = 120_000;
  const HEALTHY_FRESH_MS = 30_000;

  const isRecentlyBroken = (candidate: string): boolean => {
    const cached = healthMap[candidate];
    if (cached) {
      if (cached.status === 'broken') {
        return now - (cached.checkedAt || 0) < BROKEN_RECHECK_MS;
      }
      return false;
    }
    return brokenSet.has(candidate);
  };

  const probeCandidateLive = async (candidate: string, timeoutMs = 1250): Promise<boolean> => {
    const liveStatus = await checkDestinationUrlHealth(candidate, timeoutMs);
    healthMap[candidate] = liveStatus;
    link.lastHealthCheckAt = Date.now();
    if (liveStatus.status === 'broken') {
      brokenSet.add(candidate);
      if (!skippedBroken.includes(candidate)) skippedBroken.push(candidate);
      return false;
    }
    brokenSet.delete(candidate);
    return true;
  };

  const checkSingleCandidate = async (
    candidate: string,
    allowLiveProbe: boolean
  ): Promise<boolean> => {
    if (isRecentlyBroken(candidate)) {
      brokenSet.add(candidate);
      if (!skippedBroken.includes(candidate)) skippedBroken.push(candidate);
      return false;
    }

    const cached = healthMap[candidate];
    if (
      allowLiveProbe &&
      (!cached || cached.status === 'broken' || now - (cached.checkedAt || 0) >= HEALTHY_FRESH_MS)
    ) {
      return probeCandidateLive(candidate, 1250);
    }
    return true;
  };

  let chosenBaseUrl = '';
  let routeSource: 'geo' | 'device' | 'pool' = 'pool';
  let routeDetail = '';

  // 1. Check Geo-Targeting Rule first
  const matchedGeoRule =
    geo.code && Array.isArray(link.geoRules)
      ? link.geoRules.find((r) => r.countryCode.toUpperCase() === geo.code)
      : undefined;
  if (matchedGeoRule?.url && (await checkSingleCandidate(matchedGeoRule.url, pool.length > 0))) {
    chosenBaseUrl = matchedGeoRule.url;
    routeSource = 'geo';
    routeDetail = geo.code;
  }

  // 2. Check Device-Targeting Rule next (Android / iOS / Desktop)
  if (!chosenBaseUrl && link.deviceRules && typeof link.deviceRules === 'object') {
    const deviceTargetUrl = link.deviceRules[det.os];
    if (deviceTargetUrl && (await checkSingleCandidate(deviceTargetUrl, pool.length > 0))) {
      chosenBaseUrl = deviceTargetUrl;
      routeSource = 'device';
      routeDetail = det.os;
    }
  }

  // 3. Fallback to Healthy Multi-URL Pool rotation (Weighted A/B Split or Equal Round-Robin)
  const weightMap =
    link.urlWeights && typeof link.urlWeights === 'object' ? link.urlWeights : {};
  const hasCustomWeights =
    pool.length > 1 &&
    Object.keys(weightMap).length > 0 &&
    pool.some((u) => Number(weightMap[u] || 0) > 0);

  if (!chosenBaseUrl) {
    const startIdx = isRotating ? prevClicks % pool.length : 0;
    let ordered: string[];
    if (isRotating && hasCustomWeights) {
      const statsMap =
        link.urlClickStats && typeof link.urlClickStats === 'object' ? link.urlClickStats : {};
      ordered = [...pool].sort((a, b) => {
        const wA = Math.max(1, Number(weightMap[a] || 1));
        const wB = Math.max(1, Number(weightMap[b] || 1));
        const ratioA = Number(statsMap[a] || 0) / wA;
        const ratioB = Number(statsMap[b] || 0) / wB;
        if (Math.abs(ratioA - ratioB) > 1e-6) return ratioA - ratioB;
        const idxA = (pool.indexOf(a) - startIdx + pool.length) % pool.length;
        const idxB = (pool.indexOf(b) - startIdx + pool.length) % pool.length;
        return idxA - idxB;
      });
    } else {
      ordered = Array.from({ length: pool.length }, (_, k) => pool[(startIdx + k) % pool.length]);
    }

    const nonBrokenCandidates: string[] = [];
    const recentBrokenCandidates: string[] = [];
    for (const candidate of ordered) {
      if (isRecentlyBroken(candidate)) {
        brokenSet.add(candidate);
        if (!skippedBroken.includes(candidate)) skippedBroken.push(candidate);
        recentBrokenCandidates.push(candidate);
      } else {
        nonBrokenCandidates.push(candidate);
      }
    }

    // Fast path: test primary non-broken candidate first
    if (nonBrokenCandidates.length > 0) {
      const first = nonBrokenCandidates[0];
      if (await checkSingleCandidate(first, hasMultipleBackups)) {
        chosenBaseUrl = first;
      }
    }

    // Failover path: probe remaining candidates in parallel batches of 10 so even large dead pools
    // immediately fail over to the next working URL without ever stopping early
    if (!chosenBaseUrl && nonBrokenCandidates.length > 1) {
      const rest = nonBrokenCandidates.slice(1);
      const batchSize = 10;
      for (let i = 0; i < rest.length; i += batchSize) {
        const slice = rest.slice(i, i + batchSize);
        const batchResults = await Promise.all(
          slice.map(async (candidate) => ({
            candidate,
            ok: await checkSingleCandidate(candidate, hasMultipleBackups),
          }))
        );
        const firstOk = batchResults.find((r) => r.ok);
        if (firstOk) {
          chosenBaseUrl = firstOk.candidate;
          break;
        }
      }
    }

    // Recovery fallback: if all candidates appeared broken, re-probe broken pool in parallel
    // in case a temporarily down URL came back online
    if (!chosenBaseUrl && recentBrokenCandidates.length > 0) {
      const batchSize = 10;
      for (let i = 0; i < recentBrokenCandidates.length; i += batchSize) {
        const slice = recentBrokenCandidates.slice(i, i + batchSize);
        const recoveryResults = await Promise.all(
          slice.map(async (candidate) => ({
            candidate,
            ok: await probeCandidateLive(candidate, 1100),
          }))
        );
        const firstRecovered = recoveryResults.find((r) => r.ok);
        if (firstRecovered) {
          chosenBaseUrl = firstRecovered.candidate;
          break;
        }
      }
    }

    if (!chosenBaseUrl) {
      chosenBaseUrl = ordered[0] || link.destinationUrl;
    }
  }

  const failoverUsed = Boolean(chosenBaseUrl && skippedBroken.length > 0);
  if (routeSource === 'pool') {
    routeDetail = failoverUsed ? 'failover' : hasCustomWeights ? 'split' : '';
  }

  if (chosenBaseUrl) {
    link.urlClickStats =
      link.urlClickStats && typeof link.urlClickStats === 'object' ? link.urlClickStats : {};
    link.urlClickStats[chosenBaseUrl] = (link.urlClickStats[chosenBaseUrl] || 0) + 1;
  }

  link.brokenUrls = Array.from(brokenSet);
  link.urlHealth = healthMap;

  if (now - prevHealthSweepAt > 60000) {
    void refreshLinkPoolHealthBackground(link.id);
  }

  const rawMainHitUrl = resolveMainHitUrl(
    [chosenBaseUrl],
    link.routeMode || 'live_redirect',
    link.shortKey,
    prevClicks,
    false
  );
  if (routeSource === 'pool') {
    link.destinationUrl = rawMainHitUrl;
  }

  const utmResult = applyUtmParams(rawMainHitUrl, link.utmConfig, {
    slug: link.shortKey,
    campaign: link.campaignTag || 'general',
    country: geo.code || 'XX',
    device: det.deviceType,
    os: det.os,
    browser: det.browser,
    domain: link.customDomain || '',
  });
  const mainHitUrl = utmResult.url;
  const inAppBreakoutUsed = Boolean(link.inAppBreakout && isInAppBrowserUserAgent(req));

  const interval = Math.max(1, Number.parseInt(String(db.adConfig.clickInterval), 10) || 3);
  const nextCycle = (link.cycleCounter || 0) + 1;

  const adPool =
    Array.isArray(db.adConfig.adUrls) && db.adConfig.adUrls.length > 0
      ? db.adConfig.adUrls.map((u) => normalizeUrl(u)).filter(Boolean)
      : parseMultiUrls(db.adConfig.adsterraUrl);
  const rotIdx = Math.max(0, Number(db.adConfig.adRotationIndex || 0));
  const sponsorUrl = adPool.length > 0 ? adPool[rotIdx % adPool.length] : '';
  const triggerAd = Boolean(db.adConfig.enabled && sponsorUrl && nextCycle >= interval);

  if (triggerAd) {
    link.cycleCounter = 0;
    db.adConfig.adRotationIndex = (rotIdx + 1) % Math.max(1, adPool.length);
    db.adConfig.todayAdShows = (db.adConfig.todayAdShows || 0) + 1;
    db.adConfig.lifetimeAdShows = (db.adConfig.lifetimeAdShows || 0) + 1;
    if (link.adminTodayDate !== today) {
      link.adminTodayDate = today;
      link.adminTodayShows = 0;
    }
    link.adminTodayShows = (link.adminTodayShows || 0) + 1;
    link.adminClicks = (link.adminClicks || 0) + 1;
  } else {
    link.cycleCounter = nextCycle;
  }

  pushHitLog({
    id: `hit_${now}_${randId(4)}`,
    linkId: link.id,
    ownerEmail: link.userEmail,
    shortKey: link.shortKey,
    targetUrl: mainHitUrl,
    country: geo.label,
    device: det.deviceType,
    os: det.os,
    browser: det.browser,
    routeSource,
    routeDetail: inAppBreakoutUsed
      ? routeDetail
        ? `${routeDetail} + Breakout`
        : 'In-App Breakout'
      : routeDetail,
    adTriggered: triggerAd,
    failoverUsed,
    inAppBreakoutUsed,
    utmApplied: utmResult.applied,
    brokenUrlsFound: skippedBroken.length ? skippedBroken : undefined,
    timestamp: now,
  });

  saveDatabase();
  return {
    botBlocked: false,
    socialPreview: false,
    botRedirectUrl: '',
    mainHitUrl,
    sponsorUrl: triggerAd ? sponsorUrl : '',
    triggerAd,
    failoverUsed,
    inAppBreakoutUsed,
    utmApplied: utmResult.applied,
  };
}

const RESERVED_SLUGS = new Set([
  'api',
  'assets',
  'src',
  'public',
  'data',
  'media',
  'r',
  'admin',
  'login',
  'register',
  'manifest.webmanifest',
  'sw.js',
  'icon.svg',
  'og-cover.jpg',
  'pc-preview.jpg',
]);

function sanitizeSlugPath(raw: string): string {
  const segs = String(raw || '')
    .trim()
    .split('/')
    .map((s) => s.replace(/[^a-zA-Z0-9-_]/g, '').replace(/^-+|-+$/g, ''))
    .filter(Boolean)
    .slice(0, 6);
  if (!segs.length) return '';
  return segs.join('/').slice(0, 100);
}

function buildUniqueSlug(desiredSlug: string): string {
  const clean = sanitizeSlugPath(desiredSlug);
  const firstSeg = clean.split('/')[0]?.toLowerCase() || '';
  let candidate = clean && !RESERVED_SLUGS.has(firstSeg) ? clean : randId(7);
  while (
    RESERVED_SLUGS.has((candidate.split('/')[0] || '').toLowerCase()) ||
    db.links.some((l) => l.shortKey.toLowerCase() === candidate.toLowerCase())
  ) {
    candidate = clean && !RESERVED_SLUGS.has(firstSeg) ? `${clean}-${randId(4)}` : randId(7);
  }
  return candidate;
}

const DEFAULT_OG_TITLES = [
  'Featured Community Guide & Daily Insights',
  '2026 Digital Lifestyle & Helpful Tips',
  'Essential Reader Digest & Trending Updates',
  'Curated Notes & Everyday Guides',
];

function encodeBridgeUrlPayload(rawUrl: string): { b64: string; key: number } {
  const key = crypto.randomInt(17, 241);
  const buf = Buffer.from(rawUrl, 'utf8');
  for (let i = 0; i < buf.length; i++) {
    buf[i] = buf[i] ^ key;
  }
  return { b64: buf.toString('base64'), key };
}

function findLocalMediaFilePath(rawName: string): string {
  const clean = String(rawName || '').trim();
  if (!/^[a-zA-Z0-9._-]{4,140}$/.test(clean)) return '';
  const dirs = [
    uploadsDir,
    mirrorUploadsDir,
    path.join(appRoot, 'data', 'uploads'),
    path.join(process.cwd(), 'data', 'uploads'),
  ].filter(Boolean);
  for (const dir of dirs) {
    const candidate = path.join(dir, clean);
    if (candidate.startsWith(dir) && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return '';
}

interface ResolvedOgMeta {
  title: string;
  description: string;
  image: string;
  imageType: string;
  imageWidth: string;
  imageHeight: string;
  canonical: string;
  siteName: string;
}

const remoteImageMetaCache = new Map<
  string,
  { mime: string; width?: number; height?: number; expiresAt: number }
>();

function probeImageBufferMeta(
  slice: Buffer,
  fallbackMime: string
): { mime: string; width?: number; height?: number } {
  // PNG: bytes 16..23 hold big-endian width & height
  if (
    slice.length >= 24 &&
    slice[0] === 0x89 &&
    slice[1] === 0x50 &&
    slice[2] === 0x4e &&
    slice[3] === 0x47
  ) {
    return {
      mime: 'image/png',
      width: slice.readUInt32BE(16),
      height: slice.readUInt32BE(20),
    };
  }

  // GIF: bytes 6..9 hold little-endian width & height
  if (slice.length >= 10 && slice.subarray(0, 3).toString('ascii') === 'GIF') {
    return {
      mime: 'image/gif',
      width: slice.readUInt16LE(6),
      height: slice.readUInt16LE(8),
    };
  }

  // WEBP: RIFF....WEBP
  if (
    slice.length >= 30 &&
    slice.subarray(0, 4).toString('ascii') === 'RIFF' &&
    slice.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    const chunk = slice.subarray(12, 16).toString('ascii');
    if (chunk === 'VP8X' && slice.length >= 30) {
      const w = 1 + (slice[24] | (slice[25] << 8) | (slice[26] << 16));
      const h = 1 + (slice[27] | (slice[28] << 8) | (slice[29] << 16));
      return { mime: 'image/webp', width: w, height: h };
    }
    if (chunk === 'VP8 ' && slice.length >= 30) {
      return {
        mime: 'image/webp',
        width: slice.readUInt16LE(26) & 0x3fff,
        height: slice.readUInt16LE(28) & 0x3fff,
      };
    }
    if (chunk === 'VP8L' && slice.length >= 25) {
      const bits = slice.readUInt32LE(21);
      return {
        mime: 'image/webp',
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
  }

  // JPEG: scan SOF0/SOF1/SOF2 markers
  if (slice.length >= 4 && slice[0] === 0xff && slice[1] === 0xd8) {
    let off = 2;
    while (off + 8 < slice.length) {
      while (off < slice.length && slice[off] === 0xff) {
        off += 1;
      }
      if (off + 7 >= slice.length) break;
      const marker = slice[off];
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
        off += 1;
        continue;
      }
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return {
          mime: 'image/jpeg',
          height: slice.readUInt16BE(off + 4),
          width: slice.readUInt16BE(off + 6),
        };
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const segLen = slice.readUInt16BE(off + 1);
      if (segLen < 2) break;
      off += 1 + segLen;
    }
  }

  return { mime: fallbackMime };
}

function probeLocalImageMeta(filePath: string): {
  mime: string;
  width?: number;
  height?: number;
} {
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
      ? 'image/webp'
      : ext === '.gif'
      ? 'image/gif'
      : 'image/jpeg';
  try {
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(262144);
      const read = fs.readSync(fd, buf, 0, buf.length, 0);
      return probeImageBufferMeta(buf.subarray(0, read), mime);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // ignore header parse errors
  }
  return { mime };
}

function isSafeRemoteProbeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase();
    if (
      !h ||
      h === 'localhost' ||
      h.endsWith('.localhost') ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      /^127\.|^10\.|^192\.168\.|^169\.254\.|^0\./.test(h) ||
      /^172\.(?:1[6-9]|2\d|3[01])\./.test(h) ||
      h === '::1' ||
      h.startsWith('fe80:') ||
      h.startsWith('fc') ||
      h.startsWith('fd')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function probeRemoteImageMeta(
  imageUrl: string,
  fallbackMime: string
): Promise<{ mime: string; width?: number; height?: number }> {
  const now = Date.now();
  const cached = remoteImageMetaCache.get(imageUrl);
  if (cached && cached.expiresAt > now) {
    return { mime: cached.mime, width: cached.width, height: cached.height };
  }
  if (!isSafeRemoteProbeUrl(imageUrl)) {
    return { mime: fallbackMime || 'image/jpeg' };
  }

  let result: { mime: string; width?: number; height?: number } = {
    mime: fallbackMime || 'image/jpeg',
  };
  const attemptProbe = async (
    ua: string,
    useRange = true
  ): Promise<{ ok: boolean; meta: { mime: string; width?: number; height?: number } }> => {
    const headers: Record<string, string> = {
      Accept: 'image/jpeg,image/png,image/webp,image/gif,image/*;q=0.8',
      'User-Agent': ua,
    };
    if (useRange) {
      headers.Range = 'bytes=0-131071';
    }
    const res = await fetch(imageUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(1800),
      headers,
    });
    const ctHeader = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const headerMime = ctHeader.startsWith('image/') ? ctHeader : fallbackMime || 'image/jpeg';
    if (res.ok && res.body) {
      const reader = res.body.getReader();
      const chunks: Buffer[] = [];
      let total = 0;
      try {
        while (total < 131072) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          chunks.push(Buffer.from(value));
          total += value.length;
        }
      } finally {
        await reader.cancel().catch(() => undefined);
      }
      if (chunks.length > 0) {
        const combined = Buffer.concat(chunks, Math.min(total, 131072));
        return { ok: true, meta: probeImageBufferMeta(combined, headerMime) };
      }
      return { ok: true, meta: { mime: headerMime } };
    }
    if (res.body) {
      await res.body.cancel().catch(() => undefined);
    }
    return { ok: false, meta: { mime: headerMime } };
  };

  try {
    const fbUa = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
    let probeRes = await attemptProbe(fbUa, true);
    if (!probeRes.ok) {
      probeRes = await attemptProbe(fbUa, false);
    }
    if (!probeRes.ok) {
      probeRes = await attemptProbe(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        false
      );
    }
    result = probeRes.meta;
  } catch {
    result = { mime: fallbackMime || 'image/jpeg' };
  }

  if (remoteImageMetaCache.size >= 500) {
    const firstKey = remoteImageMetaCache.keys().next().value;
    if (firstKey) remoteImageMetaCache.delete(firstKey);
  }
  remoteImageMetaCache.set(imageUrl, {
    ...result,
    expiresAt: now + 15 * 60 * 1000,
  });
  return result;
}

async function resolveSafeOgMeta(req: AuthedRequest, link: ServerLink): Promise<ResolvedOgMeta> {
  let seedIdx = 0;
  for (let i = 0; i < link.shortKey.length; i++) {
    seedIdx = (seedIdx + link.shortKey.charCodeAt(i)) % DEFAULT_OG_TITLES.length;
  }
  const customTitle =
    typeof link.ogTitle === 'string' && link.ogTitle.trim()
      ? link.ogTitle.trim().slice(0, 100)
      : '';
  const trimmedNote = typeof link.note === 'string' ? link.note.trim() : '';
  const isGenericAutoNote = /^image card(?:\s+link)?$/i.test(trimmedNote);
  const cleanNote =
    trimmedNote && !isGenericAutoNote && !/^https?:\/\//i.test(trimmedNote)
      ? trimmedNote.slice(0, 100)
      : '';
  const rawTitle = customTitle || cleanNote || DEFAULT_OG_TITLES[seedIdx];
  const rawDesc =
    typeof link.ogDescription === 'string' && link.ogDescription.trim()
      ? link.ogDescription.trim().slice(0, 220)
      : 'View the full article, photo, and latest highlights.';
  const reqHost = extractRequestHostname(req);
  const xfProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const isLocalOrIp =
    reqHost === 'localhost' ||
    reqHost === '127.0.0.1' ||
    reqHost === '::1' ||
    net.isIP(reqHost) > 0;
  const effectiveProto =
    xfProto === 'https' || xfProto === 'http' ? xfProto : req.protocol || 'http';
  const rawHostHeader = req.get('host') || '';
  const baseOrigin = reqHost
    ? isLocalOrIp
      ? `${effectiveProto}://${rawHostHeader || reqHost}`
      : `https://${reqHost}`
    : getRequestBaseUrl(req).replace(/\/+$/, '');
  const mountPrefix = (req as AuthedRequest).baseMountPrefix || '';
  const originWithMount = `${baseOrigin}${mountPrefix}`;
  const trimmedImg = typeof link.ogImage === 'string' ? link.ogImage.trim() : '';
  let rawImage = `${originWithMount}/og-cover.jpg`;
  let imageType = 'image/jpeg';
  let imageWidth: number | undefined = 1200;
  let imageHeight: number | undefined = 630;

  const fullMediaMatch = trimmedImg.match(
    /^https?:\/\/[^/]+(?:\/[^?#]*)?\/media\/([a-zA-Z0-9._-]{4,140})(?:[?#].*)?$/i
  );
  const localMediaName = /^\/media\/([a-zA-Z0-9._-]{4,140})$/.test(trimmedImg)
    ? trimmedImg.replace(/^\/media\//, '')
    : fullMediaMatch && findLocalMediaFilePath(fullMediaMatch[1])
    ? fullMediaMatch[1]
    : '';

  if (localMediaName) {
    const localFile = findLocalMediaFilePath(localMediaName);
    if (localFile) {
      rawImage = `${originWithMount}/media/${localMediaName}`;
      const probed = probeLocalImageMeta(localFile);
      imageType = probed.mime || 'image/jpeg';
      imageWidth = probed.width && probed.width > 0 ? probed.width : undefined;
      imageHeight = probed.height && probed.height > 0 ? probed.height : undefined;
    } else {
      rawImage = `${originWithMount}/og-cover.jpg`;
      imageType = 'image/jpeg';
      imageWidth = 1200;
      imageHeight = 630;
    }
  } else if (/^https?:\/\//i.test(trimmedImg)) {
    rawImage = trimmedImg;
    const lowerUrl = trimmedImg.split('?')[0].toLowerCase();
    const inferredMime = lowerUrl.endsWith('.png')
      ? 'image/png'
      : lowerUrl.endsWith('.webp')
      ? 'image/webp'
      : lowerUrl.endsWith('.gif')
      ? 'image/gif'
      : lowerUrl.endsWith('.jpg') || lowerUrl.endsWith('.jpeg')
      ? 'image/jpeg'
      : 'image/jpeg';
    const remoteProbed = await probeRemoteImageMeta(trimmedImg, inferredMime);
    imageType = remoteProbed.mime || inferredMime;
    imageWidth = remoteProbed.width && remoteProbed.width > 0 ? remoteProbed.width : undefined;
    imageHeight = remoteProbed.height && remoteProbed.height > 0 ? remoteProbed.height : undefined;
  }

  const rawCanonical = `${originWithMount}/${encodeShortKeyPath(link.shortKey)}`;

  return {
    title: escapeHtmlAttr(rawTitle),
    description: escapeHtmlAttr(rawDesc),
    image: escapeHtmlAttr(rawImage),
    imageType: escapeHtmlAttr(imageType),
    imageWidth: imageWidth ? String(imageWidth) : '',
    imageHeight: imageHeight ? String(imageHeight) : '',
    canonical: escapeHtmlAttr(rawCanonical),
    siteName: escapeHtmlAttr(reqHost || 'Featured Post'),
  };
}

function buildOgHeadTags(
  og: ResolvedOgMeta,
  options?: { referrerContent?: string }
): string {
  const refTag = options?.referrerContent
    ? `<meta name="referrer" content="${escapeHtmlAttr(options.referrerContent)}" />\n  `
    : '';
  return `<meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  ${refTag}<title>${og.title}</title>
  <meta name="description" content="${og.description}" />
  ${og.canonical ? `<link rel="canonical" href="${og.canonical}" />` : ''}
  <meta property="og:locale" content="en_US" />
  <meta property="og:site_name" content="${og.siteName}" />
  <meta property="og:type" content="website" />
  ${og.canonical ? `<meta property="og:url" content="${og.canonical}" />` : ''}
  <meta property="og:title" content="${og.title}" />
  <meta property="og:description" content="${og.description}" />
  <meta property="og:image" content="${og.image}" />
  <meta property="og:image:url" content="${og.image}" />
  ${og.image.startsWith('https://') ? `<meta property="og:image:secure_url" content="${og.image}" />` : ''}
  ${og.imageType ? `<meta property="og:image:type" content="${og.imageType}" />` : ''}
  ${og.imageWidth ? `<meta property="og:image:width" content="${og.imageWidth}" />` : ''}
  ${og.imageHeight ? `<meta property="og:image:height" content="${og.imageHeight}" />` : ''}
  <meta property="og:image:alt" content="${og.title}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${og.title}" />
  <meta name="twitter:description" content="${og.description}" />
  <meta name="twitter:image" content="${og.image}" />`;
}

function renderBreakoutHtml(
  og: ResolvedOgMeta,
  mainHitUrl: string,
  sponsorUrl: string,
  triggerAd: boolean
): string {
  const mainPayload = encodeBridgeUrlPayload(mainHitUrl);
  const adPayload = triggerAd && sponsorUrl ? encodeBridgeUrlPayload(sponsorUrl) : null;
  return `<!doctype html>
<html lang="en" prefix="og: https://ogp.me/ns#">
<head>
  ${buildOgHeadTags(og, { referrerContent: 'no-referrer' })}
  <style>
    :root { color-scheme: light dark; }
    body { font-family: system-ui,-apple-system,sans-serif; background:#f8fafc; color:#0f172a; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:16px; }
    main { background:#ffffff; border:1px solid #e2e8f0; border-radius:20px; overflow:hidden; max-width:440px; width:100%; box-shadow:0 16px 36px rgba(15,23,42,0.1); text-align:center; }
    h1 { font-size:18px; font-weight:800; margin:0 0 8px; color:#0f172a; line-height:1.35; }
    p.desc { font-size:13px; line-height:1.55; color:#475569; margin:0 0 14px; }
    a.blue-link { color:#2563eb; font-weight:700; font-size:13px; text-decoration:underline; word-break:break-all; }
    #directBtn { display:inline-flex; align-items:center; justify-content:center; padding:10px 18px; border-radius:12px; border:1px solid #cbd5e1; background:#f8fafc; color:#334155; font-weight:700; font-size:12.5px; cursor:pointer; }
    @media (prefers-color-scheme: dark) {
      body { background:#020617; color:#f1f5f9; }
      main { background:#0f172a; border-color:#1e293b; box-shadow:0 16px 36px rgba(0,0,0,0.55); }
      h1 { color:#f8fafc; }
      p.desc { color:#cbd5e1; }
      a.blue-link { color:#60a5fa; }
      #directBtn { background:#1e293b; border-color:#334155; color:#e2e8f0; }
    }
  </style>
</head>
<body>
  <main>
    <a id="imgAnchor" href="${escapeHtmlAttr(mainHitUrl)}" target="_top" rel="noopener noreferrer" style="display:block;text-decoration:none;">
      <img src="${og.image}" alt="${og.title}" style="width:100%;height:auto;display:block;max-height:220px;object-fit:cover;" />
    </a>
    <div style="padding:22px;">
      <div style="font-size:12px;font-weight:800;color:#6366f1;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">Opening External Browser</div>
      <h1>${og.title}</h1>
      <p id="hintText" class="desc">Launching Chrome / Safari for the fastest experience...</p>
      <p style="margin:0 0 16px;"><a id="blueTextLink" class="blue-link" href="${escapeHtmlAttr(mainHitUrl)}" target="_top" rel="noopener noreferrer">Tap here to open link directly ↗</a></p>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <button id="extBtn" type="button" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:12px 20px;border-radius:12px;border:0;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;font-weight:800;font-size:14px;cursor:pointer;box-shadow:0 6px 16px rgba(79,70,229,0.28);">
          Open in Chrome / Safari ↗
        </button>
        <button id="directBtn" type="button">
          Continue Here →
        </button>
      </div>
      <p id="iosHint" style="display:none;font-size:11.5px;color:#94a3b8;margin:12px 0 0;line-height:1.5;">
        On iPhone/iPad: tap <strong>⋯</strong> or <strong>Compass</strong> icon and select <strong>Open in Safari</strong>, or tap Continue Here above.
      </p>
    </div>
  </main>
  <script>
    (function(){
      function dec(b64, key) {
        var bin = atob(b64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ key;
        if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
        var out = '';
        for (var j = 0; j < bytes.length; j++) out += String.fromCharCode(bytes[j]);
        return out;
      }
      var mainUrl = dec(${JSON.stringify(mainPayload.b64)}, ${mainPayload.key});
      var adUrl = ${adPayload ? `dec(${JSON.stringify(adPayload.b64)}, ${adPayload.key})` : '""'};
      var ua = navigator.userAgent || '';
      var isAndroid = /android/i.test(ua);
      var isIos = /iphone|ipad|ipod/i.test(ua);
      var isHttp = /^https?:\\/\\//i.test(mainUrl);
      var inTranslateProxy =
        /\\.translate\\.goog$/i.test(location.hostname || '') ||
        (function(){ try { return Boolean(window.top && window.top !== window.self); } catch (_) { return true; } })();

      function triggerAdTab() {
        if (!adUrl) return;
        try {
          var w = window.open(adUrl, '_blank', 'noopener,noreferrer');
          if (!w) {
            var a = document.createElement('a');
            a.href = adUrl;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            document.body.appendChild(a);
            a.click();
          }
        } catch (e) {}
      }

      function injectDynamicMetaRefresh(url) {
        try {
          var m = document.createElement('meta');
          m.httpEquiv = 'refresh';
          m.content = '0;url=' + url;
          (document.head || document.documentElement).appendChild(m);
        } catch (_) {}
      }

      function openViaUnhookedFrame(url) {
        try {
          var f = document.createElement('iframe');
          f.style.display = 'none';
          f.src = 'about:blank';
          (document.body || document.documentElement).appendChild(f);
          try {
            if (f.contentWindow && f.contentWindow.open) {
              var w = f.contentWindow.open(url, '_top');
              if (w) return true;
            }
          } catch (_) {}
          var fDoc = f.contentDocument || (f.contentWindow && f.contentWindow.document);
          if (fDoc) {
            var a = fDoc.createElement('a');
            a.href = url;
            a.target = '_top';
            a.rel = 'noopener noreferrer';
            (fDoc.body || fDoc.documentElement).appendChild(a);
            a.click();
            return true;
          }
        } catch (_) {}
        return false;
      }

      function continueHere(ev) {
        var isUserClick = Boolean(ev);
        if (isUserClick && inTranslateProxy) {
          triggerAdTab();
          return;
        }
        if (ev && ev.preventDefault) ev.preventDefault();
        triggerAdTab();
        if (inTranslateProxy) {
          if (isUserClick) {
            try {
              var opened = window.open(mainUrl, '_top');
              if (opened) return;
            } catch (_) {}
          }
          try {
            if (window.top && window.top !== window.self) {
              window.top.location.replace(mainUrl);
            } else {
              window.location.replace(mainUrl);
            }
          } catch (_) {
            try { window.location.href = mainUrl; } catch (__) {}
          }
          setTimeout(function () {
            openViaUnhookedFrame(mainUrl);
            injectDynamicMetaRefresh(mainUrl);
          }, isUserClick ? 50 : 250);
          return;
        }
        try { window.location.replace(mainUrl); } catch (e) { window.location.href = mainUrl; }
      }

      function tryHiddenScheme(schemeUrl) {
        try {
          var a = document.createElement('a');
          a.href = schemeUrl;
          a.rel = 'noopener noreferrer';
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          setTimeout(function() { try { a.remove(); } catch (_) {} }, 500);
        } catch (e) {}
      }

      function openExternalManual() {
        triggerAdTab();
        if (isAndroid && isHttp && !inTranslateProxy) {
          var scheme = mainUrl.indexOf('http://') === 0 ? 'http' : 'https';
          var stripped = mainUrl.replace(/^https?:\\/\\//i, '');
          var intentUrl = 'intent://' + stripped + '#Intent;scheme=' + scheme + ';package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(mainUrl) + ';end';
          tryHiddenScheme(intentUrl);
          setTimeout(function() {
            if (!document.hidden) continueHere();
          }, 450);
          return;
        }
        if (isIos && /^https:\\/\\//i.test(mainUrl) && !inTranslateProxy) {
          var iosHint = document.getElementById('iosHint');
          if (iosHint) iosHint.style.display = 'block';
          var safariUrl = mainUrl.replace(/^https:\\/\\//i, 'x-safari-https://');
          tryHiddenScheme(safariUrl);
          setTimeout(function() {
            if (!document.hidden) continueHere();
          }, 450);
          return;
        }
        continueHere();
      }

      var imgAnchor = document.getElementById('imgAnchor');
      if (imgAnchor) {
        imgAnchor.href = mainUrl;
        imgAnchor.addEventListener('click', continueHere);
      }
      var blueLink = document.getElementById('blueTextLink');
      if (blueLink) {
        blueLink.href = mainUrl;
        blueLink.addEventListener('click', continueHere);
      }
      var extBtn = document.getElementById('extBtn');
      var directBtn = document.getElementById('directBtn');
      if (extBtn) extBtn.addEventListener('click', openExternalManual);
      if (directBtn) directBtn.addEventListener('click', continueHere);

      if (navigator.webdriver === true) return;
      if (isIos) {
        var iosHintEl = document.getElementById('iosHint');
        if (iosHintEl) iosHintEl.style.display = 'block';
      }
      // Always redirect cleanly with HTTPS inside in-app browsers (FB/IG/Messenger) to avoid ERR_UNKNOWN_URL_SCHEME
      setTimeout(function(){ continueHere(); }, 40);
    })();
  </script>
</body>
</html>`;
}

async function handleShortRedirect(
  req: AuthedRequest,
  res: Response,
  link: ServerLink
): Promise<void> {
  const {
    botBlocked,
    socialPreview,
    botRedirectUrl,
    mainHitUrl,
    sponsorUrl,
    triggerAd,
    inAppBreakoutUsed,
  } = await recordLinkHit(link, req);
  const og = await resolveSafeOgMeta(req, link);

  if (botBlocked) {
    if (botRedirectUrl) {
      res.setHeader('Vary', 'User-Agent');
      res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('CDN-Cache-Control', 'no-store');
      res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.redirect(302, botRedirectUrl);
      return;
    }
    if (socialPreview) {
      res
        .status(200)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .setHeader('Vary', 'User-Agent')
        .setHeader('Cache-Control', 'public, max-age=1800')
        .setHeader('Last-Modified', new Date(link.createdAt || Date.now()).toUTCString())
        .setHeader('CDN-Cache-Control', 'no-store')
        .setHeader('Cloudflare-CDN-Cache-Control', 'no-store')
        .setHeader('X-LiteSpeed-Cache-Control', 'no-cache')
        .send(`<!doctype html>
<html lang="en" prefix="og: https://ogp.me/ns#">
<head>
  ${buildOgHeadTags(og)}
  <style>
    body { font-family: system-ui,-apple-system,sans-serif; background:#f8fafc; color:#0f172a; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:16px; }
    article { background:#ffffff; border:1px solid #e2e8f0; border-radius:18px; overflow:hidden; max-width:520px; width:100%; box-shadow:0 10px 28px rgba(15,23,42,0.06); }
    h1 { font-size:20px; font-weight:800; margin:0 0 10px; color:#0f172a; line-height:1.3; }
    p { font-size:14px; line-height:1.65; color:#475569; margin:0 0 12px; }
    a.card-link { color:#2563eb; font-weight:700; font-size:13px; text-decoration:underline; word-break:break-all; }
  </style>
</head>
<body>
  <article>
    <img src="${og.image}" alt="${og.title}"${og.imageWidth ? ` width="${og.imageWidth}"` : ''}${og.imageHeight ? ` height="${og.imageHeight}"` : ''} style="width:100%;height:auto;display:block;max-height:320px;object-fit:cover;" />
    <div style="padding:24px;">
      <h1>${og.title}</h1>
      <p>${og.description}</p>
      ${og.canonical ? `<a class="card-link" href="${og.canonical}">${og.canonical}</a>` : ''}
    </div>
  </article>
</body>
</html>`);
      return;
    }
    res
      .status(403)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      .setHeader('Vary', 'User-Agent')
      .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
      .send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>Access Restricted</title></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
  <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;max-width:420px;text-align:center;box-shadow:0 10px 25px rgba(15,23,42,0.08);">
    <div style="font-size:28px;margin-bottom:8px;">🛡️</div>
    <h1 style="font-size:17px;font-weight:800;margin:0 0 6px;">Automated Traffic Blocked</h1>
    <p style="font-size:13px;color:#64748b;margin:0;">This link is protected by Bot &amp; Fake Traffic Shield.</p>
  </div>
</body>
</html>`);
    return;
  }

  if (inAppBreakoutUsed) {
    res
      .status(200)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      .setHeader('Vary', 'User-Agent')
      .setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0')
      .setHeader('Pragma', 'no-cache')
      .setHeader('CDN-Cache-Control', 'no-store')
      .setHeader('Cloudflare-CDN-Cache-Control', 'no-store')
      .setHeader('Referrer-Policy', 'no-referrer')
      .send(renderBreakoutHtml(og, mainHitUrl, sponsorUrl, triggerAd));
    return;
  }

  const googleProxyRequest = isGoogleProxyRequest(req);
  const useSafeBridge = link.fbBridgeEnabled === true && link.blockBots !== false;
  if (!googleProxyRequest && !useSafeBridge && (!triggerAd || !sponsorUrl)) {
    res.setHeader('Vary', 'User-Agent');
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(302, mainHitUrl);
    return;
  }

  const mainPayload = encodeBridgeUrlPayload(mainHitUrl);
  const adPayload = triggerAd && sponsorUrl ? encodeBridgeUrlPayload(sponsorUrl) : null;
  const fallbackDelayMs = googleProxyRequest ? 120 : 350;
  const cardDisplayStyle = googleProxyRequest ? 'block' : 'none';

  res
    .status(200)
    .setHeader('Content-Type', 'text/html; charset=utf-8')
    .setHeader('Vary', 'User-Agent')
    .setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate, max-age=0')
    .setHeader('Pragma', 'no-cache')
    .setHeader('CDN-Cache-Control', 'no-store')
    .setHeader('Cloudflare-CDN-Cache-Control', 'no-store')
    .setHeader('Referrer-Policy', 'no-referrer')
    .send(`<!doctype html>
<html lang="en" prefix="og: https://ogp.me/ns#">
<head>
  ${buildOgHeadTags(og, { referrerContent: 'no-referrer' })}
  <style>
    :root { color-scheme: light dark; }
    body { font-family: system-ui,-apple-system,sans-serif; background:#f8fafc; color:#0f172a; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:16px; }
    #bridgeCard { background:#ffffff; border:1px solid #e2e8f0; border-radius:18px; overflow:hidden; max-width:460px; width:100%; box-shadow:0 12px 32px rgba(15,23,42,0.08); text-align:center; }
    h1 { font-size:18px; font-weight:800; margin:0 0 8px; color:#0f172a; line-height:1.35; }
    p.desc { font-size:13px; line-height:1.55; color:#475569; margin:0 0 12px; }
    a.blue-link { color:#2563eb; font-weight:700; font-size:13px; text-decoration:underline; word-break:break-all; }
    @media (prefers-color-scheme: dark) {
      body { background:#020617; color:#f1f5f9; }
      #bridgeCard { background:#0f172a; border-color:#1e293b; box-shadow:0 12px 32px rgba(0,0,0,0.55); }
      h1 { color:#f8fafc; }
      p.desc { color:#cbd5e1; }
      a.blue-link { color:#60a5fa; }
    }
  </style>
</head>
<body>
  <article id="bridgeCard" style="display:${cardDisplayStyle};">
    <a id="imgAnchor" href="${escapeHtmlAttr(mainHitUrl)}" target="_top" rel="noopener noreferrer" style="display:block;text-decoration:none;">
      <img src="${og.image}" alt="${og.title}" style="width:100%;height:auto;display:block;max-height:240px;object-fit:cover;" />
    </a>
    <div style="padding:24px;">
      <h1>${og.title}</h1>
      <p class="desc">${og.description}</p>
      <p style="margin:0 0 16px;"><a id="blueTextLink" class="blue-link" href="${escapeHtmlAttr(mainHitUrl)}" target="_top" rel="noopener noreferrer">Open Link Directly →</a></p>
      <a id="goBtn" href="${escapeHtmlAttr(mainHitUrl)}" target="_top" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:11px 22px;border-radius:12px;border:0;text-decoration:none;background:linear-gradient(135deg,#059669,#10b981);color:#fff;font-weight:800;font-size:13.5px;cursor:pointer;box-shadow:0 6px 16px rgba(5,150,105,0.25);">
        Continue to Page →
      </a>
      <p id="statusTxt" style="font-size:11.5px;color:#64748b;margin:12px 0 0;">Tap Continue above if redirect did not start automatically.</p>
    </div>
  </article>
  <noscript>
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px;max-width:420px;text-align:center;">
      <p style="font-size:14px;margin:0 0 12px;">JavaScript is disabled. Click below to continue:</p>
      <a href="${escapeHtmlAttr(mainHitUrl)}" target="_top" rel="noopener noreferrer" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#059669;color:#fff;font-weight:700;text-decoration:none;">Continue to Page →</a>
    </div>
  </noscript>
  <script>
    (function(){
      function dec(b64, key) {
        var bin = atob(b64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i) ^ key;
        }
        if (typeof TextDecoder !== 'undefined') {
          return new TextDecoder().decode(bytes);
        }
        var out = '';
        for (var j = 0; j < bytes.length; j++) out += String.fromCharCode(bytes[j]);
        return out;
      }
      var mainUrl = dec(${JSON.stringify(mainPayload.b64)}, ${mainPayload.key});
      var adUrl = ${adPayload ? `dec(${JSON.stringify(adPayload.b64)}, ${adPayload.key})` : '""'};
      var inTranslateProxy =
        /\\.translate\\.goog$/i.test(location.hostname || '') ||
        (function(){ try { return Boolean(window.top && window.top !== window.self); } catch (_) { return true; } })();

      function revealFallbackCard() {
        var card = document.getElementById('bridgeCard');
        if (card) card.style.display = 'block';
      }
      function injectDynamicMetaRefresh(url) {
        try {
          var m = document.createElement('meta');
          m.httpEquiv = 'refresh';
          m.content = '0;url=' + url;
          (document.head || document.documentElement).appendChild(m);
        } catch (_) {}
      }
      function openViaUnhookedFrame(url) {
        try {
          var f = document.createElement('iframe');
          f.style.display = 'none';
          f.src = 'about:blank';
          (document.body || document.documentElement).appendChild(f);
          try {
            if (f.contentWindow && f.contentWindow.open) {
              var w = f.contentWindow.open(url, '_top');
              if (w) return true;
            }
          } catch (_) {}
          var fDoc = f.contentDocument || (f.contentWindow && f.contentWindow.document);
          if (fDoc) {
            var a = fDoc.createElement('a');
            a.href = url;
            a.target = '_top';
            a.rel = 'noopener noreferrer';
            (fDoc.body || fDoc.documentElement).appendChild(a);
            a.click();
            return true;
          }
        } catch (_) {}
        return false;
      }
      function openClean(ev) {
        var isUserClick = Boolean(ev);
        if (isUserClick && inTranslateProxy) {
          return;
        }
        if (ev && ev.preventDefault) ev.preventDefault();
        try {
          if (adUrl) {
            var w = window.open(adUrl, '_blank', 'noopener,noreferrer');
            if (!w) {
              var a = document.createElement('a');
              a.href = adUrl;
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
              document.body.appendChild(a);
              a.click();
            }
          }
          if (inTranslateProxy) {
            if (isUserClick) {
              try {
                var openedTop = window.open(mainUrl, '_top');
                if (openedTop) return;
              } catch (_) {}
            }
            try {
              if (window.top && window.top !== window.self) {
                window.top.location.replace(mainUrl);
              } else {
                window.location.replace(mainUrl);
              }
            } catch (_) {
              try { window.location.href = mainUrl; } catch (__) {}
            }
            setTimeout(function () {
              openViaUnhookedFrame(mainUrl);
              injectDynamicMetaRefresh(mainUrl);
            }, isUserClick ? 50 : 250);
            return;
          }
          try {
            if (window.top && window.top !== window.self) {
              window.top.location.replace(mainUrl);
              return;
            }
          } catch (_) {}
          window.location.replace(mainUrl);
        } catch (e) {
          try { window.location.href = mainUrl; } catch (_) {}
        }
      }
      var imgAnchor = document.getElementById('imgAnchor');
      if (imgAnchor) {
        imgAnchor.href = mainUrl;
        imgAnchor.addEventListener('click', openClean);
      }
      var blueLink = document.getElementById('blueTextLink');
      if (blueLink) {
        blueLink.href = mainUrl;
        blueLink.addEventListener('click', openClean);
      }
      var btn = document.getElementById('goBtn');
      if (btn) {
        btn.href = mainUrl;
        btn.addEventListener('click', openClean);
      }
      if (navigator.webdriver === true) {
        revealFallbackCard();
        var st = document.getElementById('statusTxt');
        if (st) st.textContent = 'Preview ready — tap Continue above.';
        return;
      }
      setTimeout(revealFallbackCard, inTranslateProxy ? 120 : ${fallbackDelayMs});
      openClean();
    })();
  </script>
</body>
</html>`);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  const basePrefixRaw = (process.env.PASSENGER_BASE_URI || process.env.BASE_PATH || '').trim();
  const basePrefix =
    basePrefixRaw && basePrefixRaw !== '/'
      ? '/' + basePrefixRaw.replace(/^\/+|\/+$/g, '')
      : '';

  app.use((req: AuthedRequest, _res, next) => {
    req.baseMountPrefix = basePrefix;
    if (basePrefix && (req.url === basePrefix || req.url.startsWith(`${basePrefix}/`))) {
      req.url = req.url.slice(basePrefix.length) || '/';
    }
    next();
  });

  app.use('/api/linkpro/admin/restore', express.json({ limit: '120mb' }));
  app.use(express.json({ limit: '10mb' }));

  const STATIC_ASSET_EXTENSIONS = new Set([
    '.js',
    '.mjs',
    '.cjs',
    '.css',
    '.map',
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.svg',
    '.ico',
    '.avif',
    '.woff',
    '.woff2',
    '.ttf',
    '.eot',
    '.otf',
    '.json',
    '.webmanifest',
    '.xml',
    '.txt',
    '.pdf',
    '.zip',
    '.mp4',
    '.mp3',
    '.webm',
  ]);

  const isStaticAssetPath = (candidatePath: string): boolean => {
    const lower = candidatePath.toLowerCase();
    if (
      lower === 'favicon.ico' ||
      lower === 'robots.txt' ||
      lower === 'sitemap.xml' ||
      lower === 'sw.js' ||
      lower === 'manifest.webmanifest' ||
      lower === 'og-cover.jpg' ||
      lower === 'pc-preview.jpg'
    ) {
      return true;
    }
    const ext = path.extname(lower);
    return Boolean(ext && STATIC_ASSET_EXTENSIONS.has(ext));
  };

  const findShortLinkByCandidate = (rawCandidate: string): ServerLink | undefined => {
    let decoded = rawCandidate;
    try {
      decoded = decodeURIComponent(rawCandidate);
    } catch {
      decoded = rawCandidate;
    }
    const trimmed = decoded.replace(/^\/+|\/+$/g, '').trim();
    if (!trimmed) return undefined;
    const strippedR = /^r\//i.test(trimmed) ? trimmed.replace(/^r\/+/i, '').trim() : trimmed;
    const lower = strippedR.toLowerCase();
    const exact = db.links.find(
      (l) => l.shortKey.toLowerCase() === lower || l.id.toLowerCase() === lower
    );
    if (exact) return exact;
    if (/\.(html?|php)$/i.test(strippedR)) {
      const withoutExt = strippedR.replace(/\.(html?|php)$/i, '').toLowerCase();
      return db.links.find((l) => l.shortKey.toLowerCase() === withoutExt);
    }
    return undefined;
  };

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      service: '19-20-linkpro',
      host: extractRequestHostname(req),
      storage: 'node-json',
      timestamp: Date.now(),
    });
  });

  // Live server-side redirect endpoint for generated short links (/r/:slug or /r/deep/path)
  app.get(['/r/:slug', '/r/*'], async (req: AuthedRequest, res) => {
    const link = findShortLinkByCandidate(req.path);
    if (!link) {
      if (isCustomDomainStealthRequest(req)) {
        sendCustomDomainStealthResponse(req, res);
        return;
      }
      res.redirect(302, `${req.baseMountPrefix || ''}/`);
      return;
    }
    await handleShortRedirect(req, res, link);
  });

  app.get('/og-cover.jpg', (_req, res) => {
    const candidates = [
      path.resolve(appRoot, 'dist', 'og-cover.jpg'),
      path.resolve(appRoot, 'cpanel_dist', 'og-cover.jpg'),
      path.resolve(appRoot, 'public', 'og-cover.jpg'),
      path.resolve(process.cwd(), 'dist', 'og-cover.jpg'),
      path.resolve(process.cwd(), 'public', 'og-cover.jpg'),
    ];
    const found = candidates.find((p) => fs.existsSync(p));
    if (!found) {
      res.status(404).end();
      return;
    }
    const resolvedPath = path.resolve(found);
    try {
      const stat = fs.statSync(resolvedPath);
      res.setHeader('Content-Length', String(stat.size));
    } catch {
      // ignore stat errors
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolvedPath);
  });

  app.get('/pc-preview.jpg', (req, res) => {
    const candidates = [
      path.resolve(appRoot, 'src', 'assets', 'images', 'linkpro_pc_preview_1797088905786.jpg'),
      path.resolve(process.cwd(), 'src', 'assets', 'images', 'linkpro_pc_preview_1797088905786.jpg'),
      path.resolve(appRoot, 'public', 'pc-preview.jpg'),
    ];
    const found = candidates.find((p) => fs.existsSync(p));
    if (!found) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'no-cache');
    if (String(req.query.download || '') === '1') {
      res.setHeader('Content-Disposition', 'attachment; filename="19-20-linkpro-pc-preview.jpg"');
    }
    res.sendFile(path.resolve(found));
  });

  app.get('/media/:filename', (req, res) => {
    const rawName = String(req.params.filename || '').trim();
    const filePath = findLocalMediaFilePath(rawName);
    if (!filePath) {
      res.status(404).end();
      return;
    }
    const ext = path.extname(rawName).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
        ? 'image/webp'
        : ext === '.gif'
        ? 'image/gif'
        : 'image/jpeg';
    const resolvedPath = path.resolve(filePath);
    try {
      const stat = fs.statSync(resolvedPath);
      res.setHeader('Content-Length', String(stat.size));
    } catch {
      // ignore stat errors
    }
    res.setHeader('Content-Type', mime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolvedPath);
  });

  // Upload image asset for Image Card links (PNG/JPG/WebP/GIF up to 5MB)
  app.post('/api/linkpro/media/upload', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: 'VIP_EXPIRED',
        error: 'Active VIP subscription required. Please redeem a VIP code to upload images.',
      });
      return;
    }
    if (!hasTeamPermission(user, 'canCreateLinks')) {
      res.status(403).json({ error: 'Your team role does not allow creating links or media.' });
      return;
    }
    const body = req.body as { dataUrl?: unknown; filename?: unknown };
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
    const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      res.status(400).json({
        error: 'Please upload a valid PNG, JPG, WebP, or GIF image.',
      });
      return;
    }
    const mimeType = match[1].toLowerCase();
    const base64Body = match[2];
    const buf = Buffer.from(base64Body, 'base64');
    if (!buf.length || buf.length > 5 * 1024 * 1024) {
      res.status(400).json({
        error: 'Image file must be under 5 MB.',
      });
      return;
    }
    const ext =
      mimeType === 'image/png'
        ? '.png'
        : mimeType === 'image/webp'
        ? '.webp'
        : mimeType === 'image/gif'
        ? '.gif'
        : '.jpg';
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const fileName = `card_${Date.now()}_${randId(6)}${ext}`;
    const targetPath = path.join(uploadsDir, fileName);
    fs.writeFileSync(targetPath, buf);
    if (mirrorUploadsDir) {
      try {
        if (!fs.existsSync(mirrorUploadsDir)) {
          fs.mkdirSync(mirrorUploadsDir, { recursive: true });
        }
        fs.writeFileSync(path.join(mirrorUploadsDir, fileName), buf);
      } catch {
        // ignore external mirror write error
      }
    }
    const relUrl = `/media/${fileName}`;
    res.status(201).json({
      url: relUrl,
      fullUrl: `${getRequestBaseUrl(req).replace(/\/+$/, '')}${relUrl}`,
      bytes: buf.length,
    });
  });

  // Brand Security: Hide Dashboard & Console APIs when accessed via a Custom Redirect Domain
  app.use((req: AuthedRequest, res, next) => {
    if (!isCustomDomainStealthRequest(req)) {
      next();
      return;
    }
    const isReadMethod = req.method === 'GET' || req.method === 'HEAD';
    if (
      isReadMethod &&
      (req.path === '/og-cover.jpg' || /^\/media\/[a-zA-Z0-9._-]{4,140}$/.test(req.path))
    ) {
      next();
      return;
    }
    if (isReadMethod && !req.path.startsWith('/api/')) {
      const trimmedPath = req.path.replace(/^\/+|\/+$/g, '');
      const slugCandidate = /^r\//i.test(trimmedPath)
        ? trimmedPath.replace(/^r\/+/i, '')
        : trimmedPath;
      const firstSegment = (slugCandidate.split('/')[0] || '').toLowerCase();
      if (
        slugCandidate &&
        !RESERVED_SLUGS.has(firstSegment) &&
        Boolean(findShortLinkByCandidate(req.path))
      ) {
        next();
        return;
      }
    }
    sendCustomDomainStealthResponse(req, res);
  });

  // Auth: Login
  app.post('/api/linkpro/auth/login', authLimiter, (req, res) => {
    const { email, password } = req.body as { email?: unknown; password?: unknown };
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Please enter both login/email and password.' });
      return;
    }
    const idVal = email.trim().toLowerCase();
    if (!idVal || !password) {
      res.status(400).json({ error: 'Please enter both login/email and password.' });
      return;
    }

    const user = db.users.find((u) => u.email.toLowerCase() === idVal);
    if (!user) {
      res
        .status(401)
        .json({ error: 'Account not found. Please sign up or check your username/email.' });
      return;
    }
    if (!verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Incorrect password. Please try again.' });
      return;
    }
    if (user.isBanned) {
      res.status(403).json({
        code: 'ACCOUNT_BANNED',
        email: user.email,
        error: user.banReason || 'Account Suspended by 19-20 LinkPro Admin.',
      });
      return;
    }

    const tok = user.sessionToken || randToken();
    user.sessionToken = tok;
    saveDatabase();

    res.json({
      token: tok,
      user: sanitizeUserForClient(user),
    });
  });

  // Auth: Register (VIP)
  app.post('/api/linkpro/auth/register', authLimiter, (req, res) => {
    const { name, email, password } = req.body as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
    };
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Please enter both login/email and password.' });
      return;
    }
    const idVal = email.trim().toLowerCase().slice(0, 120);
    if (!idVal || !password) {
      res.status(400).json({ error: 'Please enter both login/email and password.' });
      return;
    }
    if (password.length < 3 || password.length > 120) {
      res.status(400).json({ error: 'Password must be between 3 and 120 characters.' });
      return;
    }
    if (db.users.some((u) => u.email.toLowerCase() === idVal)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const tok = randToken();
    const now = Date.now();
    const cleanName =
      typeof name === 'string' && name.trim()
        ? name.trim().slice(0, 60)
        : idVal.split('@')[0] || idVal;

    const newUser: ServerUser = {
      id: `usr_${now}_${randId(4)}`,
      email: idVal,
      passwordHash: hashPassword(password),
      name: cleanName,
      role: 'user',
      planName: 'No Active Subscription',
      planExpiresAt: 0,
      createdAt: now,
      isBanned: false,
      sessionToken: tok,
      rotateEnabled: true,
    };

    db.users.unshift(newUser);
    saveDatabase();

    res.status(201).json({
      token: tok,
      user: sanitizeUserForClient(newUser),
    });
  });

  // Authenticated Workspace State
  app.get('/api/linkpro/state', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const today = todayKey();
    if (db.adConfig.todayDate !== today) {
      db.adConfig.todayDate = today;
      db.adConfig.todayAdShows = 0;
      saveDatabase();
    }

    const baseUrl = getRequestBaseUrl(req);
    const isAdmin = user.role === 'admin';
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const workspaceLinks = db.links.filter(
      (l) => getLinkWorkspaceEmail(l) === workspaceEmail
    );
    const visibleLinks = isAdmin ? db.links : workspaceLinks;
    const workspaceLinkIds = new Set(workspaceLinks.map((l) => l.id));

    const userRecentHits = (db.recentHits || [])
      .filter(
        (h) =>
          workspaceLinkIds.has(h.linkId) ||
          h.ownerEmail.toLowerCase() === workspaceEmail ||
          h.ownerEmail.toLowerCase() === user.email.toLowerCase()
      )
      .slice(0, 30);

    const workspaceDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    const workspaceMembers = db.users
      .filter((u) => (u.teamOwnerEmail || '').toLowerCase() === workspaceEmail)
      .map((u) => sanitizeUserForClient(u));

    res.json({
      user: sanitizeUserForClient(user),
      rotateEnabled: user.rotateEnabled !== false,
      links: visibleLinks.map((l) => serializeLinkForClient(l, baseUrl)),
      customDomains: workspaceDomains,
      teamMembers: workspaceMembers,
      analytics: computeAnalytics(workspaceLinks),
      recentHits: userRecentHits,
      adminRecentHits: isAdmin ? (db.recentHits || []).slice(0, 50) : [],
      noticeBanner: db.noticeBanner,
      healthMonitor: sanitizeHealthMonitorForClient(db.healthMonitor, isAdmin),
      brandSecurity: db.brandSecurity,
      domainAutoConnect: isAdmin ? sanitizeDomainAutoConnectForClient(db.domainAutoConnect) : undefined,
      adConfig: isAdmin
        ? db.adConfig
        : {
            enabled: db.adConfig.enabled,
            clickInterval: db.adConfig.clickInterval,
          },
      users: isAdmin ? db.users.map((u) => sanitizeUserForClient(u)) : [],
      codes: isAdmin ? db.codes : [],
    });
  });

  // Toggle Global Rotate for user workspace
  app.post('/api/linkpro/rotate-global', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: 'VIP_EXPIRED',
        error: 'Active VIP subscription required. Redeem a VIP code to unlock link controls.',
      });
      return;
    }
    user.rotateEnabled = !(user.rotateEnabled !== false);
    saveDatabase();
    res.json({ rotateEnabled: user.rotateEnabled });
  });

  // Create Single or Bulk Links
  app.post('/api/linkpro/links', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: 'VIP_EXPIRED',
        error: 'Active VIP subscription required. Please redeem a VIP code to create links.',
      });
      return;
    }
    if (!hasTeamPermission(user, 'canCreateLinks')) {
      res.status(403).json({ error: 'Your team role does not allow creating links.' });
      return;
    }
    const body = req.body as {
      genMode?: unknown;
      rawDest?: unknown;
      bulkUrls?: unknown;
      customSlug?: unknown;
      campaignTag?: unknown;
      bulkTag?: unknown;
      note?: unknown;
      routeMode?: unknown;
      qty?: unknown;
      customDomain?: unknown;
      autoRotateDomain?: unknown;
      freshSubdomainPerLink?: unknown;
      naturalBlogSlug?: unknown;
      deepNewsPath?: unknown;
      outputFormat?: unknown;
      urlWeights?: unknown;
      geoRules?: unknown;
      deviceRules?: unknown;
      blockBots?: unknown;
      fbBridgeEnabled?: unknown;
      inAppBreakout?: unknown;
      isImageCard?: unknown;
      utmConfig?: unknown;
      botRedirectUrl?: unknown;
      ogTitle?: unknown;
      ogDescription?: unknown;
      ogImage?: unknown;
    };

    const genMode = body.genMode === 'bulk' ? 'bulk' : 'single';
    const routeMode: RouteMode =
      body.routeMode === 'live_redirect_tag' ? 'live_redirect_tag' : 'live_redirect';

    let poolList: string[] = [];
    let tag = 'general';

    if (genMode === 'single') {
      poolList = parseMultiUrls(typeof body.rawDest === 'string' ? body.rawDest : '');
      if (!poolList.length) {
        res.status(400).json({ error: 'Please enter a valid Main Destination URL.' });
        return;
      }
      tag =
        typeof body.campaignTag === 'string' && body.campaignTag.trim()
          ? body.campaignTag.trim().slice(0, 40)
          : 'general';
    } else {
      const bulkRaw = typeof body.bulkUrls === 'string' ? body.bulkUrls : '';
      poolList = parseMultiUrls(bulkRaw);
      if (!poolList.length) {
        res.status(400).json({ error: 'Please paste at least one valid URL in the Multi-Link box.' });
        return;
      }
      tag =
        typeof body.bulkTag === 'string' && body.bulkTag.trim()
          ? body.bulkTag.trim().slice(0, 40)
          : 'general';
    }

    const workspaceOwner = getWorkspaceOwnerEmail(user);
    const availableDomains = getWorkspaceAndGlobalDomains(workspaceOwner);
    const nonErrorDomains = availableDomains.filter((d) => d.dnsStatus !== 'error');
    const rotationDomains = nonErrorDomains.length > 0 ? nonErrorDomains : availableDomains;
    const rawRequestedDomain =
      typeof body.customDomain === 'string' ? body.customDomain.trim() : '';
    const requestedDomain =
      rawRequestedDomain && rawRequestedDomain !== '__auto__'
        ? normalizeCustomDomain(rawRequestedDomain)
        : '';
    const autoRotateDomain =
      Boolean(body.autoRotateDomain) ||
      rawRequestedDomain === '__auto__' ||
      (!requestedDomain &&
        Boolean(db.brandSecurity?.disallowHostDomainForLinks) &&
        rotationDomains.length >= 2);
    const freshSubdomainPerLink = Boolean(body.freshSubdomainPerLink);
    const naturalBlogSlug = Boolean(body.naturalBlogSlug);
    const deepNewsPath = Boolean(body.deepNewsPath);
    const requestedOutputFormat =
      typeof body.outputFormat === 'string' && body.outputFormat.trim()
        ? sanitizeDomainLinkFormat(body.outputFormat)
        : undefined;

    let fixedDomainRecord: ServerCustomDomain | undefined;
    let resolvedDomain = '';
    if (autoRotateDomain) {
      if (!rotationDomains.length && db.brandSecurity?.disallowHostDomainForLinks) {
        res.status(400).json({
          error:
            'No Custom Domains available to auto-rotate. Add a Global Custom Domain in Admin Panel first.',
        });
        return;
      }
    } else if (requestedDomain) {
      const allowed = availableDomains.find((d) =>
        matchesCustomDomainRecord(requestedDomain, d)
      );
      if (!allowed) {
        res.status(400).json({ error: 'Selected custom domain is not available in your workspace.' });
        return;
      }
      fixedDomainRecord = allowed;
      resolvedDomain = allowed.effectiveDomain || getEffectiveDomainHost(allowed);
    } else {
      resolvedDomain = pickDefaultDomainForWorkspace(workspaceOwner);
      if (resolvedDomain) {
        fixedDomainRecord = availableDomains.find((d) =>
          matchesCustomDomainRecord(resolvedDomain, d)
        );
      }
    }

    if (!autoRotateDomain && !resolvedDomain && db.brandSecurity?.disallowHostDomainForLinks) {
      res.status(400).json({
        error:
          'Hosting domain is blocked for generated links. Admin must add a Global Custom Domain in Admin Panel first (or add one in Team & Domains).',
      });
      return;
    }

    const urlWeights = sanitizeUrlWeights(body.urlWeights, poolList);
    const geoRules: GeoRedirectRule[] = sanitizeGeoRules(body.geoRules);
    const deviceRules: DeviceRedirectRules = sanitizeDeviceRules(body.deviceRules);
    const blockBots = body.blockBots === undefined ? true : Boolean(body.blockBots);
    const fbBridgeEnabled =
      body.fbBridgeEnabled === undefined ? false : Boolean(body.fbBridgeEnabled);
    const inAppBreakout = Boolean(body.inAppBreakout);
    const utmConfig = sanitizeUtmConfig(body.utmConfig);
    const botRedirectUrl =
      typeof body.botRedirectUrl === 'string' ? normalizeUrl(body.botRedirectUrl) : '';
    const ogTitle =
      typeof body.ogTitle === 'string' ? body.ogTitle.trim().slice(0, 100) : '';
    const ogDescription =
      typeof body.ogDescription === 'string' ? body.ogDescription.trim().slice(0, 220) : '';
    const ogImage = sanitizeOgImageInput(body.ogImage);
    const isImageCard = Boolean(body.isImageCard) || Boolean(ogImage);

    const customSlugRaw =
      typeof body.customSlug === 'string' ? sanitizeSlugPath(body.customSlug) : '';
    const noteVal = typeof body.note === 'string' ? body.note.trim().slice(0, 160) : '';
    const parsedQty = Math.min(50, Math.max(1, Number.parseInt(String(body.qty ?? 1), 10) || 1));
    const countToCreate = genMode === 'bulk' ? 1 : parsedQty;

    const allUrlsToVerify = Array.from(
      new Set([
        ...poolList,
        ...geoRules.map((r) => r.url),
        ...(Object.values(deviceRules).filter(Boolean) as string[]),
      ])
    );

    // Immediately verify URL pool + targeting rule health so any already-broken URLs are flagged
    const initialHealth = await checkUrlsHealthBatch(allUrlsToVerify, 10);
    const initialBroken = allUrlsToVerify.filter((u) => initialHealth[u]?.status === 'broken');
    const healthyPool = poolList.filter((u) => initialHealth[u]?.status !== 'broken');
    const activePool = healthyPool.length > 0 ? healthyPool : poolList;

    const now = Date.now();
    const today = todayKey();
    const rotateOn = user.rotateEnabled !== false;
    const created: ServerLink[] = [];
    const domainStartOffset =
      autoRotateDomain && rotationDomains.length > 0
        ? Math.max(0, Number(db.domainRotationIndex || 0)) % rotationDomains.length
        : 0;
    const formatStartOffset = Math.max(0, Number(db.formatRotationIndex || 0));
    let formatRotatedCount = 0;

    for (let i = 0; i < countToCreate; i++) {
      const baseDesired =
        countToCreate === 1 && customSlugRaw
          ? customSlugRaw
          : customSlugRaw
          ? `${customSlugRaw}-${randId(4)}`
          : deepNewsPath
          ? generateDeepNewsPathSlug()
          : naturalBlogSlug
          ? generateNaturalBlogSlug()
          : randId(7);
      const slug = buildUniqueSlug(baseDesired);
      const mainTarget = resolveMainHitUrl(activePool, routeMode, slug, i, rotateOn);

      let chosenDomainObj = fixedDomainRecord;
      if (autoRotateDomain && rotationDomains.length > 0) {
        chosenDomainObj =
          rotationDomains[(domainStartOffset + i) % rotationDomains.length];
      }

      let itemDomainHost = resolvedDomain;
      if (chosenDomainObj) {
        itemDomainHost = freshSubdomainPerLink
          ? allocateFreshLinkSubdomainHost(chosenDomainObj)
          : getEffectiveDomainHost(chosenDomainObj);
      }

      const effectiveImgFmt =
        isImageCard && (!requestedOutputFormat || requestedOutputFormat === 'auto_mix')
          ? 'direct'
          : requestedOutputFormat;
      const baseFmt = effectiveImgFmt || chosenDomainObj?.linkFormat || 'direct';
      let assignedLinkFormat: DomainLinkFormat | undefined = effectiveImgFmt;
      if (baseFmt === 'auto_mix') {
        assignedLinkFormat = pickAutoMixConcreteFormat(
          formatStartOffset + formatRotatedCount,
          Boolean(chosenDomainObj?.customPrefix)
        );
        formatRotatedCount += 1;
      }
      const resolvedCreatedFormat = assignedLinkFormat || baseFmt;
      const allowItemImage =
        doesLinkFormatSupportCustomImage(baseFmt) &&
        doesLinkFormatSupportCustomImage(resolvedCreatedFormat);
      const itemIsImageCard = allowItemImage ? isImageCard : false;
      const itemOgTitle = allowItemImage ? ogTitle : '';
      const itemOgDescription = allowItemImage ? ogDescription : '';
      const itemOgImage = allowItemImage ? ogImage : '';

      const newLink: ServerLink = {
        id: `lnk_${now}_${i}_${randId(4)}`,
        userEmail: user.email,
        userName: user.name,
        workspaceOwner,
        customDomain: itemDomainHost,
        ...(assignedLinkFormat ? { linkFormat: assignedLinkFormat } : {}),
        shortKey: slug,
        queryTag: randId(6),
        routeMode,
        urlPool: poolList,
        urlWeights,
        urlClickStats: {},
        rotateItem: true,
        destinationUrl: mainTarget,
        campaignTag: tag,
        note: noteVal,
        status: 'ACTIVE',
        clicks: 0,
        todayClicks: 0,
        userTodayDate: today,
        adminClicks: 0,
        adminTodayShows: 0,
        adminTodayDate: today,
        cycleCounter: 0,
        lastCountry: null,
        geoRules,
        deviceRules,
        blockBots,
        fbBridgeEnabled,
        inAppBreakout,
        isImageCard: itemIsImageCard,
        ...(utmConfig ? { utmConfig } : {}),
        botRedirectUrl,
        ogTitle: itemOgTitle,
        ogDescription: itemOgDescription,
        ogImage: itemOgImage,
        botsBlocked: 0,
        brokenUrls: [...initialBroken],
        urlHealth: { ...initialHealth },
        lastHealthCheckAt: now,
        createdAt: now + i,
      };
      created.push(newLink);
    }

    if (autoRotateDomain && rotationDomains.length > 0) {
      db.domainRotationIndex = (domainStartOffset + countToCreate) % rotationDomains.length;
    }
    if (formatRotatedCount > 0) {
      db.formatRotationIndex = formatStartOffset + formatRotatedCount;
    }

    db.links = [...created, ...db.links];
    saveDatabase();

    const baseUrl = getRequestBaseUrl(req);
    res.status(201).json({
      created: created.map((l) => serializeLinkForClient(l, baseUrl)),
      brokenCount: initialBroken.length,
    });
  });

  // Bulk Check Health for all user workspace links
  app.post('/api/linkpro/links/check-all-health', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const targetLinks = db.links.filter(
      (l) => getLinkWorkspaceEmail(l) === workspaceEmail
    );
    const allUrls = new Set<string>();
    for (const l of targetLinks) {
      for (const u of collectAllLinkUrls(l)) {
        if (u) allUrls.add(u);
      }
    }

    const healthResults = await checkUrlsHealthBatch(Array.from(allUrls), 10);
    const now = Date.now();
    let totalBrokenLinks = 0;
    let totalBrokenUrls = 0;

    for (const link of targetLinks) {
      const pool =
        Array.isArray(link.urlPool) && link.urlPool.length > 0
          ? link.urlPool
          : [link.destinationUrl];
      const allLinkUrls = collectAllLinkUrls(link);
      const nextHealth: Record<string, UrlHealthStatus> = {};
      const nextBroken: string[] = [];
      let firstHealthy = '';
      for (const u of allLinkUrls) {
        const st = healthResults[u];
        if (st) {
          nextHealth[u] = st;
          if (st.status === 'broken') {
            nextBroken.push(u);
          } else if (!firstHealthy && pool.includes(u)) {
            firstHealthy = u;
          }
        }
      }
      link.urlHealth = nextHealth;
      link.brokenUrls = nextBroken;
      link.lastHealthCheckAt = now;
      if (firstHealthy) {
        link.destinationUrl = resolveMainHitUrl(
          [firstHealthy],
          link.routeMode || 'live_redirect',
          link.shortKey,
          link.clicks || 0,
          false
        );
      }
      if (nextBroken.length > 0) {
        totalBrokenLinks += 1;
        totalBrokenUrls += nextBroken.length;
      }
    }

    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({
      checkedLinks: targetLinks.length,
      checkedUrls: allUrls.size,
      totalBrokenLinks,
      totalBrokenUrls,
      links: targetLinks.map((l) => serializeLinkForClient(l, baseUrl)),
    });
  });

  // Hit Main Destination Link from Dashboard
  app.post('/api/linkpro/links/:id/hit', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    if (user.role !== 'admin' && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const hitResult = await recordLinkHit(link, req);
    const baseUrl = getRequestBaseUrl(req);
    res.json({
      ...hitResult,
      link: serializeLinkForClient(link, baseUrl),
    });
  });

  // On-demand Health Check for all URLs in a Link Pool & Rules
  app.post('/api/linkpro/links/:id/check-health', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    if (user.role !== 'admin' && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const pool =
      Array.isArray(link.urlPool) && link.urlPool.length > 0
        ? link.urlPool
        : [link.destinationUrl];
    const allLinkUrls = collectAllLinkUrls(link);

    const batchResults = await checkUrlsHealthBatch(allLinkUrls, 10);
    const nextHealth: Record<string, UrlHealthStatus> = {};
    const nextBroken: string[] = [];
    let firstHealthy = '';

    for (const url of allLinkUrls) {
      const status = batchResults[url];
      if (!status) continue;
      nextHealth[url] = status;
      if (status.status === 'broken') {
        nextBroken.push(url);
      } else if (!firstHealthy && pool.includes(url)) {
        firstHealthy = url;
      }
    }

    link.urlHealth = nextHealth;
    link.brokenUrls = nextBroken;
    link.lastHealthCheckAt = Date.now();
    if (firstHealthy) {
      link.destinationUrl = resolveMainHitUrl(
        [firstHealthy],
        link.routeMode || 'live_redirect',
        link.shortKey,
        link.clicks || 0,
        false
      );
    }

    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({
      checkedCount: allLinkUrls.length,
      brokenCount: nextBroken.length,
      link: serializeLinkForClient(link, baseUrl),
    });
  });

  // Toggle single link rotate
  app.post('/api/linkpro/links/:id/toggle-rotate', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: 'VIP_EXPIRED',
        error: 'Active VIP subscription required. Redeem a VIP code to modify link rotation.',
      });
      return;
    }
    if (!hasTeamPermission(user, 'canEditLinks')) {
      res.status(403).json({ error: 'Your team role does not allow editing links.' });
      return;
    }
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    if (user.role !== 'admin' && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    link.rotateItem = !(link.rotateItem !== false);
    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({ link: serializeLinkForClient(link, baseUrl) });
  });

  // Edit link (including deleting/replacing broken URLs, A/B weights, custom domain, and Geo/Device/Bot rules)
  app.patch('/api/linkpro/links/:id', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: 'VIP_EXPIRED',
        error: 'Active VIP subscription required. Please redeem a VIP code to edit links.',
      });
      return;
    }
    if (!hasTeamPermission(user, 'canEditLinks')) {
      res.status(403).json({ error: 'Your team role does not allow editing links.' });
      return;
    }
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    if (user.role !== 'admin' && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const body = req.body as {
      routeMode?: unknown;
      rawDest?: unknown;
      rotateItem?: unknown;
      campaignTag?: unknown;
      note?: unknown;
      customDomain?: unknown;
      urlWeights?: unknown;
      geoRules?: unknown;
      deviceRules?: unknown;
      blockBots?: unknown;
      fbBridgeEnabled?: unknown;
      inAppBreakout?: unknown;
      isImageCard?: unknown;
      utmConfig?: unknown;
      botRedirectUrl?: unknown;
      ogTitle?: unknown;
      ogDescription?: unknown;
      ogImage?: unknown;
    };

    const pool = parseMultiUrls(typeof body.rawDest === 'string' ? body.rawDest : '');
    if (!pool.length) {
      res.status(400).json({ error: 'Enter at least one valid URL.' });
      return;
    }

    const nextMode: RouteMode =
      body.routeMode === 'live_redirect_tag' ? 'live_redirect_tag' : 'live_redirect';
    const nextRot = Boolean(body.rotateItem);
    const rotateOn = user.rotateEnabled !== false && nextRot;

    const workspaceOwner = getLinkWorkspaceEmail(link);
    let nextCustomDomain = link.customDomain || '';
    if (body.customDomain !== undefined) {
      const requested =
        typeof body.customDomain === 'string' ? normalizeCustomDomain(body.customDomain) : '';
      if (!requested) {
        if (db.brandSecurity?.disallowHostDomainForLinks) {
          const fallbackDom = pickDefaultDomainForWorkspace(workspaceOwner);
          if (!fallbackDom) {
            res.status(400).json({
              error: 'Hosting domain is blocked for generated links. Please select a Custom Domain.',
            });
            return;
          }
          nextCustomDomain = fallbackDom;
        } else {
          nextCustomDomain = '';
        }
      } else if (
        link.customDomain &&
        normalizeCustomDomain(link.customDomain).toLowerCase() === requested.toLowerCase()
      ) {
        nextCustomDomain = normalizeCustomDomain(link.customDomain);
      } else {
        const allowed = getWorkspaceAndGlobalDomains(workspaceOwner).find((d) =>
          matchesCustomDomainRecord(requested, d)
        );
        if (!allowed) {
          res.status(400).json({ error: 'Selected custom domain is not available in this workspace.' });
          return;
        }
        nextCustomDomain = allowed.effectiveDomain || getEffectiveDomainHost(allowed);
      }
    } else if (!nextCustomDomain && db.brandSecurity?.disallowHostDomainForLinks) {
      nextCustomDomain = pickDefaultDomainForWorkspace(workspaceOwner);
    }

    const nextUrlWeights =
      body.urlWeights !== undefined
        ? sanitizeUrlWeights(body.urlWeights, pool)
        : sanitizeUrlWeights(link.urlWeights, pool);

    const nextGeoRules =
      body.geoRules !== undefined ? sanitizeGeoRules(body.geoRules) : link.geoRules || [];
    const nextDeviceRules =
      body.deviceRules !== undefined
        ? sanitizeDeviceRules(body.deviceRules)
        : link.deviceRules || {};
    const nextBlockBots =
      body.blockBots !== undefined ? Boolean(body.blockBots) : Boolean(link.blockBots);
    const nextFbBridge =
      body.fbBridgeEnabled !== undefined
        ? Boolean(body.fbBridgeEnabled)
        : Boolean(link.fbBridgeEnabled);
    const nextInAppBreakout =
      body.inAppBreakout !== undefined
        ? Boolean(body.inAppBreakout)
        : Boolean(link.inAppBreakout);
    const nextUtmConfig =
      body.utmConfig !== undefined ? sanitizeUtmConfig(body.utmConfig) : link.utmConfig;
    const nextBotRedirectUrl =
      body.botRedirectUrl !== undefined
        ? normalizeUrl(typeof body.botRedirectUrl === 'string' ? body.botRedirectUrl : '')
        : link.botRedirectUrl || '';
    const editDomRec = getWorkspaceAndGlobalDomains(workspaceOwner).find((d) =>
      matchesCustomDomainRecord(nextCustomDomain, d)
    );
    const editResolvedFmt = link.linkFormat || editDomRec?.linkFormat || 'direct';
    const allowEditImage = doesLinkFormatSupportCustomImage(editResolvedFmt);
    const nextOgTitle = allowEditImage
      ? body.ogTitle !== undefined
        ? typeof body.ogTitle === 'string'
          ? body.ogTitle.trim().slice(0, 100)
          : ''
        : link.ogTitle || ''
      : '';
    const nextOgDescription = allowEditImage
      ? body.ogDescription !== undefined
        ? typeof body.ogDescription === 'string'
          ? body.ogDescription.trim().slice(0, 220)
          : ''
        : link.ogDescription || ''
      : '';
    const nextOgImage = allowEditImage
      ? body.ogImage !== undefined
        ? sanitizeOgImageInput(body.ogImage)
        : link.ogImage || ''
      : '';
    const nextIsImageCard = allowEditImage
      ? body.isImageCard !== undefined
        ? Boolean(body.isImageCard)
        : Boolean(nextOgImage)
      : false;

    const allUrlsToVerify = Array.from(
      new Set([
        ...pool,
        ...nextGeoRules.map((r) => r.url),
        ...(Object.values(nextDeviceRules).filter(Boolean) as string[]),
      ])
    );

    const prevHealth = link.urlHealth && typeof link.urlHealth === 'object' ? link.urlHealth : {};
    const now = Date.now();
    const urlsToVerify = allUrlsToVerify.filter(
      (u) =>
        !prevHealth[u] ||
        prevHealth[u].status === 'broken' ||
        now - (prevHealth[u].checkedAt || 0) > 60000
    );
    const freshResults = urlsToVerify.length ? await checkUrlsHealthBatch(urlsToVerify, 10) : {};

    const nextHealth: Record<string, UrlHealthStatus> = {};
    const nextBroken: string[] = [];
    for (const u of allUrlsToVerify) {
      const status = freshResults[u] || prevHealth[u];
      if (status) {
        nextHealth[u] = status;
        if (status.status === 'broken') {
          nextBroken.push(u);
        }
      }
    }

    const healthyPool = pool.filter((u) => !nextBroken.includes(u));
    const targetPool = healthyPool.length > 0 ? healthyPool : pool;
    const mainTarget = resolveMainHitUrl(
      targetPool,
      nextMode,
      link.shortKey,
      link.clicks || 0,
      rotateOn
    );

    link.routeMode = nextMode;
    link.urlPool = pool;
    link.urlWeights = nextUrlWeights;
    link.customDomain = nextCustomDomain;
    link.rotateItem = nextRot;
    link.geoRules = nextGeoRules;
    link.deviceRules = nextDeviceRules;
    link.blockBots = nextBlockBots;
    link.fbBridgeEnabled = nextFbBridge;
    link.inAppBreakout = nextInAppBreakout;
    link.isImageCard = nextIsImageCard;
    if (nextIsImageCard && link.linkFormat && !doesLinkFormatSupportCustomImage(link.linkFormat)) {
      link.linkFormat = 'direct';
    }
    link.utmConfig = nextUtmConfig;
    link.botRedirectUrl = nextBotRedirectUrl;
    link.ogTitle = nextOgTitle;
    link.ogDescription = nextOgDescription;
    link.ogImage = nextOgImage;
    link.brokenUrls = nextBroken;
    link.urlHealth = nextHealth;
    link.lastHealthCheckAt = now;
    link.destinationUrl = mainTarget;
    link.campaignTag =
      typeof body.campaignTag === 'string' && body.campaignTag.trim()
        ? body.campaignTag.trim().slice(0, 40)
        : 'general';
    link.note = typeof body.note === 'string' ? body.note.trim().slice(0, 160) : '';

    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({ link: serializeLinkForClient(link, baseUrl) });
  });

  // Delete link
  app.delete('/api/linkpro/links/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!hasTeamPermission(user, 'canDeleteLinks')) {
      res.status(403).json({ error: 'Your team role does not allow deleting links.' });
      return;
    }
    const idx = db.links.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    const link = db.links[idx];
    if (user.role !== 'admin' && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    db.links.splice(idx, 1);
    saveDatabase(db, { allowShrinkBackup: true });
    res.json({ ok: true });
  });

  // Team Management: Add Team Member
  app.post('/api/linkpro/team/members', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({ code: 'VIP_EXPIRED', error: 'VIP access required to add team members.' });
      return;
    }
    if (!canManageTeam(user)) {
      res.status(403).json({ error: 'Only the workspace owner or manager can add team members.' });
      return;
    }

    const body = req.body as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
      teamRole?: unknown;
      teamPermissions?: Partial<TeamPermissions>;
    };
    if (typeof body.email !== 'string' || typeof body.password !== 'string') {
      res.status(400).json({ error: 'Member login/email and password are required.' });
      return;
    }
    const idVal = body.email.trim().toLowerCase().slice(0, 120);
    if (!idVal || !body.password || body.password.length < 3 || body.password.length > 120) {
      res.status(400).json({ error: 'Valid login/email and password (3-120 chars) required.' });
      return;
    }
    if (db.users.some((u) => u.email.toLowerCase() === idVal)) {
      res.status(409).json({ error: 'An account with this login/email already exists.' });
      return;
    }

    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const ownerUser = db.users.find((u) => u.email.toLowerCase() === workspaceEmail) || user;
    const roleChoice: TeamRole = body.teamRole === 'manager' ? 'manager' : 'member';
    const permsInput = body.teamPermissions && typeof body.teamPermissions === 'object' ? body.teamPermissions : {};
    const teamPermissions: TeamPermissions = {
      canCreateLinks: permsInput.canCreateLinks !== false,
      canEditLinks: permsInput.canEditLinks !== false,
      canDeleteLinks: Boolean(permsInput.canDeleteLinks),
      canManageDomains: Boolean(permsInput.canManageDomains),
    };

    const now = Date.now();
    const cleanName =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 60)
        : idVal.split('@')[0] || idVal;

    const newMember: ServerUser = {
      id: `usr_${now}_${randId(4)}`,
      email: idVal,
      passwordHash: hashPassword(body.password),
      name: cleanName,
      role: 'user',
      planName: `Team (${ownerUser.planName})`,
      planExpiresAt: ownerUser.planExpiresAt,
      createdAt: now,
      isBanned: false,
      sessionToken: randToken(),
      rotateEnabled: ownerUser.rotateEnabled !== false,
      teamOwnerEmail: workspaceEmail,
      teamRole: roleChoice,
      teamPermissions,
    };

    db.users.unshift(newMember);
    saveDatabase();

    const teamMembers = db.users
      .filter((u) => (u.teamOwnerEmail || '').toLowerCase() === workspaceEmail)
      .map((u) => sanitizeUserForClient(u));
    res.status(201).json({ member: sanitizeUserForClient(newMember), teamMembers });
  });

  // Team Management: Update Team Member permissions, password, role, or ban
  app.patch('/api/linkpro/team/members/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!canManageTeam(user)) {
      res.status(403).json({ error: 'Only the workspace owner or manager can update team members.' });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const member = db.users.find(
      (u) => u.id === req.params.id && (u.teamOwnerEmail || '').toLowerCase() === workspaceEmail
    );
    if (!member) {
      res.status(404).json({ error: 'Team member not found in this workspace.' });
      return;
    }

    const body = req.body as {
      name?: unknown;
      password?: unknown;
      teamRole?: unknown;
      teamPermissions?: Partial<TeamPermissions>;
      isBanned?: unknown;
    };

    if (typeof body.name === 'string' && body.name.trim()) {
      member.name = body.name.trim().slice(0, 60);
    }
    if (typeof body.password === 'string' && body.password.trim()) {
      if (body.password.length < 3 || body.password.length > 120) {
        res.status(400).json({ error: 'Password must be 3-120 characters.' });
        return;
      }
      member.passwordHash = hashPassword(body.password);
      member.sessionToken = null;
    }
    if (body.teamRole === 'manager' || body.teamRole === 'member') {
      member.teamRole = body.teamRole;
    }
    if (body.teamPermissions && typeof body.teamPermissions === 'object') {
      const cur = sanitizeUserForClient(member).teamPermissions;
      member.teamPermissions = {
        canCreateLinks:
          body.teamPermissions.canCreateLinks !== undefined
            ? Boolean(body.teamPermissions.canCreateLinks)
            : cur.canCreateLinks,
        canEditLinks:
          body.teamPermissions.canEditLinks !== undefined
            ? Boolean(body.teamPermissions.canEditLinks)
            : cur.canEditLinks,
        canDeleteLinks:
          body.teamPermissions.canDeleteLinks !== undefined
            ? Boolean(body.teamPermissions.canDeleteLinks)
            : cur.canDeleteLinks,
        canManageDomains:
          body.teamPermissions.canManageDomains !== undefined
            ? Boolean(body.teamPermissions.canManageDomains)
            : cur.canManageDomains,
      };
    }
    if (typeof body.isBanned === 'boolean') {
      member.isBanned = body.isBanned;
      if (member.isBanned) {
        member.banReason = 'Disabled by Workspace Owner.';
        member.sessionToken = null;
      } else {
        member.banReason = '';
      }
    }

    saveDatabase();
    const teamMembers = db.users
      .filter((u) => (u.teamOwnerEmail || '').toLowerCase() === workspaceEmail)
      .map((u) => sanitizeUserForClient(u));
    res.json({ member: sanitizeUserForClient(member), teamMembers });
  });

  // Team Management: Remove Team Member (keeps workspace links intact)
  app.delete('/api/linkpro/team/members/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!canManageTeam(user)) {
      res.status(403).json({ error: 'Only the workspace owner or manager can remove team members.' });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const idx = db.users.findIndex(
      (u) => u.id === req.params.id && (u.teamOwnerEmail || '').toLowerCase() === workspaceEmail
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Team member not found.' });
      return;
    }
    db.users.splice(idx, 1);
    saveDatabase(db, { allowShrinkBackup: true });
    const teamMembers = db.users
      .filter((u) => (u.teamOwnerEmail || '').toLowerCase() === workspaceEmail)
      .map((u) => sanitizeUserForClient(u));
    res.json({ ok: true, teamMembers });
  });

  // Custom Domains: Add shared workspace domain
  app.post('/api/linkpro/domains', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({ code: 'VIP_EXPIRED', error: 'VIP pass required to add custom domains.' });
      return;
    }
    if (!hasTeamPermission(user, 'canManageDomains')) {
      res.status(403).json({ error: 'Your team role does not allow managing custom domains.' });
      return;
    }

    const body = req.body as {
      domain?: unknown;
      isDefault?: unknown;
      linkFormat?: unknown;
      customPrefix?: unknown;
      appendQueryTag?: unknown;
    };
    const requestedFormat: DomainLinkFormat =
      body.linkFormat !== undefined ? sanitizeDomainLinkFormat(body.linkFormat) : 'direct';
    const parsedDomain = parseDomainSubmission(
      typeof body.domain === 'string' ? body.domain : '',
      requestedFormat,
      typeof body.customPrefix === 'string' ? body.customPrefix : '',
      typeof body.appendQueryTag === 'boolean' ? body.appendQueryTag : undefined
    );
    const cleanDomain = parsedDomain.domain;
    if (!cleanDomain) {
      res.status(400).json({
        error: 'Please enter a valid domain or formatted link (e.g. urlshorty.app or https://translate.google.com/translate?u=https://urlshorty.app).',
      });
      return;
    }

    if (!Array.isArray(db.customDomains)) db.customDomains = [];
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const existing = db.customDomains.find(
      (d) => d.domain.toLowerCase() === cleanDomain.toLowerCase()
    );
    if (existing) {
      res.status(409).json({
        error:
          existing.workspaceOwner.toLowerCase() === workspaceEmail
            ? 'This custom domain is already added to your workspace.'
            : 'This custom domain is already registered by another workspace.',
      });
      return;
    }

    const dnsResult = await probeDomainDns(cleanDomain, extractRequestHostname(req));
    const workspaceExisting = db.customDomains.filter(
      (d) => d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    const shouldBeDefault = Boolean(body.isDefault) || workspaceExisting.length === 0;
    if (shouldBeDefault) {
      for (const d of workspaceExisting) d.isDefault = false;
    }

    const now = Date.now();
    const newDomain: ServerCustomDomain = {
      id: `dom_${now}_${randId(4)}`,
      domain: cleanDomain,
      workspaceOwner: workspaceEmail,
      addedByEmail: user.email,
      addedByName: user.name,
      isDefault: shouldBeDefault,
      linkFormat: parsedDomain.linkFormat,
      customPrefix: parsedDomain.customPrefix,
      appendQueryTag: parsedDomain.appendQueryTag,
      dnsStatus: dnsResult.dnsStatus,
      dnsDetail: dnsResult.dnsDetail,
      lastCheckedAt: now,
      createdAt: now,
    };

    db.customDomains.unshift(newDomain);
    saveDatabase();

    const customDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    res.status(201).json({ domain: serializeCustomDomainForClient(newDomain), customDomains });
  });

  // Custom Domains: Update Link Format & Query Tag settings
  app.patch('/api/linkpro/domains/:id/format', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!hasTeamPermission(user, 'canManageDomains')) {
      res.status(403).json({ error: 'Your team role does not allow managing custom domains.' });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    if (!target) {
      res.status(404).json({ error: 'Custom domain not found.' });
      return;
    }
    const body = req.body as {
      linkFormat?: unknown;
      customPrefix?: unknown;
      appendQueryTag?: unknown;
    };
    if (body.linkFormat !== undefined) {
      target.linkFormat = sanitizeDomainLinkFormat(body.linkFormat);
    }
    if (typeof body.customPrefix === 'string') {
      target.customPrefix = sanitizeCustomPrefix(body.customPrefix);
    }
    if (typeof body.appendQueryTag === 'boolean') {
      target.appendQueryTag = body.appendQueryTag;
    }
    saveDatabase();
    const customDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    res.json({ domain: serializeCustomDomainForClient(target), customDomains });
  });

  // Custom Domains: Set Default
  app.post('/api/linkpro/domains/:id/default', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!hasTeamPermission(user, 'canManageDomains')) {
      res.status(403).json({ error: 'Your team role does not allow managing custom domains.' });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    if (!target) {
      res.status(404).json({ error: 'Custom domain not found.' });
      return;
    }
    for (const d of db.customDomains) {
      if (d.workspaceOwner.toLowerCase() === workspaceEmail) {
        d.isDefault = d.id === target.id;
      }
    }
    saveDatabase();
    const customDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    res.json({ domain: serializeCustomDomainForClient(target), customDomains });
  });

  // Custom Domains: Verify DNS live
  app.post('/api/linkpro/domains/:id/verify', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    if (!target) {
      res.status(404).json({ error: 'Custom domain not found.' });
      return;
    }
    const dnsResult = await probeDomainDns(target.domain, extractRequestHostname(req));
    target.dnsStatus = dnsResult.dnsStatus;
    target.dnsDetail = dnsResult.dnsDetail;
    target.lastCheckedAt = Date.now();
    saveDatabase();
    const customDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    res.json({ domain: serializeCustomDomainForClient(target), customDomains });
  });

  // Custom Domains: Delete
  app.delete('/api/linkpro/domains/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!hasTeamPermission(user, 'canManageDomains')) {
      res.status(403).json({ error: 'Your team role does not allow managing custom domains.' });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const idx = (db.customDomains || []).findIndex(
      (d) => d.id === req.params.id && d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Custom domain not found.' });
      return;
    }
    const removed = db.customDomains[idx];
    db.customDomains.splice(idx, 1);

    // Clear removed customDomain from workspace links so they cleanly fall back to server domain
    for (const lnk of db.links) {
      if (
        getLinkWorkspaceEmail(lnk) === workspaceEmail &&
        lnk.customDomain &&
        matchesCustomDomainRecord(lnk.customDomain, removed)
      ) {
        lnk.customDomain = '';
      }
    }
    if (removed.isDefault) {
      const nextDom = db.customDomains.find(
        (d) => d.workspaceOwner.toLowerCase() === workspaceEmail
      );
      if (nextDom) nextDom.isDefault = true;
    }

    saveDatabase(db, { allowShrinkBackup: true });
    const customDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    res.json({ ok: true, customDomains });
  });

  // Brand Security: Hide dashboard on custom domains & disallow hosting domain in links
  app.post('/api/linkpro/brand-security', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'admin' && !canManageTeam(user) && !hasTeamPermission(user, 'canManageDomains')) {
      res.status(403).json({ error: 'Only workspace owners, managers, or admins can update Brand Security.' });
      return;
    }
    const body = req.body as {
      hideDashboardOnCustomDomains?: unknown;
      rootAction?: unknown;
      rootRedirectUrl?: unknown;
      disallowHostDomainForLinks?: unknown;
    };
    const nextHide =
      typeof body.hideDashboardOnCustomDomains === 'boolean'
        ? body.hideDashboardOnCustomDomains
        : db.brandSecurity.hideDashboardOnCustomDomains;
    const nextAction = body.rootAction === 'redirect' ? 'redirect' : 'blank';
    const nextUrl =
      typeof body.rootRedirectUrl === 'string'
        ? normalizeUrl(body.rootRedirectUrl)
        : db.brandSecurity.rootRedirectUrl;
    const nextDisallowHost =
      user.role === 'admin' && typeof body.disallowHostDomainForLinks === 'boolean'
        ? body.disallowHostDomainForLinks
        : db.brandSecurity.disallowHostDomainForLinks !== false;

    if (nextAction === 'redirect' && !nextUrl) {
      res.status(400).json({ error: 'Please enter a valid safe Redirect URL when Root Action is set to Redirect.' });
      return;
    }

    db.brandSecurity = {
      hideDashboardOnCustomDomains: nextHide,
      rootAction: nextAction,
      rootRedirectUrl: nextUrl,
      disallowHostDomainForLinks: nextDisallowHost,
    };
    saveDatabase();
    res.json({ brandSecurity: db.brandSecurity });
  });

  // Admin: Save & Verify Domain Auto-Connect Provider (Vercel / Cloudflare)
  app.post('/api/linkpro/admin/domain-autoconnect', requireAdmin, async (req: AuthedRequest, res) => {
    const body = req.body as {
      provider?: unknown;
      originUrl?: unknown;
      cloudflareApiToken?: unknown;
      cloudflareAccountId?: unknown;
      clearCloudflareToken?: unknown;
      vercelApiToken?: unknown;
      vercelTeamId?: unknown;
      vercelProjectName?: unknown;
      clearVercelToken?: unknown;
    };

    const nextProvider: DomainAutoConnectProvider =
      body.provider === 'cloudflare' || body.provider === 'vercel' ? body.provider : 'none';
    db.domainAutoConnect.provider = nextProvider;

    if (typeof body.originUrl === 'string') {
      const cleanOrig = body.originUrl.trim() ? normalizeUrl(body.originUrl) : '';
      if (body.originUrl.trim() && !cleanOrig) {
        res.status(400).json({ error: 'Please enter a valid Origin Hosting URL (e.g. https://link.hoopa.shop).' });
        return;
      }
      db.domainAutoConnect.originUrl = cleanOrig;
    }

    if (body.clearCloudflareToken) {
      db.domainAutoConnect.cloudflareApiToken = '';
    } else if (typeof body.cloudflareApiToken === 'string' && body.cloudflareApiToken.trim()) {
      db.domainAutoConnect.cloudflareApiToken = body.cloudflareApiToken.trim().slice(0, 200);
    }
    if (typeof body.cloudflareAccountId === 'string') {
      db.domainAutoConnect.cloudflareAccountId = body.cloudflareAccountId.trim().slice(0, 80);
    }

    if (body.clearVercelToken) {
      db.domainAutoConnect.vercelApiToken = '';
    } else if (typeof body.vercelApiToken === 'string' && body.vercelApiToken.trim()) {
      db.domainAutoConnect.vercelApiToken = body.vercelApiToken.trim().slice(0, 200);
    }
    if (typeof body.vercelTeamId === 'string') {
      db.domainAutoConnect.vercelTeamId = body.vercelTeamId.trim().slice(0, 80);
    }
    if (typeof body.vercelProjectName === 'string' && body.vercelProjectName.trim()) {
      db.domainAutoConnect.vercelProjectName = body.vercelProjectName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .slice(0, 64);
    }

    try {
      const check = await verifyAndSetupProvider(db.domainAutoConnect, getRequestBaseUrl(req));
      saveDatabase();
      if (!check.ok) {
        res.status(400).json({
          error: check.message,
          domainAutoConnect: sanitizeDomainAutoConnectForClient(db.domainAutoConnect),
        });
        return;
      }
      res.json({
        ok: true,
        message: check.message,
        domainAutoConnect: sanitizeDomainAutoConnectForClient(db.domainAutoConnect),
      });
    } catch (err) {
      saveDatabase();
      const msg = err instanceof Error ? err.message : 'Failed verifying provider credentials.';
      db.domainAutoConnect.lastStatusMessage = msg;
      saveDatabase();
      res.status(400).json({
        error: msg,
        domainAutoConnect: sanitizeDomainAutoConnectForClient(db.domainAutoConnect),
      });
    }
  });

  // Admin: Add Global Custom Domain (usable by ALL users)
  app.post('/api/linkpro/admin/domains', requireAdmin, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const body = req.body as {
      domain?: unknown;
      isDefault?: unknown;
      dailySubdomainEnabled?: unknown;
      linkFormat?: unknown;
      customPrefix?: unknown;
      appendQueryTag?: unknown;
    };
    const requestedFormat: DomainLinkFormat =
      body.linkFormat !== undefined ? sanitizeDomainLinkFormat(body.linkFormat) : 'direct';
    const parsedDomain = parseDomainSubmission(
      typeof body.domain === 'string' ? body.domain : '',
      requestedFormat,
      typeof body.customPrefix === 'string' ? body.customPrefix : '',
      typeof body.appendQueryTag === 'boolean' ? body.appendQueryTag : undefined
    );
    const cleanDomain = parsedDomain.domain;
    if (!cleanDomain) {
      res.status(400).json({
        error: 'Please enter a valid domain or formatted URL (e.g. urlshorty.app or https://translate.google.com/translate?u=https://urlshorty.app).',
      });
      return;
    }

    if (!Array.isArray(db.customDomains)) db.customDomains = [];
    const existing = db.customDomains.find(
      (d) => d.domain.toLowerCase() === cleanDomain.toLowerCase()
    );
    if (existing) {
      res.status(409).json({
        error: isGlobalCustomDomain(existing)
          ? 'This global custom domain is already added.'
          : 'This domain is already registered in a workspace.',
      });
      return;
    }

    const dailyEnabled =
      body.dailySubdomainEnabled === true &&
      !isPlatformSubdomainHost(cleanDomain) &&
      !isAlreadySubdomainHost(cleanDomain);
    const dnsResult = await probeDomainDns(
      cleanDomain,
      extractRequestHostname(req),
      dailyEnabled
    );
    const existingGlobals = db.customDomains.filter((d) => isGlobalCustomDomain(d));
    const shouldBeDefault = Boolean(body.isDefault) || existingGlobals.length === 0;
    if (shouldBeDefault) {
      for (const d of existingGlobals) d.isDefault = false;
    }

    const now = Date.now();
    const newDomain: ServerCustomDomain = {
      id: `gdom_${now}_${randId(4)}`,
      domain: cleanDomain,
      workspaceOwner: '__global__',
      addedByEmail: user.email,
      addedByName: user.name,
      isDefault: shouldBeDefault,
      isGlobal: true,
      dailySubdomainEnabled: dailyEnabled,
      previousSubdomains: [],
      linkFormat: parsedDomain.linkFormat,
      customPrefix: parsedDomain.customPrefix,
      appendQueryTag: parsedDomain.appendQueryTag,
      dnsStatus: dnsResult.dnsStatus,
      dnsDetail: dnsResult.dnsDetail,
      lastCheckedAt: now,
      createdAt: now,
    };
    if (dailyEnabled) {
      ensureDailySubdomainFresh(newDomain, true);
    }

    let autoConnectResult: { ok: boolean; message: string } | null = null;
    if (
      db.domainAutoConnect?.provider &&
      db.domainAutoConnect.provider !== 'none'
    ) {
      autoConnectResult = await provisionDomainOnProvider(
        newDomain,
        db.domainAutoConnect,
        getRequestBaseUrl(req)
      );
      if (autoConnectResult.ok) {
        const refreshedDns = await probeDomainDns(
          cleanDomain,
          extractRequestHostname(req),
          dailyEnabled
        );
        newDomain.dnsStatus = refreshedDns.dnsStatus;
        newDomain.dnsDetail = refreshedDns.dnsDetail;
        newDomain.lastCheckedAt = Date.now();
      }
    }

    db.customDomains.unshift(newDomain);
    saveDatabase();

    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.status(201).json({
      domain: serializeCustomDomainForClient(newDomain),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
      autoConnectResult,
    });
  });

  // Admin: Bulk Add Multiple Global Custom Domains at once (e.g. 4-5 domains for one hosting)
  app.post('/api/linkpro/admin/domains/bulk', requireAdmin, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const body = req.body as {
      domains?: unknown;
      dailySubdomainEnabled?: unknown;
      linkFormat?: unknown;
      customPrefix?: unknown;
      appendQueryTag?: unknown;
    };

    const rawList: string[] = Array.isArray(body.domains)
      ? body.domains.map((item) => String(item || ''))
      : typeof body.domains === 'string'
      ? body.domains.split(/[\n\r,;\s]+/)
      : [];

    const requestedFormat: DomainLinkFormat =
      body.linkFormat !== undefined ? sanitizeDomainLinkFormat(body.linkFormat) : 'direct';
    const requestedPrefix = typeof body.customPrefix === 'string' ? body.customPrefix : '';
    const requestedTag = typeof body.appendQueryTag === 'boolean' ? body.appendQueryTag : undefined;

    const parsedMap = new Map<
      string,
      ReturnType<typeof parseDomainSubmission>
    >();
    for (const item of rawList) {
      const parsedItem = parseDomainSubmission(
        item,
        requestedFormat,
        requestedPrefix,
        requestedTag
      );
      if (parsedItem.domain && !parsedMap.has(parsedItem.domain.toLowerCase())) {
        parsedMap.set(parsedItem.domain.toLowerCase(), parsedItem);
      }
      if (parsedMap.size >= 25) break;
    }

    const uniqueEntries = Array.from(parsedMap.values());

    if (!uniqueEntries.length) {
      res.status(400).json({
        error: 'Please enter valid domains (one per line or comma-separated, e.g. urlshorty.app or https://translate.google.com/translate?u=https://urlshorty.app).',
      });
      return;
    }

    if (!Array.isArray(db.customDomains)) db.customDomains = [];
    const dailyEnabled = body.dailySubdomainEnabled === true;
    const added: ServerCustomDomain[] = [];
    const skipped: string[] = [];

    for (const entry of uniqueEntries) {
      const cleanDomain = entry.domain;
      const exists = db.customDomains.some(
        (d) => d.domain.toLowerCase() === cleanDomain.toLowerCase()
      );
      if (exists) {
        skipped.push(cleanDomain);
        continue;
      }

      const entryDailyEnabled =
        dailyEnabled &&
        !isPlatformSubdomainHost(cleanDomain) &&
        !isAlreadySubdomainHost(cleanDomain);
      const dnsResult = await probeDomainDns(
        cleanDomain,
        extractRequestHostname(req),
        entryDailyEnabled
      );
      const hasDefault = db.customDomains.some(
        (d) => isGlobalCustomDomain(d) && d.isDefault
      );
      const now = Date.now();
      const newDomain: ServerCustomDomain = {
        id: `gdom_${now}_${randId(4)}`,
        domain: cleanDomain,
        workspaceOwner: '__global__',
        addedByEmail: user.email,
        addedByName: user.name,
        isDefault: !hasDefault && added.length === 0,
        isGlobal: true,
        dailySubdomainEnabled: entryDailyEnabled,
        previousSubdomains: [],
        linkFormat: entry.linkFormat,
        customPrefix: entry.customPrefix,
        appendQueryTag: entry.appendQueryTag,
        dnsStatus: dnsResult.dnsStatus,
        dnsDetail: dnsResult.dnsDetail,
        lastCheckedAt: now,
        createdAt: now + added.length,
      };
      if (entryDailyEnabled) {
        ensureDailySubdomainFresh(newDomain, true);
      }
      if (
        db.domainAutoConnect?.provider &&
        db.domainAutoConnect.provider !== 'none'
      ) {
        await provisionDomainOnProvider(
          newDomain,
          db.domainAutoConnect,
          getRequestBaseUrl(req)
        );
      }
      db.customDomains.unshift(newDomain);
      added.push(newDomain);
    }

    if (!added.length) {
      res.status(409).json({
        error: 'All submitted domains are already registered.',
      });
      return;
    }

    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.status(201).json({
      addedCount: added.length,
      skipped,
      addedDomains: added.map((d) => serializeCustomDomainForClient(d)),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
    });
  });

  // Admin: Update Global Domain Link Format & Query Tag settings
  app.patch('/api/linkpro/admin/domains/:id/format', requireAdmin, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (!target) {
      res.status(404).json({ error: 'Global custom domain not found.' });
      return;
    }
    const body = req.body as {
      linkFormat?: unknown;
      customPrefix?: unknown;
      appendQueryTag?: unknown;
    };
    if (body.linkFormat !== undefined) {
      target.linkFormat = sanitizeDomainLinkFormat(body.linkFormat);
    }
    if (typeof body.customPrefix === 'string') {
      target.customPrefix = sanitizeCustomPrefix(body.customPrefix);
    }
    if (typeof body.appendQueryTag === 'boolean') {
      target.appendQueryTag = body.appendQueryTag;
    }
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      domain: serializeCustomDomainForClient(target),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
    });
  });

  // Admin: Rotate Daily Subdomains on ALL Global Domains at once
  app.post('/api/linkpro/admin/domains/rotate-all', requireAdmin, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const globals = (db.customDomains || []).filter((d) => isGlobalCustomDomain(d));
    if (!globals.length) {
      res.status(404).json({ error: 'No global custom domains found to rotate.' });
      return;
    }
    for (const d of globals) {
      if (isPlatformSubdomainHost(d.domain) || isAlreadySubdomainHost(d.domain)) continue;
      d.dailySubdomainEnabled = true;
      ensureDailySubdomainFresh(d, true);
    }
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      rotatedCount: globals.filter(
        (d) => !isPlatformSubdomainHost(d.domain) && !isAlreadySubdomainHost(d.domain)
      ).length,
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
    });
  });

  // Admin: Auto-Connect / Sync Nameservers on an existing Global Custom Domain
  app.post('/api/linkpro/admin/domains/:id/provision', requireAdmin, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (!target) {
      res.status(404).json({ error: 'Global custom domain not found.' });
      return;
    }
    const result = await provisionDomainOnProvider(
      target,
      db.domainAutoConnect,
      getRequestBaseUrl(req)
    );
    const dnsResult = await probeDomainDns(
      target.domain,
      extractRequestHostname(req),
      Boolean(target.dailySubdomainEnabled)
    );
    target.dnsStatus = dnsResult.dnsStatus;
    target.dnsDetail = dnsResult.dnsDetail;
    target.lastCheckedAt = Date.now();
    saveDatabase();

    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      ok: result.ok,
      message: result.message,
      domain: serializeCustomDomainForClient(target),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
    });
  });

  // Admin: Set Default Global Custom Domain
  app.post('/api/linkpro/admin/domains/:id/default', requireAdmin, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (!target) {
      res.status(404).json({ error: 'Global custom domain not found.' });
      return;
    }
    for (const d of db.customDomains) {
      if (isGlobalCustomDomain(d)) {
        d.isDefault = d.id === target.id;
      }
    }
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      domain: serializeCustomDomainForClient(target),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
    });
  });

  // Admin: Rotate Subdomain Immediately (previous subdomain links remain 100% active)
  app.post(
    '/api/linkpro/admin/domains/:id/rotate-subdomain',
    requireAdmin,
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const target = (db.customDomains || []).find(
        (d) => d.id === req.params.id && isGlobalCustomDomain(d)
      );
      if (!target) {
        res.status(404).json({ error: 'Global custom domain not found.' });
        return;
      }
      target.dailySubdomainEnabled = true;
      ensureDailySubdomainFresh(target, true);
      saveDatabase();
      const workspaceEmail = getWorkspaceOwnerEmail(user);
      res.json({
        domain: serializeCustomDomainForClient(target),
        customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
      });
    }
  );

  // Admin: Toggle Daily Auto-Subdomain Rotation on Global Domain
  app.post(
    '/api/linkpro/admin/domains/:id/toggle-daily',
    requireAdmin,
    (req: AuthedRequest, res) => {
      const user = req.authUser!;
      const target = (db.customDomains || []).find(
        (d) => d.id === req.params.id && isGlobalCustomDomain(d)
      );
      if (!target) {
        res.status(404).json({ error: 'Global custom domain not found.' });
        return;
      }
      if (isPlatformSubdomainHost(target.domain) || isAlreadySubdomainHost(target.domain)) {
        target.dailySubdomainEnabled = false;
        target.activeSubdomain = '';
      } else {
        target.dailySubdomainEnabled = !target.dailySubdomainEnabled;
        if (target.dailySubdomainEnabled) {
          ensureDailySubdomainFresh(target, false);
        }
      }
      saveDatabase();
      const workspaceEmail = getWorkspaceOwnerEmail(user);
      res.json({
        domain: serializeCustomDomainForClient(target),
        customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
      });
    }
  );

  // Admin: Verify DNS on Global Custom Domain
  app.post('/api/linkpro/admin/domains/:id/verify', requireAdmin, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (!target) {
      res.status(404).json({ error: 'Global custom domain not found.' });
      return;
    }
    const dnsResult = await probeDomainDns(
      target.domain,
      extractRequestHostname(req),
      Boolean(target.dailySubdomainEnabled)
    );
    target.dnsStatus = dnsResult.dnsStatus;
    target.dnsDetail = dnsResult.dnsDetail;
    target.lastCheckedAt = Date.now();
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      domain: serializeCustomDomainForClient(target),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
    });
  });

  // Admin: Delete Global Custom Domain
  app.delete('/api/linkpro/admin/domains/:id', requireAdmin, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const idx = (db.customDomains || []).findIndex(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Global custom domain not found.' });
      return;
    }
    const removed = db.customDomains[idx];
    db.customDomains.splice(idx, 1);

    const nextGlobal = db.customDomains.find((d) => isGlobalCustomDomain(d));
    if (removed.isDefault && nextGlobal) {
      nextGlobal.isDefault = true;
    }

    for (const lnk of db.links) {
      if (lnk.customDomain && matchesCustomDomainRecord(lnk.customDomain, removed)) {
        lnk.customDomain = nextGlobal ? getEffectiveDomainHost(nextGlobal) : '';
      }
    }

    saveDatabase(db, { allowShrinkBackup: true });
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({ ok: true, customDomains: getWorkspaceAndGlobalDomains(workspaceEmail) });
  });

  // Redeem VIP Voucher
  app.post('/api/linkpro/redeem', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { code } = req.body as { code?: unknown };
    const codeStr = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (!codeStr) {
      res.status(400).json({ error: 'Please enter a Redeem Code.' });
      return;
    }

    const voucher = db.codes.find((c) => c.code.toUpperCase() === codeStr);
    if (!voucher) {
      res.status(404).json({ error: 'Invalid Redeem Code. Please check and try again.' });
      return;
    }
    if (voucher.isUsed) {
      res.status(409).json({ error: `This code was already redeemed by ${voucher.usedBy}.` });
      return;
    }

    const base =
      user.planExpiresAt && user.planExpiresAt > Date.now() ? user.planExpiresAt : Date.now();
    user.planExpiresAt = base + (voucher.days || 7) * 86400000;
    user.planName = voucher.planLabel || `${voucher.days} Days VIP Pass`;
    voucher.isUsed = true;
    voucher.usedBy = user.email;
    voucher.usedAt = Date.now();
    saveDatabase();

    res.json({
      daysAdded: voucher.days || 7,
      user: sanitizeUserForClient(user),
    });
  });

  // Admin: Update or toggle Secret Ad config (Supports multiple rotating Ad URLs)
  app.post('/api/linkpro/admin/ad-config', requireAdmin, (req, res) => {
    const body = req.body as {
      enabled?: unknown;
      adsterraUrl?: unknown;
      adUrls?: unknown;
      clickInterval?: unknown;
    };
    if (typeof body.enabled === 'boolean') {
      db.adConfig.enabled = body.enabled;
    }
    if (Array.isArray(body.adUrls) || typeof body.adsterraUrl === 'string') {
      const parsedUrls = Array.isArray(body.adUrls)
        ? body.adUrls.map((u) => normalizeUrl(String(u))).filter(Boolean)
        : parseMultiUrls(String(body.adsterraUrl));
      const uniqueUrls = Array.from(new Set(parsedUrls));
      if (!uniqueUrls.length) {
        res.status(400).json({ error: 'Please enter at least one valid Admin Ad Link.' });
        return;
      }
      db.adConfig.adUrls = uniqueUrls;
      db.adConfig.adsterraUrl = uniqueUrls.join('\n');
      if ((db.adConfig.adRotationIndex || 0) >= uniqueUrls.length) {
        db.adConfig.adRotationIndex = 0;
      }
    }
    if (body.clickInterval !== undefined) {
      const iv = Math.max(
        1,
        Math.min(100, Number.parseInt(String(body.clickInterval), 10) || 3)
      );
      db.adConfig.clickInterval = iv;
    }
    saveDatabase();
    res.json({ adConfig: db.adConfig });
  });

  // Admin: Live Announcement / Notice Banner
  app.post('/api/linkpro/admin/notice', requireAdmin, (req, res) => {
    const body = req.body as {
      enabled?: unknown;
      title?: unknown;
      message?: unknown;
      tone?: unknown;
    };
    const enabled = Boolean(body.enabled);
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 100)
        : 'Admin Notice';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 500) : '';
    const toneRaw = body.tone;
    const tone: NoticeTone =
      toneRaw === 'amber' || toneRaw === 'green' || toneRaw === 'red' ? toneRaw : 'purple';

    if (enabled && !message) {
      res.status(400).json({ error: 'Please enter a notice message before enabling the banner.' });
      return;
    }

    db.noticeBanner = {
      enabled,
      title,
      message,
      tone,
      updatedAt: Date.now(),
    };
    saveDatabase();
    res.json({ noticeBanner: db.noticeBanner });
  });

  // Admin: Background Auto Health Monitor & Telegram Alert Config
  app.post('/api/linkpro/admin/health-monitor', requireAdmin, (req, res) => {
    const body = req.body as {
      enabled?: unknown;
      intervalMinutes?: unknown;
      telegramBotToken?: unknown;
      telegramChatId?: unknown;
      clearTelegramToken?: unknown;
    };
    if (typeof body.enabled === 'boolean') {
      db.healthMonitor.enabled = body.enabled;
    }
    if (body.intervalMinutes !== undefined) {
      db.healthMonitor.intervalMinutes = Math.max(
        1,
        Math.min(120, Number.parseInt(String(body.intervalMinutes), 10) || 5)
      );
    }
    if (body.clearTelegramToken === true) {
      db.healthMonitor.telegramBotToken = '';
    } else if (typeof body.telegramBotToken === 'string' && body.telegramBotToken.trim()) {
      db.healthMonitor.telegramBotToken = body.telegramBotToken.trim().slice(0, 120);
    }
    if (typeof body.telegramChatId === 'string') {
      db.healthMonitor.telegramChatId = body.telegramChatId.trim().slice(0, 64);
    }
    saveDatabase();
    res.json({ healthMonitor: sanitizeHealthMonitorForClient(db.healthMonitor, true) });
  });

  // Admin: Trigger Immediate Background Health Sweep
  app.post('/api/linkpro/admin/health-monitor/run', requireAdmin, async (_req, res) => {
    const summary = await runFullHealthSweep(true);
    res.json({
      summary,
      healthMonitor: sanitizeHealthMonitorForClient(db.healthMonitor, true),
    });
  });

  // Admin: Test Telegram Alert Bot
  app.post('/api/linkpro/admin/health-monitor/test-telegram', requireAdmin, async (_req, res) => {
    const result = await sendTelegramAlert(
      '✅ 19-20 LinkPro: Telegram Auto Health Alert is connected and active!'
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Failed to send Telegram test alert.' });
      return;
    }
    res.json({ ok: true });
  });

  // Admin: Download full JSON Database + Media Backup
  app.get('/api/linkpro/admin/backup', requireAdmin, (_req, res) => {
    const filename = `19-20-linkpro-backup-${isoDateKey()}.json`;
    const mediaFiles = collectBackupMediaFiles();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(
      JSON.stringify({
        version: '19-20-linkpro-v2',
        exportedAt: Date.now(),
        database: db,
        mediaFiles,
      })
    );
  });

  // Admin: Download freshly built production dist.zip package
  app.get('/api/linkpro/admin/dist-zip', requireAdmin, (_req, res) => {
    const zipCandidates = [
      path.resolve(appRoot, 'dist.zip'),
      path.resolve(process.cwd(), 'dist.zip'),
    ];
    const zipPath = zipCandidates.find((p) => fs.existsSync(p));
    if (!zipPath) {
      res.status(404).json({ error: 'dist.zip build archive not found on server.' });
      return;
    }
    const filename = `19-20-linkpro-dist-${isoDateKey()}.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(zipPath);
  });

  // Admin: Restore JSON Database Backup
  app.post('/api/linkpro/admin/restore', requireAdmin, (req: AuthedRequest, res) => {
    const result = replaceDatabase(req.body, req.authUser?.sessionToken);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, counts: result.counts });
  });

  // Admin: Create Redeem Codes
  app.post('/api/linkpro/admin/codes', requireAdmin, (req, res) => {
    const body = req.body as { days?: unknown; qty?: unknown; customPrefix?: unknown };
    const cleanDays = Math.max(1, Math.min(365, Number.parseInt(String(body.days ?? 7), 10) || 7));
    const cleanQty = Math.min(25, Math.max(1, Number.parseInt(String(body.qty ?? 1), 10) || 1));
    const prefix =
      typeof body.customPrefix === 'string'
        ? body.customPrefix.trim().toUpperCase().slice(0, 32)
        : '';

    const existing = new Set(db.codes.map((c) => c.code.toUpperCase()));
    const created = [];
    const now = Date.now();

    for (let i = 0; i < cleanQty; i++) {
      const codeTxt =
        cleanQty === 1 && prefix
          ? prefix
          : prefix
          ? `${prefix}-${i + 1}`
          : randCode(cleanDays);
      if (existing.has(codeTxt.toUpperCase())) continue;
      existing.add(codeTxt.toUpperCase());
      created.push({
        id: `cd_${now}_${i}_${randId(4)}`,
        code: codeTxt,
        days: cleanDays,
        planLabel: `${cleanDays} Days VIP Pass`,
        isUsed: false,
        usedBy: null,
        usedAt: null,
        createdAt: now + i,
      });
    }

    if (!created.length) {
      res.status(409).json({ error: 'Code already exists. Choose a unique code name.' });
      return;
    }

    db.codes = [...created.reverse(), ...db.codes];
    saveDatabase();
    res.status(201).json({ count: created.length, codes: db.codes });
  });

  // Admin: Delete Redeem Code
  app.delete('/api/linkpro/admin/codes/:id', requireAdmin, (req, res) => {
    const prevLen = db.codes.length;
    db.codes = db.codes.filter((c) => c.id !== req.params.id);
    if (db.codes.length === prevLen) {
      res.status(404).json({ error: 'Code not found.' });
      return;
    }
    saveDatabase();
    res.json({ ok: true });
  });

  // Admin: Add VIP Days to User
  app.post('/api/linkpro/admin/users/:id/days', requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const extraDays = Math.max(
      1,
      Math.min(3650, Number.parseInt(String((req.body as { days?: unknown })?.days ?? 7), 10) || 7)
    );
    const base =
      target.planExpiresAt && target.planExpiresAt > Date.now() ? target.planExpiresAt : Date.now();
    target.planExpiresAt = base + extraDays * 86400000;
    target.planName = `VIP Pass (+${extraDays}d Added)`;
    saveDatabase();
    res.json({ user: sanitizeUserForClient(target), extraDays });
  });

  // Admin: Set / Edit exact VIP Days & Plan Name (increase or decrease)
  app.patch('/api/linkpro/admin/users/:id/vip', requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const body = req.body as { daysLeft?: unknown; planName?: unknown };
    const rawDays = Number.parseInt(String(body?.daysLeft ?? 0), 10);
    const cleanDays = Number.isFinite(rawDays) ? Math.max(0, Math.min(3650, rawDays)) : 0;
    const customPlan =
      typeof body?.planName === 'string' ? body.planName.trim().slice(0, 60) : '';

    if (cleanDays <= 0) {
      target.planExpiresAt = Date.now() - 1000;
      target.planName = customPlan || 'Expired / Free';
    } else {
      target.planExpiresAt = Date.now() + cleanDays * 86400000;
      target.planName = customPlan || `${cleanDays} Days VIP Pass`;
    }
    saveDatabase();
    res.json({ user: sanitizeUserForClient(target) });
  });

  // Admin: Revoke User Session Token
  app.post('/api/linkpro/admin/users/:id/revoke-token', requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target || target.role === 'admin') {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }
    target.sessionToken = null;
    saveDatabase();
    res.json({ user: sanitizeUserForClient(target) });
  });

  // Admin: Ban / Unblock User
  app.post('/api/linkpro/admin/users/:id/toggle-ban', requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target || target.role === 'admin') {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }
    const body = req.body as { reason?: unknown };
    target.isBanned = !target.isBanned;
    if (target.isBanned) {
      const reason =
        typeof body?.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 160)
          : 'Account Suspended by 19-20 LinkPro Admin.';
      target.banReason = reason;
      target.sessionToken = null;
    } else {
      target.banReason = '';
      target.sessionToken = randToken();
    }
    saveDatabase();
    res.json({ user: sanitizeUserForClient(target) });
  });

  // Admin: Delete User
  app.delete('/api/linkpro/admin/users/:id', requireAdmin, (req, res) => {
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1 || db.users[idx].role === 'admin') {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }
    const removed = db.users[idx];
    db.users.splice(idx, 1);
    db.links = db.links.filter(
      (l) => l.userEmail.toLowerCase() !== removed.email.toLowerCase()
    );
    saveDatabase(db, { allowShrinkBackup: true });
    res.json({ ok: true });
  });

  // Always return JSON 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Live server-side redirect endpoint for root short links (/:slug and deep /news/2026/12/slug)
  app.get('*', async (req: AuthedRequest, res, next) => {
    let candidatePath = '';
    try {
      candidatePath = decodeURIComponent(req.path).replace(/^\/+|\/+$/g, '').trim();
    } catch {
      candidatePath = req.path.replace(/^\/+|\/+$/g, '').trim();
    }
    const firstSeg = (candidatePath.split('/')[0] || '').toLowerCase();
    if (!candidatePath || RESERVED_SLUGS.has(firstSeg)) {
      next();
      return;
    }
    const link = findShortLinkByCandidate(candidatePath);
    if (!link) {
      if (isStaticAssetPath(candidatePath)) {
        next();
        return;
      }
      next();
      return;
    }
    await handleShortRedirect(req, res, link);
  });

  const candidateDistPaths = [
    path.resolve(appRoot, 'dist'),
    path.resolve(appRoot, 'cpanel_dist'),
    path.resolve(process.cwd(), 'dist'),
    path.resolve(process.cwd(), 'cpanel_dist'),
  ];
  const distPath =
    candidateDistPaths.find((p) => fs.existsSync(path.join(p, 'index.html'))) ||
    candidateDistPaths[0];

  const isProd =
    process.env.NODE_ENV === 'production' ||
    (fs.existsSync(path.join(distPath, 'index.html')) &&
      process.env.VITE_DEV !== 'true' &&
      process.argv[1]?.endsWith('server.ts') === false);

  const httpServer = http.createServer(app);

  if (!isProd && process.env.NODE_ENV !== 'production') {
    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        name: '19-20 LinkPro — VIP Console',
        short_name: '19-20 LinkPro',
        description:
          'Working redirect link studio, URL rotation, real-time click stats, VIP plans, and admin control.',
        start_url: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        background_color: '#f6f8fc',
        theme_color: '#7c3aed',
        lang: 'en',
        scope: '/',
        id: '/',
        orientation: 'portrait',
        prefer_related_applications: false,
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      });
    });

    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(
        `self.addEventListener('install', () => { self.skipWaiting(); });\n` +
          `self.addEventListener('activate', (event) => {\n` +
          `  event.waitUntil(\n` +
          `    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => self.clients.claim())\n` +
          `  );\n` +
          `});\n` +
          `self.addEventListener('fetch', () => {});\n`
      );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith(`${path.sep}index.html`) ||
            filePath.endsWith(`${path.sep}sw.js`) ||
            filePath.endsWith(`${path.sep}manifest.webmanifest`)
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.use('/assets', (_req, res) => {
      res.status(404).type('text/plain').send('Asset not found');
    });
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (!fs.existsSync(indexFile)) {
        res
          .status(500)
          .type('text/plain')
          .send('Frontend build not found (dist/index.html missing). Run npm run build.');
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(indexFile);
    });
  }

  const onListen = () => {
    console.log(`19-20 LinkPro server running on http://0.0.0.0:${PORT}`);
    if (refreshAllDailySubdomains()) {
      saveDatabase();
    }
    setInterval(() => {
      if (refreshAllDailySubdomains()) {
        saveDatabase();
      }
      if (!db.healthMonitor?.enabled || autoSweepRunning) return;
      const intervalMs = Math.max(1, db.healthMonitor.intervalMinutes || 5) * 60_000;
      if (Date.now() - (db.healthMonitor.lastSweepAt || 0) >= intervalMs) {
        void runFullHealthSweep(false);
      }
    }, 60_000);
  };
  if (typeof PORT === 'number') {
    httpServer.listen(PORT, '0.0.0.0', onListen);
  } else {
    httpServer.listen(PORT, onListen);
  }
}

startServer().catch((err) => {
  console.error('Failed to start 19-20 LinkPro server:', err);
  process.exit(1);
});
