import type {
  AdminSpecialTaskItem,
  AppSettings,
  GamesOverviewResponse,
  HappyHourInfo,
  HourlyClickStats,
  LeaderboardEntry,
  LinkAnalyticsSummary,
  PaymentItem,
  PublicAd,
  QuizStateInfo,
  RaffleRoundInfo,
  RedeemCodeItem,
  ReferralMember,
  SpecialTaskItem,
  UserLink,
  UserNotification,
  UserProfile,
  WeeklyPrizeRecord,
  WeeklyPrizesConfig,
  WithdrawalItem,
} from './types';
import { getSavedLang } from './i18n';

const TOKEN_STORAGE_KEY = 'admint_auth_token';
const DEVICE_ID_STORAGE_KEY = 'admint_device_id';
const DEVICE_ID_COOKIE_KEY = 'admint_did';

let memoryAuthToken: string | null = (() => {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
})();

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

function computeBrowserSeed(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'srv';
  const raw = [
    navigator.userAgent || '',
    navigator.language || '',
    String(window.screen?.width || 0),
    String(window.screen?.height || 0),
    String(window.screen?.colorDepth || 0),
    String(navigator.hardwareConcurrency || 0),
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
  ].join('|');
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return '';
  let existing: string | null = null;
  try {
    existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  } catch {
    existing = null;
  }
  if (!existing) {
    existing = readCookie(DEVICE_ID_COOKIE_KEY);
  }
  if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
    try {
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, existing);
    } catch {
      // ignore
    }
    writeCookie(DEVICE_ID_COOKIE_KEY, existing);
    return existing;
  }

  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  const generated = `dev_${computeBrowserSeed()}_${rand}`.slice(0, 48);
  try {
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
  } catch {
    // ignore
  }
  writeCookie(DEVICE_ID_COOKIE_KEY, generated);
  return generated;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to textarea copy fallback
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const deviceId = getOrCreateDeviceId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(deviceId ? { 'X-Device-Id': deviceId } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  if (memoryAuthToken) {
    headers['Authorization'] = `Bearer ${memoryAuthToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();

  let parsed: ({ error?: string } & T) | null = null;
  if (rawText) {
    const trimmed = rawText.trim();
    if (contentType.includes('application/json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        parsed = JSON.parse(rawText) as { error?: string } & T;
      } catch {
        parsed = null;
      }
    }
  }

  if (!res.ok) {
    throw new Error(parsed?.error || `Request failed (${res.status})`);
  }

  if (!parsed || typeof parsed !== 'object') {
    const lang = getSavedLang();
    throw new Error(
      lang === 'en'
        ? 'Invalid JSON response from API server. Make sure the Node.js backend is running.'
        : lang === 'hi'
        ? 'API सर्वर से सही JSON डेटा नहीं मिला। सुनिश्चित करें कि Node.js बैकएंड चालू है।'
        : 'API সার্ভার থেকে সঠিক JSON ডেটা পাওয়া যায়নি। cPanel-এ Node.js ব্যাকএন্ড চালু আছে কি না নিশ্চিত করুন।'
    );
  }

  return parsed;
}

export const api = {
  getPublicSettings: () => request<{ settings: AppSettings }>('/api/public/settings'),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    referralCode?: string;
  }) =>
    request<{
      token: string;
      user: UserProfile;
      referralStatus?: 'credited' | 'blocked' | 'none';
      referralMessage?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...payload, deviceId: getOrCreateDeviceId() }),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...payload, deviceId: getOrCreateDeviceId() }),
    }),

  getMe: () => request<{ user: UserProfile }>('/api/auth/me'),

  updateProfile: (payload: { name?: string; avatarId?: string }) =>
    request<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAds: () =>
    request<{ ads: PublicAd[]; hourlyStats: HourlyClickStats; happyHour?: HappyHourInfo }>(
      '/api/ads'
    ),

  startAdView: (adId: number) =>
    request<{
      sessionId: string;
      durationSeconds: number;
      rewardCoins: number;
      url: string;
      requireAdClick: boolean;
    }>(`/api/ads/${adId}/start-view`, { method: 'POST' }),

  markAdClicked: (adId: number, sessionId: string) =>
    request<{ ok: boolean }>(`/api/ads/${adId}/mark-clicked`, {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    }),

  completeAdView: (
    adId: number,
    payload: { sessionId: string; adClicked?: boolean; isAutoPlay?: boolean }
  ) =>
    request<{ coinsEarned: number; user: UserProfile; hourlyStats: HourlyClickStats }>(
      `/api/ads/${adId}/complete-view`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getMyLinks: () =>
    request<{ links: UserLink[]; analytics?: LinkAnalyticsSummary }>('/api/my-links'),

  addMyLink: (payload: { url: string; title: string; durationSeconds: number }) =>
    request<{ link: UserLink }>('/api/my-links', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMyLink: (
    id: number,
    payload: { status?: 'active' | 'paused'; durationSeconds?: number; title?: string }
  ) =>
    request<{ link: UserLink }>(`/api/my-links/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  boostMyLink: (id: number) =>
    request<{ link: UserLink; user: UserProfile; boostHours: number; boostCost: number }>(
      `/api/my-links/${id}/boost`,
      { method: 'POST' }
    ),

  deleteMyLink: (id: number) =>
    request<{ ok: boolean }>(`/api/my-links/${id}`, { method: 'DELETE' }),

  getWallet: () =>
    request<{ withdrawals: WithdrawalItem[]; payments: PaymentItem[] }>('/api/wallet'),

  requestWithdraw: (payload: {
    gateway: 'bkash' | 'nagad';
    accountNumber: string;
    coinsAmount: number;
  }) =>
    request<{ withdrawal: WithdrawalItem; user: UserProfile }>('/api/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitPayment: (payload: {
    type: 'recharge' | 'subscription';
    planDays?: number;
    bdtAmount: number;
    gateway: 'bkash' | 'nagad';
    senderNumber: string;
    trxId: string;
  }) =>
    request<{ payment: PaymentItem }>('/api/wallet/payment', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  subscribeWithCoins: (planDays: number) =>
    request<{ user: UserProfile }>('/api/wallet/subscribe-with-coins', {
      method: 'POST',
      body: JSON.stringify({ planDays }),
    }),

  getAdminOverview: () =>
    request<{
      users: UserProfile[];
      ads: UserLink[];
      withdrawals: WithdrawalItem[];
      payments: PaymentItem[];
      redeemCodes: RedeemCodeItem[];
      specialTasks: AdminSpecialTaskItem[];
      weeklyPrizeHistory: WeeklyPrizeRecord[];
      activeRaffle?: RaffleRoundInfo;
      raffleHistory?: RaffleRoundInfo[];
      settings: AppSettings;
    }>('/api/admin/overview'),

  downloadAdminBackup: () =>
    request<{
      exportedAt: string;
      engine: string;
      stats: Record<string, number>;
      data: Record<string, unknown>;
    }>('/api/admin/backup'),

  redeemCode: (code: string) =>
    request<{ code: string; coinsAwarded: number; user: UserProfile }>('/api/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  createAdminRedeemCode: (payload: {
    code?: string;
    coinsReward: number;
    maxUses: number;
    expireDays?: number;
  }) =>
    request<{ redeemCode: RedeemCodeItem }>('/api/admin/redeem-codes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminRedeemCode: (
    id: number,
    payload: { status?: 'active' | 'paused'; maxUses?: number; coinsReward?: number }
  ) =>
    request<{ redeemCode: RedeemCodeItem }>(`/api/admin/redeem-codes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAdminRedeemCode: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/redeem-codes/${id}`, { method: 'DELETE' }),

  createAdminAd: (payload: {
    title: string;
    url: string;
    durationSeconds: number;
    rewardCoins: number;
    code?: string;
    isPinned?: boolean;
  }) =>
    request<{ ad: UserLink }>('/api/admin/ads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminAd: (
    id: number,
    payload: {
      status?: 'active' | 'paused';
      durationSeconds?: number;
      rewardCoins?: number;
      title?: string;
      boostHours?: number;
      clearBoost?: boolean;
      isPinned?: boolean;
    }
  ) =>
    request<{ ad: UserLink }>(`/api/admin/ads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAdminAd: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/ads/${id}`, { method: 'DELETE' }),

  updateAdminUser: (
    id: number,
    payload: {
      coinsDelta?: number;
      setCoins?: number;
      addAutoPlayDays?: number;
      setAutoPlayDays?: number;
      clearAutoPlay?: boolean;
      status?: 'active' | 'banned';
      role?: 'user' | 'admin';
    }
  ) =>
    request<{ user: UserProfile }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  processWithdrawal: (id: number, action: 'approve' | 'reject', adminNote = '') =>
    request<{ withdrawal: WithdrawalItem }>(`/api/admin/withdrawals/${id}/process`, {
      method: 'POST',
      body: JSON.stringify({ action, adminNote }),
    }),

  processPayment: (id: number, action: 'approve' | 'reject', adminNote = '') =>
    request<{ payment: PaymentItem }>(`/api/admin/payments/${id}/process`, {
      method: 'POST',
      body: JSON.stringify({ action, adminNote }),
    }),

  updateSettings: (settings: Partial<AppSettings>) =>
    request<{ settings: AppSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  changeAdminPassword: (payload: {
    currentPassword: string;
    newPassword: string;
    newEmail?: string;
  }) =>
    request<{ user: UserProfile }>('/api/admin/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReferrals: () =>
    request<{
      referralCount: number;
      referralCoinsEarned: number;
      referrals: ReferralMember[];
    }>('/api/referrals'),

  dailyCheckin: () =>
    request<{ coinsAwarded: number; streak: number; user: UserProfile }>('/api/rewards/checkin', {
      method: 'POST',
    }),

  claimDailyMission: () =>
    request<{ coinsAwarded: number; user: UserProfile }>('/api/rewards/claim-mission', {
      method: 'POST',
    }),

  getLeaderboard: () =>
    request<{
      today: string;
      week: string;
      month: string;
      daily: LeaderboardEntry[];
      weekly: LeaderboardEntry[];
      monthly: LeaderboardEntry[];
      weeklyPrizes: WeeklyPrizesConfig;
      lastWinners: WeeklyPrizeRecord | null;
    }>('/api/leaderboard'),

  openMysteryBox: () =>
    request<{ coinsAwarded: number; nextBoxAt: number; user: UserProfile }>(
      '/api/rewards/mystery-box',
      { method: 'POST' }
    ),

  getTasks: () => request<{ tasks: SpecialTaskItem[] }>('/api/tasks'),

  startTask: (id: number) =>
    request<{ ok: boolean; waitSeconds: number }>(`/api/tasks/${id}/start`, {
      method: 'POST',
    }),

  claimTask: (id: number) =>
    request<{ taskId: number; coinsAwarded: number; user: UserProfile }>(
      `/api/tasks/${id}/claim`,
      { method: 'POST' }
    ),

  createAdminTask: (payload: {
    title: string;
    description?: string;
    url: string;
    platform: 'telegram' | 'youtube' | 'website' | 'social';
    rewardCoins: number;
  }) =>
    request<{ task: AdminSpecialTaskItem }>('/api/admin/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminTask: (
    id: number,
    payload: { status?: 'active' | 'paused'; rewardCoins?: number; title?: string }
  ) =>
    request<{ task: AdminSpecialTaskItem }>(`/api/admin/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAdminTask: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/tasks/${id}`, { method: 'DELETE' }),

  awardWeeklyPrizesNow: () =>
    request<{ record: WeeklyPrizeRecord }>('/api/admin/weekly-prizes/award-now', {
      method: 'POST',
    }),

  spinWheel: () =>
    request<{ segmentIndex: number; prizeCoins: number; user: UserProfile }>('/api/spin', {
      method: 'POST',
    }),

  claimBadge: (badgeId: string) =>
    request<{ badgeId: string; coinsAwarded: number; user: UserProfile }>('/api/badges/claim', {
      method: 'POST',
      body: JSON.stringify({ badgeId }),
    }),

  getNotifications: () =>
    request<{ notifications: UserNotification[]; unreadCount: number }>('/api/notifications'),

  markNotificationsRead: (id?: number) =>
    request<{ ok: boolean }>('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify(id !== undefined ? { id } : {}),
    }),

  clearNotifications: (payload?: { id?: number; ids?: number[] }) =>
    request<{ ok: boolean }>('/api/notifications/clear', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),

  adminBroadcast: (title: string, message: string) =>
    request<{ sentCount: number }>('/api/admin/broadcast', {
      method: 'POST',
      body: JSON.stringify({ title, message }),
    }),

  getGamesOverview: () => request<GamesOverviewResponse>('/api/games/overview'),

  buyRaffleTickets: (count: number) =>
    request<{
      countBought: number;
      totalCost: number;
      activeRound: RaffleRoundInfo;
      user: UserProfile;
    }>('/api/raffle/buy', {
      method: 'POST',
      body: JSON.stringify({ count }),
    }),

  answerQuiz: (questionId: number, selectedIndex: number) =>
    request<{
      correct: boolean;
      correctIndex: number;
      coinsAwarded: number;
      user: UserProfile;
      quiz: QuizStateInfo;
    }>('/api/games/quiz/answer', {
      method: 'POST',
      body: JSON.stringify({ questionId, selectedIndex }),
    }),

  startTapGame: () =>
    request<{ sessionId: string; durationSeconds: number }>('/api/games/tap/start', {
      method: 'POST',
    }),

  claimTapGame: (sessionId: string, taps: number) =>
    request<{ taps: number; coinsAwarded: number; nextPlayAt: number; user: UserProfile }>(
      '/api/games/tap/claim',
      {
        method: 'POST',
        body: JSON.stringify({ sessionId, taps }),
      }
    ),

  setAdminHappyHour: (hours: number, multiplier: number) =>
    request<{ settings: AppSettings; active: boolean; endsAt?: number; multiplier?: number }>(
      '/api/admin/happy-hour',
      {
        method: 'POST',
        body: JSON.stringify({ hours, multiplier }),
      }
    ),

  drawAdminRaffle: () =>
    request<{ drawnRound: RaffleRoundInfo; activeRaffle: RaffleRoundInfo }>(
      '/api/admin/raffle/draw',
      { method: 'POST' }
    ),
};
