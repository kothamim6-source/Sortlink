export type AuthMode = 'login' | 'register';
export type GeneratorMode = 'single' | 'bulk';
export type LinkProTab = 'generator' | 'plans' | 'admin';
export type RouteMode = 'live_redirect' | 'live_redirect_tag';
export type LinkFilter = 'ALL' | 'ROTATING' | 'HIGH' | 'BROKEN';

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
}

export interface UrlHealthStatus {
  status: 'healthy' | 'broken';
  reason: string;
  statusCode?: number;
  checkedAt: number;
}

export interface LinkProHitLog {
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

export interface LinkProLink {
  id: string;
  userEmail: string;
  userName: string;
  shortKey: string;
  routeMode: RouteMode;
  urlPool: string[];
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

export interface LinkProSession {
  email: string;
  token: string;
}

export interface LinkProWorkspacePayload {
  user: LinkProUser;
  rotateEnabled: boolean;
  links: LinkProLink[];
  analytics: LinkProAnalytics;
  recentHits: LinkProHitLog[];
  adminRecentHits: LinkProHitLog[];
  noticeBanner: LinkProNoticeBanner;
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
