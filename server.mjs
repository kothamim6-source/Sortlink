// server.ts
import "dotenv/config";
import crypto2 from "node:crypto";
import dns2 from "node:dns";
import fs2 from "node:fs";
import http from "node:http";
import net2 from "node:net";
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
  const candidates = [];
  const cwd = process.cwd();
  let thisDir = "";
  try {
    const thisFile = fileURLToPath(import.meta.url);
    thisDir = path.dirname(thisFile);
  } catch {
    thisDir = "";
  }
  for (const dir of [thisDir, cwd, thisDir ? path.dirname(thisDir) : ""]) {
    if (dir && !candidates.includes(dir)) {
      candidates.push(dir);
    }
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "data", "linkpro-db.json")) || fs.existsSync(path.join(dir, "data", "linkpro-db.bak.json"))) {
      return dir;
    }
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "cpanel_dist")) || fs.existsSync(path.join(dir, "server.mjs")) || fs.existsSync(path.join(dir, "package.json")) || fs.existsSync(path.join(dir, "dist"))) {
      return dir;
    }
  }
  return thisDir || cwd;
}
var appRoot = resolveAppRoot();
var uploadsDir = process.env.LINKPRO_UPLOADS_DIR ? path.resolve(process.env.LINKPRO_UPLOADS_DIR) : path.join(appRoot, "data", "uploads");
var dbFilePath = process.env.LINKPRO_DB_PATH ? path.resolve(process.env.LINKPRO_DB_PATH) : path.join(appRoot, "data", "linkpro-db.json");
var dbBackupFilePath = `${dbFilePath.replace(/\.json$/i, "")}.bak.json`;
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
function parseMultiUrls(raw) {
  const parts = (raw || "").split(/[\s|\n\r,]+/).map(normalizeUrl).filter(Boolean);
  return Array.from(new Set(parts));
}
function sanitizeGeoRules(input) {
  if (!Array.isArray(input)) return [];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const rawCc = String(item.countryCode || "").trim().toUpperCase();
    const rawUrl = String(item.url || "");
    if (!/^[A-Z]{2}$/.test(rawCc) || seen.has(rawCc)) continue;
    const cleanUrl = normalizeUrl(rawUrl);
    if (!cleanUrl) continue;
    seen.add(rawCc);
    out.push({ countryCode: rawCc, url: cleanUrl });
    if (out.length >= 40) break;
  }
  return out;
}
function sanitizeDeviceRules(input) {
  if (!input || typeof input !== "object") return {};
  const obj = input;
  const out = {};
  for (const key of ["android", "ios", "desktop"]) {
    if (typeof obj[key] === "string") {
      const clean = normalizeUrl(obj[key]);
      if (clean) out[key] = clean;
    }
  }
  return out;
}
function sanitizeUrlWeights(input, pool) {
  if (!input || typeof input !== "object" || !pool.length) return {};
  const raw = input;
  const out = {};
  for (const url of pool) {
    const val = raw[url];
    const num = Number.parseInt(String(val ?? ""), 10);
    if (Number.isFinite(num) && num >= 1 && num <= 1e3) {
      out[url] = num;
    }
  }
  return out;
}
function sanitizeOgImageInput(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^\/media\/[a-zA-Z0-9._-]{4,140}$/.test(trimmed)) {
    return trimmed;
  }
  return normalizeUrl(trimmed);
}
function sanitizeUtmConfig(input) {
  if (!input || typeof input !== "object") return void 0;
  const obj = input;
  const enabled = Boolean(obj.enabled);
  const cleanField = (val) => typeof val === "string" ? val.trim().slice(0, 80) : "";
  const utmSource = cleanField(obj.utmSource);
  const utmMedium = cleanField(obj.utmMedium);
  const utmCampaign = cleanField(obj.utmCampaign);
  const utmContent = cleanField(obj.utmContent);
  const utmTerm = cleanField(obj.utmTerm);
  if (!enabled && !utmSource && !utmMedium && !utmCampaign && !utmContent && !utmTerm) {
    return void 0;
  }
  return {
    enabled,
    utmSource,
    utmMedium,
    utmCampaign,
    utmContent,
    utmTerm
  };
}
function applyUtmParams(targetUrl, utm, ctx) {
  if (!utm?.enabled || !targetUrl) {
    return { url: targetUrl, applied: false };
  }
  const replaceMacros = (val) => val.replace(/\{slug\}/gi, ctx.slug || "").replace(/\{campaign\}/gi, ctx.campaign || "general").replace(/\{country\}/gi, ctx.country || "XX").replace(/\{device\}/gi, ctx.device || "desktop").replace(/\{os\}/gi, ctx.os || "desktop").replace(/\{browser\}/gi, (ctx.browser || "other").toLowerCase()).replace(/\{domain\}/gi, ctx.domain || "");
  try {
    const parsed = new URL(targetUrl);
    let changed = false;
    const pairs = [
      ["utm_source", utm.utmSource],
      ["utm_medium", utm.utmMedium],
      ["utm_campaign", utm.utmCampaign],
      ["utm_content", utm.utmContent],
      ["utm_term", utm.utmTerm]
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
function normalizeCustomDomain(raw) {
  let val = (raw || "").trim().toLowerCase();
  if (!val) return "";
  val = val.replace(/^https?:\/\//i, "");
  val = val.split(/[/?#]/)[0] || "";
  val = val.split(":")[0] || "";
  val = val.replace(/^\*\./, "");
  val = val.replace(/\.+$/, "");
  if (!val || val.length < 3 || val.length > 253) return "";
  if (val === "localhost" || val.endsWith(".localhost") || val.endsWith(".local") || val.endsWith(".internal") || net.isIP(val)) {
    return "";
  }
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(val)) {
    return "";
  }
  return val;
}
function sanitizeDomainLinkFormat(raw) {
  if (raw === "direct" || raw === "search_app" || raw === "google_translate" || raw === "google_translate_auto" || raw === "google_url" || raw === "auto_mix" || raw === "custom") {
    return raw;
  }
  return "search_app";
}
function sanitizeCustomPrefix(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return "";
  if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed) || /^vbscript:/i.test(trimmed)) {
    return "";
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}
function encodeShortKeyPath(shortKey) {
  return (shortKey || "").split("/").filter(Boolean).map((seg) => encodeURIComponent(seg)).join("/");
}
function deriveDeterministicTag(seed) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const digest = crypto.createHash("sha256").update(seed || "linkpro").digest();
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars.charAt(digest[i] % chars.length);
  }
  return out;
}
function pickAutoMixConcreteFormat(indexOrSeed, hasCustomPrefix = false) {
  const pool = [
    "google_translate_auto",
    "search_app",
    "google_translate",
    "google_url",
    "direct"
  ];
  if (hasCustomPrefix) {
    pool.push("custom");
  }
  if (typeof indexOrSeed === "number" && Number.isFinite(indexOrSeed)) {
    return pool[Math.abs(Math.trunc(indexOrSeed)) % pool.length];
  }
  const digest = crypto.createHash("sha256").update(String(indexOrSeed || "mix")).digest();
  return pool[digest[0] % pool.length];
}
function parseDomainSubmission(rawInput, fallbackFormat, fallbackCustomPrefix, fallbackAppendQueryTag) {
  const raw = (rawInput || "").trim();
  const baseFormat = fallbackFormat || "search_app";
  const basePrefix = sanitizeCustomPrefix(fallbackCustomPrefix);
  const baseTag = fallbackAppendQueryTag === void 0 ? baseFormat !== "direct" : Boolean(fallbackAppendQueryTag);
  if (!raw) {
    return { domain: "", linkFormat: baseFormat, customPrefix: basePrefix, appendQueryTag: baseTag };
  }
  let detectedFormat = baseFormat;
  let detectedPrefix = basePrefix;
  let detectedTag = baseTag;
  let targetForHost = raw;
  const translateMatch = raw.match(
    /^https?:\/\/translate\.google\.com\/translate\?([^#\s]*)/i
  );
  const translateUrlParamMatch = raw.match(
    /^https?:\/\/translate\.google\.com\/translate\?(?:[^#]*?&)?u=([^#\s]+)/i
  );
  const searchAppMatch = raw.match(
    /^https?:\/\/search\.app\/\?(?:[^#]*?&)?link=([^#\s]+)/i
  );
  const googleUrlMatch = raw.match(
    /^https?:\/\/(?:www\.)?google\.com\/url\?(?:[^#]*?&)?(?:q|url)=([^#\s&]+)/i
  );
  if (translateUrlParamMatch?.[1]) {
    const queryPart = translateMatch?.[1] || "";
    detectedFormat = /(?:^|&)sl=auto(?:&|$)/i.test(queryPart) ? "google_translate_auto" : "google_translate";
    detectedPrefix = "";
    try {
      targetForHost = decodeURIComponent(translateUrlParamMatch[1]);
    } catch {
      targetForHost = translateUrlParamMatch[1];
    }
    if (/[?&][A-Za-z0-9]{4,10}(?:&|$)/.test(targetForHost)) {
      detectedTag = true;
    }
  } else if (searchAppMatch?.[1]) {
    detectedFormat = "search_app";
    detectedPrefix = "";
    try {
      targetForHost = decodeURIComponent(searchAppMatch[1]);
    } catch {
      targetForHost = searchAppMatch[1];
    }
    if (/[?&][A-Za-z0-9]{4,10}(?:&|$)/.test(targetForHost)) {
      detectedTag = true;
    }
  } else if (googleUrlMatch?.[1]) {
    detectedFormat = "google_url";
    detectedPrefix = "";
    try {
      targetForHost = decodeURIComponent(googleUrlMatch[1]);
    } catch {
      targetForHost = googleUrlMatch[1];
    }
    if (/[?&][A-Za-z0-9]{4,10}(?:&|$)/.test(targetForHost)) {
      detectedTag = true;
    }
  }
  const cleanDomain = normalizeCustomDomain(targetForHost);
  return {
    domain: cleanDomain,
    linkFormat: detectedFormat,
    customPrefix: detectedFormat === "custom" ? detectedPrefix : "",
    appendQueryTag: detectedTag
  };
}
function encodeInnerQuerySeparators(rawUrl) {
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1) return rawUrl;
  const base = rawUrl.slice(0, qIdx + 1);
  const query = rawUrl.slice(qIdx + 1).replace(/&/g, "%26");
  return `${base}${query}`;
}
function buildFormattedShortUrl(directShortUrl, shortKey, format, appendQueryTag, queryTag, customPrefix) {
  const cleanTag = (queryTag || "").replace(/[^a-zA-Z0-9_-]/g, "");
  const taggedDirectUrl = appendQueryTag && cleanTag ? `${directShortUrl}${directShortUrl.includes("?") ? "&" : "?"}${cleanTag}` : directShortUrl;
  const paramSafeTaggedUrl = encodeInnerQuerySeparators(taggedDirectUrl);
  const resolvedFormat = format === "auto_mix" ? pickAutoMixConcreteFormat(shortKey || taggedDirectUrl, Boolean(customPrefix)) : format;
  if (resolvedFormat === "direct") {
    return taggedDirectUrl;
  }
  if (resolvedFormat === "google_translate") {
    return `https://translate.google.com/translate?u=${paramSafeTaggedUrl}`;
  }
  if (resolvedFormat === "google_translate_auto") {
    return `https://translate.google.com/translate?sl=auto&tl=en&hl=en&u=${paramSafeTaggedUrl}`;
  }
  if (resolvedFormat === "google_url") {
    return `https://www.google.com/url?q=${paramSafeTaggedUrl}`;
  }
  if (resolvedFormat === "custom" && customPrefix) {
    const prefix = sanitizeCustomPrefix(customPrefix);
    if (prefix.includes("{url}") || prefix.includes("{slug}") || prefix.includes("{tag}")) {
      return prefix.replace(/\{url\}/g, paramSafeTaggedUrl).replace(/\{slug\}/g, encodeShortKeyPath(shortKey)).replace(/\{tag\}/g, cleanTag);
    }
    if (prefix.includes("?") && appendQueryTag && cleanTag) {
      return `${prefix}${encodeInnerQuerySeparators(`${directShortUrl}${directShortUrl.includes("?") ? "&" : "?"}${cleanTag}`)}`;
    }
    return `${prefix}${prefix.includes("?") ? paramSafeTaggedUrl : taggedDirectUrl}`;
  }
  return `https://search.app/?link=${paramSafeTaggedUrl}`;
}
function generateSubdomainLabel() {
  const letters = "abcdefghjkmnpqrstuvwxyz";
  const alnum = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = letters.charAt(crypto.randomInt(0, letters.length));
  for (let i = 0; i < 5; i++) {
    out += alnum.charAt(crypto.randomInt(0, alnum.length));
  }
  return out;
}
function ensureDailySubdomainFresh(d, forceRotate = false) {
  if (!d.dailySubdomainEnabled) return false;
  const today = isoDateKey();
  if (!forceRotate && d.activeSubdomain && d.activeSubdomainDate === today) {
    return false;
  }
  const prev = (d.activeSubdomain || "").trim().toLowerCase();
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
function refreshAllDailySubdomains() {
  let changed = false;
  for (const d of db.customDomains || []) {
    if (ensureDailySubdomainFresh(d, false)) {
      changed = true;
    }
  }
  return changed;
}
function getEffectiveDomainHost(d) {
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
function generateNaturalBlogSlug() {
  const prefixes = [
    "daily-guide",
    "latest-update",
    "helpful-tips",
    "community-post",
    "tech-digest",
    "smart-insights",
    "featured-notes",
    "trend-review"
  ];
  const topics = [
    "resources",
    "overview",
    "checklist",
    "highlights",
    "edition",
    "summary",
    "article",
    "insights"
  ];
  const p = prefixes[crypto.randomInt(0, prefixes.length)];
  const t = topics[crypto.randomInt(0, topics.length)];
  const suffix = randId(4).toLowerCase();
  return `${p}-${t}-${suffix}`;
}
function generateDeepNewsPathSlug() {
  const sections = ["news", "article", "blog", "post", "stories", "digest"];
  const sec = sections[crypto.randomInt(0, sections.length)];
  const now = /* @__PURE__ */ new Date();
  const yr = String(now.getUTCFullYear());
  const mo = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${sec}/${yr}/${mo}/${generateNaturalBlogSlug()}`;
}
function allocateFreshLinkSubdomainHost(d) {
  const base = normalizeCustomDomain(d.domain) || d.domain.toLowerCase();
  if (!d.dailySubdomainEnabled) {
    return getEffectiveDomainHost(d);
  }
  const prefixes = ["blog", "news", "post", "tips", "read", "info", "hub", "feed", "note"];
  const tag = prefixes[crypto.randomInt(0, prefixes.length)];
  const label = `${tag}-${generateSubdomainLabel()}`;
  const history = Array.isArray(d.previousSubdomains) ? d.previousSubdomains : [];
  if (!history.includes(label)) {
    d.previousSubdomains = [label, ...history].slice(0, 80);
  }
  return `${label}.${base}`;
}
function matchesCustomDomainRecord(host, d) {
  const cleanHost = normalizeCustomDomain(host);
  const base = normalizeCustomDomain(d.domain);
  if (!cleanHost || !base) return false;
  return cleanHost === base || cleanHost.endsWith(`.${base}`);
}
function serializeCustomDomainForClient(d) {
  return {
    ...d,
    effectiveDomain: getEffectiveDomainHost(d)
  };
}
function getWorkspaceOwnerEmail(user) {
  return (user.teamOwnerEmail || user.email).trim().toLowerCase();
}
function getLinkWorkspaceEmail(link) {
  return (link.workspaceOwner || link.userEmail).trim().toLowerCase();
}
function collectAllLinkUrls(link) {
  const set = /* @__PURE__ */ new Set();
  const pool = Array.isArray(link.urlPool) && link.urlPool.length > 0 ? link.urlPool : [link.destinationUrl];
  for (const u of pool) {
    if (u) set.add(u);
  }
  if (Array.isArray(link.geoRules)) {
    for (const r of link.geoRules) {
      if (r?.url) set.add(r.url);
    }
  }
  if (link.deviceRules && typeof link.deviceRules === "object") {
    for (const u of Object.values(link.deviceRules)) {
      if (u) set.add(u);
    }
  }
  return Array.from(set);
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
async function checkDestinationUrlHealth(rawUrl, timeoutMs = 2500) {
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
      signal: AbortSignal.timeout(Math.max(400, timeoutMs)),
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Upgrade-Insecure-Requests": "1"
      }
    });
    let bodySnippet = "";
    if (method === "GET" && (res.status === 403 || res.status === 503) && res.body) {
      try {
        const reader = res.body.getReader();
        const { value } = await reader.read();
        if (value) {
          bodySnippet = Buffer.from(value).toString("utf-8", 0, Math.min(value.length, 2048));
        }
        await reader.cancel().catch(() => void 0);
      } catch {
      }
    } else if (res.body) {
      try {
        await res.body.cancel();
      } catch {
      }
    }
    return { res, bodySnippet };
  };
  try {
    let { res, bodySnippet } = await probe("HEAD");
    if (res.status === 405 || res.status === 501 || res.status === 403 || res.status === 400 || res.status === 406 || res.status === 429 || res.status === 503) {
      ({ res, bodySnippet } = await probe("GET"));
    }
    if (res.status >= 200 && res.status < 400) {
      return {
        status: "healthy",
        reason: `HTTP ${res.status}`,
        statusCode: res.status,
        checkedAt
      };
    }
    const cfMitigated = (res.headers.get("cf-mitigated") || "").toLowerCase();
    const serverHeader = (res.headers.get("server") || "").toLowerCase();
    const hasChallengeMarker = cfMitigated === "challenge" || /cloudflare|ddos-guard|sucuri|akamai|imperva/i.test(serverHeader) || /just a moment|challenge-platform|cf-chl|ddos-guard|imunify360/i.test(bodySnippet);
    if (res.status === 403 || res.status === 401 || res.status === 406 || res.status === 429 || res.status === 503 && hasChallengeMarker) {
      return {
        status: "healthy",
        reason: hasChallengeMarker ? `HTTP ${res.status} (WAF / Bot Shield \u2014 Live)` : `HTTP ${res.status} (Protected \u2014 Live in Browsers)`,
        statusCode: res.status,
        checkedAt
      };
    }
    const reasonMap = {
      404: "HTTP 404 Not Found",
      410: "HTTP 410 Removed",
      451: "HTTP 451 Unavailable",
      500: "HTTP 500 Server Error",
      502: "HTTP 502 Bad Gateway",
      503: "HTTP 503 Service Unavailable",
      504: "HTTP 504 Gateway Timeout",
      521: "HTTP 521 Origin Server Down",
      522: "HTTP 522 Origin Timeout",
      523: "HTTP 523 Origin Unreachable"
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
async function checkUrlsHealthBatch(urls, concurrency = 10) {
  const unique = Array.from(new Set(urls.filter(Boolean)));
  const results = {};
  for (let i = 0; i < unique.length; i += concurrency) {
    const slice = unique.slice(i, i + concurrency);
    const settled = await Promise.all(
      slice.map(async (u) => {
        const status = await checkDestinationUrlHealth(u);
        return [u, status];
      })
    );
    for (const [u, status] of settled) {
      results[u] = status;
    }
  }
  return results;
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
  let android = 0;
  let ios = 0;
  let botsBlocked = 0;
  const countries = {};
  const browserMap = {};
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
      android += Number(link.deviceStats.android || 0);
      ios += Number(link.deviceStats.ios || 0);
    }
    botsBlocked += Number(link.botsBlocked || 0);
    if (link.browserStats && typeof link.browserStats === "object") {
      for (const [br, count] of Object.entries(link.browserStats)) {
        if (!br) continue;
        browserMap[br] = (browserMap[br] || 0) + Number(count || 0);
      }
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
  const topCountries = Object.entries(countries).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([country, clicks]) => ({ country, clicks }));
  const browsers = Object.entries(browserMap).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([browser, clicks]) => ({ browser, clicks }));
  return {
    last7Days,
    devices: { mobile, desktop, android, ios },
    browsers,
    botsBlocked,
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
  const rawMonitor = parsed.healthMonitor && typeof parsed.healthMonitor === "object" ? parsed.healthMonitor : {};
  const rawBrand = parsed.brandSecurity && typeof parsed.brandSecurity === "object" ? parsed.brandSecurity : {};
  const rawAuto = parsed.domainAutoConnect && typeof parsed.domainAutoConnect === "object" ? parsed.domainAutoConnect : {};
  const safeProvider = rawAuto.provider === "cloudflare" || rawAuto.provider === "vercel" ? rawAuto.provider : "none";
  const normalized = {
    users: Array.isArray(parsed.users) ? parsed.users.filter((u) => u && typeof u.email === "string") : fallback.users,
    links: Array.isArray(parsed.links) ? parsed.links.filter((l) => l && typeof l.shortKey === "string") : fallback.links,
    codes: Array.isArray(parsed.codes) ? parsed.codes.filter((c) => c && typeof c.code === "string") : fallback.codes,
    customDomains: Array.isArray(parsed.customDomains) ? parsed.customDomains.filter((d) => d && typeof d.domain === "string") : fallback.customDomains,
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
      telegramBotToken: typeof rawMonitor.telegramBotToken === "string" ? rawMonitor.telegramBotToken.trim().slice(0, 120) : "",
      telegramChatId: typeof rawMonitor.telegramChatId === "string" ? rawMonitor.telegramChatId.trim().slice(0, 64) : ""
    },
    brandSecurity: {
      hideDashboardOnCustomDomains: rawBrand.hideDashboardOnCustomDomains !== false,
      rootAction: rawBrand.rootAction === "redirect" ? "redirect" : "blank",
      rootRedirectUrl: typeof rawBrand.rootRedirectUrl === "string" ? normalizeUrl(rawBrand.rootRedirectUrl) : "",
      disallowHostDomainForLinks: rawBrand.disallowHostDomainForLinks !== false
    },
    domainAutoConnect: {
      provider: safeProvider,
      originUrl: typeof rawAuto.originUrl === "string" ? normalizeUrl(rawAuto.originUrl) : "",
      cloudflareApiToken: typeof rawAuto.cloudflareApiToken === "string" ? rawAuto.cloudflareApiToken.trim().slice(0, 200) : "",
      cloudflareAccountId: typeof rawAuto.cloudflareAccountId === "string" ? rawAuto.cloudflareAccountId.trim().slice(0, 80) : "",
      vercelApiToken: typeof rawAuto.vercelApiToken === "string" ? rawAuto.vercelApiToken.trim().slice(0, 200) : "",
      vercelTeamId: typeof rawAuto.vercelTeamId === "string" ? rawAuto.vercelTeamId.trim().slice(0, 80) : "",
      vercelProjectId: typeof rawAuto.vercelProjectId === "string" ? rawAuto.vercelProjectId.trim().slice(0, 80) : "",
      vercelProjectName: typeof rawAuto.vercelProjectName === "string" && rawAuto.vercelProjectName.trim() ? rawAuto.vercelProjectName.trim().slice(0, 64) : "linkpro-domain-proxy",
      lastConnectedAt: Math.max(0, Number(rawAuto.lastConnectedAt) || 0),
      lastStatusMessage: typeof rawAuto.lastStatusMessage === "string" ? rawAuto.lastStatusMessage.slice(0, 240) : ""
    },
    domainRotationIndex: Math.max(
      0,
      Number.parseInt(String(parsed.domainRotationIndex ?? 0), 10) || 0
    ),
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
  for (const l of normalized.links) {
    if (!l.urlHealth || typeof l.urlHealth !== "object") continue;
    let changed = false;
    for (const [u, st] of Object.entries(l.urlHealth)) {
      if (st && st.status === "broken" && (st.statusCode === 403 || st.statusCode === 401 || st.statusCode === 406 || st.statusCode === 429 || /HTTP (?:403|401|406|429)\b/i.test(st.reason || ""))) {
        l.urlHealth[u] = {
          status: "healthy",
          reason: `HTTP ${st.statusCode || 403} (WAF / Browser Check \u2014 Live)`,
          statusCode: st.statusCode || 403,
          checkedAt: st.checkedAt || Date.now()
        };
        changed = true;
      }
    }
    if (changed) {
      l.brokenUrls = Object.entries(l.urlHealth).filter(([, st]) => st?.status === "broken").map(([u]) => u);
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
    customDomains: [],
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
    healthMonitor: {
      enabled: true,
      intervalMinutes: 5,
      lastSweepAt: 0,
      lastSweepCheckedLinks: 0,
      lastSweepCheckedUrls: 0,
      lastSweepBrokenUrls: 0,
      telegramBotToken: "",
      telegramChatId: ""
    },
    brandSecurity: {
      hideDashboardOnCustomDomains: true,
      rootAction: "blank",
      rootRedirectUrl: "",
      disallowHostDomainForLinks: true
    },
    domainAutoConnect: {
      provider: "none",
      originUrl: "",
      cloudflareApiToken: "",
      cloudflareAccountId: "",
      vercelApiToken: "",
      vercelTeamId: "",
      vercelProjectId: "",
      vercelProjectName: "linkpro-domain-proxy",
      lastConnectedAt: 0,
      lastStatusMessage: ""
    },
    domainRotationIndex: 0,
    recentHits: []
  };
}
var dbRecoveredFromBackup = false;
var dbLoadHadCorruptFile = false;
function readAndNormalizeDbFile(filePath, fallback) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf-8").trim();
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  return normalizeDatabaseObject(parsed, fallback);
}
function loadDatabase() {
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
    console.error("Primary LinkPro DB unreadable, attempting backup restore:", err);
    try {
      if (fs.existsSync(dbFilePath)) {
        const corruptCopy = path.join(dir, `linkpro-db.corrupt-${Date.now()}.json`);
        fs.copyFileSync(dbFilePath, corruptCopy);
      }
    } catch {
    }
  }
  try {
    const restored = readAndNormalizeDbFile(dbBackupFilePath, fallback);
    if (restored) {
      dbRecoveredFromBackup = true;
      console.warn("Restored LinkPro DB cleanly from rolling backup:", dbBackupFilePath);
      try {
        const tmp = `${dbFilePath}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(restored, null, 2), "utf-8");
        fs.renameSync(tmp, dbFilePath);
      } catch {
      }
      return restored;
    }
  } catch (bakErr) {
    console.error("Backup LinkPro DB unreadable:", bakErr);
  }
  if (!dbLoadHadCorruptFile && !fs.existsSync(dbFilePath)) {
    saveDatabase(fallback);
  }
  return fallback;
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
  db.customDomains = nextDb.customDomains;
  db.adConfig = nextDb.adConfig;
  db.noticeBanner = nextDb.noticeBanner;
  db.healthMonitor = nextDb.healthMonitor;
  db.brandSecurity = nextDb.brandSecurity;
  db.domainAutoConnect = nextDb.domainAutoConnect;
  db.domainRotationIndex = nextDb.domainRotationIndex;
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
    const serialized = JSON.stringify(targetDb, null, 2);
    const tmp = `${dbFilePath}.tmp`;
    fs.writeFileSync(tmp, serialized, "utf-8");
    fs.renameSync(tmp, dbFilePath);
    const hasMeaningfulState = Array.isArray(targetDb.customDomains) && targetDb.customDomains.length > 0 || Array.isArray(targetDb.links) && targetDb.links.length > 0 || Array.isArray(targetDb.users) && targetDb.users.length > 1 || !dbLoadHadCorruptFile || dbRecoveredFromBackup;
    if (hasMeaningfulState) {
      const bakTmp = `${dbBackupFilePath}.tmp`;
      fs.writeFileSync(bakTmp, serialized, "utf-8");
      fs.renameSync(bakTmp, dbBackupFilePath);
    }
  } catch (err) {
    console.error("Failed to save LinkPro DB:", err);
  }
}
function sanitizeUserForClient(u, owner) {
  const effectiveOwner = owner || (u.teamOwnerEmail ? db.users.find((x) => x.email.toLowerCase() === u.teamOwnerEmail.toLowerCase()) : void 0);
  const workspaceOwnerEmail = getWorkspaceOwnerEmail(u);
  const teamRole = u.teamOwnerEmail ? u.teamRole || "member" : "owner";
  const defaultPerms = teamRole === "owner" ? { canCreateLinks: true, canEditLinks: true, canDeleteLinks: true, canManageDomains: true } : teamRole === "manager" ? { canCreateLinks: true, canEditLinks: true, canDeleteLinks: true, canManageDomains: true } : { canCreateLinks: true, canEditLinks: true, canDeleteLinks: false, canManageDomains: false };
  const effectiveExpiresAt = effectiveOwner ? Math.max(Number(u.planExpiresAt) || 0, Number(effectiveOwner.planExpiresAt) || 0) : u.planExpiresAt;
  const effectivePlanName = effectiveOwner ? `Team (${effectiveOwner.planName})` : u.planName;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    planName: effectivePlanName,
    planExpiresAt: effectiveExpiresAt,
    createdAt: u.createdAt,
    isBanned: u.isBanned || Boolean(effectiveOwner?.isBanned),
    banReason: u.banReason || effectiveOwner?.banReason || "",
    sessionToken: u.sessionToken,
    rotateEnabled: u.rotateEnabled !== false,
    teamOwnerEmail: u.teamOwnerEmail || "",
    workspaceOwnerEmail,
    teamRole,
    teamPermissions: u.teamPermissions ? { ...defaultPerms, ...u.teamPermissions } : defaultPerms
  };
}
function serializeLinkForClient(l, baseUrl) {
  if (refreshAllDailySubdomains()) {
    saveDatabase();
  }
  const globalDefault = (db.customDomains || []).find((d) => (d.isGlobal || d.workspaceOwner === "__global__") && d.isDefault) || (db.customDomains || []).find((d) => d.isGlobal || d.workspaceOwner === "__global__");
  const cleanDomain = l.customDomain ? normalizeCustomDomain(l.customDomain) : db.brandSecurity?.disallowHostDomainForLinks && globalDefault ? getEffectiveDomainHost(globalDefault) : "";
  const matchedDomainRecord = cleanDomain ? (db.customDomains || []).find((d) => matchesCustomDomainRecord(cleanDomain, d)) : globalDefault;
  const cleanBase = cleanDomain ? `https://${cleanDomain}` : baseUrl.replace(/\/+$/, "");
  const directShortUrl = `${cleanBase}/${encodeShortKeyPath(l.shortKey)}`;
  const queryTag = typeof l.queryTag === "string" && l.queryTag.trim() || deriveDeterministicTag(`${l.id || ""}:${l.shortKey}`);
  const configuredFormat = l.linkFormat ? sanitizeDomainLinkFormat(l.linkFormat) : matchedDomainRecord?.linkFormat ? sanitizeDomainLinkFormat(matchedDomainRecord.linkFormat) : "search_app";
  const customPrefix = matchedDomainRecord?.customPrefix || "";
  const domainFormat = configuredFormat === "auto_mix" ? pickAutoMixConcreteFormat(`${l.id || ""}:${l.shortKey}`, Boolean(customPrefix)) : configuredFormat;
  const appendQueryTag = matchedDomainRecord?.appendQueryTag !== void 0 ? Boolean(matchedDomainRecord.appendQueryTag) : domainFormat !== "direct";
  const taggedForWrapper = encodeInnerQuerySeparators(
    appendQueryTag ? `${directShortUrl}?${queryTag}` : directShortUrl
  );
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
    customDomain: cleanDomain || "",
    domainFormat,
    directUrl: directShortUrl,
    searchAppUrl: `https://search.app/?link=${taggedForWrapper}`,
    translateUrl: `https://translate.google.com/translate?u=${taggedForWrapper}`,
    translateAutoUrl: `https://translate.google.com/translate?sl=auto&tl=en&hl=en&u=${taggedForWrapper}`,
    googleUrl: `https://www.google.com/url?q=${taggedForWrapper}`,
    shortUrl: formattedShortUrl
  };
}
function sanitizeHealthMonitorForClient(cfg, isAdmin) {
  return {
    enabled: cfg.enabled !== false,
    intervalMinutes: cfg.intervalMinutes || 5,
    lastSweepAt: cfg.lastSweepAt || 0,
    lastSweepCheckedLinks: cfg.lastSweepCheckedLinks || 0,
    lastSweepCheckedUrls: cfg.lastSweepCheckedUrls || 0,
    lastSweepBrokenUrls: cfg.lastSweepBrokenUrls || 0,
    telegramConfigured: Boolean(cfg.telegramBotToken && cfg.telegramChatId),
    ...isAdmin ? {
      telegramChatId: cfg.telegramChatId || "",
      hasTelegramToken: Boolean(cfg.telegramBotToken)
    } : {}
  };
}
function sanitizeDomainAutoConnectForClient(cfg) {
  return {
    provider: cfg.provider || "none",
    originUrl: cfg.originUrl || "",
    hasCloudflareToken: Boolean(cfg.cloudflareApiToken),
    cloudflareAccountId: cfg.cloudflareAccountId || "",
    hasVercelToken: Boolean(cfg.vercelApiToken),
    vercelTeamId: cfg.vercelTeamId || "",
    vercelProjectId: cfg.vercelProjectId || "",
    vercelProjectName: cfg.vercelProjectName || "linkpro-domain-proxy",
    lastConnectedAt: cfg.lastConnectedAt || 0,
    lastStatusMessage: cfg.lastStatusMessage || ""
  };
}

// server/domain-autoconnect.ts
function buildOriginUrl(cfg, fallbackOrigin) {
  const raw = (cfg.originUrl || fallbackOrigin || "").trim();
  if (!raw) return "";
  return raw.replace(/\/+$/, "");
}
function buildEdgeProxySource(originUrl) {
  const safeOrigin = JSON.stringify(originUrl);
  return `export const config = { runtime: "edge" };
export default async function handler(request) {
  const url = new URL(request.url);
  const target = ${safeOrigin} + url.pathname + url.search;
  const headers = new Headers(request.headers);
  headers.set("X-LinkPro-Host", url.hostname);
  headers.delete("host");
  return fetch(target, {
    method: request.method,
    headers,
    body: request.method !== "GET" && request.method !== "HEAD" ? request.body : undefined,
    redirect: "manual",
  });
}
`;
}
function buildCfWorkerSource(originUrl) {
  const safeOrigin = JSON.stringify(originUrl);
  return `export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = ${safeOrigin} + url.pathname + url.search;
    const headers = new Headers(request.headers);
    headers.set("X-LinkPro-Host", url.hostname);
    headers.delete("host");
    return fetch(target, {
      method: request.method,
      headers,
      body: request.method !== "GET" && request.method !== "HEAD" ? request.body : undefined,
      redirect: "manual",
    });
  }
};
`;
}
function vercelTeamQuery(teamId) {
  return teamId ? `teamId=${encodeURIComponent(teamId)}` : "";
}
function appendQuery(url, q) {
  if (!q) return url;
  return url.includes("?") ? `${url}&${q}` : `${url}?${q}`;
}
async function vercelFetch(token, teamId, path3, init = {}) {
  const fullUrl = appendQuery(`https://api.vercel.com${path3}`, vercelTeamQuery(teamId));
  const res = await fetch(fullUrl, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...init.headers || {}
    },
    signal: AbortSignal.timeout(2e4)
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}
function extractVercelError(data, fallback) {
  const errObj = data.error;
  if (errObj && typeof errObj.message === "string" && errObj.message.trim()) {
    return errObj.message.trim();
  }
  if (typeof data.message === "string" && data.message.trim()) {
    return data.message.trim();
  }
  return fallback;
}
async function ensureVercelProxyProject(cfg, originUrl) {
  const token = cfg.vercelApiToken.trim();
  const teamId = cfg.vercelTeamId.trim();
  const projectName = (cfg.vercelProjectName || "linkpro-domain-proxy").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "") || "linkpro-domain-proxy";
  cfg.vercelProjectName = projectName;
  const userCheck = await vercelFetch(token, "", "/v2/user", { method: "GET" });
  if (userCheck.status >= 400) {
    throw new Error(extractVercelError(userCheck.data, "Invalid Vercel API Token."));
  }
  const projLookup = await vercelFetch(
    token,
    teamId,
    `/v9/projects/${encodeURIComponent(projectName)}`,
    { method: "GET" }
  );
  let projectId = typeof projLookup.data.id === "string" ? projLookup.data.id : cfg.vercelProjectId || "";
  if (projLookup.status === 404 || !projectId) {
    const createProj = await vercelFetch(token, teamId, "/v10/projects", {
      method: "POST",
      body: JSON.stringify({ name: projectName })
    });
    if (createProj.status >= 400 && createProj.status !== 409) {
      throw new Error(extractVercelError(createProj.data, "Failed to create Vercel proxy project."));
    }
    if (typeof createProj.data.id === "string") {
      projectId = createProj.data.id;
    }
  }
  const vercelJson = JSON.stringify(
    {
      rewrites: [{ source: "/(.*)", destination: "/api/proxy" }]
    },
    null,
    2
  );
  const proxyJs = buildEdgeProxySource(originUrl);
  const deployRes = await vercelFetch(
    token,
    teamId,
    "/v13/deployments?skipAutoDetectionConfirmation=1",
    {
      method: "POST",
      body: JSON.stringify({
        name: projectName,
        project: projectId || projectName,
        target: "production",
        projectSettings: { framework: null },
        files: [
          { file: "vercel.json", data: vercelJson },
          { file: "api/proxy.js", data: proxyJs }
        ]
      })
    }
  );
  if (deployRes.status >= 400) {
    throw new Error(extractVercelError(deployRes.data, "Vercel proxy deployment failed."));
  }
  if (typeof deployRes.data.projectId === "string" && deployRes.data.projectId) {
    projectId = deployRes.data.projectId;
  }
  cfg.vercelProjectId = projectId || projectName;
  const deploymentUrl = typeof deployRes.data.url === "string" && deployRes.data.url ? `https://${deployRes.data.url}` : `https://${projectName}.vercel.app`;
  return { projectId: cfg.vercelProjectId, projectName, deploymentUrl };
}
async function cfFetch(token, path3, init = {}) {
  const headers = {
    Authorization: `Bearer ${token}`
  };
  if (!(init.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`https://api.cloudflare.com/client/v4${path3}`, {
    ...init,
    headers: {
      ...headers,
      ...init.headers
    },
    signal: AbortSignal.timeout(2e4)
  });
  const text = await res.text();
  let parsed = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { success: false, errors: [{ message: text || "Cloudflare API error" }] };
  }
  return {
    status: res.status,
    ok: Boolean(parsed.success) && res.status < 400,
    result: parsed.result,
    errors: Array.isArray(parsed.errors) ? parsed.errors : []
  };
}
function extractCfError(res, fallback) {
  const first = res.errors.find((e) => typeof e?.message === "string" && e.message.trim());
  return first?.message?.trim() || fallback;
}
async function ensureCloudflareWorker(cfg, originUrl) {
  const token = cfg.cloudflareApiToken.trim();
  let accountId = cfg.cloudflareAccountId.trim();
  if (!accountId) {
    const accRes = await cfFetch(token, "/accounts?per_page=5", { method: "GET" });
    if (!accRes.ok || !Array.isArray(accRes.result) || accRes.result.length === 0) {
      throw new Error(
        extractCfError(accRes, "Could not fetch Cloudflare Account ID. Check token permissions or enter Account ID manually.")
      );
    }
    const firstAcc = accRes.result[0];
    if (!firstAcc?.id) {
      throw new Error("No Cloudflare account found for this API token.");
    }
    accountId = firstAcc.id;
    cfg.cloudflareAccountId = accountId;
  }
  const workerName = "linkpro-domain-proxy";
  const form = new FormData();
  form.append(
    "metadata",
    new Blob(
      [
        JSON.stringify({
          main_module: "worker.js",
          compatibility_date: "2024-11-01"
        })
      ],
      { type: "application/json" }
    )
  );
  form.append(
    "worker.js",
    new Blob([buildCfWorkerSource(originUrl)], { type: "application/javascript+module" }),
    "worker.js"
  );
  const uploadRes = await cfFetch(
    token,
    `/accounts/${encodeURIComponent(accountId)}/workers/scripts/${workerName}`,
    {
      method: "PUT",
      body: form
    }
  );
  if (!uploadRes.ok) {
    throw new Error(
      extractCfError(
        uploadRes,
        "Failed to deploy Cloudflare Worker script (ensure token has Workers Scripts:Edit permission)."
      )
    );
  }
  return { accountId, workerName };
}
async function verifyAndSetupProvider(cfg, fallbackOrigin) {
  const originUrl = buildOriginUrl(cfg, fallbackOrigin);
  if (!originUrl) {
    return { ok: false, message: "Origin Hosting URL is required (e.g. https://link.hoopa.shop)." };
  }
  if (cfg.provider === "none") {
    cfg.lastStatusMessage = "Manual mode active.";
    return { ok: true, message: "Manual domain mode saved." };
  }
  if (cfg.provider === "vercel") {
    if (!cfg.vercelApiToken.trim()) {
      return { ok: false, message: "Please enter a valid Vercel API Token." };
    }
    const { projectName, deploymentUrl } = await ensureVercelProxyProject(cfg, originUrl);
    const msg = `Vercel proxy "${projectName}" deployed & ready (${deploymentUrl}).`;
    cfg.lastConnectedAt = Date.now();
    cfg.lastStatusMessage = msg;
    return { ok: true, message: msg };
  }
  if (cfg.provider === "cloudflare") {
    if (!cfg.cloudflareApiToken.trim()) {
      return { ok: false, message: "Please enter a valid Cloudflare API Token." };
    }
    const { accountId, workerName } = await ensureCloudflareWorker(cfg, originUrl);
    const msg = `Cloudflare Worker "${workerName}" synced to account ${accountId.slice(0, 8)}...`;
    cfg.lastConnectedAt = Date.now();
    cfg.lastStatusMessage = msg;
    return { ok: true, message: msg };
  }
  return { ok: false, message: "Unsupported provider." };
}
async function provisionDomainOnProvider(domainRecord, cfg, fallbackOrigin) {
  const originUrl = buildOriginUrl(cfg, fallbackOrigin);
  const baseDomain = normalizeCustomDomain(domainRecord.domain) || domainRecord.domain;
  if (cfg.provider === "none") {
    return {
      ok: false,
      message: "Configure Vercel or Cloudflare API in Auto-Connect Setup first."
    };
  }
  if (cfg.provider === "vercel") {
    if (!cfg.vercelApiToken.trim()) {
      const msg = "Vercel API Token is missing.";
      domainRecord.provider = "vercel";
      domainRecord.providerStatus = "error";
      domainRecord.providerDetail = msg;
      return { ok: false, message: msg };
    }
    try {
      const { projectId, projectName } = await ensureVercelProxyProject(cfg, originUrl);
      const token = cfg.vercelApiToken.trim();
      const teamId = cfg.vercelTeamId.trim();
      const addRoot = await vercelFetch(
        token,
        teamId,
        `/v10/projects/${encodeURIComponent(projectId)}/domains`,
        {
          method: "POST",
          body: JSON.stringify({ name: baseDomain })
        }
      );
      if (addRoot.status >= 400 && addRoot.status !== 409) {
        const errTxt = extractVercelError(addRoot.data, "");
        if (!/already/i.test(errTxt)) {
          throw new Error(errTxt || `Failed adding ${baseDomain} to Vercel.`);
        }
      }
      const wildcardName = `*.${baseDomain}`;
      const addWild = await vercelFetch(
        token,
        teamId,
        `/v10/projects/${encodeURIComponent(projectId)}/domains`,
        {
          method: "POST",
          body: JSON.stringify({ name: wildcardName })
        }
      );
      let wildWarning = "";
      if (addWild.status >= 400 && addWild.status !== 409) {
        const errTxt = extractVercelError(addWild.data, "");
        if (!/already/i.test(errTxt)) {
          wildWarning = ` (Wildcard note: ${errTxt})`;
        }
      }
      const cfgCheck = await vercelFetch(
        token,
        teamId,
        `/v6/domains/${encodeURIComponent(baseDomain)}/config`,
        { method: "GET" }
      );
      const misconfigured = cfgCheck.status < 400 ? Boolean(cfgCheck.data.misconfigured) : true;
      domainRecord.provider = "vercel";
      domainRecord.nameservers = ["ns1.vercel-dns.com", "ns2.vercel-dns.com"];
      domainRecord.providerStatus = misconfigured ? "pending" : "connected";
      domainRecord.providerDetail = misconfigured ? `Added ${baseDomain} & ${wildcardName} on Vercel (${projectName}). Set Nameservers at your registrar to activate SSL.${wildWarning}` : `Active on Vercel (${projectName}) with SSL & Wildcard ${wildcardName}.${wildWarning}`;
      return { ok: true, message: domainRecord.providerDetail };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Vercel provisioning failed.";
      domainRecord.provider = "vercel";
      domainRecord.providerStatus = "error";
      domainRecord.providerDetail = msg;
      return { ok: false, message: msg };
    }
  }
  if (cfg.provider === "cloudflare") {
    if (!cfg.cloudflareApiToken.trim()) {
      const msg = "Cloudflare API Token is missing.";
      domainRecord.provider = "cloudflare";
      domainRecord.providerStatus = "error";
      domainRecord.providerDetail = msg;
      return { ok: false, message: msg };
    }
    try {
      const token = cfg.cloudflareApiToken.trim();
      const { accountId, workerName } = await ensureCloudflareWorker(cfg, originUrl);
      let zoneId = "";
      let nameServers = [];
      let zoneStatus = "pending";
      const lookup = await cfFetch(
        token,
        `/zones?name=${encodeURIComponent(baseDomain)}`,
        { method: "GET" }
      );
      if (lookup.ok && Array.isArray(lookup.result) && lookup.result.length > 0) {
        const z = lookup.result[0];
        zoneId = z.id || "";
        nameServers = Array.isArray(z.name_servers) ? z.name_servers : [];
        zoneStatus = z.status || "pending";
      } else {
        const createdZone = await cfFetch(token, "/zones", {
          method: "POST",
          body: JSON.stringify({
            name: baseDomain,
            account: { id: accountId },
            type: "full"
          })
        });
        if (!createdZone.ok || !createdZone.result) {
          throw new Error(extractCfError(createdZone, `Failed to create Cloudflare zone for ${baseDomain}.`));
        }
        const z = createdZone.result;
        zoneId = z.id || "";
        nameServers = Array.isArray(z.name_servers) ? z.name_servers : [];
        zoneStatus = z.status || "pending";
      }
      if (!zoneId) {
        throw new Error("Cloudflare zone ID missing in response.");
      }
      const dnsList = await cfFetch(
        token,
        `/zones/${encodeURIComponent(zoneId)}/dns_records?per_page=100`,
        { method: "GET" }
      );
      const existingRecords = Array.isArray(dnsList.result) ? dnsList.result : [];
      const neededHosts = [baseDomain, `*.${baseDomain}`];
      for (const hostName of neededHosts) {
        const hasRec = existingRecords.some(
          (r) => String(r.name || "").toLowerCase() === hostName.toLowerCase() && (r.type === "A" || r.type === "AAAA" || r.type === "CNAME")
        );
        if (!hasRec) {
          await cfFetch(token, `/zones/${encodeURIComponent(zoneId)}/dns_records`, {
            method: "POST",
            body: JSON.stringify({
              type: "A",
              name: hostName === baseDomain ? "@" : "*",
              content: "192.0.2.1",
              proxied: true,
              ttl: 1
            })
          });
        }
      }
      const routePattern = `*${baseDomain}/*`;
      const routesRes = await cfFetch(
        token,
        `/zones/${encodeURIComponent(zoneId)}/workers/routes`,
        { method: "GET" }
      );
      const existingRoutes = Array.isArray(routesRes.result) ? routesRes.result : [];
      if (!existingRoutes.some((r) => r.pattern === routePattern)) {
        const addRoute = await cfFetch(
          token,
          `/zones/${encodeURIComponent(zoneId)}/workers/routes`,
          {
            method: "POST",
            body: JSON.stringify({ pattern: routePattern, script: workerName })
          }
        );
        if (!addRoute.ok) {
          throw new Error(extractCfError(addRoute, `Failed adding Worker route ${routePattern}.`));
        }
      }
      domainRecord.provider = "cloudflare";
      domainRecord.providerZoneId = zoneId;
      domainRecord.nameservers = nameServers;
      domainRecord.providerStatus = zoneStatus === "active" ? "connected" : "pending";
      domainRecord.providerDetail = zoneStatus === "active" ? `Cloudflare Zone & Wildcard Worker (${routePattern}) active.` : `Cloudflare Zone & Worker (${routePattern}) ready. Set the 2 Nameservers below at your domain registrar.`;
      return { ok: true, message: domainRecord.providerDetail };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Cloudflare provisioning failed.";
      domainRecord.provider = "cloudflare";
      domainRecord.providerStatus = "error";
      domainRecord.providerDetail = msg;
      return { ok: false, message: msg };
    }
  }
  return { ok: false, message: "No auto-connect provider selected." };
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
    const owner = userByToken.teamOwnerEmail ? db.users.find((u) => u.email.toLowerCase() === userByToken.teamOwnerEmail.toLowerCase()) : void 0;
    if (userByToken.isBanned || owner?.isBanned) {
      return {
        ok: false,
        status: 403,
        code: "ACCOUNT_BANNED",
        email: userByToken.email,
        error: userByToken.banReason || owner?.banReason || "Account Suspended by 19-20 LinkPro Admin. Access to this workspace has been restricted."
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
var geoIpCache = /* @__PURE__ */ new Map();
function normalizeCandidateIp(raw) {
  let clean = raw.trim().replace(/^\[|\]$/g, "");
  if (!clean) return "";
  if (clean.includes(".") && clean.includes(":") && !clean.startsWith("::ffff:")) {
    clean = clean.split(":")[0] || clean;
  }
  clean = clean.replace(/^::ffff:/i, "");
  return net2.isIP(clean) ? clean : "";
}
function isPublicClientIp(ip) {
  if (net2.isIPv4(ip)) {
    const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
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
  if (net2.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === "::" || lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80") || lower.startsWith("ff")) {
      return false;
    }
    return true;
  }
  return false;
}
function extractClientPublicIp(req) {
  const candidates = [];
  const pushVal = (val) => {
    if (typeof val === "string" && val.trim()) {
      for (const part of val.split(",")) {
        const ip = normalizeCandidateIp(part);
        if (ip) candidates.push(ip);
      }
    }
  };
  pushVal(req.headers["cf-connecting-ip"]);
  pushVal(req.headers["true-client-ip"]);
  pushVal(req.headers["x-real-ip"]);
  pushVal(req.headers["x-client-ip"]);
  pushVal(req.headers["x-forwarded-for"]);
  pushVal(req.ip);
  pushVal(req.socket?.remoteAddress);
  return candidates.find((ip) => isPublicClientIp(ip)) || "";
}
async function lookupCountryByIp(ip) {
  const now = Date.now();
  const cached = geoIpCache.get(ip);
  if (cached && cached.expiresAt > now) {
    return { code: cached.code, label: cached.label };
  }
  let countryCode = "";
  try {
    const res = await fetch(
      `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`,
      { signal: AbortSignal.timeout(1200) }
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.success !== false && typeof data?.country_code === "string") {
        countryCode = data.country_code.trim().toUpperCase();
      }
    }
  } catch {
  }
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    try {
      const res = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, {
        signal: AbortSignal.timeout(1200)
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data?.country === "string") {
          countryCode = data.country.trim().toUpperCase();
        }
      }
    } catch {
    }
  }
  if (/^[A-Z]{2}$/.test(countryCode) && countryCode !== "XX" && countryCode !== "T1" && countryCode !== "ZZ") {
    const label = formatCountryCode(countryCode);
    if (geoIpCache.size >= 5e3) {
      const oldestKey = geoIpCache.keys().next().value;
      if (oldestKey) geoIpCache.delete(oldestKey);
    }
    geoIpCache.set(ip, { code: countryCode, label, expiresAt: now + 24 * 60 * 60 * 1e3 });
    return { code: countryCode, label };
  }
  return null;
}
async function detectCountryGeo(req) {
  const headerVal = typeof req.headers["cf-ipcountry"] === "string" && req.headers["cf-ipcountry"] || typeof req.headers["x-vercel-ip-country"] === "string" && req.headers["x-vercel-ip-country"] || typeof req.headers["x-appengine-country"] === "string" && req.headers["x-appengine-country"] || typeof req.headers["x-country-code"] === "string" && req.headers["x-country-code"] || typeof req.headers["cloudfront-viewer-country"] === "string" && req.headers["cloudfront-viewer-country"] || typeof req.headers["x-geo-country"] === "string" && req.headers["x-geo-country"] || typeof req.headers["fly-country"] === "string" && req.headers["fly-country"] || "";
  const cc = headerVal.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cc) && cc !== "XX" && cc !== "T1" && cc !== "ZZ") {
    return { code: cc, label: formatCountryCode(cc) };
  }
  const publicIp = extractClientPublicIp(req);
  if (publicIp) {
    const resolved = await lookupCountryByIp(publicIp);
    if (resolved) {
      return resolved;
    }
  }
  if (!publicIp) {
    const acceptLang = typeof req.headers["accept-language"] === "string" ? req.headers["accept-language"] : "";
    const regionMatch = acceptLang.match(/[a-z]{2,3}[-_]([A-Z]{2})\b/i);
    if (regionMatch?.[1]) {
      const langCc = regionMatch[1].toUpperCase();
      return { code: langCc, label: formatCountryCode(langCc) };
    }
  }
  return { code: "", label: "Direct / Unknown \u{1F310}" };
}
function detectDetailedDevice(req) {
  const ua = typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : "";
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isAndroid = /android/i.test(ua);
  const isMobile = isIos || isAndroid || /mobile|blackberry|iemobile|opera mini|windows phone/i.test(ua);
  const os = isIos ? "ios" : isAndroid ? "android" : "desktop";
  let browser = "Other";
  if (/edg\//i.test(ua) || /edgios|edga/i.test(ua)) browser = "Edge";
  else if (/opr\/|opera/i.test(ua)) browser = "Opera";
  else if (/samsungbrowser/i.test(ua)) browser = "Samsung";
  else if (/firefox|fxios/i.test(ua)) browser = "Firefox";
  else if (/chrome|crios/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua)) browser = "Safari";
  return {
    deviceType: isMobile ? "mobile" : "desktop",
    os,
    browser
  };
}
function isSocialPreviewCrawler(req) {
  const ua = typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].trim() : "";
  if (!ua) return false;
  if (/facebookexternalhit|facebookcatalog|facebot|meta-externalagent|meta-externalfetcher|twitterbot|linkedinbot|telegrambot|discordbot|slackbot|pinterest|embedly|quora link preview|vkshare|skypeuripreview|applebot|redditbot/i.test(
    ua
  )) {
    return true;
  }
  if (/whatsapp/i.test(ua) && !/chrome\/|safari\/|firefox\/|edg\/|fban\/|fb_iab/i.test(ua)) {
    return true;
  }
  return false;
}
function isInAppBrowserUserAgent(req) {
  const ua = typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].trim() : "";
  if (!ua || isSocialPreviewCrawler(req)) return false;
  return /fban\/|fbav\/|fb_iab|fbios|fb4a|instagram|messengerforios|fbmessenger|tiktok|bytedancewebview|musical_ly|trill|snapchat|line\/|micromessenger/i.test(
    ua
  );
}
function isGoogleProxyRequest(req) {
  const ua = typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].trim() : "";
  const referer = typeof req.headers["referer"] === "string" ? req.headers["referer"] : "";
  const via = typeof req.headers["via"] === "string" ? req.headers["via"] : "";
  const fwdHost = typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"] : "";
  if (/googletranslate|translate\.google|google-read-aloud|feedfetcher-google|mediapartners-google/i.test(
    ua
  )) {
    return true;
  }
  if (/translate\.google|translate\.goog|search\.app/i.test(`${referer} ${via} ${fwdHost}`)) {
    return true;
  }
  return false;
}
function isBotUserAgent(req) {
  const ua = typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].trim() : "";
  if (!ua) return true;
  if (isSocialPreviewCrawler(req)) return true;
  if (isGoogleProxyRequest(req)) return false;
  if (isInAppBrowserUserAgent(req)) return false;
  if (/bot\b|crawler|spider|slurp|adsbot|bingpreview|headlesschrome|phantomjs|selenium|webdriver|puppeteer|playwright|python-requests|python-urllib|aiohttp|scrapy|curl\/|wget\/|go-http-client|httpunit|nutch|phpcrawl|msnbot|yandex|baiduspider|duckduckbot|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot|barkrowler|dataforseobot/i.test(
    ua
  )) {
    return true;
  }
  return false;
}
function getWorkspaceOwnerUser(user) {
  if (!user.teamOwnerEmail) return user;
  return db.users.find((u) => u.email.toLowerCase() === user.teamOwnerEmail.toLowerCase());
}
function isVipActive(user) {
  if (user.role === "admin") return true;
  if (user.teamOwnerEmail) {
    const owner = getWorkspaceOwnerUser(user);
    if (!owner || owner.isBanned) return false;
    return owner.role === "admin" || (Number(owner.planExpiresAt) || 0) > Date.now() || (Number(user.planExpiresAt) || 0) > Date.now();
  }
  return (Number(user.planExpiresAt) || 0) > Date.now();
}
function hasTeamPermission(user, perm) {
  if (user.role === "admin" || !user.teamOwnerEmail) return true;
  const sanitized = sanitizeUserForClient(user);
  return Boolean(sanitized.teamPermissions[perm]);
}
function canManageTeam(user) {
  if (user.role === "admin" || !user.teamOwnerEmail) return true;
  return user.teamRole === "manager";
}
async function probeEndpointHealth(host) {
  for (const proto of ["https", "http"]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), proto === "https" ? 3500 : 2500);
    try {
      const resp = await fetch(`${proto}://${host}/api/health`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "19-20-LinkPro-DNS-Verifier/1.0"
        },
        redirect: "manual",
        signal: controller.signal
      });
      const text = await resp.text().catch(() => "");
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
      if (resp.ok && parsed?.ok === true && parsed?.service === "19-20-linkpro") {
        return { reachable: true, verifiedApp: true, status: resp.status };
      }
      return {
        reachable: true,
        verifiedApp: false,
        status: resp.status
      };
    } catch (err) {
      if (proto === "http") {
        return {
          reachable: false,
          verifiedApp: false,
          status: 0,
          error: err instanceof Error ? err.message : "Unreachable"
        };
      }
    } finally {
      clearTimeout(timer);
    }
  }
  return { reachable: false, verifiedApp: false, status: 0 };
}
async function probeDomainDns(domain, expectedOriginHost) {
  const timeoutPromise = (p, ms = 2500) => Promise.race([
    p,
    new Promise((_, reject) => setTimeout(() => reject(new Error("DNS timeout")), ms))
  ]);
  try {
    const [cnames, ipv4] = await Promise.all([
      timeoutPromise(dns2.promises.resolveCname(domain)).catch(() => []),
      timeoutPromise(dns2.promises.resolve4(domain)).catch(() => [])
    ]);
    const hasCname = Array.isArray(cnames) && cnames.length > 0;
    const hasIpv4 = Array.isArray(ipv4) && ipv4.length > 0;
    if (!hasCname && !hasIpv4) {
      return {
        dnsStatus: "error",
        dnsDetail: "No DNS A or CNAME record found for this domain yet. Point DNS records to your hosting server first."
      };
    }
    const dnsSummary = hasCname ? `CNAME \u2192 ${cnames[0]}` : `A \u2192 ${ipv4[0]}`;
    const wildcardHost = `dnsprobe-${randId(4)}.${domain}`;
    const [rootHttp, wildcardCnames, wildcardIpv4] = await Promise.all([
      probeEndpointHealth(domain),
      timeoutPromise(dns2.promises.resolveCname(wildcardHost)).catch(() => []),
      timeoutPromise(dns2.promises.resolve4(wildcardHost)).catch(() => [])
    ]);
    const hasWildcardDns = wildcardCnames.length > 0 || wildcardIpv4.length > 0;
    if (rootHttp.verifiedApp) {
      let wildcardNote = "";
      if (hasWildcardDns) {
        const wildHttp = await probeEndpointHealth(wildcardHost);
        wildcardNote = wildHttp.verifiedApp ? " \u2014 Wildcard * Subdomains Active" : ` \u2014 Wildcard DNS resolved (verify HTTPS/SSL for *.${domain})`;
      } else {
        wildcardNote = ` \u2014 Add *.${domain} Wildcard record for Daily Subdomains`;
      }
      return {
        dnsStatus: "verified",
        dnsDetail: `Live & Connected (${dnsSummary})${wildcardNote}`
      };
    }
    if (rootHttp.reachable && !rootHttp.verifiedApp) {
      return {
        dnsStatus: "error",
        dnsDetail: `DNS resolves (${dnsSummary}), but HTTP ${rootHttp.status || "response"} is from another server/parking page \u2014 NOT connected to this app.`
      };
    }
    const cleanExpected = (expectedOriginHost || "").replace(/:\d+$/, "").trim().toLowerCase();
    if (cleanExpected && cleanExpected !== domain.toLowerCase() && cleanExpected !== "localhost" && cleanExpected !== "127.0.0.1" && !cleanExpected.endsWith(".run.app") && !cleanExpected.endsWith(".googleusercontent.com")) {
      const originIps = await timeoutPromise(dns2.promises.resolve4(cleanExpected)).catch(
        () => []
      );
      if (hasIpv4 && originIps.some((ip) => ipv4.includes(ip))) {
        return {
          dnsStatus: "verified",
          dnsDetail: `Server IP matched (${dnsSummary})${hasWildcardDns ? " \u2014 Wildcard * DNS resolved" : ` \u2014 Add *.${domain} Wildcard record for subdomains`}`
        };
      }
    }
    return {
      dnsStatus: "error",
      dnsDetail: `DNS resolves (${dnsSummary}), but /api/health is NOT reachable or NOT pointed to this 19-20 LinkPro server.`
    };
  } catch {
    return {
      dnsStatus: "error",
      dnsDetail: "DNS lookup failed or unreachable. Check domain spelling and DNS records."
    };
  }
}
var activeBackgroundSweeps = /* @__PURE__ */ new Set();
async function refreshLinkPoolHealthBackground(linkId) {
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
    const mergedHealth = {
      ...latest.urlHealth && typeof latest.urlHealth === "object" ? latest.urlHealth : {}
    };
    const nextBroken = [];
    for (const u of currentPool) {
      if (results[u]) {
        mergedHealth[u] = results[u];
      }
      if (mergedHealth[u]?.status === "broken") {
        nextBroken.push(u);
      }
    }
    latest.urlHealth = mergedHealth;
    latest.brokenUrls = nextBroken;
    latest.lastHealthCheckAt = Date.now();
    saveDatabase();
  } catch (err) {
    console.warn("Background link health sweep error:", err);
  } finally {
    activeBackgroundSweeps.delete(linkId);
  }
}
var autoSweepRunning = false;
async function sendTelegramAlert(text) {
  const token = (db.healthMonitor?.telegramBotToken || "").trim();
  const chatId = (db.healthMonitor?.telegramChatId || "").trim();
  if (!token || !chatId) {
    return { ok: false, error: "Telegram Bot Token or Chat ID is not configured." };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7e3);
  try {
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 3800),
        disable_web_page_preview: true
      }),
      signal: controller.signal
    });
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => "");
      return { ok: false, error: `Telegram HTTP ${resp.status}: ${errBody.slice(0, 120)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Telegram request failed" };
  } finally {
    clearTimeout(timer);
  }
}
async function runFullHealthSweep(force = false) {
  if (autoSweepRunning) {
    return {
      checkedLinks: db.healthMonitor.lastSweepCheckedLinks || 0,
      checkedUrls: db.healthMonitor.lastSweepCheckedUrls || 0,
      brokenUrls: db.healthMonitor.lastSweepBrokenUrls || 0,
      newlyBroken: []
    };
  }
  if (!force && !db.healthMonitor.enabled) {
    return { checkedLinks: 0, checkedUrls: 0, brokenUrls: 0, newlyBroken: [] };
  }
  autoSweepRunning = true;
  try {
    const allUrls = /* @__PURE__ */ new Set();
    for (const l of db.links) {
      for (const u of collectAllLinkUrls(l)) {
        allUrls.add(u);
      }
    }
    const urlArray = Array.from(allUrls);
    const results = urlArray.length > 0 ? await checkUrlsHealthBatch(urlArray, 10) : {};
    const now = Date.now();
    let totalBrokenInstances = 0;
    const newlyBroken = [];
    for (const l of db.links) {
      const prevBroken = new Set(Array.isArray(l.brokenUrls) ? l.brokenUrls : []);
      const linkUrls = collectAllLinkUrls(l);
      const mergedHealth = {
        ...l.urlHealth && typeof l.urlHealth === "object" ? l.urlHealth : {}
      };
      const nextBroken = [];
      for (const u of linkUrls) {
        if (results[u]) {
          mergedHealth[u] = results[u];
        }
        if (mergedHealth[u]?.status === "broken") {
          nextBroken.push(u);
          if (!prevBroken.has(u)) {
            newlyBroken.push({
              shortKey: l.shortKey,
              url: u,
              reason: mergedHealth[u]?.reason || "Unreachable"
            });
          }
        }
      }
      l.urlHealth = mergedHealth;
      l.brokenUrls = nextBroken;
      l.lastHealthCheckAt = now;
      totalBrokenInstances += nextBroken.length;
    }
    db.healthMonitor.lastSweepAt = now;
    db.healthMonitor.lastSweepCheckedLinks = db.links.length;
    db.healthMonitor.lastSweepCheckedUrls = urlArray.length;
    db.healthMonitor.lastSweepBrokenUrls = totalBrokenInstances;
    saveDatabase();
    if (newlyBroken.length > 0 && db.healthMonitor.telegramBotToken && db.healthMonitor.telegramChatId) {
      const lines = newlyBroken.slice(0, 10).map((item) => `\u2022 /${item.shortKey}: ${item.url} (${item.reason})`);
      const msg = `\u{1F6A8} 19-20 LinkPro Auto Health Alert
${newlyBroken.length} URL(s) went down (auto-failover active):

` + lines.join("\n") + (newlyBroken.length > 10 ? `
...and ${newlyBroken.length - 10} more.` : "");
      void sendTelegramAlert(msg);
    }
    return {
      checkedLinks: db.links.length,
      checkedUrls: urlArray.length,
      brokenUrls: totalBrokenInstances,
      newlyBroken
    };
  } finally {
    autoSweepRunning = false;
  }
}
function extractRequestHostname(req) {
  const raw = String(
    req.headers["x-linkpro-host"] || req.headers["x-forwarded-host"] || req.get("host") || ""
  ).split(",")[0].trim().toLowerCase();
  return raw.replace(/:\d+$/, "");
}
function isGlobalCustomDomain(d) {
  return Boolean(d.isGlobal || d.workspaceOwner === "__global__");
}
function getWorkspaceAndGlobalDomains(workspaceEmail) {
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
function pickDefaultDomainForWorkspace(workspaceEmail) {
  const available = getWorkspaceAndGlobalDomains(workspaceEmail);
  const wsDefault = available.find((d) => !isGlobalCustomDomain(d) && d.isDefault);
  if (wsDefault) return wsDefault.effectiveDomain;
  const globalDefault = available.find((d) => isGlobalCustomDomain(d) && d.isDefault);
  if (globalDefault) return globalDefault.effectiveDomain;
  const firstGlobal = available.find((d) => isGlobalCustomDomain(d));
  if (firstGlobal) return firstGlobal.effectiveDomain;
  const firstWs = available[0];
  return firstWs ? firstWs.effectiveDomain : "";
}
function isPrimaryConsoleHost(hostname) {
  if (!hostname) return true;
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "0.0.0.0" || hostname === "::1" || hostname.endsWith(".run.app") || hostname.endsWith(".googleusercontent.com")) {
    return true;
  }
  return false;
}
function isCustomDomainStealthRequest(req) {
  if (!db.brandSecurity?.hideDashboardOnCustomDomains) return false;
  const host = extractRequestHostname(req);
  if (isPrimaryConsoleHost(host)) return false;
  return (db.customDomains || []).some((d) => matchesCustomDomainRecord(host, d));
}
function sendCustomDomainStealthResponse(req, res) {
  if (req.path.startsWith("/api/")) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  const redirectTarget = db.brandSecurity?.rootRedirectUrl ? normalizeUrl(db.brandSecurity.rootRedirectUrl) : "";
  if (db.brandSecurity?.rootAction === "redirect" && redirectTarget) {
    res.redirect(302, redirectTarget);
    return;
  }
  res.status(404).type("html").send(
    '<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>404 Not Found</title></head><body style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#475569;"><div style="text-align:center;padding:24px;"><h1 style="font-size:20px;margin:0 0 6px;color:#0f172a;">404 \u2014 Link Not Found</h1><p style="font-size:13px;margin:0;">This short link is unavailable or invalid.</p></div></body></html>'
  );
}
async function recordLinkHit(link, req) {
  const now = Date.now();
  const today = todayKey();
  const isoToday = isoDateKey();
  if (db.adConfig.todayDate !== today) {
    db.adConfig.todayDate = today;
    db.adConfig.todayAdShows = 0;
  }
  const geo = await detectCountryGeo(req);
  const det = detectDetailedDevice(req);
  const socialCrawlerHit = isSocialPreviewCrawler(req);
  const googleProxyHit = isGoogleProxyRequest(req) && !socialCrawlerHit;
  const hasCustomSocialCard = Boolean(
    link.isImageCard || link.ogImage && link.ogImage.trim() || link.ogTitle && link.ogTitle.trim()
  );
  if (!googleProxyHit && link.blockBots && isBotUserAgent(req) || socialCrawlerHit && hasCustomSocialCard) {
    if (link.blockBots) {
      link.botsBlocked = (link.botsBlocked || 0) + 1;
    }
    const socialPreview = socialCrawlerHit;
    const safeBotUrl = !link.isImageCard && link.botRedirectUrl ? normalizeUrl(link.botRedirectUrl) : "";
    pushHitLog({
      id: `hit_${now}_${randId(4)}`,
      linkId: link.id,
      ownerEmail: link.userEmail,
      shortKey: link.shortKey,
      targetUrl: safeBotUrl || (socialPreview ? link.isImageCard ? "Image Card OpenGraph (200 OK)" : "Safe OpenGraph Card (200 OK)" : "Blocked (403 Bot Shield)"),
      country: geo.label,
      device: det.deviceType,
      os: det.os,
      browser: det.browser,
      routeSource: "bot_blocked",
      routeDetail: socialPreview ? link.isImageCard ? "Social Image Card Preview" : "FB / Social Safe Cloaker" : "Bot Shield",
      adTriggered: false,
      failoverUsed: false,
      timestamp: now
    });
    saveDatabase();
    return {
      botBlocked: true,
      socialPreview,
      botRedirectUrl: safeBotUrl,
      mainHitUrl: safeBotUrl || "",
      sponsorUrl: "",
      triggerAd: false,
      failoverUsed: false,
      inAppBreakoutUsed: false,
      utmApplied: false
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
  link.countryStats = link.countryStats && typeof link.countryStats === "object" ? link.countryStats : {};
  link.countryStats[geo.label] = (link.countryStats[geo.label] || 0) + 1;
  link.deviceStats = link.deviceStats && typeof link.deviceStats === "object" ? link.deviceStats : { mobile: 0, desktop: 0, android: 0, ios: 0 };
  link.deviceStats[det.deviceType] = (link.deviceStats[det.deviceType] || 0) + 1;
  if (det.os === "android") {
    link.deviceStats.android = (link.deviceStats.android || 0) + 1;
  } else if (det.os === "ios") {
    link.deviceStats.ios = (link.deviceStats.ios || 0) + 1;
  }
  link.browserStats = link.browserStats && typeof link.browserStats === "object" ? link.browserStats : {};
  link.browserStats[det.browser] = (link.browserStats[det.browser] || 0) + 1;
  link.dailyHistory = link.dailyHistory && typeof link.dailyHistory === "object" ? link.dailyHistory : {};
  link.dailyHistory[isoToday] = (link.dailyHistory[isoToday] || 0) + 1;
  const historyKeys = Object.keys(link.dailyHistory).sort();
  if (historyKeys.length > 35) {
    for (const oldKey of historyKeys.slice(0, historyKeys.length - 35)) {
      delete link.dailyHistory[oldKey];
    }
  }
  const prevHealthSweepAt = link.lastHealthCheckAt || 0;
  const brokenSet = new Set(Array.isArray(link.brokenUrls) ? link.brokenUrls : []);
  const healthMap = link.urlHealth && typeof link.urlHealth === "object" ? { ...link.urlHealth } : {};
  for (const [u, st] of Object.entries(healthMap)) {
    if (st?.status === "broken") {
      brokenSet.add(u);
    }
  }
  const skippedBroken = [];
  const pool = Array.isArray(link.urlPool) && link.urlPool.length > 0 ? link.urlPool : [link.destinationUrl];
  const hasMultipleBackups = pool.length > 1;
  let liveProbesUsed = 0;
  const checkSingleCandidate = async (candidate, allowLiveProbe) => {
    const cached = healthMap[candidate];
    if (cached && cached.status === "broken" || brokenSet.has(candidate) && (!cached || cached.status === "broken")) {
      brokenSet.add(candidate);
      if (!skippedBroken.includes(candidate)) skippedBroken.push(candidate);
      return false;
    }
    if (allowLiveProbe && liveProbesUsed < 5 && (!cached || now - (cached.checkedAt || 0) >= 45e3)) {
      liveProbesUsed += 1;
      const liveStatus = await checkDestinationUrlHealth(candidate, 1200);
      healthMap[candidate] = liveStatus;
      link.lastHealthCheckAt = Date.now();
      if (liveStatus.status === "broken") {
        brokenSet.add(candidate);
        if (!skippedBroken.includes(candidate)) skippedBroken.push(candidate);
        return false;
      }
    }
    return true;
  };
  let chosenBaseUrl = "";
  let routeSource = "pool";
  let routeDetail = "";
  const matchedGeoRule = geo.code && Array.isArray(link.geoRules) ? link.geoRules.find((r) => r.countryCode.toUpperCase() === geo.code) : void 0;
  if (matchedGeoRule?.url && await checkSingleCandidate(matchedGeoRule.url, pool.length > 0)) {
    chosenBaseUrl = matchedGeoRule.url;
    routeSource = "geo";
    routeDetail = geo.code;
  }
  if (!chosenBaseUrl && link.deviceRules && typeof link.deviceRules === "object") {
    const deviceTargetUrl = link.deviceRules[det.os];
    if (deviceTargetUrl && await checkSingleCandidate(deviceTargetUrl, pool.length > 0)) {
      chosenBaseUrl = deviceTargetUrl;
      routeSource = "device";
      routeDetail = det.os;
    }
  }
  const weightMap = link.urlWeights && typeof link.urlWeights === "object" ? link.urlWeights : {};
  const hasCustomWeights = pool.length > 1 && Object.keys(weightMap).length > 0 && pool.some((u) => Number(weightMap[u] || 0) > 0);
  if (!chosenBaseUrl) {
    const startIdx = isRotating ? prevClicks % pool.length : 0;
    let ordered;
    if (isRotating && hasCustomWeights) {
      const statsMap = link.urlClickStats && typeof link.urlClickStats === "object" ? link.urlClickStats : {};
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
    const deferredBrokenCandidates = [];
    for (const candidate of ordered) {
      if (await checkSingleCandidate(candidate, hasMultipleBackups)) {
        chosenBaseUrl = candidate;
        break;
      }
      deferredBrokenCandidates.push(candidate);
    }
    if (!chosenBaseUrl && deferredBrokenCandidates.length > 0) {
      chosenBaseUrl = deferredBrokenCandidates[0];
    }
    if (!chosenBaseUrl) {
      chosenBaseUrl = ordered[0] || link.destinationUrl;
    }
  }
  const failoverUsed = Boolean(chosenBaseUrl && skippedBroken.length > 0);
  if (routeSource === "pool") {
    routeDetail = failoverUsed ? "failover" : hasCustomWeights ? "split" : "";
  }
  if (chosenBaseUrl) {
    link.urlClickStats = link.urlClickStats && typeof link.urlClickStats === "object" ? link.urlClickStats : {};
    link.urlClickStats[chosenBaseUrl] = (link.urlClickStats[chosenBaseUrl] || 0) + 1;
  }
  link.brokenUrls = Array.from(brokenSet);
  link.urlHealth = healthMap;
  if (now - prevHealthSweepAt > 6e4) {
    void refreshLinkPoolHealthBackground(link.id);
  }
  const rawMainHitUrl = resolveMainHitUrl(
    [chosenBaseUrl],
    link.routeMode || "live_redirect",
    link.shortKey,
    prevClicks,
    false
  );
  if (routeSource === "pool") {
    link.destinationUrl = rawMainHitUrl;
  }
  const utmResult = applyUtmParams(rawMainHitUrl, link.utmConfig, {
    slug: link.shortKey,
    campaign: link.campaignTag || "general",
    country: geo.code || "XX",
    device: det.deviceType,
    os: det.os,
    browser: det.browser,
    domain: link.customDomain || ""
  });
  const mainHitUrl = utmResult.url;
  const inAppBreakoutUsed = Boolean(link.inAppBreakout && isInAppBrowserUserAgent(req));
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
    country: geo.label,
    device: det.deviceType,
    os: det.os,
    browser: det.browser,
    routeSource,
    routeDetail: inAppBreakoutUsed ? routeDetail ? `${routeDetail} + Breakout` : "In-App Breakout" : routeDetail,
    adTriggered: triggerAd,
    failoverUsed,
    inAppBreakoutUsed,
    utmApplied: utmResult.applied,
    brokenUrlsFound: skippedBroken.length ? skippedBroken : void 0,
    timestamp: now
  });
  saveDatabase();
  return {
    botBlocked: false,
    socialPreview: false,
    botRedirectUrl: "",
    mainHitUrl,
    sponsorUrl: triggerAd ? sponsorUrl : "",
    triggerAd,
    failoverUsed,
    inAppBreakoutUsed,
    utmApplied: utmResult.applied
  };
}
var RESERVED_SLUGS = /* @__PURE__ */ new Set([
  "api",
  "assets",
  "src",
  "public",
  "data",
  "media",
  "r",
  "admin",
  "login",
  "register",
  "manifest.webmanifest",
  "sw.js",
  "icon.svg",
  "og-cover.jpg"
]);
function sanitizeSlugPath(raw) {
  const segs = String(raw || "").trim().split("/").map((s) => s.replace(/[^a-zA-Z0-9-_]/g, "").replace(/^-+|-+$/g, "")).filter(Boolean).slice(0, 6);
  if (!segs.length) return "";
  return segs.join("/").slice(0, 100);
}
function buildUniqueSlug(desiredSlug) {
  const clean = sanitizeSlugPath(desiredSlug);
  const firstSeg = clean.split("/")[0]?.toLowerCase() || "";
  let candidate = clean && !RESERVED_SLUGS.has(firstSeg) ? clean : randId(7);
  while (RESERVED_SLUGS.has((candidate.split("/")[0] || "").toLowerCase()) || db.links.some((l) => l.shortKey.toLowerCase() === candidate.toLowerCase())) {
    candidate = clean && !RESERVED_SLUGS.has(firstSeg) ? `${clean}-${randId(4)}` : randId(7);
  }
  return candidate;
}
var DEFAULT_OG_TITLES = [
  "Featured Community Guide & Daily Insights",
  "2026 Digital Lifestyle & Helpful Tips",
  "Essential Reader Digest & Trending Updates",
  "Curated Notes & Everyday Guides"
];
function encodeBridgeUrlPayload(rawUrl) {
  const key = crypto2.randomInt(17, 241);
  const buf = Buffer.from(rawUrl, "utf8");
  for (let i = 0; i < buf.length; i++) {
    buf[i] = buf[i] ^ key;
  }
  return { b64: buf.toString("base64"), key };
}
function resolveSafeOgMeta(req, link) {
  let seedIdx = 0;
  for (let i = 0; i < link.shortKey.length; i++) {
    seedIdx = (seedIdx + link.shortKey.charCodeAt(i)) % DEFAULT_OG_TITLES.length;
  }
  const customTitle = typeof link.ogTitle === "string" && link.ogTitle.trim() ? link.ogTitle.trim().slice(0, 100) : "";
  const cleanNote = typeof link.note === "string" && link.note.trim() && !/^https?:\/\//i.test(link.note.trim()) ? link.note.trim().slice(0, 100) : "";
  const rawTitle = customTitle || cleanNote || DEFAULT_OG_TITLES[seedIdx];
  const rawDesc = typeof link.ogDescription === "string" && link.ogDescription.trim() ? link.ogDescription.trim().slice(0, 220) : "Tap image to continue to the destination link.";
  const reqHost = extractRequestHostname(req);
  const baseOrigin = reqHost ? `https://${reqHost}` : getRequestBaseUrl(req).replace(/\/+$/, "");
  const trimmedImg = typeof link.ogImage === "string" ? link.ogImage.trim() : "";
  let rawImage = `${baseOrigin}/og-cover.jpg`;
  if (/^\/media\/[a-zA-Z0-9._-]{4,140}$/.test(trimmedImg)) {
    rawImage = `${baseOrigin}${trimmedImg}`;
  } else if (/^https?:\/\//i.test(trimmedImg)) {
    rawImage = trimmedImg;
  }
  const rawCanonical = `${baseOrigin}/${encodeShortKeyPath(link.shortKey)}`;
  return {
    title: escapeHtmlAttr(rawTitle),
    description: escapeHtmlAttr(rawDesc),
    image: escapeHtmlAttr(rawImage),
    canonical: escapeHtmlAttr(rawCanonical),
    siteName: escapeHtmlAttr(reqHost || "Featured Post")
  };
}
function renderBreakoutHtml(og, mainHitUrl, sponsorUrl, triggerAd) {
  const mainPayload = encodeBridgeUrlPayload(mainHitUrl);
  const adPayload = triggerAd && sponsorUrl ? encodeBridgeUrlPayload(sponsorUrl) : null;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="referrer" content="no-referrer" />
  <title>${og.title}</title>
  <meta name="description" content="${og.description}" />
  <meta property="og:type" content="article" />
  <meta property="og:title" content="${og.title}" />
  <meta property="og:description" content="${og.description}" />
  <meta property="og:image" content="${og.image}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${og.title}" />
  <meta name="twitter:description" content="${og.description}" />
  <meta name="twitter:image" content="${og.image}" />
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;">
  <main style="background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;max-width:440px;width:100%;box-shadow:0 16px 36px rgba(15,23,42,0.1);text-align:center;">
    <img src="${og.image}" alt="${og.title}" style="width:100%;height:auto;display:block;max-height:200px;object-fit:cover;" />
    <div style="padding:22px;">
      <div style="font-size:12px;font-weight:800;color:#4f46e5;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">Opening External Browser</div>
      <h1 style="font-size:18px;font-weight:800;margin:0 0 8px;color:#0f172a;line-height:1.35;">${og.title}</h1>
      <p id="hintText" style="font-size:13px;line-height:1.55;color:#475569;margin:0 0 18px;">Launching Chrome / Safari for the fastest experience...</p>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <button id="extBtn" type="button" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:12px 20px;border-radius:12px;border:0;background:linear-gradient(135deg,#4f46e5,#7c3aed);color:#fff;font-weight:800;font-size:14px;cursor:pointer;box-shadow:0 6px 16px rgba(79,70,229,0.28);">
          Open in Chrome / Safari \u2197
        </button>
        <button id="directBtn" type="button" style="display:inline-flex;align-items:center;justify-content:center;padding:10px 18px;border-radius:12px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;font-weight:700;font-size:12.5px;cursor:pointer;">
          Continue Here \u2192
        </button>
      </div>
      <p id="iosHint" style="display:none;font-size:11.5px;color:#64748b;margin:12px 0 0;line-height:1.5;">
        On iPhone/iPad: tap <strong>\u22EF</strong> or <strong>Compass</strong> icon and select <strong>Open in Safari</strong>, or tap Continue Here above.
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

      function continueHere() {
        triggerAdTab();
        try { window.location.replace(mainUrl); } catch (e) { window.location.href = mainUrl; }
      }

      function launchExternal() {
        triggerAdTab();
        if (isAndroid && isHttp) {
          var scheme = mainUrl.indexOf('http://') === 0 ? 'http' : 'https';
          var stripped = mainUrl.replace(/^https?:\\/\\//i, '');
          var intentUrl = 'intent://' + stripped + '#Intent;scheme=' + scheme + ';package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(mainUrl) + ';end';
          window.location.replace(intentUrl);
          return;
        }
        if (isIos && /^https:\\/\\//i.test(mainUrl)) {
          var iosHint = document.getElementById('iosHint');
          if (iosHint) iosHint.style.display = 'block';
          var safariUrl = mainUrl.replace(/^https:\\/\\//i, 'x-safari-https://');
          window.location.href = safariUrl;
          setTimeout(function() {
            if (!document.hidden) continueHere();
          }, 1400);
          return;
        }
        continueHere();
      }

      var extBtn = document.getElementById('extBtn');
      var directBtn = document.getElementById('directBtn');
      if (extBtn) extBtn.addEventListener('click', launchExternal);
      if (directBtn) directBtn.addEventListener('click', continueHere);

      if (navigator.webdriver === true) return;
      if (isIos) {
        var iosHintEl = document.getElementById('iosHint');
        if (iosHintEl) iosHintEl.style.display = 'block';
      }
      setTimeout(launchExternal, 80);
    })();
  </script>
</body>
</html>`;
}
async function handleShortRedirect(req, res, link) {
  const {
    botBlocked,
    socialPreview,
    botRedirectUrl,
    mainHitUrl,
    sponsorUrl,
    triggerAd,
    inAppBreakoutUsed
  } = await recordLinkHit(link, req);
  const og = resolveSafeOgMeta(req, link);
  if (botBlocked) {
    if (botRedirectUrl) {
      res.setHeader("Referrer-Policy", "no-referrer");
      res.redirect(302, botRedirectUrl);
      return;
    }
    if (socialPreview) {
      res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").setHeader("Cache-Control", "no-store, no-cache, must-revalidate").setHeader("Referrer-Policy", "no-referrer").send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="referrer" content="no-referrer" />
  <title>${og.title}</title>
  <meta name="description" content="${og.description}" />
  <meta property="og:site_name" content="${og.siteName}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${og.title}" />
  <meta property="og:description" content="${og.description}" />
  <meta property="og:image" content="${og.image}" />
  <meta property="og:image:secure_url" content="${og.image}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${og.title}" />
  <meta name="twitter:description" content="${og.description}" />
  <meta name="twitter:image" content="${og.image}" />
  <meta name="twitter:image:src" content="${og.image}" />
  ${og.canonical ? `<meta property="og:url" content="${og.canonical}" />` : ""}
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;">
  <article style="background:#fff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;max-width:520px;width:100%;box-shadow:0 10px 28px rgba(15,23,42,0.06);">
    <img src="${og.image}" alt="${og.title}" style="width:100%;height:auto;display:block;max-height:300px;object-fit:cover;" />
    <div style="padding:24px;">
      <h1 style="font-size:20px;font-weight:800;margin:0 0 10px;color:#0f172a;line-height:1.3;">${og.title}</h1>
      <p style="font-size:14px;line-height:1.65;color:#475569;margin:0;">${og.description}</p>
    </div>
  </article>
</body>
</html>`);
      return;
    }
    res.status(403).setHeader("Content-Type", "text/html; charset=utf-8").setHeader("Cache-Control", "no-store, no-cache, must-revalidate").send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>Access Restricted</title></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
  <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;max-width:420px;text-align:center;box-shadow:0 10px 25px rgba(15,23,42,0.08);">
    <div style="font-size:28px;margin-bottom:8px;">\u{1F6E1}\uFE0F</div>
    <h1 style="font-size:17px;font-weight:800;margin:0 0 6px;">Automated Traffic Blocked</h1>
    <p style="font-size:13px;color:#64748b;margin:0;">This link is protected by Bot &amp; Fake Traffic Shield.</p>
  </div>
</body>
</html>`);
    return;
  }
  if (isGoogleProxyRequest(req) && !isSocialPreviewCrawler(req)) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.redirect(302, mainHitUrl);
    return;
  }
  if (inAppBreakoutUsed) {
    res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").setHeader("Cache-Control", "no-store, no-cache, must-revalidate").setHeader("Referrer-Policy", "no-referrer").send(renderBreakoutHtml(og, mainHitUrl, sponsorUrl, triggerAd));
    return;
  }
  const useSafeBridge = link.fbBridgeEnabled !== false && link.blockBots !== false;
  if (!useSafeBridge && (!triggerAd || !sponsorUrl)) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.redirect(302, mainHitUrl);
    return;
  }
  const mainPayload = encodeBridgeUrlPayload(mainHitUrl);
  const adPayload = triggerAd && sponsorUrl ? encodeBridgeUrlPayload(sponsorUrl) : null;
  res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").setHeader("Cache-Control", "no-store, no-cache, must-revalidate").setHeader("Referrer-Policy", "no-referrer").send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="referrer" content="no-referrer" />
  <title>${og.title}</title>
  <meta name="description" content="${og.description}" />
  <meta property="og:site_name" content="${og.siteName}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${og.title}" />
  <meta property="og:description" content="${og.description}" />
  <meta property="og:image" content="${og.image}" />
  <meta property="og:image:secure_url" content="${og.image}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${og.title}" />
  <meta name="twitter:description" content="${og.description}" />
  <meta name="twitter:image" content="${og.image}" />
  ${og.canonical ? `<meta property="og:url" content="${og.canonical}" />` : ""}
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;">
  <article style="background:#fff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;max-width:460px;width:100%;box-shadow:0 12px 32px rgba(15,23,42,0.08);text-align:center;">
    <a id="imgAnchor" href="#" style="display:block;text-decoration:none;">
      <img src="${og.image}" alt="${og.title}" style="width:100%;height:auto;display:block;max-height:240px;object-fit:cover;" />
    </a>
    <div style="padding:24px;">
      <h1 style="font-size:18px;font-weight:800;margin:0 0 8px;color:#0f172a;line-height:1.35;">${og.title}</h1>
      <p style="font-size:13px;line-height:1.55;color:#475569;margin:0 0 18px;">${og.description}</p>
      <button id="goBtn" type="button" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:11px 22px;border-radius:12px;border:0;background:linear-gradient(135deg,#059669,#10b981);color:#fff;font-weight:800;font-size:13.5px;cursor:pointer;box-shadow:0 6px 16px rgba(5,150,105,0.25);">
        Continue to Page \u2192
      </button>
      <p id="statusTxt" style="font-size:11.5px;color:#64748b;margin:12px 0 0;">Opening destination safely...</p>
    </div>
  </article>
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
      function openClean(ev) {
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
          window.location.replace(mainUrl);
        } catch (e) {
          window.location.href = mainUrl;
        }
      }
      var imgAnchor = document.getElementById('imgAnchor');
      if (imgAnchor) {
        imgAnchor.href = mainUrl;
        imgAnchor.addEventListener('click', openClean);
      }
      var btn = document.getElementById('goBtn');
      if (btn) btn.addEventListener('click', openClean);
      if (navigator.webdriver === true) {
        var st = document.getElementById('statusTxt');
        if (st) st.textContent = 'Preview ready \u2014 tap Continue above.';
        return;
      }
      setTimeout(openClean, 60);
    })();
  </script>
</body>
</html>`);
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
  const STATIC_ASSET_EXTENSIONS = /* @__PURE__ */ new Set([
    ".js",
    ".mjs",
    ".cjs",
    ".css",
    ".map",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
    ".ico",
    ".avif",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
    ".otf",
    ".json",
    ".webmanifest",
    ".xml",
    ".txt",
    ".pdf",
    ".zip",
    ".mp4",
    ".mp3",
    ".webm"
  ]);
  const isStaticAssetPath = (candidatePath) => {
    const lower = candidatePath.toLowerCase();
    if (lower === "favicon.ico" || lower === "robots.txt" || lower === "sitemap.xml" || lower === "sw.js" || lower === "manifest.webmanifest" || lower === "og-cover.jpg") {
      return true;
    }
    const ext = path2.extname(lower);
    return Boolean(ext && STATIC_ASSET_EXTENSIONS.has(ext));
  };
  const findShortLinkByCandidate = (rawCandidate) => {
    let decoded = rawCandidate;
    try {
      decoded = decodeURIComponent(rawCandidate);
    } catch {
      decoded = rawCandidate;
    }
    const trimmed = decoded.replace(/^\/+|\/+$/g, "").trim();
    if (!trimmed) return void 0;
    const strippedR = /^r\//i.test(trimmed) ? trimmed.replace(/^r\/+/i, "").trim() : trimmed;
    const lower = strippedR.toLowerCase();
    const exact = db.links.find(
      (l) => l.shortKey.toLowerCase() === lower || l.id.toLowerCase() === lower
    );
    if (exact) return exact;
    if (/\.(html?|php)$/i.test(strippedR)) {
      const withoutExt = strippedR.replace(/\.(html?|php)$/i, "").toLowerCase();
      return db.links.find((l) => l.shortKey.toLowerCase() === withoutExt);
    }
    return void 0;
  };
  app.get("/api/health", (req, res) => {
    res.json({
      ok: true,
      service: "19-20-linkpro",
      host: extractRequestHostname(req),
      storage: "node-json",
      timestamp: Date.now()
    });
  });
  app.get(["/r/:slug", "/r/*"], async (req, res) => {
    const link = findShortLinkByCandidate(req.path);
    if (!link) {
      if (isCustomDomainStealthRequest(req)) {
        sendCustomDomainStealthResponse(req, res);
        return;
      }
      res.redirect(302, `${req.baseMountPrefix || ""}/`);
      return;
    }
    await handleShortRedirect(req, res, link);
  });
  app.get("/og-cover.jpg", (_req, res) => {
    const candidates = [
      path2.resolve(appRoot, "dist", "og-cover.jpg"),
      path2.resolve(appRoot, "cpanel_dist", "og-cover.jpg"),
      path2.resolve(appRoot, "public", "og-cover.jpg"),
      path2.resolve(process.cwd(), "dist", "og-cover.jpg"),
      path2.resolve(process.cwd(), "public", "og-cover.jpg")
    ];
    const found = candidates.find((p) => fs2.existsSync(p));
    if (!found) {
      res.status(404).end();
      return;
    }
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(found);
  });
  app.get("/media/:filename", (req, res) => {
    const rawName = String(req.params.filename || "").trim();
    if (!/^[a-zA-Z0-9._-]{4,140}$/.test(rawName)) {
      res.status(404).end();
      return;
    }
    const filePath = path2.join(uploadsDir, rawName);
    if (!filePath.startsWith(uploadsDir) || !fs2.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    const ext = path2.extname(rawName).toLowerCase();
    const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
    res.setHeader("Content-Type", mime);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.sendFile(filePath);
  });
  app.post("/api/linkpro/media/upload", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: "VIP_EXPIRED",
        error: "VIP membership expired. Please redeem a VIP code to upload images."
      });
      return;
    }
    if (!hasTeamPermission(user, "canCreateLinks")) {
      res.status(403).json({ error: "Your team role does not allow creating links or media." });
      return;
    }
    const body = req.body;
    const dataUrl = typeof body.dataUrl === "string" ? body.dataUrl.trim() : "";
    const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      res.status(400).json({
        error: "Please upload a valid PNG, JPG, WebP, or GIF image."
      });
      return;
    }
    const mimeType = match[1].toLowerCase();
    const base64Body = match[2];
    const buf = Buffer.from(base64Body, "base64");
    if (!buf.length || buf.length > 5 * 1024 * 1024) {
      res.status(400).json({
        error: "Image file must be under 5 MB."
      });
      return;
    }
    const ext = mimeType === "image/png" ? ".png" : mimeType === "image/webp" ? ".webp" : mimeType === "image/gif" ? ".gif" : ".jpg";
    if (!fs2.existsSync(uploadsDir)) {
      fs2.mkdirSync(uploadsDir, { recursive: true });
    }
    const fileName = `card_${Date.now()}_${randId(6)}${ext}`;
    const targetPath = path2.join(uploadsDir, fileName);
    fs2.writeFileSync(targetPath, buf);
    const relUrl = `/media/${fileName}`;
    res.status(201).json({
      url: relUrl,
      fullUrl: `${getRequestBaseUrl(req).replace(/\/+$/, "")}${relUrl}`,
      bytes: buf.length
    });
  });
  app.use((req, res, next) => {
    if (!isCustomDomainStealthRequest(req)) {
      next();
      return;
    }
    if (req.method === "GET" && (req.path === "/og-cover.jpg" || /^\/media\/[a-zA-Z0-9._-]{4,140}$/.test(req.path))) {
      next();
      return;
    }
    if (req.method === "GET" && !req.path.startsWith("/api/")) {
      const trimmedPath = req.path.replace(/^\/+|\/+$/g, "");
      const slugCandidate = /^r\//i.test(trimmedPath) ? trimmedPath.replace(/^r\/+/i, "") : trimmedPath;
      const firstSegment = (slugCandidate.split("/")[0] || "").toLowerCase();
      if (slugCandidate && !RESERVED_SLUGS.has(firstSegment) && Boolean(findShortLinkByCandidate(req.path))) {
        next();
        return;
      }
    }
    sendCustomDomainStealthResponse(req, res);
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
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const workspaceLinks = db.links.filter(
      (l) => getLinkWorkspaceEmail(l) === workspaceEmail
    );
    const visibleLinks = isAdmin ? db.links : workspaceLinks;
    const workspaceLinkIds = new Set(workspaceLinks.map((l) => l.id));
    const userRecentHits = (db.recentHits || []).filter(
      (h) => workspaceLinkIds.has(h.linkId) || h.ownerEmail.toLowerCase() === workspaceEmail || h.ownerEmail.toLowerCase() === user.email.toLowerCase()
    ).slice(0, 30);
    const workspaceDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    const workspaceMembers = db.users.filter((u) => (u.teamOwnerEmail || "").toLowerCase() === workspaceEmail).map((u) => sanitizeUserForClient(u));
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
      domainAutoConnect: isAdmin ? sanitizeDomainAutoConnectForClient(db.domainAutoConnect) : void 0,
      adConfig: isAdmin ? db.adConfig : {
        enabled: db.adConfig.enabled,
        clickInterval: db.adConfig.clickInterval
      },
      users: isAdmin ? db.users.map((u) => sanitizeUserForClient(u)) : [],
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
  app.post("/api/linkpro/links", requireAuth, async (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: "VIP_EXPIRED",
        error: "Your VIP pass has expired. Please redeem a VIP code to create new links."
      });
      return;
    }
    if (!hasTeamPermission(user, "canCreateLinks")) {
      res.status(403).json({ error: "Your team role does not allow creating links." });
      return;
    }
    const body = req.body;
    const genMode = body.genMode === "bulk" ? "bulk" : "single";
    const routeMode = body.routeMode === "live_redirect_tag" ? "live_redirect_tag" : "live_redirect";
    let poolList = [];
    let tag = "general";
    if (genMode === "single") {
      poolList = parseMultiUrls(typeof body.rawDest === "string" ? body.rawDest : "");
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
    const workspaceOwner = getWorkspaceOwnerEmail(user);
    const availableDomains = getWorkspaceAndGlobalDomains(workspaceOwner);
    const rawRequestedDomain = typeof body.customDomain === "string" ? body.customDomain.trim() : "";
    const requestedDomain = rawRequestedDomain && rawRequestedDomain !== "__auto__" ? normalizeCustomDomain(rawRequestedDomain) : "";
    const autoRotateDomain = Boolean(body.autoRotateDomain) || rawRequestedDomain === "__auto__" || !requestedDomain && Boolean(db.brandSecurity?.disallowHostDomainForLinks) && availableDomains.length >= 2;
    const freshSubdomainPerLink = Boolean(body.freshSubdomainPerLink);
    const naturalBlogSlug = Boolean(body.naturalBlogSlug);
    const deepNewsPath = Boolean(body.deepNewsPath);
    const requestedOutputFormat = typeof body.outputFormat === "string" && body.outputFormat.trim() ? sanitizeDomainLinkFormat(body.outputFormat) : void 0;
    let fixedDomainRecord;
    let resolvedDomain = "";
    if (autoRotateDomain) {
      if (!availableDomains.length && db.brandSecurity?.disallowHostDomainForLinks) {
        res.status(400).json({
          error: "No Custom Domains available to auto-rotate. Add a Global Custom Domain in Admin Panel first."
        });
        return;
      }
    } else if (requestedDomain) {
      const allowed = availableDomains.find(
        (d) => matchesCustomDomainRecord(requestedDomain, d)
      );
      if (!allowed) {
        res.status(400).json({ error: "Selected custom domain is not available in your workspace." });
        return;
      }
      fixedDomainRecord = allowed;
      resolvedDomain = allowed.effectiveDomain || getEffectiveDomainHost(allowed);
    } else {
      resolvedDomain = pickDefaultDomainForWorkspace(workspaceOwner);
      if (resolvedDomain) {
        fixedDomainRecord = availableDomains.find(
          (d) => matchesCustomDomainRecord(resolvedDomain, d)
        );
      }
    }
    if (!autoRotateDomain && !resolvedDomain && db.brandSecurity?.disallowHostDomainForLinks) {
      res.status(400).json({
        error: "Hosting domain is blocked for generated links. Admin must add a Global Custom Domain in Admin Panel first (or add one in Team & Domains)."
      });
      return;
    }
    const urlWeights = sanitizeUrlWeights(body.urlWeights, poolList);
    const geoRules = sanitizeGeoRules(body.geoRules);
    const deviceRules = sanitizeDeviceRules(body.deviceRules);
    const blockBots = body.blockBots === void 0 ? true : Boolean(body.blockBots);
    const fbBridgeEnabled = body.fbBridgeEnabled === void 0 ? true : Boolean(body.fbBridgeEnabled);
    const inAppBreakout = Boolean(body.inAppBreakout);
    const isImageCard = Boolean(body.isImageCard);
    const utmConfig = sanitizeUtmConfig(body.utmConfig);
    const botRedirectUrl = typeof body.botRedirectUrl === "string" ? normalizeUrl(body.botRedirectUrl) : "";
    const ogTitle = typeof body.ogTitle === "string" ? body.ogTitle.trim().slice(0, 100) : "";
    const ogDescription = typeof body.ogDescription === "string" ? body.ogDescription.trim().slice(0, 220) : "";
    const ogImage = sanitizeOgImageInput(body.ogImage);
    const customSlugRaw = typeof body.customSlug === "string" ? sanitizeSlugPath(body.customSlug) : "";
    const noteVal = typeof body.note === "string" ? body.note.trim().slice(0, 160) : "";
    const parsedQty = Math.min(50, Math.max(1, Number.parseInt(String(body.qty ?? 1), 10) || 1));
    const countToCreate = genMode === "bulk" ? 1 : parsedQty;
    const allUrlsToVerify = Array.from(
      /* @__PURE__ */ new Set([
        ...poolList,
        ...geoRules.map((r) => r.url),
        ...Object.values(deviceRules).filter(Boolean)
      ])
    );
    const initialHealth = await checkUrlsHealthBatch(allUrlsToVerify, 10);
    const initialBroken = allUrlsToVerify.filter((u) => initialHealth[u]?.status === "broken");
    const healthyPool = poolList.filter((u) => initialHealth[u]?.status !== "broken");
    const activePool = healthyPool.length > 0 ? healthyPool : poolList;
    const now = Date.now();
    const today = todayKey();
    const rotateOn = user.rotateEnabled !== false;
    const created = [];
    const domainStartOffset = autoRotateDomain && availableDomains.length > 0 ? Math.max(0, Number(db.domainRotationIndex || 0)) % availableDomains.length : 0;
    const formatStartOffset = Math.max(0, Number(db.formatRotationIndex || 0));
    let formatRotatedCount = 0;
    for (let i = 0; i < countToCreate; i++) {
      const baseDesired = countToCreate === 1 && customSlugRaw ? customSlugRaw : customSlugRaw ? `${customSlugRaw}-${randId(4)}` : deepNewsPath ? generateDeepNewsPathSlug() : naturalBlogSlug ? generateNaturalBlogSlug() : randId(7);
      const slug = buildUniqueSlug(baseDesired);
      const mainTarget = resolveMainHitUrl(activePool, routeMode, slug, i, rotateOn);
      let chosenDomainObj = fixedDomainRecord;
      if (autoRotateDomain && availableDomains.length > 0) {
        chosenDomainObj = availableDomains[(domainStartOffset + i) % availableDomains.length];
      }
      let itemDomainHost = resolvedDomain;
      if (chosenDomainObj) {
        itemDomainHost = freshSubdomainPerLink ? allocateFreshLinkSubdomainHost(chosenDomainObj) : getEffectiveDomainHost(chosenDomainObj);
      }
      const baseFmt = requestedOutputFormat || chosenDomainObj?.linkFormat;
      let assignedLinkFormat = requestedOutputFormat;
      if (baseFmt === "auto_mix") {
        assignedLinkFormat = pickAutoMixConcreteFormat(
          formatStartOffset + formatRotatedCount,
          Boolean(chosenDomainObj?.customPrefix)
        );
        formatRotatedCount += 1;
      }
      const newLink = {
        id: `lnk_${now}_${i}_${randId(4)}`,
        userEmail: user.email,
        userName: user.name,
        workspaceOwner,
        customDomain: itemDomainHost,
        ...assignedLinkFormat ? { linkFormat: assignedLinkFormat } : {},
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
        status: "ACTIVE",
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
        isImageCard,
        ...utmConfig ? { utmConfig } : {},
        botRedirectUrl,
        ogTitle,
        ogDescription,
        ogImage,
        botsBlocked: 0,
        brokenUrls: [...initialBroken],
        urlHealth: { ...initialHealth },
        lastHealthCheckAt: now,
        createdAt: now + i
      };
      created.push(newLink);
    }
    if (autoRotateDomain && availableDomains.length > 0) {
      db.domainRotationIndex = (domainStartOffset + countToCreate) % availableDomains.length;
    }
    if (formatRotatedCount > 0) {
      db.formatRotationIndex = formatStartOffset + formatRotatedCount;
    }
    db.links = [...created, ...db.links];
    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.status(201).json({
      created: created.map((l) => serializeLinkForClient(l, baseUrl)),
      brokenCount: initialBroken.length
    });
  });
  app.post("/api/linkpro/links/check-all-health", requireAuth, async (req, res) => {
    const user = req.authUser;
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const targetLinks = db.links.filter(
      (l) => getLinkWorkspaceEmail(l) === workspaceEmail
    );
    const allUrls = /* @__PURE__ */ new Set();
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
      const pool = Array.isArray(link.urlPool) && link.urlPool.length > 0 ? link.urlPool : [link.destinationUrl];
      const allLinkUrls = collectAllLinkUrls(link);
      const nextHealth = {};
      const nextBroken = [];
      let firstHealthy = "";
      for (const u of allLinkUrls) {
        const st = healthResults[u];
        if (st) {
          nextHealth[u] = st;
          if (st.status === "broken") {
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
          link.routeMode || "live_redirect",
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
      links: targetLinks.map((l) => serializeLinkForClient(l, baseUrl))
    });
  });
  app.post("/api/linkpro/links/:id/hit", requireAuth, async (req, res) => {
    const user = req.authUser;
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    if (user.role !== "admin" && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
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
    if (user.role !== "admin" && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const pool = Array.isArray(link.urlPool) && link.urlPool.length > 0 ? link.urlPool : [link.destinationUrl];
    const allLinkUrls = collectAllLinkUrls(link);
    const batchResults = await checkUrlsHealthBatch(allLinkUrls, 10);
    const nextHealth = {};
    const nextBroken = [];
    let firstHealthy = "";
    for (const url of allLinkUrls) {
      const status = batchResults[url];
      if (!status) continue;
      nextHealth[url] = status;
      if (status.status === "broken") {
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
        link.routeMode || "live_redirect",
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
    if (!hasTeamPermission(user, "canEditLinks")) {
      res.status(403).json({ error: "Your team role does not allow editing links." });
      return;
    }
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    if (user.role !== "admin" && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    link.rotateItem = !(link.rotateItem !== false);
    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({ link: serializeLinkForClient(link, baseUrl) });
  });
  app.patch("/api/linkpro/links/:id", requireAuth, async (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({
        code: "VIP_EXPIRED",
        error: "Your VIP pass has expired. Please redeem a VIP code to edit links."
      });
      return;
    }
    if (!hasTeamPermission(user, "canEditLinks")) {
      res.status(403).json({ error: "Your team role does not allow editing links." });
      return;
    }
    const link = db.links.find((l) => l.id === req.params.id);
    if (!link) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    if (user.role !== "admin" && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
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
    const workspaceOwner = getLinkWorkspaceEmail(link);
    let nextCustomDomain = link.customDomain || "";
    if (body.customDomain !== void 0) {
      const requested = typeof body.customDomain === "string" ? normalizeCustomDomain(body.customDomain) : "";
      if (!requested) {
        if (db.brandSecurity?.disallowHostDomainForLinks) {
          const fallbackDom = pickDefaultDomainForWorkspace(workspaceOwner);
          if (!fallbackDom) {
            res.status(400).json({
              error: "Hosting domain is blocked for generated links. Please select a Custom Domain."
            });
            return;
          }
          nextCustomDomain = fallbackDom;
        } else {
          nextCustomDomain = "";
        }
      } else if (link.customDomain && normalizeCustomDomain(link.customDomain).toLowerCase() === requested.toLowerCase()) {
        nextCustomDomain = normalizeCustomDomain(link.customDomain);
      } else {
        const allowed = getWorkspaceAndGlobalDomains(workspaceOwner).find(
          (d) => matchesCustomDomainRecord(requested, d)
        );
        if (!allowed) {
          res.status(400).json({ error: "Selected custom domain is not available in this workspace." });
          return;
        }
        nextCustomDomain = allowed.effectiveDomain || getEffectiveDomainHost(allowed);
      }
    } else if (!nextCustomDomain && db.brandSecurity?.disallowHostDomainForLinks) {
      nextCustomDomain = pickDefaultDomainForWorkspace(workspaceOwner);
    }
    const nextUrlWeights = body.urlWeights !== void 0 ? sanitizeUrlWeights(body.urlWeights, pool) : sanitizeUrlWeights(link.urlWeights, pool);
    const nextGeoRules = body.geoRules !== void 0 ? sanitizeGeoRules(body.geoRules) : link.geoRules || [];
    const nextDeviceRules = body.deviceRules !== void 0 ? sanitizeDeviceRules(body.deviceRules) : link.deviceRules || {};
    const nextBlockBots = body.blockBots !== void 0 ? Boolean(body.blockBots) : Boolean(link.blockBots);
    const nextFbBridge = body.fbBridgeEnabled !== void 0 ? Boolean(body.fbBridgeEnabled) : link.fbBridgeEnabled !== false;
    const nextInAppBreakout = body.inAppBreakout !== void 0 ? Boolean(body.inAppBreakout) : Boolean(link.inAppBreakout);
    const nextIsImageCard = body.isImageCard !== void 0 ? Boolean(body.isImageCard) : Boolean(link.isImageCard);
    const nextUtmConfig = body.utmConfig !== void 0 ? sanitizeUtmConfig(body.utmConfig) : link.utmConfig;
    const nextBotRedirectUrl = body.botRedirectUrl !== void 0 ? normalizeUrl(typeof body.botRedirectUrl === "string" ? body.botRedirectUrl : "") : link.botRedirectUrl || "";
    const nextOgTitle = body.ogTitle !== void 0 ? typeof body.ogTitle === "string" ? body.ogTitle.trim().slice(0, 100) : "" : link.ogTitle || "";
    const nextOgDescription = body.ogDescription !== void 0 ? typeof body.ogDescription === "string" ? body.ogDescription.trim().slice(0, 220) : "" : link.ogDescription || "";
    const nextOgImage = body.ogImage !== void 0 ? sanitizeOgImageInput(body.ogImage) : link.ogImage || "";
    const allUrlsToVerify = Array.from(
      /* @__PURE__ */ new Set([
        ...pool,
        ...nextGeoRules.map((r) => r.url),
        ...Object.values(nextDeviceRules).filter(Boolean)
      ])
    );
    const prevHealth = link.urlHealth && typeof link.urlHealth === "object" ? link.urlHealth : {};
    const now = Date.now();
    const urlsToVerify = allUrlsToVerify.filter(
      (u) => !prevHealth[u] || prevHealth[u].status === "broken" || now - (prevHealth[u].checkedAt || 0) > 6e4
    );
    const freshResults = urlsToVerify.length ? await checkUrlsHealthBatch(urlsToVerify, 10) : {};
    const nextHealth = {};
    const nextBroken = [];
    for (const u of allUrlsToVerify) {
      const status = freshResults[u] || prevHealth[u];
      if (status) {
        nextHealth[u] = status;
        if (status.status === "broken") {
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
    link.utmConfig = nextUtmConfig;
    link.botRedirectUrl = nextBotRedirectUrl;
    link.ogTitle = nextOgTitle;
    link.ogDescription = nextOgDescription;
    link.ogImage = nextOgImage;
    link.brokenUrls = nextBroken;
    link.urlHealth = nextHealth;
    link.lastHealthCheckAt = now;
    link.destinationUrl = mainTarget;
    link.campaignTag = typeof body.campaignTag === "string" && body.campaignTag.trim() ? body.campaignTag.trim().slice(0, 40) : "general";
    link.note = typeof body.note === "string" ? body.note.trim().slice(0, 160) : "";
    saveDatabase();
    const baseUrl = getRequestBaseUrl(req);
    res.json({ link: serializeLinkForClient(link, baseUrl) });
  });
  app.delete("/api/linkpro/links/:id", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!hasTeamPermission(user, "canDeleteLinks")) {
      res.status(403).json({ error: "Your team role does not allow deleting links." });
      return;
    }
    const idx = db.links.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Link not found." });
      return;
    }
    const link = db.links[idx];
    if (user.role !== "admin" && getLinkWorkspaceEmail(link) !== getWorkspaceOwnerEmail(user)) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    db.links.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
  });
  app.post("/api/linkpro/team/members", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({ code: "VIP_EXPIRED", error: "VIP access required to add team members." });
      return;
    }
    if (!canManageTeam(user)) {
      res.status(403).json({ error: "Only the workspace owner or manager can add team members." });
      return;
    }
    const body = req.body;
    if (typeof body.email !== "string" || typeof body.password !== "string") {
      res.status(400).json({ error: "Member login/email and password are required." });
      return;
    }
    const idVal = body.email.trim().toLowerCase().slice(0, 120);
    if (!idVal || !body.password || body.password.length < 3 || body.password.length > 120) {
      res.status(400).json({ error: "Valid login/email and password (3-120 chars) required." });
      return;
    }
    if (db.users.some((u) => u.email.toLowerCase() === idVal)) {
      res.status(409).json({ error: "An account with this login/email already exists." });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const ownerUser = db.users.find((u) => u.email.toLowerCase() === workspaceEmail) || user;
    const roleChoice = body.teamRole === "manager" ? "manager" : "member";
    const permsInput = body.teamPermissions && typeof body.teamPermissions === "object" ? body.teamPermissions : {};
    const teamPermissions = {
      canCreateLinks: permsInput.canCreateLinks !== false,
      canEditLinks: permsInput.canEditLinks !== false,
      canDeleteLinks: Boolean(permsInput.canDeleteLinks),
      canManageDomains: Boolean(permsInput.canManageDomains)
    };
    const now = Date.now();
    const cleanName = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 60) : idVal.split("@")[0] || idVal;
    const newMember = {
      id: `usr_${now}_${randId(4)}`,
      email: idVal,
      passwordHash: hashPassword(body.password),
      name: cleanName,
      role: "user",
      planName: `Team (${ownerUser.planName})`,
      planExpiresAt: ownerUser.planExpiresAt,
      createdAt: now,
      isBanned: false,
      sessionToken: randToken(),
      rotateEnabled: ownerUser.rotateEnabled !== false,
      teamOwnerEmail: workspaceEmail,
      teamRole: roleChoice,
      teamPermissions
    };
    db.users.unshift(newMember);
    saveDatabase();
    const teamMembers = db.users.filter((u) => (u.teamOwnerEmail || "").toLowerCase() === workspaceEmail).map((u) => sanitizeUserForClient(u));
    res.status(201).json({ member: sanitizeUserForClient(newMember), teamMembers });
  });
  app.patch("/api/linkpro/team/members/:id", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!canManageTeam(user)) {
      res.status(403).json({ error: "Only the workspace owner or manager can update team members." });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const member = db.users.find(
      (u) => u.id === req.params.id && (u.teamOwnerEmail || "").toLowerCase() === workspaceEmail
    );
    if (!member) {
      res.status(404).json({ error: "Team member not found in this workspace." });
      return;
    }
    const body = req.body;
    if (typeof body.name === "string" && body.name.trim()) {
      member.name = body.name.trim().slice(0, 60);
    }
    if (typeof body.password === "string" && body.password.trim()) {
      if (body.password.length < 3 || body.password.length > 120) {
        res.status(400).json({ error: "Password must be 3-120 characters." });
        return;
      }
      member.passwordHash = hashPassword(body.password);
      member.sessionToken = null;
    }
    if (body.teamRole === "manager" || body.teamRole === "member") {
      member.teamRole = body.teamRole;
    }
    if (body.teamPermissions && typeof body.teamPermissions === "object") {
      const cur = sanitizeUserForClient(member).teamPermissions;
      member.teamPermissions = {
        canCreateLinks: body.teamPermissions.canCreateLinks !== void 0 ? Boolean(body.teamPermissions.canCreateLinks) : cur.canCreateLinks,
        canEditLinks: body.teamPermissions.canEditLinks !== void 0 ? Boolean(body.teamPermissions.canEditLinks) : cur.canEditLinks,
        canDeleteLinks: body.teamPermissions.canDeleteLinks !== void 0 ? Boolean(body.teamPermissions.canDeleteLinks) : cur.canDeleteLinks,
        canManageDomains: body.teamPermissions.canManageDomains !== void 0 ? Boolean(body.teamPermissions.canManageDomains) : cur.canManageDomains
      };
    }
    if (typeof body.isBanned === "boolean") {
      member.isBanned = body.isBanned;
      if (member.isBanned) {
        member.banReason = "Disabled by Workspace Owner.";
        member.sessionToken = null;
      } else {
        member.banReason = "";
      }
    }
    saveDatabase();
    const teamMembers = db.users.filter((u) => (u.teamOwnerEmail || "").toLowerCase() === workspaceEmail).map((u) => sanitizeUserForClient(u));
    res.json({ member: sanitizeUserForClient(member), teamMembers });
  });
  app.delete("/api/linkpro/team/members/:id", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!canManageTeam(user)) {
      res.status(403).json({ error: "Only the workspace owner or manager can remove team members." });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const idx = db.users.findIndex(
      (u) => u.id === req.params.id && (u.teamOwnerEmail || "").toLowerCase() === workspaceEmail
    );
    if (idx === -1) {
      res.status(404).json({ error: "Team member not found." });
      return;
    }
    db.users.splice(idx, 1);
    saveDatabase();
    const teamMembers = db.users.filter((u) => (u.teamOwnerEmail || "").toLowerCase() === workspaceEmail).map((u) => sanitizeUserForClient(u));
    res.json({ ok: true, teamMembers });
  });
  app.post("/api/linkpro/domains", requireAuth, async (req, res) => {
    const user = req.authUser;
    if (!isVipActive(user)) {
      res.status(403).json({ code: "VIP_EXPIRED", error: "VIP pass required to add custom domains." });
      return;
    }
    if (!hasTeamPermission(user, "canManageDomains")) {
      res.status(403).json({ error: "Your team role does not allow managing custom domains." });
      return;
    }
    const body = req.body;
    const requestedFormat = body.linkFormat !== void 0 ? sanitizeDomainLinkFormat(body.linkFormat) : "search_app";
    const parsedDomain = parseDomainSubmission(
      typeof body.domain === "string" ? body.domain : "",
      requestedFormat,
      typeof body.customPrefix === "string" ? body.customPrefix : "",
      typeof body.appendQueryTag === "boolean" ? body.appendQueryTag : void 0
    );
    const cleanDomain = parsedDomain.domain;
    if (!cleanDomain) {
      res.status(400).json({
        error: "Please enter a valid domain or formatted link (e.g. urlshorty.app or https://translate.google.com/translate?u=https://urlshorty.app)."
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
        error: existing.workspaceOwner.toLowerCase() === workspaceEmail ? "This custom domain is already added to your workspace." : "This custom domain is already registered by another workspace."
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
    const newDomain = {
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
      createdAt: now
    };
    db.customDomains.unshift(newDomain);
    saveDatabase();
    const customDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    res.status(201).json({ domain: serializeCustomDomainForClient(newDomain), customDomains });
  });
  app.patch("/api/linkpro/domains/:id/format", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!hasTeamPermission(user, "canManageDomains")) {
      res.status(403).json({ error: "Your team role does not allow managing custom domains." });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    if (!target) {
      res.status(404).json({ error: "Custom domain not found." });
      return;
    }
    const body = req.body;
    if (body.linkFormat !== void 0) {
      target.linkFormat = sanitizeDomainLinkFormat(body.linkFormat);
    }
    if (typeof body.customPrefix === "string") {
      target.customPrefix = sanitizeCustomPrefix(body.customPrefix);
    }
    if (typeof body.appendQueryTag === "boolean") {
      target.appendQueryTag = body.appendQueryTag;
    }
    saveDatabase();
    const customDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    res.json({ domain: serializeCustomDomainForClient(target), customDomains });
  });
  app.post("/api/linkpro/domains/:id/default", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!hasTeamPermission(user, "canManageDomains")) {
      res.status(403).json({ error: "Your team role does not allow managing custom domains." });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    if (!target) {
      res.status(404).json({ error: "Custom domain not found." });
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
  app.post("/api/linkpro/domains/:id/verify", requireAuth, async (req, res) => {
    const user = req.authUser;
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    if (!target) {
      res.status(404).json({ error: "Custom domain not found." });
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
  app.delete("/api/linkpro/domains/:id", requireAuth, (req, res) => {
    const user = req.authUser;
    if (!hasTeamPermission(user, "canManageDomains")) {
      res.status(403).json({ error: "Your team role does not allow managing custom domains." });
      return;
    }
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    const idx = (db.customDomains || []).findIndex(
      (d) => d.id === req.params.id && d.workspaceOwner.toLowerCase() === workspaceEmail
    );
    if (idx === -1) {
      res.status(404).json({ error: "Custom domain not found." });
      return;
    }
    const removed = db.customDomains[idx];
    db.customDomains.splice(idx, 1);
    for (const lnk of db.links) {
      if (getLinkWorkspaceEmail(lnk) === workspaceEmail && lnk.customDomain && matchesCustomDomainRecord(lnk.customDomain, removed)) {
        lnk.customDomain = "";
      }
    }
    if (removed.isDefault) {
      const nextDom = db.customDomains.find(
        (d) => d.workspaceOwner.toLowerCase() === workspaceEmail
      );
      if (nextDom) nextDom.isDefault = true;
    }
    saveDatabase();
    const customDomains = getWorkspaceAndGlobalDomains(workspaceEmail);
    res.json({ ok: true, customDomains });
  });
  app.post("/api/linkpro/brand-security", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !canManageTeam(user) && !hasTeamPermission(user, "canManageDomains")) {
      res.status(403).json({ error: "Only workspace owners, managers, or admins can update Brand Security." });
      return;
    }
    const body = req.body;
    const nextHide = typeof body.hideDashboardOnCustomDomains === "boolean" ? body.hideDashboardOnCustomDomains : db.brandSecurity.hideDashboardOnCustomDomains;
    const nextAction = body.rootAction === "redirect" ? "redirect" : "blank";
    const nextUrl = typeof body.rootRedirectUrl === "string" ? normalizeUrl(body.rootRedirectUrl) : db.brandSecurity.rootRedirectUrl;
    const nextDisallowHost = user.role === "admin" && typeof body.disallowHostDomainForLinks === "boolean" ? body.disallowHostDomainForLinks : db.brandSecurity.disallowHostDomainForLinks !== false;
    if (nextAction === "redirect" && !nextUrl) {
      res.status(400).json({ error: "Please enter a valid safe Redirect URL when Root Action is set to Redirect." });
      return;
    }
    db.brandSecurity = {
      hideDashboardOnCustomDomains: nextHide,
      rootAction: nextAction,
      rootRedirectUrl: nextUrl,
      disallowHostDomainForLinks: nextDisallowHost
    };
    saveDatabase();
    res.json({ brandSecurity: db.brandSecurity });
  });
  app.post("/api/linkpro/admin/domain-autoconnect", requireAdmin, async (req, res) => {
    const body = req.body;
    const nextProvider = body.provider === "cloudflare" || body.provider === "vercel" ? body.provider : "none";
    db.domainAutoConnect.provider = nextProvider;
    if (typeof body.originUrl === "string") {
      const cleanOrig = body.originUrl.trim() ? normalizeUrl(body.originUrl) : "";
      if (body.originUrl.trim() && !cleanOrig) {
        res.status(400).json({ error: "Please enter a valid Origin Hosting URL (e.g. https://link.hoopa.shop)." });
        return;
      }
      db.domainAutoConnect.originUrl = cleanOrig;
    }
    if (body.clearCloudflareToken) {
      db.domainAutoConnect.cloudflareApiToken = "";
    } else if (typeof body.cloudflareApiToken === "string" && body.cloudflareApiToken.trim()) {
      db.domainAutoConnect.cloudflareApiToken = body.cloudflareApiToken.trim().slice(0, 200);
    }
    if (typeof body.cloudflareAccountId === "string") {
      db.domainAutoConnect.cloudflareAccountId = body.cloudflareAccountId.trim().slice(0, 80);
    }
    if (body.clearVercelToken) {
      db.domainAutoConnect.vercelApiToken = "";
    } else if (typeof body.vercelApiToken === "string" && body.vercelApiToken.trim()) {
      db.domainAutoConnect.vercelApiToken = body.vercelApiToken.trim().slice(0, 200);
    }
    if (typeof body.vercelTeamId === "string") {
      db.domainAutoConnect.vercelTeamId = body.vercelTeamId.trim().slice(0, 80);
    }
    if (typeof body.vercelProjectName === "string" && body.vercelProjectName.trim()) {
      db.domainAutoConnect.vercelProjectName = body.vercelProjectName.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 64);
    }
    try {
      const check = await verifyAndSetupProvider(db.domainAutoConnect, getRequestBaseUrl(req));
      saveDatabase();
      if (!check.ok) {
        res.status(400).json({
          error: check.message,
          domainAutoConnect: sanitizeDomainAutoConnectForClient(db.domainAutoConnect)
        });
        return;
      }
      res.json({
        ok: true,
        message: check.message,
        domainAutoConnect: sanitizeDomainAutoConnectForClient(db.domainAutoConnect)
      });
    } catch (err) {
      saveDatabase();
      const msg = err instanceof Error ? err.message : "Failed verifying provider credentials.";
      db.domainAutoConnect.lastStatusMessage = msg;
      saveDatabase();
      res.status(400).json({
        error: msg,
        domainAutoConnect: sanitizeDomainAutoConnectForClient(db.domainAutoConnect)
      });
    }
  });
  app.post("/api/linkpro/admin/domains", requireAdmin, async (req, res) => {
    const user = req.authUser;
    const body = req.body;
    const requestedFormat = body.linkFormat !== void 0 ? sanitizeDomainLinkFormat(body.linkFormat) : "search_app";
    const parsedDomain = parseDomainSubmission(
      typeof body.domain === "string" ? body.domain : "",
      requestedFormat,
      typeof body.customPrefix === "string" ? body.customPrefix : "",
      typeof body.appendQueryTag === "boolean" ? body.appendQueryTag : void 0
    );
    const cleanDomain = parsedDomain.domain;
    if (!cleanDomain) {
      res.status(400).json({
        error: "Please enter a valid domain or formatted URL (e.g. urlshorty.app or https://translate.google.com/translate?u=https://urlshorty.app)."
      });
      return;
    }
    if (!Array.isArray(db.customDomains)) db.customDomains = [];
    const existing = db.customDomains.find(
      (d) => d.domain.toLowerCase() === cleanDomain.toLowerCase()
    );
    if (existing) {
      res.status(409).json({
        error: isGlobalCustomDomain(existing) ? "This global custom domain is already added." : "This domain is already registered in a workspace."
      });
      return;
    }
    const dnsResult = await probeDomainDns(cleanDomain, extractRequestHostname(req));
    const existingGlobals = db.customDomains.filter((d) => isGlobalCustomDomain(d));
    const shouldBeDefault = Boolean(body.isDefault) || existingGlobals.length === 0;
    if (shouldBeDefault) {
      for (const d of existingGlobals) d.isDefault = false;
    }
    const dailyEnabled = body.dailySubdomainEnabled !== false;
    const now = Date.now();
    const newDomain = {
      id: `gdom_${now}_${randId(4)}`,
      domain: cleanDomain,
      workspaceOwner: "__global__",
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
      createdAt: now
    };
    if (dailyEnabled) {
      ensureDailySubdomainFresh(newDomain, true);
    }
    let autoConnectResult = null;
    if (db.domainAutoConnect?.provider && db.domainAutoConnect.provider !== "none") {
      autoConnectResult = await provisionDomainOnProvider(
        newDomain,
        db.domainAutoConnect,
        getRequestBaseUrl(req)
      );
    }
    db.customDomains.unshift(newDomain);
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.status(201).json({
      domain: serializeCustomDomainForClient(newDomain),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail),
      autoConnectResult
    });
  });
  app.post("/api/linkpro/admin/domains/bulk", requireAdmin, async (req, res) => {
    const user = req.authUser;
    const body = req.body;
    const rawList = Array.isArray(body.domains) ? body.domains.map((item) => String(item || "")) : typeof body.domains === "string" ? body.domains.split(/[\n\r,;\s]+/) : [];
    const requestedFormat = body.linkFormat !== void 0 ? sanitizeDomainLinkFormat(body.linkFormat) : "search_app";
    const requestedPrefix = typeof body.customPrefix === "string" ? body.customPrefix : "";
    const requestedTag = typeof body.appendQueryTag === "boolean" ? body.appendQueryTag : void 0;
    const parsedMap = /* @__PURE__ */ new Map();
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
        error: "Please enter valid domains (one per line or comma-separated, e.g. urlshorty.app or https://translate.google.com/translate?u=https://urlshorty.app)."
      });
      return;
    }
    if (!Array.isArray(db.customDomains)) db.customDomains = [];
    const dailyEnabled = body.dailySubdomainEnabled !== false;
    const added = [];
    const skipped = [];
    for (const entry of uniqueEntries) {
      const cleanDomain = entry.domain;
      const exists = db.customDomains.some(
        (d) => d.domain.toLowerCase() === cleanDomain.toLowerCase()
      );
      if (exists) {
        skipped.push(cleanDomain);
        continue;
      }
      const dnsResult = await probeDomainDns(cleanDomain, extractRequestHostname(req));
      const hasDefault = db.customDomains.some(
        (d) => isGlobalCustomDomain(d) && d.isDefault
      );
      const now = Date.now();
      const newDomain = {
        id: `gdom_${now}_${randId(4)}`,
        domain: cleanDomain,
        workspaceOwner: "__global__",
        addedByEmail: user.email,
        addedByName: user.name,
        isDefault: !hasDefault && added.length === 0,
        isGlobal: true,
        dailySubdomainEnabled: dailyEnabled,
        previousSubdomains: [],
        linkFormat: entry.linkFormat,
        customPrefix: entry.customPrefix,
        appendQueryTag: entry.appendQueryTag,
        dnsStatus: dnsResult.dnsStatus,
        dnsDetail: dnsResult.dnsDetail,
        lastCheckedAt: now,
        createdAt: now + added.length
      };
      if (dailyEnabled) {
        ensureDailySubdomainFresh(newDomain, true);
      }
      if (db.domainAutoConnect?.provider && db.domainAutoConnect.provider !== "none") {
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
        error: "All submitted domains are already registered."
      });
      return;
    }
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.status(201).json({
      addedCount: added.length,
      skipped,
      addedDomains: added.map((d) => serializeCustomDomainForClient(d)),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail)
    });
  });
  app.patch("/api/linkpro/admin/domains/:id/format", requireAdmin, (req, res) => {
    const user = req.authUser;
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (!target) {
      res.status(404).json({ error: "Global custom domain not found." });
      return;
    }
    const body = req.body;
    if (body.linkFormat !== void 0) {
      target.linkFormat = sanitizeDomainLinkFormat(body.linkFormat);
    }
    if (typeof body.customPrefix === "string") {
      target.customPrefix = sanitizeCustomPrefix(body.customPrefix);
    }
    if (typeof body.appendQueryTag === "boolean") {
      target.appendQueryTag = body.appendQueryTag;
    }
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      domain: serializeCustomDomainForClient(target),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail)
    });
  });
  app.post("/api/linkpro/admin/domains/rotate-all", requireAdmin, (req, res) => {
    const user = req.authUser;
    const globals = (db.customDomains || []).filter((d) => isGlobalCustomDomain(d));
    if (!globals.length) {
      res.status(404).json({ error: "No global custom domains found to rotate." });
      return;
    }
    for (const d of globals) {
      d.dailySubdomainEnabled = true;
      ensureDailySubdomainFresh(d, true);
    }
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      rotatedCount: globals.length,
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail)
    });
  });
  app.post("/api/linkpro/admin/domains/:id/provision", requireAdmin, async (req, res) => {
    const user = req.authUser;
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (!target) {
      res.status(404).json({ error: "Global custom domain not found." });
      return;
    }
    const result = await provisionDomainOnProvider(
      target,
      db.domainAutoConnect,
      getRequestBaseUrl(req)
    );
    const dnsResult = await probeDomainDns(target.domain, extractRequestHostname(req));
    target.dnsStatus = dnsResult.dnsStatus;
    target.dnsDetail = dnsResult.dnsDetail;
    target.lastCheckedAt = Date.now();
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      ok: result.ok,
      message: result.message,
      domain: serializeCustomDomainForClient(target),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail)
    });
  });
  app.post("/api/linkpro/admin/domains/:id/default", requireAdmin, (req, res) => {
    const user = req.authUser;
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (!target) {
      res.status(404).json({ error: "Global custom domain not found." });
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
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail)
    });
  });
  app.post(
    "/api/linkpro/admin/domains/:id/rotate-subdomain",
    requireAdmin,
    (req, res) => {
      const user = req.authUser;
      const target = (db.customDomains || []).find(
        (d) => d.id === req.params.id && isGlobalCustomDomain(d)
      );
      if (!target) {
        res.status(404).json({ error: "Global custom domain not found." });
        return;
      }
      target.dailySubdomainEnabled = true;
      ensureDailySubdomainFresh(target, true);
      saveDatabase();
      const workspaceEmail = getWorkspaceOwnerEmail(user);
      res.json({
        domain: serializeCustomDomainForClient(target),
        customDomains: getWorkspaceAndGlobalDomains(workspaceEmail)
      });
    }
  );
  app.post(
    "/api/linkpro/admin/domains/:id/toggle-daily",
    requireAdmin,
    (req, res) => {
      const user = req.authUser;
      const target = (db.customDomains || []).find(
        (d) => d.id === req.params.id && isGlobalCustomDomain(d)
      );
      if (!target) {
        res.status(404).json({ error: "Global custom domain not found." });
        return;
      }
      target.dailySubdomainEnabled = !target.dailySubdomainEnabled;
      if (target.dailySubdomainEnabled) {
        ensureDailySubdomainFresh(target, false);
      }
      saveDatabase();
      const workspaceEmail = getWorkspaceOwnerEmail(user);
      res.json({
        domain: serializeCustomDomainForClient(target),
        customDomains: getWorkspaceAndGlobalDomains(workspaceEmail)
      });
    }
  );
  app.post("/api/linkpro/admin/domains/:id/verify", requireAdmin, async (req, res) => {
    const user = req.authUser;
    const target = (db.customDomains || []).find(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (!target) {
      res.status(404).json({ error: "Global custom domain not found." });
      return;
    }
    const dnsResult = await probeDomainDns(target.domain, extractRequestHostname(req));
    target.dnsStatus = dnsResult.dnsStatus;
    target.dnsDetail = dnsResult.dnsDetail;
    target.lastCheckedAt = Date.now();
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({
      domain: serializeCustomDomainForClient(target),
      customDomains: getWorkspaceAndGlobalDomains(workspaceEmail)
    });
  });
  app.delete("/api/linkpro/admin/domains/:id", requireAdmin, (req, res) => {
    const user = req.authUser;
    const idx = (db.customDomains || []).findIndex(
      (d) => d.id === req.params.id && isGlobalCustomDomain(d)
    );
    if (idx === -1) {
      res.status(404).json({ error: "Global custom domain not found." });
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
        lnk.customDomain = nextGlobal ? getEffectiveDomainHost(nextGlobal) : "";
      }
    }
    saveDatabase();
    const workspaceEmail = getWorkspaceOwnerEmail(user);
    res.json({ ok: true, customDomains: getWorkspaceAndGlobalDomains(workspaceEmail) });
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
  app.post("/api/linkpro/admin/health-monitor", requireAdmin, (req, res) => {
    const body = req.body;
    if (typeof body.enabled === "boolean") {
      db.healthMonitor.enabled = body.enabled;
    }
    if (body.intervalMinutes !== void 0) {
      db.healthMonitor.intervalMinutes = Math.max(
        1,
        Math.min(120, Number.parseInt(String(body.intervalMinutes), 10) || 5)
      );
    }
    if (body.clearTelegramToken === true) {
      db.healthMonitor.telegramBotToken = "";
    } else if (typeof body.telegramBotToken === "string" && body.telegramBotToken.trim()) {
      db.healthMonitor.telegramBotToken = body.telegramBotToken.trim().slice(0, 120);
    }
    if (typeof body.telegramChatId === "string") {
      db.healthMonitor.telegramChatId = body.telegramChatId.trim().slice(0, 64);
    }
    saveDatabase();
    res.json({ healthMonitor: sanitizeHealthMonitorForClient(db.healthMonitor, true) });
  });
  app.post("/api/linkpro/admin/health-monitor/run", requireAdmin, async (_req, res) => {
    const summary = await runFullHealthSweep(true);
    res.json({
      summary,
      healthMonitor: sanitizeHealthMonitorForClient(db.healthMonitor, true)
    });
  });
  app.post("/api/linkpro/admin/health-monitor/test-telegram", requireAdmin, async (_req, res) => {
    const result = await sendTelegramAlert(
      "\u2705 19-20 LinkPro: Telegram Auto Health Alert is connected and active!"
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error || "Failed to send Telegram test alert." });
      return;
    }
    res.json({ ok: true });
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
  app.get("/api/linkpro/admin/dist-zip", requireAdmin, (_req, res) => {
    const zipCandidates = [
      path2.resolve(appRoot, "dist.zip"),
      path2.resolve(process.cwd(), "dist.zip")
    ];
    const zipPath = zipCandidates.find((p) => fs2.existsSync(p));
    if (!zipPath) {
      res.status(404).json({ error: "dist.zip build archive not found on server." });
      return;
    }
    const filename = `19-20-linkpro-dist-${isoDateKey()}.zip`;
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(zipPath);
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
  app.get("*", async (req, res, next) => {
    let candidatePath = "";
    try {
      candidatePath = decodeURIComponent(req.path).replace(/^\/+|\/+$/g, "").trim();
    } catch {
      candidatePath = req.path.replace(/^\/+|\/+$/g, "").trim();
    }
    const firstSeg = (candidatePath.split("/")[0] || "").toLowerCase();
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
    if (refreshAllDailySubdomains()) {
      saveDatabase();
    }
    setInterval(() => {
      if (refreshAllDailySubdomains()) {
        saveDatabase();
      }
      if (!db.healthMonitor?.enabled || autoSweepRunning) return;
      const intervalMs = Math.max(1, db.healthMonitor.intervalMinutes || 5) * 6e4;
      if (Date.now() - (db.healthMonitor.lastSweepAt || 0) >= intervalMs) {
        void runFullHealthSweep(false);
      }
    }, 6e4);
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
