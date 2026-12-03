// server.ts
import "dotenv/config";
import fs2 from "node:fs";
import http from "node:http";
import path2 from "node:path";
import express from "express";

// server/linkpro-store.ts
import crypto from "node:crypto";
import dns from "node:dns";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
function resolveAppRoot() {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "package.json")) || fs.existsSync(path.join(cwd, "dist")) || fs.existsSync(path.join(cwd, "cpanel_dist"))) {
    return cwd;
  }
  try {
    const thisFile = fileURLToPath(import.meta.url);
    const thisDir = path.dirname(thisFile);
    if (fs.existsSync(path.join(thisDir, "package.json")) || fs.existsSync(path.join(thisDir, "dist")) || fs.existsSync(path.join(thisDir, "cpanel_dist"))) {
      return thisDir;
    }
    const parentDir = path.dirname(thisDir);
    if (fs.existsSync(path.join(parentDir, "package.json")) || fs.existsSync(path.join(parentDir, "dist")) || fs.existsSync(path.join(parentDir, "cpanel_dist"))) {
      return parentDir;
    }
    return thisDir;
  } catch {
    return cwd;
  }
}
var appRoot = resolveAppRoot();
var dbFilePath = process.env.LINKPRO_DB_PATH ? path.resolve(process.env.LINKPRO_DB_PATH) : path.join(appRoot, "data", "linkpro-db.json");
function todayKey() {
  const d = /* @__PURE__ */ new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function isoDateKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function randId(len = 10) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return out;
}
function randToken() {
  return `tok_${crypto.randomBytes(12).toString("hex")}`;
}
function randCode(days) {
  const p = crypto.randomBytes(2).toString("hex").toUpperCase();
  const n = crypto.randomInt(1e3, 9999);
  return `VIP-${days}D-${p}${n}`;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}
function normalizeUrl(raw) {
  const t = (raw || "").trim();
  if (!t) return "";
  if (/^javascript:/i.test(t) || /^data:/i.test(t) || /^vbscript:/i.test(t)) {
    return "";
  }
  const withProto = t.startsWith("http://") || t.startsWith("https://") ? t : `https://${t}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.toString();
  } catch {
    return "";
  }
}
function parseUrlPool(raw) {
  return (raw || "").split("|").map(normalizeUrl).filter(Boolean);
}
function parseMultiUrls(raw) {
  const parts = (raw || "").split(/[\s|\n\r,]+/).map(normalizeUrl).filter(Boolean);
  return Array.from(new Set(parts));
}
function isPrivateOrBlockedIp(ip) {
  const clean = ip.replace(/^::ffff:/i, "").toLowerCase();
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map((n) => Number.parseInt(n, 10));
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
    if (clean === "::" || clean === "::1" || clean.startsWith("fc") || clean.startsWith("fd") || clean.startsWith("fe80") || clean.startsWith("ff")) {
      return true;
    }
    return false;
  }
  return true;
}
async function checkDestinationUrlHealth(rawUrl) {
  const checkedAt = Date.now();
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) {
    return { status: "broken", reason: "Invalid URL", checkedAt };
  }
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    return { status: "broken", reason: "Malformed URL", checkedAt };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { status: "broken", reason: "Unsupported protocol", checkedAt };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return { status: "broken", reason: "Blocked local host", checkedAt };
  }
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      return { status: "broken", reason: "Blocked private IP", checkedAt };
    }
  } else {
    try {
      const lookups = await dns.promises.lookup(host, { all: true });
      if (!lookups.length || lookups.some((entry) => isPrivateOrBlockedIp(entry.address))) {
        return { status: "broken", reason: "Blocked or unresolved host", checkedAt };
      }
    } catch {
      return { status: "broken", reason: "DNS / Domain unreachable", checkedAt };
    }
  }
  const probe = async (method) => {
    const res = await fetch(normalized, {
      method,
      redirect: "manual",
      signal: AbortSignal.timeout(2500),
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    });
    if (res.body) {
      try {
        await res.body.cancel();
      } catch {
      }
    }
    return res;
  };
  try {
    let res = await probe("HEAD");
    if (res.status === 405 || res.status === 501 || res.status === 403 || res.status === 400) {
      res = await probe("GET");
    }
    if (res.status >= 200 && res.status < 400) {
      return {
        status: "healthy",
        reason: `HTTP ${res.status}`,
        statusCode: res.status,
        checkedAt
      };
    }
    const reasonMap = {
      403: "HTTP 403 Disabled / Forbidden",
      404: "HTTP 404 Not Found",
      410: "HTTP 410 Removed",
      451: "HTTP 451 Unavailable"
    };
    return {
      status: "broken",
      reason: reasonMap[res.status] || `HTTP ${res.status} Error`,
      statusCode: res.status,
      checkedAt
    };
  } catch (err) {
    const msg = err instanceof Error && err.name === "TimeoutError" ? "Request Timeout" : "Connection Failed / Offline";
    return { status: "broken", reason: msg, checkedAt };
  }
}
function resolveMainHitUrl(pool, mode, slug, clickIndex, rotateOn) {
  const list = Array.isArray(pool) && pool.length > 0 ? pool : ["https://example.com"];
  const chosen = rotateOn ? list[clickIndex % list.length] : list[0];
  if (mode === "live_redirect_tag") {
    const sep = chosen.includes("?") ? "&" : "?";
    return `${chosen}${sep}ref=${encodeURIComponent(`${slug || "lnk"}_${clickIndex + 1}`)}`;
  }
  return chosen;
}
function computeAnalytics(links) {
  const now = Date.now();
  const todayIso = isoDateKey(now);
  const legacyTodayKey = todayKey();
  const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const daysMap = {};
  const last7Keys = [];
  for (let offset = 6; offset >= 0; offset--) {
    const ts = now - offset * 864e5;
    const d = new Date(ts);
    const key = isoDateKey(ts);
    daysMap[key] = 0;
    last7Keys.push({
      date: key,
      label: offset === 0 ? "Today" : `${shortMonths[d.getMonth()]} ${d.getDate()}`
    });
  }
  let mobile = 0;
  let desktop = 0;
  const countries = {};
  for (const link of links) {
    if (link.dailyHistory && typeof link.dailyHistory === "object") {
      for (const item of last7Keys) {
        daysMap[item.date] += Number(link.dailyHistory[item.date] || 0);
      }
    } else if (link.userTodayDate === legacyTodayKey && (link.todayClicks || 0) > 0) {
      daysMap[todayIso] += link.todayClicks || 0;
    }
    if (link.deviceStats && typeof link.deviceStats === "object") {
      mobile += Number(link.deviceStats.mobile || 0);
      desktop += Number(link.deviceStats.desktop || 0);
    }
    if (link.countryStats && typeof link.countryStats === "object") {
      for (const [country, count] of Object.entries(link.countryStats)) {
        if (!country) continue;
        countries[country] = (countries[country] || 0) + Number(count || 0);
      }
    } else if (link.lastCountry && (link.clicks || 0) > 0) {
      countries[link.lastCountry] = (countries[link.lastCountry] || 0) + (link.clicks || 0);
    }
  }
  const last7Days = last7Keys.map((item) => ({
    date: item.date,
    label: item.label,
    clicks: daysMap[item.date] || 0
  }));
  const topCountries = Object.entries(countries).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([country, clicks]) => ({ country, clicks }));
  return {
    last7Days,
    devices: { mobile, desktop },
    topCountries
  };
}
function normalizeDatabaseObject(parsed, fallback) {
  const rawAdConfig = {
    ...fallback.adConfig,
    ...parsed.adConfig && typeof parsed.adConfig === "object" ? parsed.adConfig : {}
  };
  const parsedUrls = Array.isArray(rawAdConfig.adUrls) ? rawAdConfig.adUrls.map((u) => normalizeUrl(String(u))).filter(Boolean) : parseMultiUrls(rawAdConfig.adsterraUrl);
  const safeUrls = parsedUrls.length ? Array.from(new Set(parsedUrls)) : fallback.adConfig.adUrls || ["https://www.profitablecpmrate.com/sponsor-smartlink-vip"];
  const rawNotice = parsed.noticeBanner && typeof parsed.noticeBanner === "object" ? parsed.noticeBanner : {};
  const toneVal = rawNotice.tone;
  const safeTone = toneVal === "amber" || toneVal === "green" || toneVal === "red" ? toneVal : "purple";
  const normalized = {
    users: Array.isArray(parsed.users) ? parsed.users.filter((u) => u && typeof u.email === "string") : fallback.users,
    links: Array.isArray(parsed.links) ? parsed.links.filter((l) => l && typeof l.shortKey === "string") : fallback.links,
    codes: Array.isArray(parsed.codes) ? parsed.codes.filter((c) => c && typeof c.code === "string") : fallback.codes,
    adConfig: {
      enabled: rawAdConfig.enabled !== false,
      adUrls: safeUrls,
      adsterraUrl: safeUrls.join("\n"),
      adRotationIndex: Math.max(0, Number.parseInt(String(rawAdConfig.adRotationIndex || 0), 10) || 0),
      clickInterval: Math.max(1, Math.min(100, Number.parseInt(String(rawAdConfig.clickInterval || 3), 10) || 3)),
      todayDate: typeof rawAdConfig.todayDate === "string" ? rawAdConfig.todayDate : todayKey(),
      todayAdShows: Math.max(0, Number(rawAdConfig.todayAdShows || 0)),
      lifetimeAdShows: Math.max(0, Number(rawAdConfig.lifetimeAdShows || 0))
    },
    noticeBanner: {
      enabled: Boolean(rawNotice.enabled),
      title: typeof rawNotice.title === "string" ? rawNotice.title.slice(0, 100) : "",
      message: typeof rawNotice.message === "string" ? rawNotice.message.slice(0, 500) : "",
      tone: safeTone,
      updatedAt: Number(rawNotice.updatedAt) || Date.now()
    },
    recentHits: Array.isArray(parsed.recentHits) ? parsed.recentHits.filter((h) => h && typeof h.shortKey === "string" && typeof h.timestamp === "number").slice(0, 150) : []
  };
  if (normalized.adConfig.todayDate !== todayKey()) {
    normalized.adConfig.todayDate = todayKey();
    normalized.adConfig.todayAdShows = 0;
  }
  const hasAdmin = normalized.users.some((u) => u.role === "admin" || u.email === "admin");
  if (!hasAdmin) {
    normalized.users.unshift(fallback.users[0]);
  } else {
    const adm = normalized.users.find((u) => u.role === "admin" || u.email === "admin");
    if (adm) {
      adm.email = "admin";
      adm.role = "admin";
      adm.isBanned = false;
      if (!adm.passwordHash || !adm.passwordHash.includes(":")) {
        adm.passwordHash = hashPassword(process.env.LINKPRO_ADMIN_PASSWORD || "lol123");
      }
    }
  }
  return normalized;
}
function createInitialDb() {
  const now = Date.now();
  const adminPassword = process.env.LINKPRO_ADMIN_PASSWORD || "lol123";
  const defaultAdUrl = "https://www.profitablecpmrate.com/sponsor-smartlink-vip";
  return {
    users: [
      {
        id: "usr_admin",
        email: "admin",
        passwordHash: hashPassword(adminPassword),
        name: "Super Admin",
        role: "admin",
        planName: "VIP Lifetime Admin",
        planExpiresAt: now + 3650 * 864e5,
        createdAt: now - 864e5 * 5,
        isBanned: false,
        sessionToken: "tok_admin_1920",
        rotateEnabled: true
      }
    ],
    links: [],
    codes: [
      {
        id: "c1",
        code: "VIP-7D-2026",
        days: 7,
        planLabel: "7 Days VIP Pass",
        isUsed: false,
        usedBy: null,
        usedAt: null,
        createdAt: now - 864e5
      },
      {
        id: "c2",
        code: "VIP-15D-PRO88",
        days: 15,
        planLabel: "15 Days VIP Pass",
        isUsed: false,
        usedBy: null,
        usedAt: null,
        createdAt: now - 432e5
      },
      {
        id: "c3",
        code: "VIP-30D-GOLD99",
        days: 30,
        planLabel: "30 Days VIP Pass",
        isUsed: false,
        usedBy: null,
        usedAt: null,
        createdAt: now - 216e5
      }
    ],
    adConfig: {
      enabled: true,
      adsterraUrl: defaultAdUrl,
      adUrls: [defaultAdUrl],
      adRotationIndex: 0,
      clickInterval: 3,
      todayDate: todayKey(),
      todayAdShows: 0,
      lifetimeAdShows: 0
    },
    noticeBanner: {
      enabled: false,
      title: "System Notice",
      message: "",
      tone: "purple",
      updatedAt: now
    },
    recentHits: []
  };
}
function loadDatabase() {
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
    const raw = fs.readFileSync(dbFilePath, "utf-8");
    const parsed = JSON.parse(raw);
    return normalizeDatabaseObject(parsed, fallback);
  } catch (err) {
    console.warn("LinkPro DB load fallback:", err);
    return fallback;
  }
}
var db = loadDatabase();
function replaceDatabase(candidate, currentAdminToken) {
  if (!candidate || typeof candidate !== "object") {
    return { ok: false, error: "Invalid backup file format." };
  }
  const obj = candidate;
  const root = obj.database && typeof obj.database === "object" ? obj.database : obj;
  if (!Array.isArray(root.users) || !Array.isArray(root.links) || !Array.isArray(root.codes)) {
    return {
      ok: false,
      error: "Backup JSON must include users, links, and codes arrays."
    };
  }
  const fallback = createInitialDb();
  const nextDb = normalizeDatabaseObject(root, fallback);
  const restoredAdmin = nextDb.users.find((u) => u.role === "admin" || u.email === "admin");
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
      codes: db.codes.length
    }
  };
}
function pushHitLog(entry) {
  if (!Array.isArray(db.recentHits)) {
    db.recentHits = [];
  }
  db.recentHits.unshift(entry);
  if (db.recentHits.length > 150) {
    db.recentHits.length = 150;
  }
}
function saveDatabase(targetDb = db) {
  try {
    const dir = path.dirname(dbFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${dbFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(targetDb, null, 2), "utf-8");
    fs.renameSync(tmp, dbFilePath);
  } catch (err) {
    console.error("Failed to save LinkPro DB:", err);
  }
}
function sanitizeUserForClient(u) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    planName: u.planName,
    planExpiresAt: u.planExpiresAt,
    createdAt: u.createdAt,
    isBanned: u.isBanned,
    banReason: u.banReason || "",
    sessionToken: u.sessionToken,
    rotateEnabled: u.rotateEnabled !== false
  };
}
function serializeLinkForClient(l, baseUrl) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    ...l,
    shortUrl: `${cleanBase}/r/${encodeURIComponent(l.shortKey)}`
  };
}

// server.ts
var rawPort = process.env.PORT;
var PORT = rawPort && /^\d+$/.test(rawPort) ? Number(rawPort) : rawPort || 3e3;
function createRateLimiter(windowMs, max, message) {
  const buckets = /* @__PURE__ */ new Map();
  let lastPrune = Date.now();
  return (req, res, next) => {
    const now = Date.now();
    if (now - lastPrune > windowMs) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
      lastPrune = now;
    }
    const key = req.ip || req.socket.remoteAddress || "unknown";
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
var authLimiter = createRateLimiter(
  10 * 60 * 1e3,
  40,
  "Too many authentication attempts. Please try again in a few minutes."
);
function getRequestBaseUrl(req) {
  const forwardedProto = req.headers["x-forwarded-proto"];
  const proto = typeof forwardedProto === "string" && forwardedProto.trim() ? forwardedProto.split(",")[0].trim() : req.protocol || "http";
  const host = req.get("host") || `localhost:${PORT}`;
  const prefix = req.baseMountPrefix || "";
  return `${proto}://${host}${prefix}`;
}
function escapeHtmlAttr(val) {
  return val.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function extractAuthFailure(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return { ok: false, status: 401, code: "NO_TOKEN", error: "Sign in required." };
  }
  const token = header.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, code: "NO_TOKEN", error: "Sign in required." };
  }
  const emailHintHeader = req.headers["x-linkpro-email"];
  const emailHint = typeof emailHintHeader === "string" ? emailHintHeader.trim().toLowerCase() : "";
  const userByToken = db.users.find((u) => u.sessionToken === token);
  if (userByToken) {
    if (userByToken.isBanned) {
      return {
        ok: false,
        status: 403,
        code: "ACCOUNT_BANNED",
        email: userByToken.email,
        error: userByToken.banReason || "Account Suspended by 19-20 LinkPro Admin. Access to this workspace has been restricted."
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
        code: "ACCOUNT_BANNED",
        email: hintedUser.email,
        error: hintedUser.banReason || "Account Suspended by 19-20 LinkPro Admin. Access to this workspace has been restricted."
      };
    }
    if (hintedUser) {
      return {
        ok: false,
        status: 401,
        code: "TOKEN_REVOKED",
        email: hintedUser.email,
        error: "Your active session token was revoked by 19-20 LinkPro Admin. Please sign in again."
      };
    }
  }
  return {
    ok: false,
    status: 401,
    code: "TOKEN_REVOKED",
    error: "Session expired or revoked. Please sign in again."
  };
}
function requireAuth(req, res, next) {
  const result = extractAuthFailure(req);
  if (!result.ok) {
    res.status(result.status).json({
      error: result.error,
      code: result.code,
      email: result.email || ""
    });
    return;
  }
  req.authUser = result.user;
  next();
}
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== "admin") {
      res.status(403).json({ error: "Admin access required." });
      return;
    }
    next();
  });
}
var regionDisplayNames = typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
function countryCodeToFlag(cc) {
  if (!/^[A-Z]{2}$/.test(cc)) return "\u{1F310}";
  return String.fromCodePoint(127397 + cc.charCodeAt(0), 127397 + cc.charCodeAt(1));
}
function formatCountryCode(cc) {
  const upper = cc.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper) || upper === "XX" || upper === "T1") {
    return "Direct / Unknown \u{1F310}";
  }
  const flag = countryCodeToFlag(upper);
  const name = regionDisplayNames?.of(upper) || upper;
  return `${name} ${flag}`;
}
function detectCountryLabel(req) {
  const headerVal = typeof req.headers["cf-ipcountry"] === "string" && req.headers["cf-ipcountry"] || typeof req.headers["x-vercel-ip-country"] === "string" && req.headers["x-vercel-ip-country"] || typeof req.headers["x-country-code"] === "string" && req.headers["x-country-code"] || typeof req.headers["cloudfront-viewer-country"] === "string" && req.headers["cloudfront-viewer-country"] || "";
  const cc = headerVal.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cc) && cc !== "XX" && cc !== "T1") {
    return formatCountryCode(cc);
  }
  const acceptLang = typeof req.headers["accept-language"] === "string" ? req.headers["accept-language"] : "";
  const regionMatch = acceptLang.match(/[a-z]{2,3}[-_]([A-Z]{2})\b/i);
  if (regionMatch?.[1]) {
    return formatCountryCode(regionMatch[1].toUpperCase());
  }
  return "Direct / Unknown \u{1F310}";
}
function detectDeviceType(req) {
  const ua = typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : "";
  if (/android|iphone|ipad|ipod|mobile|blackberry|iemobile|opera mini|windows phone/i.test(ua)) {
    return "mobile";
  }
  return "desktop";
}
function isVipActive(user) {
  return user.role === "admin" || (Number(user.planExpiresAt) || 0) > Date.now();
}
async function recordLinkHit(link, req) {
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
  link.countryStats = link.countryStats && typeof link.countryStats === "object" ? link.countryStats : {};
  link.countryStats[countryLabel] = (link.countryStats[countryLabel] || 0) + 1;
  link.deviceStats = link.deviceStats && typeof link.deviceStats === "object" ? link.deviceStats : { mobile: 0, desktop: 0 };
  link.deviceStats[deviceType] = (link.deviceStats[deviceType] || 0) + 1;
  link.dailyHistory = link.dailyHistory && typeof link.dailyHistory === "object" ? link.dailyHistory : {};
  link.dailyHistory[isoToday] = (link.dailyHistory[isoToday] || 0) + 1;
  const historyKeys = Object.keys(link.dailyHistory).sort();
  if (historyKeys.length > 35) {
    for (const oldKey of historyKeys.slice(0, historyKeys.length - 35)) {
      delete link.dailyHistory[oldKey];
    }
  }
  const pool = Array.isArray(link.urlPool) && link.urlPool.length > 0 ? link.urlPool : [link.destinationUrl];
  const startIdx = isRotating ? prevClicks % pool.length : 0;
  const ordered = Array.from({ length: pool.length }, (_, k) => pool[(startIdx + k) % pool.length]);
  const brokenSet = new Set(Array.isArray(link.brokenUrls) ? link.brokenUrls : []);
  const healthMap = link.urlHealth && typeof link.urlHealth === "object" ? { ...link.urlHealth } : {};
  const skippedBroken = [];
  let chosenBaseUrl = "";
  for (const candidate of ordered) {
    const cached = healthMap[candidate];
    if (cached && cached.status === "healthy" && now - cached.checkedAt < 12e3) {
      chosenBaseUrl = candidate;
      brokenSet.delete(candidate);
      break;
    }
    const result = await checkDestinationUrlHealth(candidate);
    healthMap[candidate] = result;
    if (result.status === "healthy") {
      brokenSet.delete(candidate);
      chosenBaseUrl = candidate;
      break;
    } else {
      brokenSet.add(candidate);
      skippedBroken.push(candidate);
    }
  }
  const failoverUsed = Boolean(chosenBaseUrl && skippedBroken.length > 0);
  if (!chosenBaseUrl) {
    chosenBaseUrl = ordered[0] || link.destinationUrl;
  }
  link.brokenUrls = Array.from(brokenSet);
  link.urlHealth = healthMap;
  link.lastHealthCheckAt = now;
  const mainHitUrl = resolveMainHitUrl(
    [chosenBaseUrl],
    link.routeMode || "live_redirect",
    link.shortKey,
    prevClicks,
    false
  );
  link.destinationUrl = mainHitUrl;
  const interval = Math.max(1, Number.parseInt(String(db.adConfig.clickInterval), 10) || 3);
  const nextCycle = (link.cycleCounter || 0) + 1;
  const adPool = Array.isArray(db.adConfig.adUrls) && db.adConfig.adUrls.length > 0 ? db.adConfig.adUrls.map((u) => normalizeUrl(u)).filter(Boolean) : parseMultiUrls(db.adConfig.adsterraUrl);
  const rotIdx = Math.max(0, Number(db.adConfig.adRotationIndex || 0));
  const sponsorUrl = adPool.length > 0 ? adPool[rotIdx % adPool.length] : "";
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
    brokenUrlsFound: skippedBroken.length ? skippedBroken : void 0,
    timestamp: now
  });
  saveDatabase();
  return {
    mainHitUrl,
    sponsorUrl: triggerAd ? sponsorUrl : "",
    triggerAd,
    failoverUsed
  };
}
function buildUniqueSlug(desiredSlug) {
  const clean = desiredSlug.replace(/[^a-zA-Z0-9-_]/g, "");
  let candidate = clean || randId(8);
  while (db.links.some((l) => l.shortKey.toLowerCase() === candidate.toLowerCase())) {
    candidate = clean ? `${clean}-${randId(4)}` : randId(8);
  }
  return candidate;
}
async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  const basePrefixRaw = (process.env.PASSENGER_BASE_URI || process.env.BASE_PATH || "").trim();
  const basePrefix = basePrefixRaw && basePrefixRaw !== "/" ? "/" + basePrefixRaw.replace(/^\/+|\/+$/g, "") : "";
  app.use((req, _res, next) => {
    req.baseMountPrefix = basePrefix;
    if (basePrefix && (req.url === basePrefix || req.url.startsWith(`${basePrefix}/`))) {
      req.url = req.url.slice(basePrefix.length) || "/";
    }
    next();
  });
  app.use(express.json({ limit: "10mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "19-20-linkpro",
      storage: "node-json",
      timestamp: Date.now()
    });
  });
  app.get("/r/:slug", async (req, res) => {
    const slug = String(req.params.slug || "").trim();
    const link = db.links.find(
      (l) => l.shortKey.toLowerCase() === slug.toLowerCase() || l.id === slug
    );
    if (!link) {
      res.redirect(302, `${req.baseMountPrefix || ""}/`);
      return;
    }
    const { mainHitUrl, sponsorUrl, triggerAd } = await recordLinkHit(link, req);
    if (!triggerAd || !sponsorUrl) {
      res.redirect(302, mainHitUrl);
      return;
    }
    const safeMain = JSON.stringify(mainHitUrl);
    const safeAd = JSON.stringify(sponsorUrl);
    const attrMain = escapeHtmlAttr(mainHitUrl);
    res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").setHeader("Cache-Control", "no-store, no-cache, must-revalidate").send(`<!doctype html>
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
  });
  app.post("/api/linkpro/auth/login", authLimiter, (req, res) => {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "Please enter both login/email and password." });
      return;
    }
    const idVal = email.trim().toLowerCase();
    if (!idVal || !password) {
      res.status(400).json({ error: "Please enter both login/email and password." });
      return;
    }
    const user = db.users.find((u) => u.email.toLowerCase() === idVal);
    if (!user) {
      res.status(401).json({ error: "Account not found. Please sign up or check your username/email." });
      return;
    }
    if (!verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: "Incorrect password. Please try again." });
      return;
    }
    if (user.isBanned) {
      res.status(403).json({
        code: "ACCOUNT_BANNED",
        email: user.email,
        error: user.banReason || "Account Suspended by 19-20 LinkPro Admin."
      });
      return;
    }
    const tok = user.sessionToken || randToken();
    user.sessionToken = tok;
    saveDatabase();
    res.json({
      token: tok,
      user: sanitizeUserForClient(user)
    });
  });
  app.post("/api/linkpro/auth/register", authLimiter, (req, res) => {
    const { name, email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "Please enter both login/email and password." });
      return;
    }
    const idVal = email.trim().toLowerCase().slice(0, 120);
    if (!idVal || !password) {
      res.status(400).json({ error: "Please enter both login/email and password." });
      return;
    }
    if (password.length < 3 || password.length > 120) {
      res.status(400).json({ error: "Password must be between 3 and 120 characters." });
      return;
    }
    if (db.users.some((u) => u.email.toLowerCase() === idVal)) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    const tok = randToken();
    const now = Date.now();
    const cleanName = typeof name === "string" && name.trim() ? name.trim().slice(0, 60) : idVal.split("@")[0] || idVal;
    const newUser = {
      id: `usr_${now}_${randId(4)}`,
      email: idVal,
      passwordHash: hashPassword(password),
      name: cleanName,
      role: "user",
      planName: "VIP Unlimited Pass",
      planExpiresAt: now + 30 * 864e5,
      createdAt: now,
      isBanned: false,
      sessionToken: tok,
      rotateEnabled: true
    };
    db.users.unshift(newUser);
    saveDatabase();
    res.status(201).json({
      token: tok,
      user: sanitizeUserForClient(newUser)
    });
  });
  app.get("/api/linkpro/state", requireAuth, (req, res) => {
    const user = req.authUser;
    const today = todayKey();
    if (db.adConfig.todayDate !== today) {
      db.adConfig.todayDate = today;
      db.adConfig.todayAdShows = 0;
      saveDatabase();
    }
    const baseUrl = getRequestBaseUrl(req);
    const isAdmin = user.role === "admin";
    const visibleLinks = isAdmin ? db.links : db.links.filter((l) => l.userEmail.toLowerCase() === user.email.toLowerCase());
    const userVisibleLinks = db.links.filter(
      (l) => l.userEmail.toLowerCase() === user.email.toLowerCase()
    );
    const userRecentHits = (db.recentHits || []).filter((h) => h.ownerEmail.toLowerCase() === user.email.toLowerCase()).slice(0, 30);
    res.json({
      user: sanitizeUserForClient(user),
      rotateEnabled: user.rotateEnabled !== false,
      links: visibleLinks.map((l) => serializeLinkForClient(l, baseUrl)),
      analytics: computeAnalytics(userVisibleLinks),
      recentHits: userRecentHits,
      adminRecentHits: isAdmin ? (db.recentHits || []).slice(0, 50) : [],
      noticeBanner: db.noticeBanner,
      adConfig: isAdmin ? db.adConfig : {
        enabled: db.adConfig.enabled,
        clickInterval: db.adConfig.clickInterval
      },
      users: isAdmin ? db.users.map(sanitizeUserForClient) : [],
      codes: isAdmin ? db.codes : []
    });
  });
  app.post("/api/linkpro/rotate-global", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: "VIP_EXPIRED",
        error: "Your VIP pass has expired. Redeem a VIP code to unlock link controls."
      });
      return;
    }
    user.rotateEnabled = !(user.rotateEnabled !== false);
    saveDatabase();
    res.json({ rotateEnabled: user.rotateEnabled });
  });
  app.post("/api/linkpro/links", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: "VIP_EXPIRED",
        error: "Your VIP pass has expired. Please redeem a VIP code to create new links."
      });
      return;
    }
    const body = req.body;
    const genMode = body.genMode === "bulk" ? "bulk" : "single";
    const routeMode = body.routeMode === "live_redirect_tag" ? "live_redirect_tag" : "live_redirect";
    let poolList = [];
    let tag = "general";
    if (genMode === "single") {
      poolList = parseUrlPool(typeof body.rawDest === "string" ? body.rawDest : "");
      if (!poolList.length) {
        res.status(400).json({ error: "Please enter a valid Main Destination URL." });
        return;
      }
      tag = typeof body.campaignTag === "string" && body.campaignTag.trim() ? body.campaignTag.trim().slice(0, 40) : "general";
    } else {
      const bulkRaw = typeof body.bulkUrls === "string" ? body.bulkUrls : "";
      poolList = parseMultiUrls(bulkRaw);
      if (!poolList.length) {
        res.status(400).json({ error: "Please paste at least one valid URL in the Multi-Link box." });
        return;
      }
      tag = typeof body.bulkTag === "string" && body.bulkTag.trim() ? body.bulkTag.trim().slice(0, 40) : "general";
    }
    const customSlugRaw = typeof body.customSlug === "string" ? body.customSlug.trim().replace(/[^a-zA-Z0-9-_]/g, "").slice(0, 40) : "";
    const noteVal = typeof body.note === "string" ? body.note.trim().slice(0, 160) : "";
    const parsedQty = Math.min(50, Math.max(1, Number.parseInt(String(body.qty ?? 1), 10) || 1));
    const countToCreate = genMode === "bulk" ? 1 : parsedQty;
    const now = Date.now();
    const today = todayKey();
    const rotateOn = user.rotateEnabled !== false;
    const created = [];
    for (let i = 0; i < countToCreate; i++) {
      const baseDesired = countToCreate === 1 && customSlugRaw ? customSlugRaw : customSlugRaw ? `${customSlugRaw}-${randId(4)}` : randId(8);
      const slug = buildUniqueSlug(baseDesired);
      const mainTarget = resolveMainHitUrl(poolList, routeMode, slug, i, rotateOn);
      const newLink = {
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
        status: "ACTIVE",
        clicks: 0,
        todayClicks: 0,
        userTodayDate: today,
        adminClicks: 0,
        adminTodayShows: 0,
        adminTodayDate: today,
        cycleCounter: 0,
        lastCountry: null,
        brokenUrls: [],
        urlHealth: {},
        createdAt: now + i
      };
      created.push(newLink);
    }
    db.links = [...created, ...db.links];
    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.status(201).json({
      created: created.map((l) => serializeLinkForClient(l, baseUrl))
    });
  });
  app.post("/api/linkpro/links/:id/hit", requireAuth, async (req, res) => {
    const user = req.authUser;
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    if (user.role !== "admin" && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const hitResult = await recordLinkHit(link, req);
    const baseUrl = getRequestBaseUrl(req);
    res.json({
      ...hitResult,
      link: serializeLinkForClient(link, baseUrl)
    });
  });
  app.post("/api/linkpro/links/:id/check-health", requireAuth, async (req, res) => {
    const user = req.authUser;
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    if (user.role !== "admin" && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const pool = Array.isArray(link.urlPool) && link.urlPool.length > 0 ? link.urlPool : [link.destinationUrl];
    const results = await Promise.all(
      pool.map(async (u) => {
        const status = await checkDestinationUrlHealth(u);
        return [u, status];
      })
    );
    const nextHealth = {};
    const nextBroken = [];
    let firstHealthy = "";
    for (const [url, status] of results) {
      nextHealth[url] = status;
      if (status.status === "broken") {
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
        link.routeMode || "live_redirect",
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
      link: serializeLinkForClient(link, baseUrl)
    });
  });
  app.post("/api/linkpro/links/:id/toggle-rotate", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: "VIP_EXPIRED",
        error: "Your VIP pass has expired. Redeem a VIP code to modify link rotation."
      });
      return;
    }
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    if (user.role !== "admin" && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    link.rotateItem = !(link.rotateItem !== false);
    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({ link: serializeLinkForClient(link, baseUrl) });
  });
  app.patch("/api/linkpro/links/:id", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: "VIP_EXPIRED",
        error: "Your VIP pass has expired. Please redeem a VIP code to edit links."
      });
      return;
    }
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    if (user.role !== "admin" && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const body = req.body;
    const pool = parseMultiUrls(typeof body.rawDest === "string" ? body.rawDest : "");
    if (!pool.length) {
      res.status(400).json({ error: "Enter at least one valid URL." });
      return;
    }
    const nextMode = body.routeMode === "live_redirect_tag" ? "live_redirect_tag" : "live_redirect";
    const nextRot = Boolean(body.rotateItem);
    const rotateOn = user.rotateEnabled !== false && nextRot;
    const poolSet = new Set(pool);
    const prevBroken = Array.isArray(link.brokenUrls) ? link.brokenUrls : [];
    const remainingBroken = prevBroken.filter((u) => poolSet.has(u));
    const prevHealth = link.urlHealth && typeof link.urlHealth === "object" ? link.urlHealth : {};
    const nextHealth = {};
    for (const u of pool) {
      if (prevHealth[u]) {
        nextHealth[u] = prevHealth[u];
      }
    }
    const healthyPool = pool.filter((u) => !remainingBroken.includes(u));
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
    link.brokenUrls = remainingBroken;
    link.urlHealth = nextHealth;
    link.destinationUrl = mainTarget;
    link.campaignTag = typeof body.campaignTag === "string" && body.campaignTag.trim() ? body.campaignTag.trim().slice(0, 40) : "general";
    link.note = typeof body.note === "string" ? body.note.trim().slice(0, 160) : "";
    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({ link: serializeLinkForClient(link, baseUrl) });
  });
  app.delete("/api/linkpro/links/:id", requireAuth, (req, res) => {
    const user = req.authUser;
    const idx = db.links.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    const link = db.links[idx];
    if (user.role !== "admin" && link.userEmail.toLowerCase() !== user.email.toLowerCase()) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    db.links.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
  });
  app.post("/api/linkpro/redeem", requireAuth, (req, res) => {
    const user = req.authUser;
    const { code } = req.body;
    const codeStr = typeof code === "string" ? code.trim().toUpperCase() : "";
    if (!codeStr) {
      res.status(400).json({ error: "Please enter a Redeem Code." });
      return;
    }
    const voucher = db.codes.find((c) => c.code.toUpperCase() === codeStr);
    if (!voucher) {
      res.status(404).json({ error: "Invalid Redeem Code. Please check and try again." });
      return;
    }
    if (voucher.isUsed) {
      res.status(409).json({ error: `This code was already redeemed by ${voucher.usedBy}.` });
      return;
    }
    const base = user.planExpiresAt && user.planExpiresAt > Date.now() ? user.planExpiresAt : Date.now();
    user.planExpiresAt = base + (voucher.days || 7) * 864e5;
    user.planName = voucher.planLabel || `${voucher.days} Days VIP Pass`;
    voucher.isUsed = true;
    voucher.usedBy = user.email;
    voucher.usedAt = Date.now();
    saveDatabase();
    res.json({
      daysAdded: voucher.days || 7,
      user: sanitizeUserForClient(user)
    });
  });
  app.post("/api/linkpro/admin/ad-config", requireAdmin, (req, res) => {
    const body = req.body;
    if (typeof body.enabled === "boolean") {
      db.adConfig.enabled = body.enabled;
    }
    if (Array.isArray(body.adUrls) || typeof body.adsterraUrl === "string") {
      const parsedUrls = Array.isArray(body.adUrls) ? body.adUrls.map((u) => normalizeUrl(String(u))).filter(Boolean) : parseMultiUrls(String(body.adsterraUrl));
      const uniqueUrls = Array.from(new Set(parsedUrls));
      if (!uniqueUrls.length) {
        res.status(400).json({ error: "Please enter at least one valid Admin Ad Link." });
        return;
      }
      db.adConfig.adUrls = uniqueUrls;
      db.adConfig.adsterraUrl = uniqueUrls.join("\n");
      if ((db.adConfig.adRotationIndex || 0) >= uniqueUrls.length) {
        db.adConfig.adRotationIndex = 0;
      }
    }
    if (body.clickInterval !== void 0) {
      const iv = Math.max(
        1,
        Math.min(100, Number.parseInt(String(body.clickInterval), 10) || 3)
      );
      db.adConfig.clickInterval = iv;
    }
    saveDatabase();
    res.json({ adConfig: db.adConfig });
  });
  app.post("/api/linkpro/admin/notice", requireAdmin, (req, res) => {
    const body = req.body;
    const enabled = Boolean(body.enabled);
    const title = typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 100) : "Admin Notice";
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 500) : "";
    const toneRaw = body.tone;
    const tone = toneRaw === "amber" || toneRaw === "green" || toneRaw === "red" ? toneRaw : "purple";
    if (enabled && !message) {
      res.status(400).json({ error: "Please enter a notice message before enabling the banner." });
      return;
    }
    db.noticeBanner = {
      enabled,
      title,
      message,
      tone,
      updatedAt: Date.now()
    };
    saveDatabase();
    res.json({ noticeBanner: db.noticeBanner });
  });
  app.get("/api/linkpro/admin/backup", requireAdmin, (_req, res) => {
    const filename = `19-20-linkpro-backup-${isoDateKey()}.json`;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(
      JSON.stringify(
        {
          version: "19-20-linkpro-v1",
          exportedAt: Date.now(),
          database: db
        },
        null,
        2
      )
    );
  });
  app.post("/api/linkpro/admin/restore", requireAdmin, (req, res) => {
    const result = replaceDatabase(req.body, req.authUser?.sessionToken);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, counts: result.counts });
  });
  app.post("/api/linkpro/admin/codes", requireAdmin, (req, res) => {
    const body = req.body;
    const cleanDays = Math.max(1, Math.min(365, Number.parseInt(String(body.days ?? 7), 10) || 7));
    const cleanQty = Math.min(25, Math.max(1, Number.parseInt(String(body.qty ?? 1), 10) || 1));
    const prefix = typeof body.customPrefix === "string" ? body.customPrefix.trim().toUpperCase().slice(0, 32) : "";
    const existing = new Set(db.codes.map((c) => c.code.toUpperCase()));
    const created = [];
    const now = Date.now();
    for (let i = 0; i < cleanQty; i++) {
      const codeTxt = cleanQty === 1 && prefix ? prefix : prefix ? `${prefix}-${i + 1}` : randCode(cleanDays);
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
        createdAt: now + i
      });
    }
    if (!created.length) {
      res.status(409).json({ error: "Code already exists. Choose a unique code name." });
      return;
    }
    db.codes = [...created.reverse(), ...db.codes];
    saveDatabase();
    res.status(201).json({ count: created.length, codes: db.codes });
  });
  app.delete("/api/linkpro/admin/codes/:id", requireAdmin, (req, res) => {
    const prevLen = db.codes.length;
    db.codes = db.codes.filter((c) => c.id !== req.params.id);
    if (db.codes.length === prevLen) {
      res.status(404).json({ error: "Code not found." });
      return;
    }
    saveDatabase();
    res.json({ ok: true });
  });
  app.post("/api/linkpro/admin/users/:id/days", requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    const extraDays = Math.max(
      1,
      Math.min(3650, Number.parseInt(String(req.body?.days ?? 7), 10) || 7)
    );
    const base = target.planExpiresAt && target.planExpiresAt > Date.now() ? target.planExpiresAt : Date.now();
    target.planExpiresAt = base + extraDays * 864e5;
    target.planName = `VIP Pass (+${extraDays}d Added)`;
    saveDatabase();
    res.json({ user: sanitizeUserForClient(target), extraDays });
  });
  app.patch("/api/linkpro/admin/users/:id/vip", requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    const body = req.body;
    const rawDays = Number.parseInt(String(body?.daysLeft ?? 0), 10);
    const cleanDays = Number.isFinite(rawDays) ? Math.max(0, Math.min(3650, rawDays)) : 0;
    const customPlan = typeof body?.planName === "string" ? body.planName.trim().slice(0, 60) : "";
    if (cleanDays <= 0) {
      target.planExpiresAt = Date.now() - 1e3;
      target.planName = customPlan || "Expired / Free";
    } else {
      target.planExpiresAt = Date.now() + cleanDays * 864e5;
      target.planName = customPlan || `${cleanDays} Days VIP Pass`;
    }
    saveDatabase();
    res.json({ user: sanitizeUserForClient(target) });
  });
  app.post("/api/linkpro/admin/users/:id/revoke-token", requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target || target.role === "admin") {
      res.status(404).json({ error: "Target user not found." });
      return;
    }
    target.sessionToken = null;
    saveDatabase();
    res.json({ user: sanitizeUserForClient(target) });
  });
  app.post("/api/linkpro/admin/users/:id/toggle-ban", requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target || target.role === "admin") {
      res.status(404).json({ error: "Target user not found." });
      return;
    }
    const body = req.body;
    target.isBanned = !target.isBanned;
    if (target.isBanned) {
      const reason = typeof body?.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 160) : "Account Suspended by 19-20 LinkPro Admin.";
      target.banReason = reason;
      target.sessionToken = null;
    } else {
      target.banReason = "";
      target.sessionToken = randToken();
    }
    saveDatabase();
    res.json({ user: sanitizeUserForClient(target) });
  });
  app.delete("/api/linkpro/admin/users/:id", requireAdmin, (req, res) => {
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1 || db.users[idx].role === "admin") {
      res.status(404).json({ error: "Target user not found." });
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
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found" });
  });
  const candidateDistPaths = [
    path2.resolve(appRoot, "dist"),
    path2.resolve(appRoot, "cpanel_dist"),
    path2.resolve(process.cwd(), "dist"),
    path2.resolve(process.cwd(), "cpanel_dist")
  ];
  const distPath = candidateDistPaths.find((p) => fs2.existsSync(path2.join(p, "index.html"))) || candidateDistPaths[0];
  const isProd = process.env.NODE_ENV === "production" || fs2.existsSync(path2.join(distPath, "index.html")) && process.env.VITE_DEV !== "true" && process.argv[1]?.endsWith("server.ts") === false;
  const httpServer = http.createServer(app);
  if (!isProd && process.env.NODE_ENV !== "production") {
    app.get("/manifest.webmanifest", (_req, res) => {
      res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.json({
        name: "19-20 LinkPro \u2014 VIP Console",
        short_name: "19-20 LinkPro",
        description: "Working redirect link studio, URL rotation, real-time click stats, VIP plans, and admin control.",
        start_url: "/",
        display: "standalone",
        display_override: ["standalone", "minimal-ui"],
        background_color: "#f6f8fc",
        theme_color: "#7c3aed",
        lang: "en",
        scope: "/",
        id: "/",
        orientation: "portrait",
        prefer_related_applications: false,
        icons: [
          { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: "/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          }
        ]
      });
    });
    app.get("/sw.js", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.send(
        `self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', () => {});
`
      );
    });
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer }
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(`${path2.sep}index.html`) || filePath.endsWith(`${path2.sep}sw.js`) || filePath.endsWith(`${path2.sep}manifest.webmanifest`)) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          }
        }
      })
    );
    app.use("/assets", (_req, res) => {
      res.status(404).type("text/plain").send("Asset not found");
    });
    app.get("*", (_req, res) => {
      const indexFile = path2.join(distPath, "index.html");
      if (!fs2.existsSync(indexFile)) {
        res.status(500).type("text/plain").send("Frontend build not found (dist/index.html missing). Run npm run build.");
        return;
      }
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.sendFile(indexFile);
    });
  }
  const onListen = () => {
    console.log(`19-20 LinkPro server running on http://0.0.0.0:${PORT}`);
  };
  if (typeof PORT === "number") {
    httpServer.listen(PORT, "0.0.0.0", onListen);
  } else {
    httpServer.listen(PORT, onListen);
  }
}
startServer().catch((err) => {
  console.error("Failed to start 19-20 LinkPro server:", err);
  process.exit(1);
});
