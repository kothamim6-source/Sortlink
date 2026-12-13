import {
  Bell,
  Crown,
  Image as ImageIcon,
  Link2,
  LogOut,
  Menu,
  RotateCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminTab } from './components/linkpro/AdminTab';
import { AuthScreen, SuspendedScreen } from './components/linkpro/AuthAndSuspended';
import { EditLinkModal } from './components/linkpro/EditLinkModal';
import { ImageCardTab } from './components/linkpro/ImageCardTab';
import { LinkStudioTab } from './components/linkpro/LinkStudioTab';
import { PlansTab } from './components/linkpro/PlansTab';
import { TeamAndDomainsTab } from './components/linkpro/TeamAndDomainsTab';
import {
  addCustomDomainApi,
  adminAddGlobalDomainApi,
  adminAddGlobalDomainsBulkApi,
  adminAddUserDaysApi,
  adminCreateCodesApi,
  adminDeleteCodeApi,
  adminDeleteGlobalDomainApi,
  adminDeleteUserApi,
  adminDownloadBackupApi,
  adminDownloadDistZipApi,
  adminProvisionGlobalDomainApi,
  adminRestoreBackupApi,
  adminRevokeUserTokenApi,
  adminRotateAllGlobalSubdomainsApi,
  adminRotateGlobalSubdomainApi,
  adminRunHealthMonitorNowApi,
  adminSaveDomainAutoConnectApi,
  adminSetDefaultGlobalDomainApi,
  adminTestTelegramAlertApi,
  adminToggleBanUserApi,
  adminToggleDailySubdomainApi,
  adminUpdateAdConfigApi,
  adminUpdateGlobalDomainFormatApi,
  adminUpdateHealthMonitorApi,
  adminUpdateNoticeApi,
  adminUpdateUserVipApi,
  adminVerifyGlobalDomainApi,
  checkAllLinksHealthApi,
  checkLinkHealthApi,
  createLinksApi,
  createTeamMemberApi,
  deleteCustomDomainApi,
  deleteLinkApi,
  deleteTeamMemberApi,
  editLinkApi,
  fetchStateApi,
  hitMainLinkApi,
  LinkProApiError,
  loadSavedSession,
  loginApi,
  redeemCodeApi,
  registerApi,
  saveSession,
  setDefaultCustomDomainApi,
  toggleGlobalRotateApi,
  toggleItemRotateApi,
  updateBrandSecurityApi,
  updateCustomDomainFormatApi,
  updateTeamMemberApi,
  uploadImageAssetApi,
  verifyCustomDomainApi,
} from './linkpro/api';
import { daysLeft } from './linkpro/storage';
import type {
  DeviceRedirectRules,
  DomainLinkFormat,
  GeneratorMode,
  GeoRedirectRule,
  LinkProAdConfig,
  LinkProAnalytics,
  LinkProBrandSecurityConfig,
  LinkProCode,
  LinkProCustomDomain,
  LinkProDomainAutoConnectConfig,
  LinkProHealthMonitorConfig,
  LinkProHitLog,
  LinkProLink,
  LinkProNoticeBanner,
  LinkProTab,
  LinkProUser,
  NoticeTone,
  RouteMode,
  TeamPermissions,
  UtmConfig,
} from './linkpro/types';

function openExternalSafely(url: string, fallbackSameTab = false): void {
  try {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    if (fallbackSameTab) {
      window.location.href = url;
    }
  }
}

export default function App() {
  const [hasSession, setHasSession] = useState<boolean>(() => Boolean(loadSavedSession()));
  const [loadingWorkspace, setLoadingWorkspace] = useState<boolean>(() =>
    Boolean(loadSavedSession())
  );
  const [activeUser, setActiveUser] = useState<LinkProUser | null>(null);
  const [rotateEnabled, setRotateEnabled] = useState<boolean>(true);
  const [links, setLinks] = useState<LinkProLink[]>([]);
  const [analytics, setAnalytics] = useState<LinkProAnalytics>({
    last7Days: [],
    devices: { mobile: 0, desktop: 0 },
    topCountries: [],
  });
  const [recentHits, setRecentHits] = useState<LinkProHitLog[]>([]);
  const [adminRecentHits, setAdminRecentHits] = useState<LinkProHitLog[]>([]);
  const [noticeBanner, setNoticeBanner] = useState<LinkProNoticeBanner>({
    enabled: false,
    title: 'System Notice',
    message: '',
    tone: 'purple',
    updatedAt: 0,
  });
  const [dismissedNoticeAt, setDismissedNoticeAt] = useState<number>(0);
  const [adConfig, setAdConfig] = useState<LinkProAdConfig>({
    enabled: true,
    clickInterval: 3,
  });
  const [users, setUsers] = useState<LinkProUser[]>([]);
  const [codes, setCodes] = useState<LinkProCode[]>([]);
  const [customDomains, setCustomDomains] = useState<LinkProCustomDomain[]>([]);
  const [teamMembers, setTeamMembers] = useState<LinkProUser[]>([]);
  const [healthMonitor, setHealthMonitor] = useState<LinkProHealthMonitorConfig>({
    enabled: true,
    intervalMinutes: 5,
    lastSweepAt: 0,
    lastSweepCheckedLinks: 0,
    lastSweepCheckedUrls: 0,
    lastSweepBrokenUrls: 0,
    telegramConfigured: false,
  });
  const [brandSecurity, setBrandSecurity] = useState<LinkProBrandSecurityConfig>({
    hideDashboardOnCustomDomains: true,
    rootAction: 'blank',
    rootRedirectUrl: '',
    disallowHostDomainForLinks: true,
  });
  const [domainAutoConnect, setDomainAutoConnect] = useState<LinkProDomainAutoConnectConfig>({
    provider: 'none',
    originUrl: '',
    hasCloudflareToken: false,
    cloudflareAccountId: '',
    hasVercelToken: false,
    vercelTeamId: '',
    vercelProjectId: '',
    vercelProjectName: 'linkpro-domain-proxy',
    lastConnectedAt: 0,
    lastStatusMessage: '',
  });
  const [activeTab, setActiveTab] = useState<LinkProTab>('generator');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<LinkProLink | null>(null);
  const [suspendedInfo, setSuspendedInfo] = useState<{
    email: string;
    reason: string;
  } | null>(null);
  const [toast, setToast] = useState<{ msg: string; isErr: boolean } | null>(null);
  const [pcPreviewOpen, setPcPreviewOpen] = useState(false);
  const [pcPreviewHidden, setPcPreviewHidden] = useState(false);
  const isStudioPreviewHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.startsWith('ais-dev-') ||
      window.location.hostname.startsWith('ais-pre-') ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, isErr = false) => {
    setToast({ msg, isErr });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof LinkProApiError) {
        if (err.code === 'ACCOUNT_BANNED' || err.code === 'TOKEN_REVOKED') {
          saveSession(null);
          setHasSession(false);
          setActiveUser(null);
          setSuspendedInfo({
            email: err.email || '',
            reason: err.message,
          });
          return;
        }
        if (err.code === 'VIP_EXPIRED') {
          setActiveTab('plans');
          showToast(err.message, true);
          return;
        }
        if (err.status === 401) {
          saveSession(null);
          setHasSession(false);
          setActiveUser(null);
          showToast(err.message, true);
          return;
        }
        showToast(err.message, true);
        return;
      }
      showToast(err instanceof Error ? err.message : 'Network error occurred.', true);
    },
    [showToast]
  );

  const syncWorkspace = useCallback(
    async (selectDefaultTab = false) => {
      try {
        const data = await fetchStateApi();
        setActiveUser(data.user);
        setRotateEnabled(data.rotateEnabled);
        setLinks(data.links);
        if (data.analytics) setAnalytics(data.analytics);
        setRecentHits(Array.isArray(data.recentHits) ? data.recentHits : []);
        setAdminRecentHits(Array.isArray(data.adminRecentHits) ? data.adminRecentHits : []);
        if (data.noticeBanner) setNoticeBanner(data.noticeBanner);
        setAdConfig(data.adConfig);
        setUsers(data.users);
        setCodes(data.codes);
        setCustomDomains(Array.isArray(data.customDomains) ? data.customDomains : []);
        setTeamMembers(Array.isArray(data.teamMembers) ? data.teamMembers : []);
        if (data.healthMonitor) setHealthMonitor(data.healthMonitor);
        if (data.brandSecurity) setBrandSecurity(data.brandSecurity);
        if (data.domainAutoConnect) setDomainAutoConnect(data.domainAutoConnect);
        if (selectDefaultTab) {
          setActiveTab(data.user.role === 'admin' ? 'admin' : 'generator');
        }
      } catch (err) {
        handleApiError(err);
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (!hasSession) {
      setLoadingWorkspace(false);
      return;
    }
    void syncWorkspace(true);
  }, [hasSession, syncWorkspace]);

  // Refresh workspace periodically and on focus so short-link clicks and token revocations reflect live
  useEffect(() => {
    if (!hasSession || !activeUser) return;
    const onFocus = () => {
      void syncWorkspace(false);
    };
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => {
      void syncWorkspace(false);
    }, 15000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [hasSession, activeUser, syncWorkspace]);

  const handleLogin = async (emailOrUser: string, password: string): Promise<string | null> => {
    try {
      const res = await loginApi(emailOrUser, password);
      saveSession({ email: res.user.email, token: res.token });
      setSuspendedInfo(null);
      setLoadingWorkspace(true);
      setHasSession(true);
      await syncWorkspace(true);
      showToast(`Welcome to 19-20 LinkPro, ${res.user.name}!`);
      return null;
    } catch (err) {
      if (err instanceof LinkProApiError) {
        if (err.code === 'ACCOUNT_BANNED') {
          setSuspendedInfo({
            email: err.email || emailOrUser.trim().toLowerCase(),
            reason: err.message,
          });
          return null;
        }
        return err.message;
      }
      return 'Unable to connect to Node.js server.';
    }
  };

  const handleRegister = async (
    fullName: string,
    emailOrUser: string,
    password: string
  ): Promise<string | null> => {
    try {
      const res = await registerApi(fullName, emailOrUser, password);
      saveSession({ email: res.user.email, token: res.token });
      setSuspendedInfo(null);
      setLoadingWorkspace(true);
      setHasSession(true);
      await syncWorkspace(true);
      showToast('Account created! Redeem a VIP subscription code in Plans to start generating links.');
      return null;
    } catch (err) {
      if (err instanceof LinkProApiError) {
        return err.message;
      }
      return 'Unable to connect to Node.js server.';
    }
  };

  const handleSignOut = () => {
    saveSession(null);
    setHasSession(false);
    setActiveUser(null);
    setLinks([]);
    setUsers([]);
    setCodes([]);
    setCustomDomains([]);
    setTeamMembers([]);
    setMobileNavOpen(false);
  };

  const handleCopy = (text: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    } else {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.className = 'fixed -top-full opacity-0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // ignore fallback copy errors
      }
    }
    showToast(`Copied: ${text}`);
  };

  const handleToggleGlobalRotate = async () => {
    try {
      const res = await toggleGlobalRotateApi();
      setRotateEnabled(res.rotateEnabled);
      showToast(
        res.rotateEnabled ? 'Link Rotate Status: ROTATING ON' : 'Link Rotate Status: ROTATING OFF'
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUploadImage = async (file: File): Promise<string | null> => {
    try {
      const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowed.includes(file.type.toLowerCase())) {
        showToast('Please select a PNG, JPG, WebP, or GIF image.', true);
        return null;
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast('Image file size must be 5 MB or less.', true);
        return null;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Could not read file.'));
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadImageAssetApi(dataUrl, file.name);
      showToast('Picture uploaded successfully!');
      return res.url;
    } catch (err) {
      handleApiError(err);
      return null;
    }
  };

  const handleCreateLinksWithResult = async (payload: {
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
  }): Promise<LinkProLink[] | null> => {
    try {
      const res = await createLinksApi(payload);
      setLinks((prev) => [...res.created, ...prev]);
      if (res.brokenCount && res.brokenCount > 0) {
        showToast(
          `Link created! ${res.brokenCount} broken/disabled URL(s) detected and skipped — edit to delete or replace them.`,
          true
        );
      } else {
        showToast(`Created ${res.created.length} healthy smart redirect link(s)!`);
      }
      return res.created;
    } catch (err) {
      handleApiError(err);
      return null;
    }
  };

  const handleCreateLinks = async (
    payload: Parameters<typeof handleCreateLinksWithResult>[0]
  ): Promise<boolean> => {
    const res = await handleCreateLinksWithResult(payload);
    return Boolean(res && res.length > 0);
  };

  const handleHitMain = async (linkId: string) => {
    try {
      const res = await hitMainLinkApi(linkId);
      if (res.triggerAd && res.sponsorUrl) {
        openExternalSafely(res.sponsorUrl, false);
      }
      openExternalSafely(res.mainHitUrl, true);
      await syncWorkspace(false);
      showToast(`Hit Main Link → ${res.mainHitUrl}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleCheckLinkHealth = async (linkId: string) => {
    try {
      const res = await checkLinkHealthApi(linkId);
      setLinks((prev) => prev.map((l) => (l.id === linkId ? res.link : l)));
      setEditingLink((prev) => (prev && prev.id === linkId ? res.link : prev));
      if (res.brokenCount > 0) {
        showToast(
          `Checked ${res.checkedCount} URL(s): ${res.brokenCount} broken/disabled URL detected! Click Edit to delete or replace.`,
          true
        );
      } else {
        showToast(`All ${res.checkedCount} URL(s) in this link are healthy!`);
      }
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleCheckAllLinksHealth = async () => {
    try {
      const res = await checkAllLinksHealthApi();
      const updatedMap = new Map(res.links.map((l) => [l.id, l]));
      setLinks((prev) => prev.map((l) => updatedMap.get(l.id) || l));
      if (res.totalBrokenUrls > 0) {
        showToast(
          `Scanned ${res.checkedUrls} URL(s): ${res.totalBrokenUrls} disabled/broken URL(s) found across ${res.totalBrokenLinks} link(s)!`,
          true
        );
      } else {
        showToast(`All ${res.checkedUrls} URL(s) across ${res.checkedLinks} link(s) are healthy!`);
      }
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleToggleItemRotate = async (linkId: string) => {
    try {
      const res = await toggleItemRotateApi(linkId);
      setLinks((prev) => prev.map((l) => (l.id === linkId ? res.link : l)));
      showToast(`Link rotation set to ${res.link.rotateItem ? 'ROTATING ON' : 'ROTATING OFF'}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSaveLinkEdit = async (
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
      utmConfig?: UtmConfig;
      botRedirectUrl?: string;
      ogTitle?: string;
      ogDescription?: string;
      ogImage?: string;
    }
  ) => {
    try {
      const res = await editLinkApi(linkId, updates);
      setLinks((prev) => prev.map((l) => (l.id === linkId ? res.link : l)));
      const remainingBroken = res.link.brokenUrls?.length || 0;
      if (remainingBroken > 0) {
        setEditingLink(res.link);
        showToast(
          `Saved, but ${remainingBroken} URL(s) are still disabled/broken (highlighted in red).`,
          true
        );
      } else {
        setEditingLink(null);
        showToast('Saved! All URLs in this link are healthy.');
      }
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    try {
      await deleteLinkApi(linkId);
      setLinks((prev) => prev.filter((l) => l.id !== linkId));
      showToast('Link deleted.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAddCustomDomain = async (
    domain: string,
    isDefault: boolean,
    linkFormat: DomainLinkFormat = 'direct',
    customPrefix = '',
    appendQueryTag = true
  ): Promise<boolean> => {
    try {
      const res = await addCustomDomainApi(
        domain,
        isDefault,
        linkFormat,
        customPrefix,
        appendQueryTag
      );
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast(`Custom domain added: ${res.domain.domain}`);
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleUpdateCustomDomainFormat = async (
    domainId: string,
    payload: {
      linkFormat?: DomainLinkFormat;
      customPrefix?: string;
      appendQueryTag?: boolean;
    }
  ) => {
    try {
      const res = await updateCustomDomainFormatApi(domainId, payload);
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast(`Format updated for ${res.domain.domain}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSetDefaultCustomDomain = async (domainId: string) => {
    try {
      const res = await setDefaultCustomDomainApi(domainId);
      setCustomDomains(res.customDomains);
      showToast(`Default domain set to ${res.domain.domain}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleVerifyCustomDomain = async (domainId: string) => {
    try {
      const res = await verifyCustomDomainApi(domainId);
      setCustomDomains(res.customDomains);
      showToast(
        res.domain.dnsStatus === 'verified'
          ? `DNS Verified for ${res.domain.domain}!`
          : `DNS check for ${res.domain.domain}: ${res.domain.dnsDetail}`,
        res.domain.dnsStatus !== 'verified'
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteCustomDomain = async (domainId: string) => {
    try {
      const res = await deleteCustomDomainApi(domainId);
      setCustomDomains(res.customDomains);
      showToast('Custom domain removed.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSaveBrandSecurity = async (
    payload: LinkProBrandSecurityConfig
  ): Promise<boolean> => {
    try {
      const res = await updateBrandSecurityApi(payload);
      setBrandSecurity(res.brandSecurity);
      showToast(
        res.brandSecurity.hideDashboardOnCustomDomains
          ? 'Brand Security ON — Dashboard hidden on custom domains!'
          : 'Brand Security disabled for custom domains.'
      );
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleAdminAddGlobalDomain = async (
    domain: string,
    isDefault: boolean,
    dailySubdomainEnabled: boolean,
    linkFormat: DomainLinkFormat = 'direct',
    customPrefix = '',
    appendQueryTag = true
  ): Promise<boolean> => {
    try {
      const res = await adminAddGlobalDomainApi(
        domain,
        isDefault,
        dailySubdomainEnabled,
        linkFormat,
        customPrefix,
        appendQueryTag
      );
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      if (res.autoConnectResult) {
        const nsList = res.domain.nameservers?.length
          ? ` Nameservers: ${res.domain.nameservers.join(', ')}`
          : '';
        showToast(
          res.autoConnectResult.ok
            ? `Added & Auto-Connected ${res.domain.domain}!${nsList}`
            : `Domain added, auto-connect note: ${res.autoConnectResult.message}`,
          !res.autoConnectResult.ok
        );
      } else {
        showToast(
          `Global domain added: ${res.domain.effectiveDomain || res.domain.domain}`
        );
      }
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleAdminAddGlobalDomainsBulk = async (
    domains: string,
    dailySubdomainEnabled: boolean,
    linkFormat: DomainLinkFormat = 'direct',
    customPrefix = '',
    appendQueryTag = true
  ): Promise<boolean> => {
    try {
      const res = await adminAddGlobalDomainsBulkApi(
        domains,
        dailySubdomainEnabled,
        linkFormat,
        customPrefix,
        appendQueryTag
      );
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      const skipNote = res.skipped?.length
        ? ` (${res.skipped.length} duplicate skipped)`
        : '';
      showToast(
        `Added ${res.addedCount} domain(s)!${skipNote}`
      );
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleAdminUpdateGlobalDomainFormat = async (
    domainId: string,
    payload: {
      linkFormat?: DomainLinkFormat;
      customPrefix?: string;
      appendQueryTag?: boolean;
    }
  ) => {
    try {
      const res = await adminUpdateGlobalDomainFormatApi(domainId, payload);
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast(`Format updated for ${res.domain.domain}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdminRotateAllGlobalSubdomains = async () => {
    try {
      const res = await adminRotateAllGlobalSubdomainsApi();
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast(
        `Rotated daily subdomains for all ${res.rotatedCount} domain(s)! Old links remain 100% live.`
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdminSaveDomainAutoConnect = async (payload: {
    provider: 'none' | 'cloudflare' | 'vercel';
    originUrl?: string;
    cloudflareApiToken?: string;
    cloudflareAccountId?: string;
    clearCloudflareToken?: boolean;
    vercelApiToken?: string;
    vercelTeamId?: string;
    vercelProjectName?: string;
    clearVercelToken?: boolean;
  }): Promise<boolean> => {
    try {
      const res = await adminSaveDomainAutoConnectApi(payload);
      setDomainAutoConnect(res.domainAutoConnect);
      showToast(res.message || 'Auto-Connect settings saved!');
      return true;
    } catch (err) {
      if (
        err instanceof LinkProApiError &&
        err.data?.domainAutoConnect &&
        typeof err.data.domainAutoConnect === 'object'
      ) {
        setDomainAutoConnect(
          err.data.domainAutoConnect as LinkProDomainAutoConnectConfig
        );
      }
      handleApiError(err);
      return false;
    }
  };

  const handleAdminProvisionGlobalDomain = async (domainId: string) => {
    try {
      const res = await adminProvisionGlobalDomainApi(domainId);
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast(res.message, !res.ok);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdminSetDefaultGlobalDomain = async (domainId: string) => {
    try {
      const res = await adminSetDefaultGlobalDomainApi(domainId);
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast(
        `Default global domain set to ${res.domain.effectiveDomain || res.domain.domain}`
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdminRotateGlobalSubdomain = async (domainId: string) => {
    try {
      const res = await adminRotateGlobalSubdomainApi(domainId);
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast(
        `New active subdomain: ${res.domain.effectiveDomain || res.domain.domain} (all old links stay 100% live)`
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdminToggleDailySubdomain = async (domainId: string) => {
    try {
      const res = await adminToggleDailySubdomainApi(domainId);
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast(
        res.domain.dailySubdomainEnabled
          ? `Daily auto-subdomain enabled for ${res.domain.domain} (${res.domain.effectiveDomain})`
          : `Daily auto-subdomain paused for ${res.domain.domain}`
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdminVerifyGlobalDomain = async (domainId: string) => {
    try {
      const res = await adminVerifyGlobalDomainApi(domainId);
      setCustomDomains(res.customDomains);
      showToast(
        res.domain.dnsStatus === 'verified'
          ? `DNS Verified for ${res.domain.domain}!`
          : `DNS check for ${res.domain.domain}: ${res.domain.dnsDetail}`,
        res.domain.dnsStatus !== 'verified'
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAdminDeleteGlobalDomain = async (domainId: string) => {
    try {
      const res = await adminDeleteGlobalDomainApi(domainId);
      setCustomDomains(res.customDomains);
      await syncWorkspace(false);
      showToast('Global custom domain removed.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleToggleDisallowHostDomain = async () => {
    try {
      const nextVal = !(brandSecurity.disallowHostDomainForLinks !== false);
      const res = await updateBrandSecurityApi({ disallowHostDomainForLinks: nextVal });
      setBrandSecurity(res.brandSecurity);
      await syncWorkspace(false);
      showToast(
        nextVal
          ? 'Hosting domain blocked! All links now require a Custom Domain.'
          : 'Hosting domain fallback enabled.'
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAddTeamMember = async (payload: {
    name: string;
    email: string;
    password: string;
    teamRole: 'manager' | 'member';
    teamPermissions: TeamPermissions;
  }): Promise<boolean> => {
    try {
      const res = await createTeamMemberApi(payload);
      setTeamMembers(res.teamMembers);
      showToast(`Team member "${res.member.name}" added!`);
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleUpdateTeamMember = async (
    memberId: string,
    payload: {
      teamRole?: 'manager' | 'member';
      teamPermissions?: TeamPermissions;
      isBanned?: boolean;
    }
  ) => {
    try {
      const res = await updateTeamMemberApi(memberId, payload);
      setTeamMembers(res.teamMembers);
      showToast(`Updated team member: ${res.member.name}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteTeamMember = async (memberId: string) => {
    try {
      const res = await deleteTeamMemberApi(memberId);
      setTeamMembers(res.teamMembers);
      showToast('Team member removed.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleRedeemCode = async (codeStr: string): Promise<boolean> => {
    try {
      const res = await redeemCodeApi(codeStr);
      setActiveUser(res.user);
      setActiveTab('generator');
      await syncWorkspace(false);
      showToast(`VIP Code Activated! +${res.daysAdded} Days added to your account.`);
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleToggleAdRouting = async () => {
    try {
      const nextEnabled = !adConfig.enabled;
      const res = await adminUpdateAdConfigApi({ enabled: nextEnabled });
      setAdConfig(res.adConfig);
      showToast(nextEnabled ? 'Admin Ad Window is now ON' : 'Admin Ad Window is now OFF');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSaveAdConfig = async (rawUrl: string, intervalVal: number) => {
    try {
      const res = await adminUpdateAdConfigApi({
        adsterraUrl: rawUrl,
        clickInterval: intervalVal,
      });
      setAdConfig(res.adConfig);
      showToast('Admin Ad Link(s) & Click Interval saved!');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSaveNotice = async (payload: {
    enabled: boolean;
    title: string;
    message: string;
    tone: NoticeTone;
  }): Promise<boolean> => {
    try {
      const res = await adminUpdateNoticeApi(payload);
      setNoticeBanner(res.noticeBanner);
      setDismissedNoticeAt(0);
      showToast(
        res.noticeBanner.enabled
          ? 'Live Notice Banner published to all users!'
          : 'Live Notice Banner disabled.'
      );
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleSaveHealthMonitor = async (payload: {
    enabled: boolean;
    intervalMinutes: number;
    telegramBotToken?: string;
    telegramChatId?: string;
    clearTelegramToken?: boolean;
  }) => {
    try {
      const res = await adminUpdateHealthMonitorApi(payload);
      setHealthMonitor(res.healthMonitor);
      showToast(
        res.healthMonitor.enabled
          ? `Auto Health Monitor enabled (every ${res.healthMonitor.intervalMinutes} min)!`
          : 'Auto Health Monitor paused.'
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleRunHealthSweepNow = async () => {
    try {
      const res = await adminRunHealthMonitorNowApi();
      setHealthMonitor(res.healthMonitor);
      await syncWorkspace(false);
      showToast(
        res.summary.brokenUrls > 0
          ? `Health sweep: ${res.summary.brokenUrls} broken URL(s) detected across ${res.summary.checkedLinks} links!`
          : `Health sweep complete: all ${res.summary.checkedUrls} URLs are healthy!`,
        res.summary.brokenUrls > 0
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleTestTelegramAlert = async () => {
    try {
      await adminTestTelegramAlertApi();
      showToast('Test Telegram alert sent successfully!');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const file = await adminDownloadBackupApi();
      showToast(`Backup downloaded: ${file}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDownloadDistZip = async () => {
    try {
      const file = await adminDownloadDistZipApi();
      showToast(`Production build downloaded: ${file}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleRestoreBackup = async (backupData: unknown): Promise<boolean> => {
    try {
      const res = await adminRestoreBackupApi(backupData);
      await syncWorkspace(false);
      const domPart =
        typeof res.counts.customDomains === 'number'
          ? `, ${res.counts.customDomains} domains`
          : '';
      const mediaPart =
        typeof res.counts.mediaFiles === 'number' && res.counts.mediaFiles > 0
          ? `, ${res.counts.mediaFiles} images`
          : '';
      showToast(
        `Restored ${res.counts.users} users, ${res.counts.links} links, ${res.counts.codes} codes${domPart}${mediaPart}!`
      );
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleCreateCodes = async (
    days: number,
    qty: number,
    customPrefix: string
  ): Promise<boolean> => {
    try {
      const res = await adminCreateCodesApi(days, qty, customPrefix);
      setCodes(res.codes);
      showToast(`Generated ${res.count} VIP Redeem Code(s) (${days} Days each)!`);
      return true;
    } catch (err) {
      handleApiError(err);
      return false;
    }
  };

  const handleDeleteCode = async (codeId: string) => {
    try {
      await adminDeleteCodeApi(codeId);
      setCodes((prev) => prev.filter((c) => c.id !== codeId));
      showToast('Redeem code deleted.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleAddUserDays = async (userId: string, extraDays: number) => {
    try {
      const res = await adminAddUserDaysApi(userId, extraDays);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      if (activeUser?.id === userId) {
        setActiveUser(res.user);
      }
      showToast(`Added +${extraDays} VIP Days to ${res.user.email}!`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateUserVip = async (userId: string, days: number, planName?: string) => {
    try {
      const res = await adminUpdateUserVipApi(userId, days, planName);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      if (activeUser?.id === userId) {
        setActiveUser(res.user);
      }
      showToast(
        days <= 0
          ? `VIP set to Expired (0d) for ${res.user.email}.`
          : `Saved VIP (${days} Days Left) for ${res.user.email}!`
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleRevokeUserToken = async (userId: string) => {
    try {
      const res = await adminRevokeUserTokenApi(userId);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      showToast(`Session token revoked for ${res.user.email}. User forced to log out.`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleToggleBanUser = async (userId: string, reason?: string) => {
    try {
      const res = await adminToggleBanUserApi(userId, reason);
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      showToast(
        res.user.isBanned
          ? `Banned ${res.user.email} & revoked active session.`
          : `Unbanned ${res.user.email}. Access restored.`
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      const target = users.find((u) => u.id === userId);
      await adminDeleteUserApi(userId);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      if (target) {
        setLinks((prev) =>
          prev.filter((l) => l.userEmail.toLowerCase() !== target.email.toLowerCase())
        );
      }
      showToast('User account deleted.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const openTab = (tab: LinkProTab) => {
    if (!activeUser) return;
    if (tab === 'admin' && activeUser.role !== 'admin') {
      setActiveTab('generator');
    } else {
      setActiveTab(tab);
    }
    setMobileNavOpen(false);
  };

  if (suspendedInfo) {
    return (
      <SuspendedScreen
        email={suspendedInfo.email}
        reason={suspendedInfo.reason}
        onClose={() => setSuspendedInfo(null)}
      />
    );
  }

  if (hasSession && loadingWorkspace && !activeUser) {
    return (
      <div className="min-h-screen bg-[#090d16] flex items-center justify-center p-6">
        <div className="bg-[#0f172a] border border-slate-800 rounded-2xl px-6 py-5 shadow-2xl text-center">
          <div className="text-base font-black text-slate-50">
            19-20 <span className="text-indigo-400">LinkPro</span>
          </div>
          <div className="text-xs text-slate-400 mt-1">Connecting to Node.js console...</div>
        </div>
      </div>
    );
  }

  if (!activeUser) {
    return (
      <>
        <AuthScreen onLogin={handleLogin} onRegister={handleRegister} />
        {isStudioPreviewHost && !pcPreviewHidden && (
          <div className="fixed bottom-4 left-4 z-85 flex items-center gap-1 rounded-full bg-[#0f172a]/95 border border-purple-500/40 shadow-[0_10px_24px_rgba(0,0,0,0.45)] p-1 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => setPcPreviewOpen(true)}
              className="px-3 py-1.5 rounded-full text-[11.5px] font-extrabold text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] cursor-pointer hover:opacity-95"
            >
              🖥️ PC Picture
            </button>
            <button
              type="button"
              onClick={() => setPcPreviewHidden(true)}
              aria-label="Hide PC preview button"
              className="px-2 py-1 text-[11px] font-bold text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}
        {pcPreviewOpen && (
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-xs z-95 flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPcPreviewOpen(false);
            }}
          >
            <div className="bg-[#0f172a] border border-slate-700 rounded-[22px] max-w-[780px] w-full p-4 sm:p-5 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-100">
                    🖥️ 19-20 LinkPro — PC Desktop Preview
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Tap Download below or long-press the image to save it.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPcPreviewOpen(false)}
                  className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-700"
                >
                  ✕
                </button>
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#090d16] mb-3.5">
                <img
                  src="/pc-preview.jpg"
                  alt="19-20 LinkPro PC Desktop Dark UI Preview"
                  className="w-full h-auto block"
                />
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPcPreviewOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-700"
                >
                  Close
                </button>
                <a
                  href="/pc-preview.jpg?download=1"
                  download="19-20-linkpro-pc-preview.jpg"
                  className="px-5 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.3)] hover:opacity-95"
                >
                  📥 Download Picture (JPG)
                </a>
              </div>
            </div>
          </div>
        )}
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-90 text-white px-[18px] py-3 rounded-[14px] text-[12.5px] font-bold border shadow-[0_12px_25px_rgba(0,0,0,0.45)] ${
              toast.isErr
                ? 'bg-red-600 border-red-400/40'
                : 'bg-[#111827] border-slate-700 text-slate-100'
            }`}
          >
            {toast.msg}
          </div>
        )}
      </>
    );
  }

  const dLeft = daysLeft(activeUser.planExpiresAt);
  const effectiveTab: LinkProTab =
    activeTab === 'admin' && activeUser.role !== 'admin' ? 'generator' : activeTab;
  const pageTitle =
    effectiveTab === 'admin'
      ? 'Admin Command Center'
      : effectiveTab === 'image_card'
      ? 'Image Card Studio'
      : effectiveTab === 'team'
      ? 'Team & Custom Domains'
      : effectiveTab === 'plans'
      ? 'VIP Plans & Redeem'
      : 'Link Studio';

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      {/* Mobile Header */}
      <header className="md:hidden bg-[#0f172a]/95 backdrop-blur-md border-b border-slate-800 px-4 h-14 flex items-center justify-between sticky top-0 z-35">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] text-white flex items-center justify-center font-extrabold text-[10px] tracking-tight shrink-0 shadow-sm shadow-indigo-500/20">
            19-20
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-50 truncate leading-tight">
              {pageTitle}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openTab('plans')}
            className={`px-2.5 py-1.5 rounded-lg border font-semibold text-xs tabular-nums cursor-pointer whitespace-nowrap ${
              activeUser.role !== 'admin' && dLeft <= 0
                ? 'border-red-700/70 bg-red-950/70 text-red-200 hover:bg-red-900/70'
                : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {activeUser.role !== 'admin' && dLeft <= 0 ? 'VIP Locked' : `VIP ${dLeft}d`}
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Open menu"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 font-semibold text-xs hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Menu className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </div>
      </header>

      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 bg-black/65 backdrop-blur-[2px] z-35 md:hidden"
        />
      )}

      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside
          className={`w-[260px] bg-[#0f172a] border-r border-slate-800 p-5 flex flex-col justify-between fixed top-0 bottom-0 left-0 z-40 transition-transform duration-200 ${
            mobileNavOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] text-white flex items-center justify-center font-extrabold text-xs tracking-tight shadow-md shadow-indigo-600/20">
                  19-20
                </div>
                <div>
                  <div className="text-[16px] font-bold text-slate-50 tracking-tight leading-tight">
                    19-20 LinkPro
                  </div>
                  <div className="text-[11px] font-medium text-slate-400">
                    Smart Link Console
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close menu"
                className="md:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => openTab('generator')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left cursor-pointer transition-colors ${
                  effectiveTab === 'generator'
                    ? 'bg-indigo-600/20 text-white border border-indigo-500/40 shadow-sm'
                    : 'bg-transparent text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Link2 className={`w-[18px] h-[18px] shrink-0 ${effectiveTab === 'generator' ? 'text-indigo-400' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-snug">Link Studio</div>
                  <div
                    className={`text-[11px] truncate ${
                      effectiveTab === 'generator' ? 'text-indigo-200/80' : 'text-slate-500'
                    }`}
                  >
                    Smart rotate &amp; A/B split
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openTab('image_card')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left cursor-pointer transition-colors ${
                  effectiveTab === 'image_card'
                    ? 'bg-indigo-600/20 text-white border border-indigo-500/40 shadow-sm'
                    : 'bg-transparent text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <ImageIcon className={`w-[18px] h-[18px] shrink-0 ${effectiveTab === 'image_card' ? 'text-indigo-400' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-snug">Image Card Link</div>
                  <div
                    className={`text-[11px] truncate ${
                      effectiveTab === 'image_card' ? 'text-indigo-200/80' : 'text-slate-500'
                    }`}
                  >
                    Social photo preview cards
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openTab('team')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left cursor-pointer transition-colors ${
                  effectiveTab === 'team'
                    ? 'bg-indigo-600/20 text-white border border-indigo-500/40 shadow-sm'
                    : 'bg-transparent text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Users className={`w-[18px] h-[18px] shrink-0 ${effectiveTab === 'team' ? 'text-indigo-400' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-snug">
                    Team &amp; Custom Domains
                  </div>
                  <div
                    className={`text-[11px] truncate tabular-nums ${
                      effectiveTab === 'team' ? 'text-indigo-200/80' : 'text-slate-500'
                    }`}
                  >
                    {customDomains.length} domain(s) · {teamMembers.length} member(s)
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => openTab('plans')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left cursor-pointer transition-colors ${
                  effectiveTab === 'plans'
                    ? 'bg-indigo-600/20 text-white border border-indigo-500/40 shadow-sm'
                    : 'bg-transparent text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Crown className={`w-[18px] h-[18px] shrink-0 ${effectiveTab === 'plans' ? 'text-indigo-400' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-snug">
                    VIP Plans &amp; Redeem
                  </div>
                  <div
                    className={`text-[11px] truncate tabular-nums ${
                      effectiveTab === 'plans'
                        ? 'text-indigo-200/80'
                        : activeUser.role !== 'admin' && dLeft <= 0
                        ? 'text-red-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {activeUser.role !== 'admin' && dLeft <= 0
                      ? 'Subscription Required (0d)'
                      : `${dLeft} days remaining`}
                  </div>
                </div>
              </button>

              {activeUser.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => openTab('admin')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left cursor-pointer transition-colors ${
                    effectiveTab === 'admin'
                      ? 'bg-indigo-600/20 text-white border border-indigo-500/40 shadow-sm'
                      : 'bg-transparent text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <ShieldCheck className={`w-[18px] h-[18px] shrink-0 ${effectiveTab === 'admin' ? 'text-indigo-400' : 'text-slate-400'}`} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold leading-snug">Admin Panel</div>
                    <div
                      className={`text-[11px] truncate ${
                        effectiveTab === 'admin' ? 'text-indigo-200/80' : 'text-slate-500'
                      }`}
                    >
                      Users, domains &amp; analytics
                    </div>
                  </div>
                </button>
              )}
            </nav>

            <div className="mt-6 pt-5 border-t border-slate-800">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-slate-400">Global Rotation</span>
                <span
                  className={`font-semibold ${
                    rotateEnabled ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {rotateEnabled ? 'Active' : 'Paused'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleGlobalRotate()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-800/70 text-slate-200 font-semibold text-xs cursor-pointer hover:bg-slate-800 transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{rotateEnabled ? 'Pause Rotation' : 'Enable Rotation'}</span>
              </button>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-4">
            <div className="text-[13px] font-semibold text-slate-100 truncate">
              {activeUser.name}
            </div>
            <div className="text-[11px] text-slate-400 mb-3 truncate">{activeUser.email}</div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-red-900/70 bg-red-950/50 text-red-300 font-semibold text-xs cursor-pointer hover:bg-red-900/60 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 md:ml-[260px] px-4 py-4 md:py-6 md:px-8 max-w-[1440px] w-full min-w-0">
          <div className="hidden md:flex items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-800">
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-slate-50">{pageTitle}</h1>
              <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2 tabular-nums">
                <span>19-20 LinkPro</span>
                <span aria-hidden="true">·</span>
                <span>{customDomains.length} custom domain(s)</span>
                <span aria-hidden="true">·</span>
                <span>{links.length} total link(s)</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleToggleGlobalRotate()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  rotateEnabled
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/70 hover:bg-emerald-900/60'
                    : 'bg-amber-950/60 text-amber-300 border-amber-800/70 hover:bg-amber-900/60'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{rotateEnabled ? 'Rotate: ON' : 'Rotate: OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => openTab('plans')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 font-semibold text-xs hover:bg-slate-800 cursor-pointer tabular-nums whitespace-nowrap shrink-0"
              >
                <Crown className="w-3.5 h-3.5 text-indigo-400" />
                <span>VIP · {dLeft}d left</span>
              </button>
            </div>
          </div>

          {noticeBanner.enabled &&
            noticeBanner.message.trim() &&
            dismissedNoticeAt !== noticeBanner.updatedAt && (
              <div
                className={`mb-5 rounded-2xl border px-4 py-3 flex items-start justify-between gap-3 ${
                  noticeBanner.tone === 'amber'
                    ? 'bg-amber-950/55 border-amber-800/80 text-amber-200'
                    : noticeBanner.tone === 'green'
                    ? 'bg-emerald-950/55 border-emerald-800/80 text-emerald-200'
                    : noticeBanner.tone === 'red'
                    ? 'bg-red-950/60 border-red-800/80 text-red-200'
                    : 'bg-indigo-950/60 border-indigo-800/80 text-indigo-200'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <Bell className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">{noticeBanner.title || 'Admin Notice'}</div>
                    <div className="text-xs mt-0.5 leading-relaxed opacity-90">
                      {noticeBanner.message}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedNoticeAt(noticeBanner.updatedAt)}
                  aria-label="Dismiss notice"
                  className="px-2 py-0.5 rounded-lg text-xs font-extrabold opacity-70 hover:opacity-100 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

          {effectiveTab === 'generator' && (
            <LinkStudioTab
              user={activeUser}
              links={links}
              customDomains={customDomains}
              brandSecurity={brandSecurity}
              analytics={analytics}
              recentHits={recentHits}
              rotateEnabled={rotateEnabled}
              onToggleGlobalRotate={handleToggleGlobalRotate}
              onGoToPlans={() => openTab('plans')}
              onGoToTeamDomains={() => openTab('team')}
              onCreateLinks={handleCreateLinks}
              onUploadImage={handleUploadImage}
              onCopy={handleCopy}
              onHitMain={handleHitMain}
              onCheckHealth={handleCheckLinkHealth}
              onCheckAllHealth={handleCheckAllLinksHealth}
              onToggleItemRotate={handleToggleItemRotate}
              onEditItem={(item) => {
                if (activeUser.role !== 'admin' && dLeft <= 0) {
                  showToast('VIP expired! Redeem a VIP code to edit links.', true);
                  openTab('plans');
                  return;
                }
                if (activeUser.teamPermissions?.canEditLinks === false) {
                  showToast('You do not have permission to edit team links.', true);
                  return;
                }
                setEditingLink(item);
              }}
              onDeleteItem={handleDeleteLink}
              onShowToast={showToast}
            />
          )}

          {effectiveTab === 'image_card' && (
            <ImageCardTab
              user={activeUser}
              links={links}
              customDomains={customDomains}
              brandSecurity={brandSecurity}
              onGoToPlans={() => openTab('plans')}
              onGoToTeamDomains={() => openTab('team')}
              onUploadImage={handleUploadImage}
              onCreateLinks={handleCreateLinksWithResult}
              onCopy={handleCopy}
              onHitMain={handleHitMain}
              onCheckHealth={handleCheckLinkHealth}
              onEditItem={(item) => {
                if (activeUser.role !== 'admin' && dLeft <= 0) {
                  showToast('VIP expired! Redeem a VIP code to edit links.', true);
                  openTab('plans');
                  return;
                }
                if (activeUser.teamPermissions?.canEditLinks === false) {
                  showToast('You do not have permission to edit team links.', true);
                  return;
                }
                setEditingLink(item);
              }}
              onDeleteItem={handleDeleteLink}
              onShowToast={showToast}
            />
          )}

          {effectiveTab === 'team' && (
            <TeamAndDomainsTab
              user={activeUser}
              customDomains={customDomains}
              teamMembers={teamMembers}
              brandSecurity={brandSecurity}
              onAddDomain={handleAddCustomDomain}
              onUpdateDomainFormat={handleUpdateCustomDomainFormat}
              onSetDefaultDomain={handleSetDefaultCustomDomain}
              onVerifyDomain={handleVerifyCustomDomain}
              onDeleteDomain={handleDeleteCustomDomain}
              onSaveBrandSecurity={handleSaveBrandSecurity}
              onAddMember={handleAddTeamMember}
              onUpdateMember={handleUpdateTeamMember}
              onDeleteMember={handleDeleteTeamMember}
            />
          )}

          {effectiveTab === 'plans' && (
            <PlansTab user={activeUser} onRedeemCode={handleRedeemCode} />
          )}

          {effectiveTab === 'admin' && activeUser.role === 'admin' && (
            <AdminTab
              users={users}
              links={links}
              codes={codes}
              customDomains={customDomains}
              brandSecurity={brandSecurity}
              domainAutoConnect={domainAutoConnect}
              adConfig={adConfig}
              noticeBanner={noticeBanner}
              healthMonitor={healthMonitor}
              adminRecentHits={adminRecentHits}
              onSaveDomainAutoConnect={handleAdminSaveDomainAutoConnect}
              onAddGlobalDomain={handleAdminAddGlobalDomain}
              onAddGlobalDomainsBulk={handleAdminAddGlobalDomainsBulk}
              onUpdateGlobalDomainFormat={handleAdminUpdateGlobalDomainFormat}
              onRotateAllGlobalSubdomains={handleAdminRotateAllGlobalSubdomains}
              onProvisionGlobalDomain={handleAdminProvisionGlobalDomain}
              onSetDefaultGlobalDomain={handleAdminSetDefaultGlobalDomain}
              onRotateGlobalSubdomain={handleAdminRotateGlobalSubdomain}
              onToggleDailySubdomain={handleAdminToggleDailySubdomain}
              onVerifyGlobalDomain={handleAdminVerifyGlobalDomain}
              onDeleteGlobalDomain={handleAdminDeleteGlobalDomain}
              onToggleDisallowHostDomain={handleToggleDisallowHostDomain}
              onToggleAdRouting={handleToggleAdRouting}
              onSaveAdConfig={handleSaveAdConfig}
              onSaveNotice={handleSaveNotice}
              onSaveHealthMonitor={handleSaveHealthMonitor}
              onRunHealthSweepNow={handleRunHealthSweepNow}
              onTestTelegramAlert={handleTestTelegramAlert}
              onDownloadBackup={handleDownloadBackup}
              onDownloadDistZip={handleDownloadDistZip}
              onRestoreBackup={handleRestoreBackup}
              onCreateCodes={handleCreateCodes}
              onCopy={handleCopy}
              onDeleteCode={handleDeleteCode}
              onAddUserDays={handleAddUserDays}
              onUpdateUserVip={handleUpdateUserVip}
              onRevokeUserToken={handleRevokeUserToken}
              onToggleBanUser={handleToggleBanUser}
              onDeleteUser={handleDeleteUser}
            />
          )}
        </main>
      </div>

      <EditLinkModal
        link={editingLink}
        customDomains={customDomains}
        disallowHostDomain={brandSecurity.disallowHostDomainForLinks !== false}
        onClose={() => setEditingLink(null)}
        onCheckHealth={handleCheckLinkHealth}
        onUploadImage={handleUploadImage}
        onSave={(linkId, updates) => {
          void handleSaveLinkEdit(linkId, updates);
        }}
      />

      {isStudioPreviewHost && !pcPreviewHidden && (
        <div className="fixed bottom-4 left-4 z-85 flex items-center gap-1 rounded-full bg-[#0f172a]/95 border border-purple-500/40 shadow-[0_10px_24px_rgba(0,0,0,0.45)] p-1 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setPcPreviewOpen(true)}
            className="px-3 py-1.5 rounded-full text-[11.5px] font-extrabold text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] cursor-pointer hover:opacity-95"
          >
            🖥️ PC Picture
          </button>
          <button
            type="button"
            onClick={() => setPcPreviewHidden(true)}
            aria-label="Hide PC preview button"
            className="px-2 py-1 text-[11px] font-bold text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {pcPreviewOpen && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-xs z-95 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPcPreviewOpen(false);
          }}
        >
          <div className="bg-[#0f172a] border border-slate-700 rounded-[22px] max-w-[780px] w-full p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-100">
                  🖥️ 19-20 LinkPro — PC Desktop Preview
                </h3>
                <p className="text-[11px] text-slate-400">
                  Tap Download below or long-press the image to save it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPcPreviewOpen(false)}
                className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#090d16] mb-3.5">
              <img
                src="/pc-preview.jpg"
                alt="19-20 LinkPro PC Desktop Dark UI Preview"
                className="w-full h-auto block"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPcPreviewOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-700"
              >
                Close
              </button>
              <a
                href="/pc-preview.jpg?download=1"
                download="19-20-linkpro-pc-preview.jpg"
                className="px-5 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.3)] hover:opacity-95"
              >
                📥 Download Picture (JPG)
              </a>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          id="lp-toast"
          className={`fixed bottom-5 right-5 z-90 text-white px-[18px] py-3 rounded-[14px] text-[12.5px] font-bold border shadow-[0_12px_25px_rgba(0,0,0,0.45)] ${
            toast.isErr
              ? 'bg-red-600 border-red-400/40'
              : 'bg-[#111827] border-slate-700 text-slate-100'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
