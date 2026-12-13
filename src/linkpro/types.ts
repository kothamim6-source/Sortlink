export type AuthMode = 'login' | 'register';
export type GeneratorMode = 'single' | 'bulk';
export type LinkProTab = 'generator' | 'image_card' | 'team' | 'plans' | 'admin';
export type RouteMode = 'live_redirect' | 'live_redirect_tag';
export type LinkFilter = 'ALL' | 'ROTATING' | 'HIGH' | 'BROKEN';

export type TeamRole = 'owner' | 'manager' | 'member';

export interface TeamPermissions {
  canCreateLinks: boolean;
  canEditLinks: boolean;
  canDeleteLinks: boolean;
  canManageDomains: boolean;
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

export interface LinkProCustomDomain {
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
  effectiveDomain?: string;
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

export interface LinkProUser {
  id: string;
  email: string;
  password?: string;
  name: string;
  role: 'admin' | 'user';
  planName: string;
  planExpiresAt: number;
  createdAt: number;
  isBanned: boolean;
  banReason?: string;
  sessionToken: string | null;
  rotateEnabled?: boolean;
  teamOwnerEmail?: string;
  workspaceOwnerEmail?: string;
  teamRole?: TeamRole;
  teamPermissions?: TeamPermissions;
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
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  utmTerm: string;
}

export interface LinkProHitLog {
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

export interface LinkProLink {
  id: string;
  userEmail: string;
  userName: string;
  workspaceOwner?: string;
  customDomain?: string;
  linkFormat?: DomainLinkFormat;
  domainFormat?: DomainLinkFormat;
  directUrl?: string;
  shareGoogleUrl?: string;
  searchAppUrl?: string;
  translateUrl?: string;
  translateAutoUrl?: string;
  googleUrl?: string;
  shortKey: string;
  queryTag?: string;
  routeMode: RouteMode;
  urlPool: string[];
  urlWeights?: Record<string, number>;
  urlClickStats?: Record<string, number>;
  rotateItem: boolean;
  shortUrl: string;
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

export interface LinkProCode {
  id: string;
  code: string;
  days: number;
  planLabel: string;
  isUsed: boolean;
  usedBy: string | null;
  usedAt: number | null;
  createdAt: number;
}

export type NoticeTone = 'purple' | 'amber' | 'green' | 'red';

export interface LinkProAdConfig {
  enabled: boolean;
  adsterraUrl?: string;
  adUrls?: string[];
  adRotationIndex?: number;
  clickInterval: number;
  todayDate?: string;
  todayAdShows?: number;
  lifetimeAdShows?: number;
}

export interface LinkProNoticeBanner {
  enabled: boolean;
  title: string;
  message: string;
  tone: NoticeTone;
  updatedAt: number;
}

export interface LinkProHealthMonitorConfig {
  enabled: boolean;
  intervalMinutes: number;
  lastSweepAt: number;
  lastSweepCheckedLinks: number;
  lastSweepCheckedUrls: number;
  lastSweepBrokenUrls: number;
  telegramConfigured: boolean;
  telegramChatId?: string;
  hasTelegramToken?: boolean;
}

export interface LinkProBrandSecurityConfig {
  hideDashboardOnCustomDomains: boolean;
  rootAction: 'blank' | 'redirect';
  rootRedirectUrl: string;
  disallowHostDomainForLinks?: boolean;
}

export type DomainAutoConnectProvider = 'none' | 'cloudflare' | 'vercel';

export interface LinkProDomainAutoConnectConfig {
  provider: DomainAutoConnectProvider;
  originUrl: string;
  hasCloudflareToken: boolean;
  cloudflareAccountId: string;
  hasVercelToken: boolean;
  vercelTeamId: string;
  vercelProjectId: string;
  vercelProjectName: string;
  lastConnectedAt: number;
  lastStatusMessage: string;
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
  devices: { mobile: number; desktop: number; android?: number; ios?: number };
  browsers?: BrowserStatPoint[];
  botsBlocked?: number;
  topCountries: CountryStatPoint[];
}

export interface LinkProSession {
  email: string;
  token: string;
}

export interface LinkProWorkspacePayload {
  user: LinkProUser;
  rotateEnabled: boolean;
  links: LinkProLink[];
  customDomains: LinkProCustomDomain[];
  teamMembers: LinkProUser[];
  analytics: LinkProAnalytics;
  recentHits: LinkProHitLog[];
  adminRecentHits: LinkProHitLog[];
  noticeBanner: LinkProNoticeBanner;
  healthMonitor?: LinkProHealthMonitorConfig;
  brandSecurity?: LinkProBrandSecurityConfig;
  domainAutoConnect?: LinkProDomainAutoConnectConfig;
  adConfig: LinkProAdConfig;
  users: LinkProUser[];
  codes: LinkProCode[];
}

export interface LinkProState {
  users: LinkProUser[];
  links: LinkProLink[];
  codes: LinkProCode[];
  rotateEnabled: boolean;
  adConfig: LinkProAdConfig;
  session: LinkProSession | null;
}
