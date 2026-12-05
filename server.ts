import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  appRoot,
  checkDestinationUrlHealth,
  checkUrlsHealthBatch,
  computeAnalytics,
  db,
  hashPassword,
  isoDateKey,
  normalizeUrl,
  parseMultiUrls,
  parseUrlPool,
  pushHitLog,
  randCode,
  randId,
  randToken,
  replaceDatabase,
  resolveMainHitUrl,
  sanitizeUserForClient,
  saveDatabase,
  serializeLinkForClient,
  todayKey,
  verifyPassword,
  type NoticeTone,
  type RouteMode,
  type ServerLink,
  type ServerUser,
  type UrlHealthStatus,
} from './server/linkpro-store.ts';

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
    if (userByToken.isBanned) {
      return {
        ok: false,
        status: 403,
        code: 'ACCOUNT_BANNED',
        email: userByToken.email,
        error:
          userByToken.banReason ||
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
    code: 'TOKEN_REVOKED',
    error: 'Session expired or revoked. Please sign in again.',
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

function detectCountryLabel(req: Request): string {
  const headerVal =
    (typeof req.headers['cf-ipcountry'] === 'string' && req.headers['cf-ipcountry']) ||
    (typeof req.headers['x-vercel-ip-country'] === 'string' && req.headers['x-vercel-ip-country']) ||
    (typeof req.headers['x-country-code'] === 'string' && req.headers['x-country-code']) ||
    (typeof req.headers['cloudfront-viewer-country'] === 'string' &&
      req.headers['cloudfront-viewer-country']) ||
    '';

  const cc = headerVal.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cc) && cc !== 'XX' && cc !== 'T1') {
    return formatCountryCode(cc);
  }

  const acceptLang = typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'] : '';
  const regionMatch = acceptLang.match(/[a-z]{2,3}[-_]([A-Z]{2})\b/i);
  if (regionMatch?.[1]) {
    return formatCountryCode(regionMatch[1].toUpperCase());
  }

  return 'Direct / Unknown 🌐';
}

function detectDeviceType(req: Request): 'mobile' | 'desktop' {
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  if (/android|iphone|ipad|ipod|mobile|blackberry|iemobile|opera mini|windows phone/i.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

function isVipActive(user: ServerUser): boolean {
  return user.role === 'admin' || (Number(user.planExpiresAt) || 0) > Date.now();
}

const activeBackgroundSweeps = new Set<string>();

async function refreshLinkPoolHealthBackground(linkId: string): Promise<void> {
  if (activeBackgroundSweeps.has(linkId)) return;
  activeBackgroundSweeps.add(linkId);
  try {
    const target = db.links.find((l) => l.id === linkId);
    if (!target) return;
    const poolSnapshot =
      Array.isArray(target.urlPool) && target.urlPool.length > 0
        ? [...target.urlPool]
        : [target.destinationUrl];
    const results = await checkUrlsHealthBatch(poolSnapshot, 10);

    const latest = db.links.find((l) => l.id === linkId);
    if (!latest) return;
    const currentPool =
      Array.isArray(latest.urlPool) && latest.urlPool.length > 0
        ? latest.urlPool
        : [latest.destinationUrl];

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
    saveDatabase();
  } catch (err) {
    console.warn('Background link health sweep error:', err);
  } finally {
    activeBackgroundSweeps.delete(linkId);
  }
}

async function recordLinkHit(link: ServerLink, req: Request) {
  const now = Date.now();
  const today = todayKey();
  const isoToday = isoDateKey();
  if (db.adConfig.todayDate !== today) {
    db.adConfig.todayDate = today;
    db.adConfig.todayAdShows = 0;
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

  const countryLabel = detectCountryLabel(req);
  const deviceType = detectDeviceType(req);
  link.lastCountry = countryLabel;

  link.countryStats = link.countryStats && typeof link.countryStats === 'object' ? link.countryStats : {};
  link.countryStats[countryLabel] = (link.countryStats[countryLabel] || 0) + 1;

  link.deviceStats =
    link.deviceStats && typeof link.deviceStats === 'object'
      ? link.deviceStats
      : { mobile: 0, desktop: 0 };
  link.deviceStats[deviceType] = (link.deviceStats[deviceType] || 0) + 1;

  link.dailyHistory = link.dailyHistory && typeof link.dailyHistory === 'object' ? link.dailyHistory : {};
  link.dailyHistory[isoToday] = (link.dailyHistory[isoToday] || 0) + 1;

  // Keep dailyHistory compact (last 35 days)
  const historyKeys = Object.keys(link.dailyHistory).sort();
  if (historyKeys.length > 35) {
    for (const oldKey of historyKeys.slice(0, historyKeys.length - 35)) {
      delete link.dailyHistory[oldKey];
    }
  }

  // Resolve healthy destination URL with automatic multi-link failover
  const pool =
    Array.isArray(link.urlPool) && link.urlPool.length > 0
      ? link.urlPool
      : [link.destinationUrl];
  const startIdx = isRotating ? prevClicks % pool.length : 0;
  const ordered = Array.from({ length: pool.length }, (_, k) => pool[(startIdx + k) % pool.length]);

  const prevHealthSweepAt = link.lastHealthCheckAt || 0;
  const brokenSet = new Set(Array.isArray(link.brokenUrls) ? link.brokenUrls : []);
  const healthMap =
    link.urlHealth && typeof link.urlHealth === 'object' ? { ...link.urlHealth } : {};
  const skippedBroken: string[] = [];
  const deferredBrokenCandidates: string[] = [];
  let chosenBaseUrl = '';

  for (const candidate of ordered) {
    const cached = healthMap[candidate];
    if (cached && cached.status === 'healthy' && now - cached.checkedAt < 25000) {
      chosenBaseUrl = candidate;
      brokenSet.delete(candidate);
      break;
    }
    if (cached && cached.status === 'broken' && now - cached.checkedAt < 60000) {
      brokenSet.add(candidate);
      skippedBroken.push(candidate);
      deferredBrokenCandidates.push(candidate);
      continue;
    }

    const result = await checkDestinationUrlHealth(candidate);
    healthMap[candidate] = result;
    if (result.status === 'healthy') {
      brokenSet.delete(candidate);
      chosenBaseUrl = candidate;
      break;
    } else {
      brokenSet.add(candidate);
      skippedBroken.push(candidate);
    }
  }

  // If every URL was skipped from recent broken cache, re-probe them in case one recovered
  if (!chosenBaseUrl && deferredBrokenCandidates.length > 0) {
    for (const candidate of deferredBrokenCandidates) {
      const result = await checkDestinationUrlHealth(candidate);
      healthMap[candidate] = result;
      if (result.status === 'healthy') {
        brokenSet.delete(candidate);
        chosenBaseUrl = candidate;
        break;
      }
    }
  }

  const failoverUsed = Boolean(chosenBaseUrl && skippedBroken.length > 0);
  if (!chosenBaseUrl) {
    chosenBaseUrl = ordered[0] || link.destinationUrl;
  }

  link.brokenUrls = Array.from(brokenSet);
  link.urlHealth = healthMap;
  link.lastHealthCheckAt = now;

  if (pool.length > 1 && now - prevHealthSweepAt > 60000) {
    void refreshLinkPoolHealthBackground(link.id);
  }

  const mainHitUrl = resolveMainHitUrl(
    [chosenBaseUrl],
    link.routeMode || 'live_redirect',
    link.shortKey,
    prevClicks,
    false
  );
  link.destinationUrl = mainHitUrl;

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
    country: countryLabel,
    device: deviceType,
    adTriggered: triggerAd,
    failoverUsed,
    brokenUrlsFound: skippedBroken.length ? skippedBroken : undefined,
    timestamp: now,
  });

  saveDatabase();
  return {
    mainHitUrl,
    sponsorUrl: triggerAd ? sponsorUrl : '',
    triggerAd,
    failoverUsed,
  };
}

const RESERVED_SLUGS = new Set([
  'api',
  'assets',
  'src',
  'public',
  'data',
  'r',
  'admin',
  'login',
  'register',
  'manifest.webmanifest',
  'sw.js',
  'icon.svg',
]);

function buildUniqueSlug(desiredSlug: string): string {
  const clean = desiredSlug.replace(/[^a-zA-Z0-9-_]/g, '');
  let candidate = clean && !RESERVED_SLUGS.has(clean.toLowerCase()) ? clean : randId(7);
  while (
    RESERVED_SLUGS.has(candidate.toLowerCase()) ||
    db.links.some((l) => l.shortKey.toLowerCase() === candidate.toLowerCase())
  ) {
    candidate = clean ? `${clean}-${randId(4)}` : randId(7);
  }
  return candidate;
}

async function handleShortRedirect(
  req: AuthedRequest,
  res: Response,
  link: ServerLink
): Promise<void> {
  const { mainHitUrl, sponsorUrl, triggerAd } = await recordLinkHit(link, req);
  if (!triggerAd || !sponsorUrl) {
    res.redirect(302, mainHitUrl);
    return;
  }

  const safeMain = JSON.stringify(mainHitUrl);
  const safeAd = JSON.stringify(sponsorUrl);
  const attrMain = escapeHtmlAttr(mainHitUrl);
  res
    .status(200)
    .setHeader('Content-Type', 'text/html; charset=utf-8')
    .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
    .send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Redirecting...</title>
</head>
<body style="font-family:system-ui,sans-serif;background:#f6f8fc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
  <div style="text-align:center;padding:24px;">
    <p style="font-weight:700;font-size:15px;">Redirecting to destination...</p>
    <p style="font-size:12px;color:#64748b;"><a href="${attrMain}" rel="noopener noreferrer">Continue manually</a></p>
  </div>
  <script>
    (function(){
      try {
        var adUrl = ${safeAd};
        var mainUrl = ${safeMain};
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
        window.location.replace(mainUrl);
      } catch (e) {
        window.location.href = ${safeMain};
      }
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

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: '19-20-linkpro',
      storage: 'node-json',
      timestamp: Date.now(),
    });
  });

  // Live server-side redirect endpoint for generated short links (/r/:slug)
  app.get('/r/:slug', async (req: AuthedRequest, res) => {
    const slug = String(req.params.slug || '').trim();
    const link = db.links.find(
      (l) => l.shortKey.toLowerCase() === slug.toLowerCase() || l.id === slug
    );
    if (!link) {
      res.redirect(302, `${req.baseMountPrefix || ''}/`);
      return;
    }
    await handleShortRedirect(req, res, link);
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
      planName: 'VIP Unlimited Pass',
      planExpiresAt: now + 30 * 86400000,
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
    const visibleLinks = isAdmin
      ? db.links
      : db.links.filter((l) => l.userEmail.toLowerCase() === user.email.toLowerCase());

    const userVisibleLinks = db.links.filter(
      (l) => l.userEmail.toLowerCase() === user.email.toLowerCase()
    );

    const userRecentHits = (db.recentHits || [])
      .filter((h) => h.ownerEmail.toLowerCase() === user.email.toLowerCase())
      .slice(0, 30);

    res.json({
      user: sanitizeUserForClient(user),
      rotateEnabled: user.rotateEnabled !== false,
      links: visibleLinks.map((l) => serializeLinkForClient(l, baseUrl)),
      analytics: computeAnalytics(userVisibleLinks),
      recentHits: userRecentHits,
      adminRecentHits: isAdmin ? (db.recentHits || []).slice(0, 50) : [],
      noticeBanner: db.noticeBanner,
      adConfig: isAdmin
        ? db.adConfig
        : {
            enabled: db.adConfig.enabled,
            clickInterval: db.adConfig.clickInterval,
          },
      users: isAdmin ? db.users.map(sanitizeUserForClient) : [],
      codes: isAdmin ? db.codes : [],
    });
  });

  // Toggle Global Rotate for user workspace
  app.post('/api/linkpro/rotate-global', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: 'VIP_EXPIRED',
        error: 'Your VIP pass has expired. Redeem a VIP code to unlock link controls.',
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
        error: 'Your VIP pass has expired. Please redeem a VIP code to create new links.',
      });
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

    const customSlugRaw =
      typeof body.customSlug === 'string'
        ? body.customSlug.trim().replace(/[^a-zA-Z0-9-_]/g, '').slice(0, 40)
        : '';
    const noteVal = typeof body.note === 'string' ? body.note.trim().slice(0, 160) : '';
    const parsedQty = Math.min(50, Math.max(1, Number.parseInt(String(body.qty ?? 1), 10) || 1));
    const countToCreate = genMode === 'bulk' ? 1 : parsedQty;

    // Immediately verify URL pool health so any already-broken URLs are flagged on the dashboard
    const initialHealth = await checkUrlsHealthBatch(poolList, 10);
    const initialBroken = poolList.filter((u) => initialHealth[u]?.status === 'broken');
    const healthyPool = poolList.filter((u) => initialHealth[u]?.status !== 'broken');
    const activePool = healthyPool.length > 0 ? healthyPool : poolList;

    const now = Date.now();
    const today = todayKey();
    const rotateOn = user.rotateEnabled !== false;
    const created: ServerLink[] = [];

    for (let i = 0; i < countToCreate; i++) {
      const baseDesired =
        countToCreate === 1 && customSlugRaw
          ? customSlugRaw
          : customSlugRaw
          ? `${customSlugRaw}-${randId(4)}`
          : randId(7);
      const slug = buildUniqueSlug(baseDesired);
      const mainTarget = resolveMainHitUrl(activePool, routeMode, slug, i, rotateOn);

      const newLink: ServerLink = {
        id: `lnk_${now}_${i}_${randId(4)}`,
        userEmail: user.email,
        userName: user.name,
        shortKey: slug,
        routeMode,
        urlPool: poolList,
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
        brokenUrls: [...initialBroken],
        urlHealth: { ...initialHealth },
        lastHealthCheckAt: now,
        createdAt: now + i,
      };
      created.push(newLink);
    }

    db.links = [...created, ...db.links];
    saveDatabase();

    const baseUrl = getRequestBaseUrl(req);
    res.status(201).json({
      created: created.map((l) => serializeLinkForClient(l, baseUrl)),
      brokenCount: initialBroken.length,
    });
  });

  // Bulk Check Health for all user links
  app.post('/api/linkpro/links/check-all-health', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const targetLinks = db.links.filter(
      (l) => l.userEmail.toLowerCase() === user.email.toLowerCase()
    );
    const allUrls = new Set<string>();
    for (const l of targetLinks) {
      const pool = Array.isArray(l.urlPool) && l.urlPool.length > 0 ? l.urlPool : [l.destinationUrl];
      for (const u of pool) {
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
      const nextHealth: Record<string, UrlHealthStatus> = {};
      const nextBroken: string[] = [];
      let firstHealthy = '';
      for (const u of pool) {
        const st = healthResults[u];
        if (st) {
          nextHealth[u] = st;
          if (st.status === 'broken') {
            nextBroken.push(u);
          } else if (!firstHealthy) {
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
    if (user.role !== 'admin' && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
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

  // On-demand Health Check for all URLs in a Link Pool
  app.post('/api/linkpro/links/:id/check-health', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    if (user.role !== 'admin' && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const pool =
      Array.isArray(link.urlPool) && link.urlPool.length > 0
        ? link.urlPool
        : [link.destinationUrl];

    const batchResults = await checkUrlsHealthBatch(pool, 10);
    const nextHealth: Record<string, UrlHealthStatus> = {};
    const nextBroken: string[] = [];
    let firstHealthy = '';

    for (const url of pool) {
      const status = batchResults[url];
      if (!status) continue;
      nextHealth[url] = status;
      if (status.status === 'broken') {
        nextBroken.push(url);
      } else if (!firstHealthy) {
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
      checkedCount: pool.length,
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
        error: 'Your VIP pass has expired. Redeem a VIP code to modify link rotation.',
      });
      return;
    }
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    if (user.role !== 'admin' && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    link.rotateItem = !(link.rotateItem !== false);
    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({ link: serializeLinkForClient(link, baseUrl) });
  });

  // Edit link (including deleting or replacing broken URLs)
  app.patch('/api/linkpro/links/:id', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: 'VIP_EXPIRED',
        error: 'Your VIP pass has expired. Please redeem a VIP code to edit links.',
      });
      return;
    }
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    if (user.role !== 'admin' && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const body = req.body as {
      routeMode?: unknown;
      rawDest?: unknown;
      rotateItem?: unknown;
      campaignTag?: unknown;
      note?: unknown;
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

    const prevHealth = link.urlHealth && typeof link.urlHealth === 'object' ? link.urlHealth : {};
    const now = Date.now();
    const urlsToVerify = pool.filter(
      (u) => !prevHealth[u] || now - (prevHealth[u].checkedAt || 0) > 60000
    );
    const freshResults = urlsToVerify.length ? await checkUrlsHealthBatch(urlsToVerify, 10) : {};

    const nextHealth: Record<string, UrlHealthStatus> = {};
    const nextBroken: string[] = [];
    for (const u of pool) {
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
    link.rotateItem = nextRot;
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
    const idx = db.links.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Link not found.' });
      return;
    }
    const link = db.links[idx];
    if (user.role !== 'admin' && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    db.links.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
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

  // Admin: Download full JSON Database Backup
  app.get('/api/linkpro/admin/backup', requireAdmin, (_req, res) => {
    const filename = `19-20-linkpro-backup-${isoDateKey()}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(
      JSON.stringify(
        {
          version: '19-20-linkpro-v1',
          exportedAt: Date.now(),
          database: db,
        },
        null,
        2
      )
    );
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
    saveDatabase();
    res.json({ ok: true });
  });

  // Always return JSON 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Live server-side redirect endpoint for root short links (/:slug)
  app.get('/:slug', async (req: AuthedRequest, res, next) => {
    const slug = String(req.params.slug || '').trim();
    if (!slug || slug.includes('.') || RESERVED_SLUGS.has(slug.toLowerCase())) {
      next();
      return;
    }
    const link = db.links.find((l) => l.shortKey.toLowerCase() === slug.toLowerCase());
    if (!link) {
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
