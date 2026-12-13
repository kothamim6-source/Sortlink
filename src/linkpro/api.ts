import type {
  DeviceRedirectRules,
  DomainLinkFormat,
  GeneratorMode,
  GeoRedirectRule,
  LinkProAdConfig,
  LinkProBrandSecurityConfig,
  LinkProCode,
  LinkProCustomDomain,
  LinkProDomainAutoConnectConfig,
  LinkProHealthMonitorConfig,
  LinkProLink,
  LinkProNoticeBanner,
  LinkProSession,
  LinkProUser,
  LinkProWorkspacePayload,
  NoticeTone,
  RouteMode,
  TeamPermissions,
  UtmConfig,
} from './types';

const SESSION_KEY = 'linkpro_node_session_v1';

export class LinkProApiError extends Error {
  status: number;
  code?: string;
  email?: string;
  data?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code?: string,
    email?: string,
    data?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'LinkProApiError';
    this.status = status;
    this.code = code;
    this.email = email;
    this.data = data;
  }
}

export function loadSavedSession(): LinkProSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LinkProSession>;
    if (typeof parsed.email === 'string' && typeof parsed.token === 'string' && parsed.token) {
      return { email: parsed.email, token: parsed.token };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: LinkProSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_KEY);
    } else {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const session = loadSavedSession();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (session?.token) {
    headers.set('Authorization', `Bearer ${session.token}`);
    headers.set('X-LinkPro-Email', session.email);
  }

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const msg =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Request failed (${res.status})`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    const email = typeof data.email === 'string' ? data.email : undefined;
    throw new LinkProApiError(msg, res.status, code, email, data);
  }

  return data as T;
}

export async function loginApi(
  email: string,
  password: string
): Promise<{ token: string; user: LinkProUser }> {
  return request('/api/linkpro/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function registerApi(
  name: string,
  email: string,
  password: string
): Promise<{ token: string; user: LinkProUser }> {
  return request('/api/linkpro/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

export async function fetchStateApi(): Promise<LinkProWorkspacePayload> {
  return request('/api/linkpro/state');
}

export async function toggleGlobalRotateApi(): Promise<{ rotateEnabled: boolean }> {
  return request('/api/linkpro/rotate-global', { method: 'POST' });
}

export async function createLinksApi(payload: {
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
  outputFormat?: import('./types').DomainLinkFormat;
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
}): Promise<{ created: LinkProLink[]; brokenCount?: number }> {
  return request('/api/linkpro/links', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function uploadImageAssetApi(
  dataUrl: string,
  filename?: string
): Promise<{ url: string; fullUrl: string; bytes: number }> {
  return request('/api/linkpro/media/upload', {
    method: 'POST',
    body: JSON.stringify({ dataUrl, filename }),
  });
}

export async function hitMainLinkApi(linkId: string): Promise<{
  mainHitUrl: string;
  sponsorUrl: string;
  triggerAd: boolean;
  link: LinkProLink;
}> {
  return request(`/api/linkpro/links/${encodeURIComponent(linkId)}/hit`, {
    method: 'POST',
  });
}

export async function toggleItemRotateApi(linkId: string): Promise<{ link: LinkProLink }> {
  return request(`/api/linkpro/links/${encodeURIComponent(linkId)}/toggle-rotate`, {
    method: 'POST',
  });
}

export async function editLinkApi(
  linkId: string,
  updates: {
    routeMode: RouteMode;
    rawDest: string;
    rotateItem: boolean;
    campaignTag: string;
    note: string;
    customDomain?: string;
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
  }
): Promise<{ link: LinkProLink }> {
  return request(`/api/linkpro/links/${encodeURIComponent(linkId)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function deleteLinkApi(linkId: string): Promise<{ ok: boolean }> {
  return request(`/api/linkpro/links/${encodeURIComponent(linkId)}`, {
    method: 'DELETE',
  });
}

export async function checkLinkHealthApi(linkId: string): Promise<{
  checkedCount: number;
  brokenCount: number;
  link: LinkProLink;
}> {
  return request(`/api/linkpro/links/${encodeURIComponent(linkId)}/check-health`, {
    method: 'POST',
  });
}

export async function checkAllLinksHealthApi(): Promise<{
  checkedLinks: number;
  checkedUrls: number;
  totalBrokenLinks: number;
  totalBrokenUrls: number;
  links: LinkProLink[];
}> {
  return request('/api/linkpro/links/check-all-health', {
    method: 'POST',
  });
}

export async function redeemCodeApi(code: string): Promise<{
  daysAdded: number;
  user: LinkProUser;
}> {
  return request('/api/linkpro/redeem', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function adminUpdateAdConfigApi(payload: {
  enabled?: boolean;
  adsterraUrl?: string;
  clickInterval?: number;
}): Promise<{ adConfig: LinkProAdConfig }> {
  return request('/api/linkpro/admin/ad-config', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function adminCreateCodesApi(
  days: number,
  qty: number,
  customPrefix: string
): Promise<{ count: number; codes: LinkProCode[] }> {
  return request('/api/linkpro/admin/codes', {
    method: 'POST',
    body: JSON.stringify({ days, qty, customPrefix }),
  });
}

export async function adminDeleteCodeApi(codeId: string): Promise<{ ok: boolean }> {
  return request(`/api/linkpro/admin/codes/${encodeURIComponent(codeId)}`, {
    method: 'DELETE',
  });
}

export async function adminAddUserDaysApi(
  userId: string,
  days: number
): Promise<{ user: LinkProUser; extraDays: number }> {
  return request(`/api/linkpro/admin/users/${encodeURIComponent(userId)}/days`, {
    method: 'POST',
    body: JSON.stringify({ days }),
  });
}

export async function adminUpdateUserVipApi(
  userId: string,
  daysLeft: number,
  planName?: string
): Promise<{ user: LinkProUser }> {
  return request(`/api/linkpro/admin/users/${encodeURIComponent(userId)}/vip`, {
    method: 'PATCH',
    body: JSON.stringify({ daysLeft, planName }),
  });
}

export async function adminRevokeUserTokenApi(
  userId: string
): Promise<{ user: LinkProUser }> {
  return request(`/api/linkpro/admin/users/${encodeURIComponent(userId)}/revoke-token`, {
    method: 'POST',
  });
}

export async function adminToggleBanUserApi(
  userId: string,
  reason?: string
): Promise<{ user: LinkProUser }> {
  return request(`/api/linkpro/admin/users/${encodeURIComponent(userId)}/toggle-ban`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function adminDeleteUserApi(userId: string): Promise<{ ok: boolean }> {
  return request(`/api/linkpro/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
}

export async function adminUpdateNoticeApi(payload: {
  enabled: boolean;
  title: string;
  message: string;
  tone: NoticeTone;
}): Promise<{ noticeBanner: LinkProNoticeBanner }> {
  return request('/api/linkpro/admin/notice', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function adminDownloadBackupApi(): Promise<string> {
  const session = loadSavedSession();
  const headers = new Headers();
  if (session?.token) {
    headers.set('Authorization', `Bearer ${session.token}`);
    headers.set('X-LinkPro-Email', session.email);
  }
  const res = await fetch('/api/linkpro/admin/backup', { headers });
  if (!res.ok) {
    const errText = await res.text();
    let msg = `Backup download failed (${res.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: string };
      if (parsed.error) msg = parsed.error;
    } catch {
      if (errText) msg = errText;
    }
    throw new LinkProApiError(msg, res.status);
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const match = cd.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || `19-20-linkpro-backup-${new Date().toISOString().slice(0, 10)}.json`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

export async function adminDownloadDistZipApi(): Promise<string> {
  const session = loadSavedSession();
  const headers = new Headers();
  if (session?.token) {
    headers.set('Authorization', `Bearer ${session.token}`);
    headers.set('X-LinkPro-Email', session.email);
  }
  const res = await fetch('/api/linkpro/admin/dist-zip', { headers });
  if (!res.ok) {
    const errText = await res.text();
    let msg = `dist.zip download failed (${res.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: string };
      if (parsed.error) msg = parsed.error;
    } catch {
      if (errText) msg = errText;
    }
    throw new LinkProApiError(msg, res.status);
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const match = cd.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || `19-20-linkpro-dist-${new Date().toISOString().slice(0, 10)}.zip`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

export async function adminRestoreBackupApi(backupData: unknown): Promise<{
  ok: boolean;
  counts: {
    users: number;
    links: number;
    codes: number;
    customDomains?: number;
    mediaFiles?: number;
  };
}> {
  return request('/api/linkpro/admin/restore', {
    method: 'POST',
    body: JSON.stringify(backupData),
  });
}

export async function createTeamMemberApi(payload: {
  name: string;
  email: string;
  password: string;
  teamRole: 'manager' | 'member';
  teamPermissions: TeamPermissions;
}): Promise<{ member: LinkProUser; teamMembers: LinkProUser[] }> {
  return request('/api/linkpro/team/members', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTeamMemberApi(
  memberId: string,
  payload: {
    name?: string;
    password?: string;
    teamRole?: 'manager' | 'member';
    teamPermissions?: TeamPermissions;
    isBanned?: boolean;
  }
): Promise<{ member: LinkProUser; teamMembers: LinkProUser[] }> {
  return request(`/api/linkpro/team/members/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteTeamMemberApi(
  memberId: string
): Promise<{ ok: boolean; teamMembers: LinkProUser[] }> {
  return request(`/api/linkpro/team/members/${encodeURIComponent(memberId)}`, {
    method: 'DELETE',
  });
}

export async function addCustomDomainApi(
  domain: string,
  isDefault = false,
  linkFormat: DomainLinkFormat = 'search_app',
  customPrefix = '',
  appendQueryTag = true
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request('/api/linkpro/domains', {
    method: 'POST',
    body: JSON.stringify({ domain, isDefault, linkFormat, customPrefix, appendQueryTag }),
  });
}

export async function updateCustomDomainFormatApi(
  domainId: string,
  payload: {
    linkFormat?: DomainLinkFormat;
    customPrefix?: string;
    appendQueryTag?: boolean;
  }
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/domains/${encodeURIComponent(domainId)}/format`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function setDefaultCustomDomainApi(
  domainId: string
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/domains/${encodeURIComponent(domainId)}/default`, {
    method: 'POST',
  });
}

export async function verifyCustomDomainApi(
  domainId: string
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/domains/${encodeURIComponent(domainId)}/verify`, {
    method: 'POST',
  });
}

export async function deleteCustomDomainApi(
  domainId: string
): Promise<{ ok: boolean; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/domains/${encodeURIComponent(domainId)}`, {
    method: 'DELETE',
  });
}

export async function updateBrandSecurityApi(payload: {
  hideDashboardOnCustomDomains?: boolean;
  rootAction?: 'blank' | 'redirect';
  rootRedirectUrl?: string;
  disallowHostDomainForLinks?: boolean;
}): Promise<{ brandSecurity: LinkProBrandSecurityConfig }> {
  return request('/api/linkpro/brand-security', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function adminAddGlobalDomainApi(
  domain: string,
  isDefault = false,
  dailySubdomainEnabled = true,
  linkFormat: DomainLinkFormat = 'search_app',
  customPrefix = '',
  appendQueryTag = true
): Promise<{
  domain: LinkProCustomDomain;
  customDomains: LinkProCustomDomain[];
  autoConnectResult?: { ok: boolean; message: string } | null;
}> {
  return request('/api/linkpro/admin/domains', {
    method: 'POST',
    body: JSON.stringify({
      domain,
      isDefault,
      dailySubdomainEnabled,
      linkFormat,
      customPrefix,
      appendQueryTag,
    }),
  });
}

export async function adminAddGlobalDomainsBulkApi(
  domains: string,
  dailySubdomainEnabled = true,
  linkFormat: DomainLinkFormat = 'search_app',
  customPrefix = '',
  appendQueryTag = true
): Promise<{
  addedCount: number;
  skipped: string[];
  addedDomains: LinkProCustomDomain[];
  customDomains: LinkProCustomDomain[];
}> {
  return request('/api/linkpro/admin/domains/bulk', {
    method: 'POST',
    body: JSON.stringify({
      domains,
      dailySubdomainEnabled,
      linkFormat,
      customPrefix,
      appendQueryTag,
    }),
  });
}

export async function adminUpdateGlobalDomainFormatApi(
  domainId: string,
  payload: {
    linkFormat?: DomainLinkFormat;
    customPrefix?: string;
    appendQueryTag?: boolean;
  }
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/admin/domains/${encodeURIComponent(domainId)}/format`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function adminRotateAllGlobalSubdomainsApi(): Promise<{
  rotatedCount: number;
  customDomains: LinkProCustomDomain[];
}> {
  return request('/api/linkpro/admin/domains/rotate-all', {
    method: 'POST',
  });
}

export async function adminSaveDomainAutoConnectApi(payload: {
  provider: 'none' | 'cloudflare' | 'vercel';
  originUrl?: string;
  cloudflareApiToken?: string;
  cloudflareAccountId?: string;
  clearCloudflareToken?: boolean;
  vercelApiToken?: string;
  vercelTeamId?: string;
  vercelProjectName?: string;
  clearVercelToken?: boolean;
}): Promise<{
  ok: boolean;
  message: string;
  domainAutoConnect: LinkProDomainAutoConnectConfig;
}> {
  return request('/api/linkpro/admin/domain-autoconnect', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function adminProvisionGlobalDomainApi(domainId: string): Promise<{
  ok: boolean;
  message: string;
  domain: LinkProCustomDomain;
  customDomains: LinkProCustomDomain[];
}> {
  return request(`/api/linkpro/admin/domains/${encodeURIComponent(domainId)}/provision`, {
    method: 'POST',
  });
}

export async function adminSetDefaultGlobalDomainApi(
  domainId: string
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/admin/domains/${encodeURIComponent(domainId)}/default`, {
    method: 'POST',
  });
}

export async function adminRotateGlobalSubdomainApi(
  domainId: string
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/admin/domains/${encodeURIComponent(domainId)}/rotate-subdomain`, {
    method: 'POST',
  });
}

export async function adminToggleDailySubdomainApi(
  domainId: string
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/admin/domains/${encodeURIComponent(domainId)}/toggle-daily`, {
    method: 'POST',
  });
}

export async function adminVerifyGlobalDomainApi(
  domainId: string
): Promise<{ domain: LinkProCustomDomain; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/admin/domains/${encodeURIComponent(domainId)}/verify`, {
    method: 'POST',
  });
}

export async function adminDeleteGlobalDomainApi(
  domainId: string
): Promise<{ ok: boolean; customDomains: LinkProCustomDomain[] }> {
  return request(`/api/linkpro/admin/domains/${encodeURIComponent(domainId)}`, {
    method: 'DELETE',
  });
}

export async function adminUpdateHealthMonitorApi(payload: {
  enabled?: boolean;
  intervalMinutes?: number;
  telegramBotToken?: string;
  telegramChatId?: string;
  clearTelegramToken?: boolean;
}): Promise<{ healthMonitor: LinkProHealthMonitorConfig }> {
  return request('/api/linkpro/admin/health-monitor', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function adminRunHealthMonitorNowApi(): Promise<{
  summary: {
    checkedLinks: number;
    checkedUrls: number;
    brokenUrls: number;
    newlyBroken: Array<{ shortKey: string; url: string; reason: string }>;
  };
  healthMonitor: LinkProHealthMonitorConfig;
}> {
  return request('/api/linkpro/admin/health-monitor/run', {
    method: 'POST',
  });
}

export async function adminTestTelegramAlertApi(): Promise<{ ok: boolean }> {
  return request('/api/linkpro/admin/health-monitor/test-telegram', {
    method: 'POST',
  });
}

