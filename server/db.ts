import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

export interface DbUser {
  id: number;
  uid: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'user' | 'admin';
  status: 'active' | 'banned';
  coins: number;
  total_ads_viewed: number;
  total_views_received: number;
  auto_play_expires_at: number;
  referred_by_id: number | null;
  referred_by_uid: string | null;
  referral_count: number;
  referral_coins_earned: number;
  last_checkin_date: string;
  checkin_streak: number;
  daily_ads_date: string;
  daily_ads_count: number;
  daily_coins_earned: number;
  daily_mission_claimed: boolean;
  monthly_ads_month: string;
  monthly_ads_count: number;
  monthly_coins_earned: number;
  register_ip?: string;
  last_ip?: string;
  device_id?: string;
  referral_blocked_reason?: string | null;
  spin_tickets?: number;
  last_free_spin_date?: string;
  spin_ads_progress?: number;
  total_spins_used?: number;
  claimed_badges?: string[];
  xp?: number;
  last_mystery_box_at?: number;
  weekly_ads_week?: string;
  weekly_ads_count?: number;
  weekly_coins_earned?: number;
  avatar_id?: string;
  quiz_date?: string;
  quiz_count?: number;
  quiz_answered_ids?: number[];
  last_tap_game_at?: number;
  created_at: number;
}

export interface DbAd {
  id: number;
  owner_id: number | null;
  owner_uid: string;
  code: string;
  title: string;
  url: string;
  domain: string;
  duration_seconds: number;
  reward_coins: number;
  is_admin_ad: boolean;
  status: 'active' | 'paused';
  views_count: number;
  boost_expires_at: number;
  is_pinned?: boolean;
  daily_views?: Record<string, number>;
  coins_spent_total?: number;
  created_at: number;
}

export interface DbViewSession {
  id: string;
  user_id: number;
  ad_id: number;
  started_at: number;
  ad_clicked: boolean;
  completed_at: number | null;
  coins_awarded: number;
}

export interface DbWithdrawal {
  id: number;
  user_id: number;
  user_uid: string;
  user_name: string;
  gateway: 'bkash' | 'nagad';
  account_number: string;
  coins_amount: number;
  bdt_amount: number;
  gross_bdt_amount?: number;
  fee_percent?: number;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at: number;
  processed_at: number | null;
}

export interface DbPayment {
  id: number;
  user_id: number;
  user_uid: string;
  user_name: string;
  type: 'recharge' | 'subscription';
  plan_days: number;
  coins_amount: number;
  bdt_amount: number;
  gateway: 'bkash' | 'nagad';
  sender_number: string;
  trx_id: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at: number;
  processed_at: number | null;
}

export interface DbRedeemCode {
  id: number;
  code: string;
  coins_reward: number;
  max_uses: number;
  used_user_ids: number[];
  status: 'active' | 'paused';
  created_at: number;
  expires_at: number;
}

export interface DbNotification {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: 'reward' | 'payment' | 'withdrawal' | 'system' | 'referral';
  read: boolean;
  created_at: number;
}

export interface DbSpecialTask {
  id: number;
  title: string;
  description: string;
  url: string;
  platform: 'telegram' | 'youtube' | 'website' | 'social';
  reward_coins: number;
  completed_user_ids: number[];
  status: 'active' | 'paused';
  created_at: number;
}

export interface WeeklyPrizeWinner {
  rank: number;
  uid: string;
  name: string;
  ads_viewed: number;
  coins_earned: number;
  prize_coins: number;
}

export interface WeeklyPrizeRecord {
  week: string;
  awarded_at: number;
  winners: WeeklyPrizeWinner[];
}

export interface DbRaffleTicket {
  user_id: number;
  uid: string;
  name: string;
  count: number;
}

export interface DbRaffleRound {
  id: number;
  title: string;
  ticket_cost: number;
  base_pool: number;
  house_cut_pct: number;
  status: 'open' | 'drawn';
  tickets: DbRaffleTicket[];
  total_tickets: number;
  winner_uid?: string;
  winner_name?: string;
  winner_prize?: number;
  created_at: number;
  drawn_at?: number | null;
}

export interface AppSettings {
  bkash_number: string;
  nagad_number: string;
  coins_per_10_bdt: string;
  min_withdraw_coins: string;
  owner_view_cost_coins: string;
  welcome_bonus_coins: string;
  require_min_5_links: string;
  auto_play_enabled: string;
  plan_1_days: string;
  plan_2_days: string;
  plan_3_days: string;
  plan_7d_bdt: string;
  plan_15d_bdt: string;
  plan_30d_bdt: string;
  plan_1_coins?: string;
  plan_2_coins?: string;
  plan_3_coins?: string;
  allow_coin_subscription: string;
  referral_signup_bonus_coins: string;
  referral_commission_percent: string;
  daily_checkin_coins: string;
  daily_mission_target_ads: string;
  daily_mission_reward_coins: string;
  hourly_max_clicks: string;
  ad_cooldown_minutes: string;
  require_ad_click: string;
  reward_10s_coins: string;
  reward_15s_coins: string;
  reward_20s_coins: string;
  reward_30s_coins: string;
  reward_45s_coins: string;
  reward_60s_coins: string;
  cost_10s_coins: string;
  cost_15s_coins: string;
  cost_20s_coins: string;
  cost_30s_coins: string;
  cost_45s_coins: string;
  cost_60s_coins: string;
  boost_cost_coins: string;
  boost_duration_hours: string;
  vip_bronze_fee_pct: string;
  vip_silver_ads: string;
  vip_silver_refs: string;
  vip_silver_bonus_pct: string;
  vip_silver_fee_pct: string;
  vip_gold_ads: string;
  vip_gold_refs: string;
  vip_gold_bonus_pct: string;
  vip_gold_fee_pct: string;
  prevent_same_ip_device_referral: string;
  site_notice_text: string;
  spin_enabled: string;
  spin_daily_free: string;
  spin_ads_per_ticket: string;
  mystery_box_enabled: string;
  mystery_box_cooldown_minutes: string;
  mystery_box_min_coins: string;
  mystery_box_max_coins: string;
  weekly_prize_enabled: string;
  weekly_prize_1_coins: string;
  weekly_prize_2_coins: string;
  weekly_prize_3_coins: string;
  happy_hour_multiplier: string;
  happy_hour_ends_at: string;
  raffle_enabled: string;
  raffle_ticket_cost: string;
  raffle_base_pool: string;
  raffle_house_cut_pct: string;
  raffle_max_tickets_per_user: string;
  quiz_enabled: string;
  quiz_daily_limit: string;
  quiz_reward_coins: string;
  tap_game_enabled: string;
  tap_game_cooldown_minutes: string;
  tap_game_max_coins: string;
  maintenance_mode: string;
  maintenance_message: string;
  popup_enabled: string;
  popup_interval_minutes: string;
  popup_title: string;
  popup_message: string;
  popup_cta_text: string;
  apk_download_url?: string;
}

export interface DatabaseState {
  counters: {
    userId: number;
    adId: number;
    withdrawalId: number;
    paymentId: number;
    redeemCodeId: number;
    notificationId: number;
    taskId: number;
    raffleId: number;
  };
  users: DbUser[];
  ads: DbAd[];
  view_sessions: DbViewSession[];
  withdrawals: DbWithdrawal[];
  payments: DbPayment[];
  redeem_codes: DbRedeemCode[];
  notifications: DbNotification[];
  special_tasks: DbSpecialTask[];
  weekly_prize_history: WeeklyPrizeRecord[];
  raffles: DbRaffleRound[];
  settings: AppSettings;
}

export const dataDir = path.resolve(appRoot, 'data');
const legacyJsonFile = path.join(dataDir, 'admint-db.json');
const sqliteFile = path.join(dataDir, 'admint.db');

const defaultSettings: AppSettings = {
  bkash_number: '01700000000',
  nagad_number: '01800000000',
  coins_per_10_bdt: '100',
  min_withdraw_coins: '500',
  owner_view_cost_coins: '5',
  welcome_bonus_coins: '50',
  require_min_5_links: 'false',
  auto_play_enabled: 'true',
  plan_1_days: '7',
  plan_2_days: '15',
  plan_3_days: '30',
  plan_7d_bdt: '150',
  plan_15d_bdt: '280',
  plan_30d_bdt: '500',
  plan_1_coins: '0',
  plan_2_coins: '0',
  plan_3_coins: '0',
  allow_coin_subscription: 'false',
  referral_signup_bonus_coins: '25',
  referral_commission_percent: '10',
  daily_checkin_coins: '20',
  daily_mission_target_ads: '20',
  daily_mission_reward_coins: '100',
  hourly_max_clicks: '15',
  ad_cooldown_minutes: '60',
  require_ad_click: 'true',
  reward_10s_coins: '10',
  reward_15s_coins: '15',
  reward_20s_coins: '20',
  reward_30s_coins: '30',
  reward_45s_coins: '45',
  reward_60s_coins: '60',
  cost_10s_coins: '5',
  cost_15s_coins: '8',
  cost_20s_coins: '12',
  cost_30s_coins: '18',
  cost_45s_coins: '25',
  cost_60s_coins: '35',
  boost_cost_coins: '50',
  boost_duration_hours: '6',
  vip_bronze_fee_pct: '5',
  vip_silver_ads: '50',
  vip_silver_refs: '3',
  vip_silver_bonus_pct: '10',
  vip_silver_fee_pct: '2',
  vip_gold_ads: '200',
  vip_gold_refs: '10',
  vip_gold_bonus_pct: '20',
  vip_gold_fee_pct: '0',
  prevent_same_ip_device_referral: 'true',
  site_notice_text: '',
  spin_enabled: 'true',
  spin_daily_free: '1',
  spin_ads_per_ticket: '10',
  mystery_box_enabled: 'true',
  mystery_box_cooldown_minutes: '120',
  mystery_box_min_coins: '5',
  mystery_box_max_coins: '30',
  weekly_prize_enabled: 'true',
  weekly_prize_1_coins: '200',
  weekly_prize_2_coins: '100',
  weekly_prize_3_coins: '50',
  happy_hour_multiplier: '2',
  happy_hour_ends_at: '0',
  raffle_enabled: 'true',
  raffle_ticket_cost: '10',
  raffle_base_pool: '50',
  raffle_house_cut_pct: '20',
  raffle_max_tickets_per_user: '20',
  quiz_enabled: 'true',
  quiz_daily_limit: '3',
  quiz_reward_coins: '10',
  tap_game_enabled: 'true',
  tap_game_cooldown_minutes: '120',
  tap_game_max_coins: '20',
  maintenance_mode: 'false',
  maintenance_message: 'সাইট আপডেট ও মেইনটেন্যান্সের কাজ চলছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
  popup_enabled: 'false',
  popup_interval_minutes: '30',
  popup_title: 'স্পেশাল বোনাস অফার!',
  popup_message:
    'আজ বেশি বেশি এড দেখুন আর লাকি স্পিন, ট্রেজার বক্স ও র‍্যাফেল জ্যাকপট থেকে বাড়তি কয়েন জিতে নিন!',
  popup_cta_text: 'এড দেখা শুরু করুন',
  apk_download_url: '',
};

function createInitialState(): DatabaseState {
  const now = Date.now();
  return {
    counters: {
      userId: 0,
      adId: 5,
      withdrawalId: 0,
      paymentId: 0,
      redeemCodeId: 0,
      notificationId: 0,
      taskId: 0,
      raffleId: 0,
    },
    users: [],
    ads: [
      {
        id: 1,
        owner_id: null,
        owner_uid: 'ADMN',
        code: 'EFEG',
        title: 'Featured Partner Offer',
        url: 'https://example.com/?ad=efeg',
        domain: 'wwp.giriucat.com',
        duration_seconds: 10,
        reward_coins: 10,
        is_admin_ad: true,
        status: 'active',
        views_count: 0,
        boost_expires_at: 0,
        created_at: now,
      },
      {
        id: 2,
        owner_id: null,
        owner_uid: 'ADMN',
        code: 'G8XQ',
        title: 'Auction Marketplace Spotlight',
        url: 'https://example.com/?ad=g8xq',
        domain: 'auctionr.org',
        duration_seconds: 15,
        reward_coins: 15,
        is_admin_ad: true,
        status: 'active',
        views_count: 0,
        boost_expires_at: 0,
        created_at: now - 1000,
      },
      {
        id: 3,
        owner_id: null,
        owner_uid: 'ADMN',
        code: 'XL7L',
        title: 'Asia Film Streaming Hub',
        url: 'https://example.com/?ad=xl7l',
        domain: 'asiafilm.org',
        duration_seconds: 20,
        reward_coins: 20,
        is_admin_ad: true,
        status: 'active',
        views_count: 0,
        boost_expires_at: 0,
        created_at: now - 2000,
      },
      {
        id: 4,
        owner_id: null,
        owner_uid: 'ADMN',
        code: '8UP9',
        title: 'Daily Bonus Deals',
        url: 'https://example.com/?ad=8up9',
        domain: 'auctionr.org',
        duration_seconds: 30,
        reward_coins: 30,
        is_admin_ad: true,
        status: 'active',
        views_count: 0,
        boost_expires_at: 0,
        created_at: now - 3000,
      },
      {
        id: 5,
        owner_id: null,
        owner_uid: 'ADMN',
        code: 'MSPS',
        title: 'Sponsored Tech Showcase',
        url: 'https://example.com/?ad=msps',
        domain: 'wwp.giriucat.com',
        duration_seconds: 15,
        reward_coins: 15,
        is_admin_ad: true,
        status: 'active',
        views_count: 0,
        boost_expires_at: 0,
        created_at: now - 4000,
      },
    ],
    view_sessions: [],
    withdrawals: [],
    payments: [],
    redeem_codes: [],
    notifications: [],
    special_tasks: [],
    weekly_prize_history: [],
    raffles: [],
    settings: { ...defaultSettings },
  };
}

function hydrateState(parsed: Partial<DatabaseState>): DatabaseState {
  const initial = createInitialState();
  const rawUsers = Array.isArray(parsed.users) ? parsed.users : [];
  const hydratedUsers: DbUser[] = rawUsers.map((u) => ({
    ...u,
    referred_by_id: u.referred_by_id ?? null,
    referred_by_uid: u.referred_by_uid ?? null,
    referral_count: typeof u.referral_count === 'number' ? u.referral_count : 0,
    referral_coins_earned:
      typeof u.referral_coins_earned === 'number' ? u.referral_coins_earned : 0,
    last_checkin_date: typeof u.last_checkin_date === 'string' ? u.last_checkin_date : '',
    checkin_streak: typeof u.checkin_streak === 'number' ? u.checkin_streak : 0,
    daily_ads_date: typeof u.daily_ads_date === 'string' ? u.daily_ads_date : '',
    daily_ads_count: typeof u.daily_ads_count === 'number' ? u.daily_ads_count : 0,
    daily_coins_earned: typeof u.daily_coins_earned === 'number' ? u.daily_coins_earned : 0,
    daily_mission_claimed: Boolean(u.daily_mission_claimed),
    monthly_ads_month: typeof u.monthly_ads_month === 'string' ? u.monthly_ads_month : '',
    monthly_ads_count: typeof u.monthly_ads_count === 'number' ? u.monthly_ads_count : 0,
    monthly_coins_earned:
      typeof u.monthly_coins_earned === 'number' ? u.monthly_coins_earned : 0,
    register_ip: typeof u.register_ip === 'string' ? u.register_ip : '',
    last_ip: typeof u.last_ip === 'string' ? u.last_ip : '',
    device_id: typeof u.device_id === 'string' ? u.device_id : '',
    referral_blocked_reason:
      typeof u.referral_blocked_reason === 'string' ? u.referral_blocked_reason : null,
    spin_tickets: typeof u.spin_tickets === 'number' ? u.spin_tickets : 0,
    last_free_spin_date: typeof u.last_free_spin_date === 'string' ? u.last_free_spin_date : '',
    spin_ads_progress: typeof u.spin_ads_progress === 'number' ? u.spin_ads_progress : 0,
    total_spins_used: typeof u.total_spins_used === 'number' ? u.total_spins_used : 0,
    claimed_badges: Array.isArray(u.claimed_badges) ? u.claimed_badges : [],
    xp: typeof u.xp === 'number' ? u.xp : 0,
    last_mystery_box_at: typeof u.last_mystery_box_at === 'number' ? u.last_mystery_box_at : 0,
    weekly_ads_week: typeof u.weekly_ads_week === 'string' ? u.weekly_ads_week : '',
    weekly_ads_count: typeof u.weekly_ads_count === 'number' ? u.weekly_ads_count : 0,
    weekly_coins_earned: typeof u.weekly_coins_earned === 'number' ? u.weekly_coins_earned : 0,
    avatar_id: typeof u.avatar_id === 'string' && u.avatar_id ? u.avatar_id : 'cyber_miner',
    quiz_date: typeof u.quiz_date === 'string' ? u.quiz_date : '',
    quiz_count: typeof u.quiz_count === 'number' ? u.quiz_count : 0,
    quiz_answered_ids: Array.isArray(u.quiz_answered_ids) ? u.quiz_answered_ids : [],
    last_tap_game_at: typeof u.last_tap_game_at === 'number' ? u.last_tap_game_at : 0,
  }));
  const rawAds = Array.isArray(parsed.ads) ? parsed.ads : initial.ads;
  const hydratedAds: DbAd[] = rawAds.map((a) => ({
    ...a,
    boost_expires_at: typeof a.boost_expires_at === 'number' ? a.boost_expires_at : 0,
    is_pinned: Boolean(a.is_pinned),
    daily_views: a.daily_views && typeof a.daily_views === 'object' ? { ...a.daily_views } : {},
    coins_spent_total: typeof a.coins_spent_total === 'number' ? a.coins_spent_total : 0,
  }));
  const rawSessions = Array.isArray(parsed.view_sessions) ? parsed.view_sessions : [];
  const hydratedSessions: DbViewSession[] = rawSessions.map((s) => ({
    ...s,
    ad_clicked: Boolean(s.ad_clicked),
  }));
  const rawRedeemCodes = Array.isArray(parsed.redeem_codes) ? parsed.redeem_codes : [];
  const hydratedRedeemCodes: DbRedeemCode[] = rawRedeemCodes.map((r) => ({
    ...r,
    used_user_ids: Array.isArray(r.used_user_ids) ? r.used_user_ids : [],
    expires_at: typeof r.expires_at === 'number' ? r.expires_at : 0,
  }));
  const rawNotifications = Array.isArray(parsed.notifications) ? parsed.notifications : [];
  const rawTasks = Array.isArray(parsed.special_tasks) ? parsed.special_tasks : [];
  const hydratedTasks: DbSpecialTask[] = rawTasks.map((t) => ({
    ...t,
    completed_user_ids: Array.isArray(t.completed_user_ids) ? t.completed_user_ids : [],
  }));
  const rawPrizeHistory = Array.isArray(parsed.weekly_prize_history)
    ? parsed.weekly_prize_history
    : [];
  const rawRaffles = Array.isArray(parsed.raffles) ? parsed.raffles : [];
  const hydratedRaffles: DbRaffleRound[] = rawRaffles.map((r) => ({
    ...r,
    tickets: Array.isArray(r.tickets) ? r.tickets : [],
    total_tickets: typeof r.total_tickets === 'number' ? r.total_tickets : 0,
  }));

  return {
    counters: { ...initial.counters, ...(parsed.counters || {}) },
    users: hydratedUsers,
    ads: hydratedAds,
    view_sessions: hydratedSessions,
    withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
    payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    redeem_codes: hydratedRedeemCodes,
    notifications: rawNotifications,
    special_tasks: hydratedTasks,
    weekly_prize_history: rawPrizeHistory,
    raffles: hydratedRaffles,
    settings: {
      ...defaultSettings,
      ...(parsed.settings || {}),
      allow_coin_subscription: 'false',
    },
  };
}

// MOCKED — in-memory database store (native better-sqlite3 stripped for AI Studio compatibility)
function loadDatabase(): DatabaseState {
  if (fs.existsSync(legacyJsonFile)) {
    try {
      const raw = fs.readFileSync(legacyJsonFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      return hydrateState(parsed);
    } catch (err) {
      console.warn('[AI Studio] Legacy JSON load failed, using fresh in-memory state:', err);
    }
  }
  return createInitialState();
}

export const store: DatabaseState = loadDatabase();

export function saveDatabase(_state: DatabaseState = store): void {
  // No-op in-memory persistence
}

export function getDatabaseBackupSnapshot(): {
  exportedAt: string;
  engine: 'memory';
  stats: Record<string, number>;
  data: Omit<DatabaseState, 'users'> & { users: Array<Omit<DbUser, 'password_hash'>> };
} {
  const safeUsers = store.users.map((u) => {
    const { password_hash: _ph, ...rest } = u;
    return rest;
  });
  return {
    exportedAt: new Date().toISOString(),
    engine: 'memory',
    stats: {
      users: store.users.length,
      ads: store.ads.length,
      withdrawals: store.withdrawals.length,
      payments: store.payments.length,
      redeem_codes: store.redeem_codes.length,
      special_tasks: store.special_tasks.length,
      raffles: store.raffles.length,
    },
    data: {
      counters: { ...store.counters },
      users: safeUsers,
      ads: store.ads,
      view_sessions: store.view_sessions,
      withdrawals: store.withdrawals,
      payments: store.payments,
      redeem_codes: store.redeem_codes,
      notifications: store.notifications,
      special_tasks: store.special_tasks,
      weekly_prize_history: store.weekly_prize_history,
      raffles: store.raffles,
      settings: { ...store.settings },
    },
  };
}
