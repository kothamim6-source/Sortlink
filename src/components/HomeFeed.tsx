import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Brain,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  ExternalLink,
  Flame,
  Globe,
  Hammer,
  Link2,
  ListChecks,
  Megaphone,
  MonitorPlay,
  MousePointerClick,
  Package,
  Pause,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Target,
  Ticket,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../i18n';
import type {
  AppSettings,
  GamesOverviewResponse,
  HappyHourInfo,
  HourlyClickStats,
  PublicAd,
  SpecialTaskItem,
  UserProfile,
} from '../types';
import { ArcadeModal, type ArcadeTab } from './ArcadeModal';
import { SpinWheelModal } from './SpinWheelModal';

interface HomeFeedProps {
  user: UserProfile | null;
  myLinksCount: number;
  settings: AppSettings;
  onRequireAuth: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onNavigate: (tab: 'home' | 'leaderboard' | 'profile' | 'wallet' | 'admin') => void;
  onOpenSubscribe: () => void;
  onNotify?: (type: 'success' | 'warning' | 'error', text: string) => void;
}

interface ActiveViewState {
  ad: PublicAd;
  sessionId: string;
  secondsLeft: number;
  totalSeconds: number;
  endTimeMs: number;
  requireAdClick: boolean;
  adClicked: boolean;
  status: 'viewing' | 'awaiting_click' | 'claiming' | 'completed' | 'error';
  message?: string;
}

function playCompletionChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore audio context restrictions
  }
}

function MiningRobotIcon({
  active = false,
  className = 'w-6 h-6',
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Side Robot Bolts */}
      <rect
        x="3.5"
        y="16.5"
        width="3.5"
        height="6.5"
        rx="1.4"
        fill="#94A3B8"
        stroke="#0F172A"
        strokeWidth="1.5"
      />
      <rect
        x="25"
        y="16.5"
        width="3.5"
        height="6.5"
        rx="1.4"
        fill="#94A3B8"
        stroke="#0F172A"
        strokeWidth="1.5"
      />
      {/* Metallic Robot Head */}
      <rect
        x="7"
        y="14"
        width="18"
        height="14"
        rx="3.5"
        fill="#F8FAFC"
        stroke="#0F172A"
        strokeWidth="1.7"
      />
      {/* Gold Mining Helmet */}
      <path
        d="M7 13C7 7.8 11 4.5 16 4.5C21 4.5 25 7.8 25 13H7Z"
        fill="#FBBF24"
        stroke="#0F172A"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <rect
        x="5"
        y="11.8"
        width="22"
        height="3.2"
        rx="1.5"
        fill="#F59E0B"
        stroke="#0F172A"
        strokeWidth="1.5"
      />
      {/* Helmet Headlamp */}
      <circle
        cx="16"
        cy="8.8"
        r="2.8"
        fill={active ? '#FEF9C3' : '#FEF08A'}
        stroke="#0F172A"
        strokeWidth="1.4"
      />
      {active && (
        <circle cx="16" cy="8.8" r="1.2" fill="#22C55E" />
      )}
      {/* Dark HUD Visor */}
      <rect x="9.5" y="16.8" width="13" height="6" rx="2" fill="#0F172A" />
      {/* Glowing Visor Eyes */}
      <circle cx="13" cy="19.8" r="1.5" fill={active ? '#4ADE80' : '#38BDF8'} />
      <circle cx="19" cy="19.8" r="1.5" fill={active ? '#4ADE80' : '#38BDF8'} />
      {/* Vent Grille */}
      <line
        x1="12.5"
        y1="25.2"
        x2="19.5"
        y2="25.2"
        stroke="#475569"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HomeFeed({
  user,
  myLinksCount,
  settings,
  onRequireAuth,
  onUserUpdated,
  onNavigate,
  onOpenSubscribe,
  onNotify,
}: HomeFeedProps) {
  const { t, lang, L } = useLanguage();
  const [ads, setAds] = useState<PublicAd[]>([]);
  const [hourlyStats, setHourlyStats] = useState<HourlyClickStats>({
    clicksCount: 0,
    maxClicks: Number.parseInt(settings.hourly_max_clicks, 10) || 15,
    nextSlotSeconds: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [durationFilter, setDurationFilter] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [activeView, setActiveView] = useState<ActiveViewState | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rewardNotice, setRewardNotice] = useState<string | null>(null);
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [missionLoading, setMissionLoading] = useState(false);
  const [redeemInput, setRedeemInput] = useState('');
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [autoPlayActive, setAutoPlayActive] = useState(false);
  const [autoEarnedCoins, setAutoEarnedCoins] = useState(0);
  const [spinModalOpen, setSpinModalOpen] = useState(false);
  const [boxLoading, setBoxLoading] = useState(false);
  const [tasks, setTasks] = useState<SpecialTaskItem[]>([]);
  const [startedTaskReadyAt, setStartedTaskReadyAt] = useState<Record<number, number>>({});
  const [claimingTaskId, setClaimingTaskId] = useState<number | null>(null);
  const [happyHour, setHappyHour] = useState<HappyHourInfo | null>(null);
  const [gamesSummary, setGamesSummary] = useState<GamesOverviewResponse | null>(null);
  const [arcadeOpen, setArcadeOpen] = useState(false);
  const [arcadeTab, setArcadeTab] = useState<ArcadeTab>('raffle');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeViewRef = useRef<ActiveViewState | null>(null);
  activeViewRef.current = activeView;
  const autoPlayRef = useRef(false);
  autoPlayRef.current = autoPlayActive;
  const claimingSessionRef = useRef<string | null>(null);
  const adsRef = useRef<PublicAd[]>([]);
  adsRef.current = ads;
  const autoPlayTimerRef = useRef<number | null>(null);
  const defaultTitleRef = useRef<string>(
    typeof document !== 'undefined' && document.title
      ? document.title
      : '19-20 Ad mining — এড দেখুন, কয়েন আয় করুন ও বিকাশ/নগদে উইথড্র নিন'
  );

  const minOwnerCost = Math.min(
    Number.parseInt(settings.cost_10s_coins, 10) || 5,
    Number.parseInt(settings.cost_15s_coins, 10) || 8,
    Number.parseInt(settings.cost_20s_coins, 10) || 12,
    Number.parseInt(settings.cost_30s_coins, 10) || 18,
    Number.parseInt(settings.cost_45s_coins, 10) || 25,
    Number.parseInt(settings.cost_60s_coins, 10) || 35
  );
  const coinsPer10Bdt = Number.parseInt(settings.coins_per_10_bdt, 10) || 100;
  const dailyCheckinCoins = Number.parseInt(settings.daily_checkin_coins, 10) || 20;
  const missionTargetAds = Number.parseInt(settings.daily_mission_target_ads, 10) || 20;
  const missionRewardCoins = Number.parseInt(settings.daily_mission_reward_coins, 10) || 100;
  const cooldownMinutes = Number.parseInt(settings.ad_cooldown_minutes, 10) || 60;
  const isAutoSubscribed = Boolean(user && user.auto_play_expires_at > Date.now());
  const bronzeFeeFallback = Number.parseFloat(settings.vip_bronze_fee_pct) || 5;
  const userVip = user?.vip ?? {
    tier: 'bronze' as const,
    label: 'Bronze',
    bonusPercent: 0,
    withdrawFeePercent: bronzeFeeFallback,
    nextTierLabel: 'Silver',
    nextTargetAds: Number.parseInt(settings.vip_silver_ads, 10) || 50,
    nextTargetRefs: Number.parseInt(settings.vip_silver_refs, 10) || 3,
  };

  const loadAds = useCallback(async () => {
    try {
      const [adsRes, tasksRes, gamesRes] = await Promise.all([
        api.getAds(),
        api.getTasks().catch(() => ({ tasks: [] as SpecialTaskItem[] })),
        api.getGamesOverview().catch(() => null),
      ]);
      setAds(Array.isArray(adsRes?.ads) ? adsRes.ads : []);
      if (adsRes?.hourlyStats) {
        setHourlyStats(adsRes.hourlyStats);
      }
      setHappyHour(adsRes?.happyHour ?? null);
      setTasks(Array.isArray(tasksRes?.tasks) ? tasksRes.tasks : []);
      setGamesSummary(gamesRes ?? null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : L('এড লোড করা যায়নি।', 'Failed to load ads.', 'विज्ञापन लोड नहीं हो सके।')
      );
    } finally {
      setLoading(false);
    }
  }, [L]);

  useEffect(() => {
    void loadAds();
  }, [loadAds, user?.id]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearInterval(id);
      if (autoPlayTimerRef.current) {
        window.clearTimeout(autoPlayTimerRef.current);
        autoPlayTimerRef.current = null;
      }
    };
  }, []);

  const startViewingAd = useCallback(
    async (ad: PublicAd) => {
      if (!user) {
        onRequireAuth();
        return;
      }
      if (ad.is_own) {
        setActionError(
          L(
            'নিজের লিংকে ক্লিক করে কয়েন নেওয়া যাবে না।',
            'You cannot earn coins from your own link.',
            'आप अपने ही लिंक पर क्लिक करके कॉइन्स नहीं कमा सकते।'
          )
        );
        return;
      }
      setActionError(null);
      try {
        const session = await api.startAdView(ad.id);
        claimingSessionRef.current = null;
        setActiveView({
          ad,
          sessionId: session.sessionId,
          secondsLeft: session.durationSeconds,
          totalSeconds: session.durationSeconds,
          endTimeMs: Date.now() + session.durationSeconds * 1000,
          requireAdClick: session.requireAdClick,
          adClicked: false,
          status: 'viewing',
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : L('এড চালু করা যায়নি।', 'Could not start ad.', 'विज्ञापन शुरू नहीं हो सका।');
        setActionError(msg);
        if (autoPlayRef.current) {
          setAutoPlayActive(false);
        }
      }
    },
    [L, user, onRequireAuth]
  );

  const pickNextPlayableAd = useCallback((excludeAdId?: number): PublicAd | null => {
    const candidates = adsRef.current.filter(
      (a) => !a.is_own && !a.cooldown_active && a.id !== excludeAdId
    );
    return candidates.length > 0 ? candidates[0] : null;
  }, []);

  const completeCurrentAd = useCallback(
    async (view: ActiveViewState, clickedOverride?: boolean) => {
      if (claimingSessionRef.current === view.sessionId) return;
      claimingSessionRef.current = view.sessionId;
      setActiveView((prev) =>
        prev && prev.sessionId === view.sessionId
          ? { ...prev, secondsLeft: 0, status: 'claiming' }
          : prev
      );

      try {
        const res = await api.completeAdView(view.ad.id, {
          sessionId: view.sessionId,
          adClicked: clickedOverride ?? view.adClicked,
          isAutoPlay: autoPlayRef.current,
        });
        const prevTier = user?.vip?.tier;
        onUserUpdated(res.user);
        if (res.user.vip?.tier && prevTier && res.user.vip.tier !== prevTier) {
          void loadAds();
        }
        if (res.hourlyStats) {
          setHourlyStats(res.hourlyStats);
        }
        setAds((prev) =>
          prev.map((item) =>
            item.id === view.ad.id
              ? {
                  ...item,
                  views_count: item.views_count + 1,
                  cooldown_active: true,
                  cooldown_remaining_seconds: cooldownMinutes * 60,
                }
              : item
          )
        );
        const earnedMsg = L(
          `+${res.coinsEarned} কয়েন আপনার একাউন্টে যোগ হয়েছে!`,
          `+${res.coinsEarned} coins added to your account!`,
          `+${res.coinsEarned} कॉइन्स आपके अकाउंट में जुड़ गए!`
        );
        setActiveView((prev) =>
          prev && prev.sessionId === view.sessionId
            ? {
                ...prev,
                secondsLeft: 0,
                adClicked: clickedOverride ?? prev.adClicked,
                status: 'completed',
                message: earnedMsg,
              }
            : prev
        );
        onNotify?.('success', earnedMsg);

        // Gently notify & bring focus back when ad time ends (especially helpful if user clicked into ad tab)
        playCompletionChime();
        try {
          window.focus();
        } catch {
          // Ignore focus restrictions
        }

        if (autoPlayRef.current) {
          setAutoEarnedCoins((prev) => prev + res.coinsEarned);
          if (autoPlayTimerRef.current) {
            window.clearTimeout(autoPlayTimerRef.current);
          }
          autoPlayTimerRef.current = window.setTimeout(() => {
            autoPlayTimerRef.current = null;
            if (!autoPlayRef.current) return;
            const nextAd = pickNextPlayableAd(view.ad.id);
            if (nextAd) {
              void startViewingAd(nextAd);
            } else {
              setAutoPlayActive(false);
              setActionError(
                L(
                  'সব available এড দেখা শেষ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
                  'All available ads have been viewed. Please try again later.',
                  'सभी उपलब्ध विज्ञापन देखे जा चुके हैं। कृपया कुछ देर बाद प्रयास करें।'
                )
              );
            }
          }, 1200);
        }
      } catch (err) {
        claimingSessionRef.current = null;
        setActiveView((prev) =>
          prev && prev.sessionId === view.sessionId
            ? {
                ...prev,
                status: 'error',
                message:
                  err instanceof Error
                    ? err.message
                    : L('কয়েন যোগ করা যায়নি।', 'Failed to add coins.', 'कॉइन्स जोड़े नहीं जा सके।'),
              }
            : prev
        );
        setAutoPlayActive(false);
      }
    },
    [L, cooldownMinutes, loadAds, onNotify, onUserUpdated, pickNextPlayableAd, startViewingAd, user?.vip?.tier]
  );

  const handleAdClicked = useCallback(() => {
    const current = activeViewRef.current;
    if (!current) return;
    if (!current.adClicked) {
      void api.markAdClicked(current.ad.id, current.sessionId).catch(() => {});
    }
    const updated: ActiveViewState = { ...current, adClicked: true };
    setActiveView(updated);

    if (current.status === 'awaiting_click') {
      void completeCurrentAd(updated, true);
    }
  }, [completeCurrentAd]);

  // Update browser tab title with live countdown so user can track time even from another tab
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (activeView && activeView.status === 'viewing') {
      document.title = `⏱ ${activeView.secondsLeft}s | 19-20 Ad mining`;
    } else if (activeView && activeView.status === 'awaiting_click') {
      document.title = L(
        '👆 এডে ক্লিক করুন | 19-20 Ad mining',
        '👆 Click Ad | 19-20 Ad mining',
        '👆 विज्ञापन पर क्लिक करें | 19-20 Ad mining'
      );
    } else {
      document.title = defaultTitleRef.current;
    }
  }, [L, activeView?.status, activeView?.secondsLeft]);

  // Wall-clock countdown effect (works accurately even when user visits another tab)
  useEffect(() => {
    if (!activeView || activeView.status !== 'viewing') return;

    const syncRemaining = () => {
      const current = activeViewRef.current;
      if (!current || current.status !== 'viewing') return;
      const remaining = Math.max(0, Math.ceil((current.endTimeMs - Date.now()) / 1000));

      if (remaining <= 0) {
        if (current.requireAdClick && !autoPlayRef.current && !current.adClicked) {
          setActiveView((prev) =>
            prev && prev.sessionId === current.sessionId
              ? {
                  ...prev,
                  secondsLeft: 0,
                  status: 'awaiting_click',
                  message: t('ad_awaiting_click'),
                }
              : prev
          );
          playCompletionChime();
          try {
            window.focus();
          } catch {
            // Ignore focus restrictions
          }
        } else {
          void completeCurrentAd(current);
        }
      } else if (remaining !== current.secondsLeft) {
        setActiveView((prev) =>
          prev && prev.sessionId === current.sessionId ? { ...prev, secondsLeft: remaining } : prev
        );
      }
    };

    const timer = window.setInterval(syncRemaining, 350);
    document.addEventListener('visibilitychange', syncRemaining);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncRemaining);
    };
  }, [activeView?.sessionId, activeView?.status, completeCurrentAd]);

  const handleToggleAutoPlay = () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (settings.auto_play_enabled !== 'true') {
      setActionError(
        L(
          'অটো-প্লে সাবস্ক্রিপশন সিস্টেম বর্তমানে অ্যাডমিন কর্তৃক বন্ধ রয়েছে।',
          'Auto-Play subscription is currently disabled by Admin.',
          'ऑटो-प्ले सब्सक्रिप्शन अभी एडमिन द्वारा बंद है।'
        )
      );
      return;
    }
    if (!isAutoSubscribed) {
      onOpenSubscribe();
      return;
    }
    if (autoPlayActive) {
      setAutoPlayActive(false);
      return;
    }

    const firstAd = pickNextPlayableAd();
    if (!firstAd) {
      setActionError(
        L(
          'এই মুহূর্তে অটো-প্লে করার মতো কোনো নতুন এড নেই।',
          'No new ads available for Auto-Play right now.',
          'अभी ऑटो-प्ले के लिए कोई नया विज्ञापन उपलब्ध नहीं है।'
        )
      );
      return;
    }
    setAutoEarnedCoins(0);
    setAutoPlayActive(true);
    void startViewingAd(firstAd);
  };

  const handleDailyCheckin = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setActionError(null);
    setRewardNotice(null);
    setCheckinLoading(true);
    try {
      const res = await api.dailyCheckin();
      onUserUpdated(res.user);
      const msg = L(
        `ডেইলি চেক-ইন সফল! +${res.coinsAwarded} কয়েন যোগ হয়েছে (স্ট্রিক: ${res.streak} দিন)।`,
        `Daily check-in successful! +${res.coinsAwarded} coins added (${res.streak}d streak).`,
        `डेली चेक-इन सफल! +${res.coinsAwarded} कॉइन्स जुड़े (स्ट्रीक: ${res.streak} दिन)।`
      );
      setRewardNotice(msg);
      onNotify?.('success', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('চেক-ইন সম্পন্ন করা যায়নি।', 'Check-in failed.', 'चेक-इन पूरा नहीं हो सका।');
      setActionError(msg);
      onNotify?.('error', msg);
    } finally {
      setCheckinLoading(false);
    }
  };

  const handleClaimMission = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setActionError(null);
    setRewardNotice(null);
    setMissionLoading(true);
    try {
      const res = await api.claimDailyMission();
      onUserUpdated(res.user);
      const msg = L(
        `ডেইলি মিশন সম্পন্ন! +${res.coinsAwarded} বোনাস কয়েন যোগ হয়েছে।`,
        `Daily mission completed! +${res.coinsAwarded} bonus coins added.`,
        `डेली मिशन पूरा! +${res.coinsAwarded} बोनस कॉइन्स जोड़े गए।`
      );
      setRewardNotice(msg);
      onNotify?.('success', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L(
              'মিশন বোনাস ক্লেইম করা যায়নি।',
              'Failed to claim mission bonus.',
              'मिशन बोनस क्लेम नहीं हो सका।'
            );
      setActionError(msg);
      onNotify?.('error', msg);
    } finally {
      setMissionLoading(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const clean = redeemInput.trim().toUpperCase();
    if (!clean) return;
    setActionError(null);
    setRewardNotice(null);
    setRedeemLoading(true);
    try {
      const res = await api.redeemCode(clean);
      onUserUpdated(res.user);
      setRedeemInput('');
      const msg = t('redeem_success', { code: res.code, coins: res.coinsAwarded });
      setRewardNotice(msg);
      onNotify?.('success', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Redeem failed';
      setActionError(msg);
      onNotify?.('error', msg);
    } finally {
      setRedeemLoading(false);
    }
  };

  const handleOpenMysteryBox = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setActionError(null);
    setRewardNotice(null);
    setBoxLoading(true);
    try {
      const res = await api.openMysteryBox();
      onUserUpdated(res.user);
      playCompletionChime();
      const msg = L(
        `মাইনিং ট্রেজার বক্স খুলে +${res.coinsAwarded} বোনাস কয়েন পেয়েছেন!`,
        `Opened Mystery Box and won +${res.coinsAwarded} bonus coins!`,
        `ट्रेज़र बॉक्स खोलकर +${res.coinsAwarded} बोनस कॉइन्स जीते!`
      );
      setRewardNotice(msg);
      onNotify?.('success', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('বক্স খোলা যায়নি।', 'Failed to open box.', 'बॉक्स नहीं खुल सका।');
      setActionError(msg);
      onNotify?.('error', msg);
    } finally {
      setBoxLoading(false);
    }
  };

  const handleStartTask = (task: SpecialTaskItem) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (task.completed) return;
    setStartedTaskReadyAt((prev) => ({
      ...prev,
      [task.id]: Date.now() + 5000,
    }));
    void api.startTask(task.id).catch(() => {
      // ignore if already started
    });
  };

  const handleClaimTask = async (task: SpecialTaskItem) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setActionError(null);
    setRewardNotice(null);
    setClaimingTaskId(task.id);
    try {
      const res = await api.claimTask(task.id);
      onUserUpdated(res.user);
      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id
            ? { ...item, completed: true, total_completed: item.total_completed + 1 }
            : item
        )
      );
      playCompletionChime();
      const msg = L(
        `"${task.title}" টাস্ক সম্পন্ন করে +${res.coinsAwarded} কয়েন পেয়েছেন!`,
        `Completed "${task.title}" task and earned +${res.coinsAwarded} coins!`,
        `"${task.title}" टास्क पूरा करके +${res.coinsAwarded} कॉइन्स कमाए!`
      );
      setRewardNotice(msg);
      onNotify?.('success', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('টাস্ক রিওয়ার্ড দাবি করা যায়নি।', 'Could not claim task reward.', 'टास्क रिवॉर्ड क्लेम नहीं हो सका।');
      setActionError(msg);
      onNotify?.('error', msg);
    } finally {
      setClaimingTaskId(null);
    }
  };

  const filteredAds = useMemo(() => {
    return ads.filter((ad) => {
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matches =
          ad.code.toLowerCase().includes(q) ||
          ad.domain.toLowerCase().includes(q) ||
          ad.title.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (durationFilter === 'short') return ad.duration_seconds <= 15;
      if (durationFilter === 'medium') return ad.duration_seconds > 15 && ad.duration_seconds <= 30;
      if (durationFilter === 'long') return ad.duration_seconds > 30;
      return true;
    });
  }, [ads, searchQuery, durationFilter]);

  const bdtEstimate = user ? ((user.coins / coinsPer10Bdt) * 10).toFixed(1) : '0.0';
  const liveHappyEndsAt = Math.max(
    happyHour?.active ? happyHour.endsAt : 0,
    Number.parseInt(settings.happy_hour_ends_at || '0', 10) || 0
  );
  const liveHappyMultiplier =
    happyHour?.active && happyHour.endsAt > nowMs
      ? happyHour.multiplier
      : Math.max(1, Number.parseFloat(settings.happy_hour_multiplier || '1') || 1);
  const isHappyHourLive = liveHappyEndsAt > nowMs && liveHappyMultiplier > 1;
  const happyRemSec = isHappyHourLive ? Math.max(0, Math.ceil((liveHappyEndsAt - nowMs) / 1000)) : 0;
  const happyH = Math.floor(happyRemSec / 3600);
  const happyM = Math.floor((happyRemSec % 3600) / 60);
  const happyS = happyRemSec % 60;
  const happyCountdown = `${String(happyH).padStart(2, '0')}:${String(happyM).padStart(2, '0')}:${String(happyS).padStart(2, '0')}`;

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* Happy Hour 2x Bonus Live Countdown Banner */}
      {isHappyHourLive && (
        <div className="rounded-2xl bg-gradient-to-r from-[#3D2806] via-[#513209] to-[#233912] border-2 border-[#FBBF24] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2.5 text-sm font-extrabold text-white">
            <div className="w-8 h-8 rounded-xl bg-[#F59E0B] text-[#0F172A] flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 fill-[#0F172A]" />
            </div>
            <span>
              {L('হ্যাপি আওয়ার', 'Happy Hour', 'हैप्पी आवर')}{' '}
              <strong className="text-[#FDE047] font-mono-num">{liveHappyMultiplier}x</strong>{' '}
              {L(
                'বোনাস চলছে! সব এডে এখন বাড়তি কয়েন পাবেন!',
                'Bonus Live! Earn extra coins on every ad!',
                'बोनस चालू है! हर विज्ञापन पर अतिरिक्त कॉइन्स पाएं!'
              )}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1526] border border-[#FBBF24]/60 text-xs font-extrabold text-[#FDE047] font-mono-num">
            <Clock className="w-3.5 h-3.5" />
            {L('বাকি', 'Left', 'शेष')} {happyCountdown}
          </span>
        </div>
      )}

      {/* Live Admin Broadcast Notice Banner */}
      {settings.site_notice_text?.trim() && (
        <div className="rounded-2xl bg-gradient-to-r from-[#172C59] via-[#1C3263] to-[#172C59] border-2 border-[#38BDF8]/65 px-4 py-3 flex items-center gap-2.5 text-sm font-bold text-white shadow-lg">
          <Megaphone className="w-5 h-5 text-[#38BDF8] shrink-0" />
          <span className="leading-snug">{settings.site_notice_text.trim()}</span>
        </div>
      )}

      {/* Top Notice Banner */}
      <div className="rounded-2xl bg-[#2A1D09] border-2 border-[#D97706]/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm font-bold text-[#FEF3C7]">
          <Megaphone className="w-4 h-4 text-[#FBBF24] shrink-0" />
          <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
          <span>
            {user && myLinksCount < 5
              ? t('home_notice_need_links', { count: myLinksCount })
              : t('home_notice_default')}
          </span>
        </div>
        {user && myLinksCount < 5 && (
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="game-btn game-btn-gold h-9 px-3.5 text-xs whitespace-nowrap"
          >
            {t('home_add_link_arrow')}
          </button>
        )}
      </div>

      {/* Zero-Coin Warning when user's coins run out */}
      {user && user.coins < minOwnerCost && (
        <div className="rounded-2xl bg-[#4C1118] border-2 border-[#EF4444] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-red-100">
            <span className="font-extrabold text-white">{t('home_zero_coin_title')}</span>{' '}
            {t('home_zero_coin_desc', { min: minOwnerCost })}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="game-btn game-btn-gold h-10 px-4 text-xs whitespace-nowrap"
          >
            {t('home_recharge_btn')}
          </button>
        </div>
      )}

      {/* Main Desktop 2-Column Split / Mobile Stacked */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Main Column: Player HUD + Ad Feed */}
        <div className="lg:col-span-8 space-y-4">
          {/* Tactile Game Player HUD Banner */}
          <div className="game-panel bg-gradient-to-br from-[#162D34] via-[#18243E] to-[#1D2C50] p-4 sm:p-5">
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center">
              <div className="game-subpanel p-3">
                <p className="text-xs sm:text-sm text-[#CBD5E1] font-bold">{t('hero_viewed')}</p>
                <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#FBBF24] font-mono-num">
                  {user ? user.total_ads_viewed : 0}
                </p>
              </div>
              <div className="game-subpanel p-3">
                <p className="text-xs sm:text-sm text-[#CBD5E1] font-bold">{t('hero_earned_views')}</p>
                <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-white font-mono-num">
                  {user ? user.total_views_received : 0}
                </p>
              </div>
              <div className="game-subpanel p-3">
                <p className="text-xs sm:text-sm text-[#CBD5E1] font-bold">{t('hero_available_coins')}</p>
                <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#4ADE80] font-mono-num">
                  {user ? user.coins : 0}
                </p>
                <p className="text-xs text-[#A7F3D0] font-mono-num font-semibold">≈ ৳{bdtEstimate} BDT</p>
              </div>
            </div>

            {user && (
              <div className="mt-3.5 pt-3 border-t border-[#2B3E66] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-white font-semibold">
                  {user.miner_level && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B]/50 bg-[#3D2B07] px-2 py-0.5 text-[11px] font-extrabold text-[#FBBF24] font-mono-num">
                      Lv.{user.miner_level.level} · {user.miner_level.title}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#FBBF24] shrink-0" />
                    <span>
                      {t('vip_level_prefix')}{' '}
                      <strong className="text-[#FBBF24]">{userVip.label}</strong>
                      {userVip.bonusPercent > 0 ? (
                        <span className="text-[#4ADE80] font-mono-num">
                          {' '}
                          {t('vip_bonus_per_ad', { pct: userVip.bonusPercent })}
                        </span>
                      ) : (
                        <span className="text-[#CBD5E1]"> {t('vip_unlock_hint')}</span>
                      )}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="game-btn game-btn-slate h-8 px-3 text-xs font-mono-num"
                >
                  {t('vip_withdraw_fee_detail', { pct: userVip.withdrawFeePercent })}
                </button>
              </div>
            )}
          </div>

          {/* Hourly Click Quota + Daily Check-in & Mission Quests */}
          {user && (
            <div className="game-panel p-4 space-y-3">
              {hourlyStats.maxClicks > 0 && (
                <div className="rounded-xl bg-[#0F2F23] border border-[#22C55E]/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#DCFCE7]">
                    <MousePointerClick className="w-4 h-4 text-[#4ADE80]" />
                    <span>
                      {t('hourly_click_label')}{' '}
                      <strong className="font-mono-num text-[#FBBF24]">
                        {hourlyStats.clicksCount} / {hourlyStats.maxClicks}
                      </strong>
                    </span>
                  </div>
                  {hourlyStats.clicksCount >= hourlyStats.maxClicks && hourlyStats.nextSlotSeconds > 0 ? (
                    <span className="text-xs font-bold text-[#FBBF24] font-mono-num">
                      {t('hourly_click_limit_wait', {
                        min: Math.max(1, Math.ceil(hourlyStats.nextSlotSeconds / 60)),
                      })}
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-[#6EE7B7] font-mono-num">
                      {t('hourly_click_remaining', {
                        count: Math.max(0, hourlyStats.maxClicks - hourlyStats.clicksCount),
                      })}
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Daily Check-in */}
                <div className="game-subpanel p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white">
                      <CalendarCheck2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
                      <span>{t('checkin_title')}</span>
                      <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#FBBF24] font-mono-num">
                        <Flame className="w-3.5 h-3.5" />
                        {t('checkin_streak', { days: user.checkin_streak })}
                      </span>
                    </div>
                    <p className="text-xs text-[#CBD5E1] mt-0.5 font-mono-num">
                      {t('checkin_daily_free', { coins: dailyCheckinCoins })}
                    </p>
                  </div>
                  {user.today_date && user.last_checkin_date === user.today_date ? (
                    <span className="px-3 py-2 rounded-xl bg-[#0F3F23] border border-[#22C55E]/50 text-[#6EE7B7] text-xs font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t('checkin_claimed')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={checkinLoading}
                      onClick={() => void handleDailyCheckin()}
                      className="game-btn game-btn-green h-10 px-4 text-xs shrink-0 whitespace-nowrap"
                    >
                      {checkinLoading ? '...' : t('checkin_claim_btn', { coins: dailyCheckinCoins })}
                    </button>
                  )}
                </div>

                {/* Daily Mission */}
                <div className="game-subpanel p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-white">
                      <span className="inline-flex items-center gap-1.5">
                        <Target className="w-4 h-4 text-[#FBBF24] shrink-0" />
                        {t('mission_title')}
                      </span>
                      <span className="font-mono-num text-[#6EE7B7]">
                        {t('mission_progress', {
                          done: Math.min(user.daily_ads_count, missionTargetAds),
                          target: missionTargetAds,
                        })}
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full rounded-full bg-[#090F1D] border border-[#2A3C61] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#22C55E] to-[#FBBF24] transition-all duration-500"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((user.daily_ads_count / Math.max(1, missionTargetAds)) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                  {user.daily_mission_claimed ? (
                    <span className="px-3 py-2 rounded-xl bg-[#0F3F23] border border-[#22C55E]/50 text-[#6EE7B7] text-xs font-bold shrink-0 whitespace-nowrap">
                      {t('mission_done')}
                    </span>
                  ) : user.daily_ads_count >= missionTargetAds ? (
                    <button
                      type="button"
                      disabled={missionLoading}
                      onClick={() => void handleClaimMission()}
                      className="game-btn game-btn-gold h-10 px-3.5 text-xs shrink-0 whitespace-nowrap"
                    >
                      {missionLoading ? '...' : t('checkin_claim_btn', { coins: missionRewardCoins })}
                    </button>
                  ) : (
                    <span className="text-xs font-extrabold text-[#FBBF24] font-mono-num shrink-0 whitespace-nowrap">
                      +{missionRewardCoins} {t('coins_unit')}
                    </span>
                  )}
                </div>
              </div>

              {/* Lucky Spin & Hourly Mystery Box Row */}
              {(settings.spin_enabled !== 'false' || settings.mystery_box_enabled !== 'false') && (
                <div
                  className={`grid grid-cols-1 ${
                    settings.spin_enabled !== 'false' && settings.mystery_box_enabled !== 'false'
                      ? 'sm:grid-cols-2'
                      : ''
                  } gap-3.5`}
                >
                  {settings.spin_enabled !== 'false' && (
                    <div className="game-subpanel p-3.5 flex flex-wrap items-center justify-between gap-3 border border-[#F59E0B]/40 bg-gradient-to-r from-[#242017] via-[#1C2336] to-[#162138]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#3D2B07] border-2 border-[#F59E0B] text-[#FBBF24] flex items-center justify-center shrink-0">
                          <Sparkles className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-extrabold text-white">
                              {L('লাকি স্পিন হুইল', 'Lucky Spin Wheel', 'लकी स्पिन व्हील')}
                            </span>
                            <span className="text-[11px] font-extrabold text-[#FCD34D] font-mono-num">
                              · {user.spin_tickets ?? 0}{' '}
                              {L('টিকিট', 'tickets', 'टिकट')}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#CBD5E1] mt-0.5 font-mono-num">
                            {L('পরবর্তী ফ্রি স্পিন:', 'Next free spin:', 'अगला फ्री स्पिन:')}{' '}
                            {user.spin_ads_progress ?? 0}/
                            {Math.max(1, Number.parseInt(settings.spin_ads_per_ticket, 10) || 10)}{' '}
                            {L('এড', 'ads', 'विज्ञापन')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSpinModalOpen(true)}
                        className="game-btn game-btn-gold h-10 px-4 text-xs font-extrabold whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="w-4 h-4" />
                        {L('স্পিন করুন', 'Spin Now', 'स्पिन करें')}
                      </button>
                    </div>
                  )}

                  {settings.mystery_box_enabled !== 'false' &&
                    (() => {
                      const boxCooldownMins = Math.max(
                        1,
                        Number.parseInt(settings.mystery_box_cooldown_minutes, 10) || 120
                      );
                      const boxCooldownMs = boxCooldownMins * 60 * 1000;
                      const lastOpened = user.last_mystery_box_at ?? 0;
                      const remainingMs =
                        lastOpened > 0 ? Math.max(0, lastOpened + boxCooldownMs - nowMs) : 0;
                      const boxReady = remainingMs <= 0;
                      const remTotalSec = Math.ceil(remainingMs / 1000);
                      const remH = Math.floor(remTotalSec / 3600);
                      const remM = Math.floor((remTotalSec % 3600) / 60);
                      const remS = remTotalSec % 60;
                      const countdownLabel =
                        remH > 0
                          ? `${String(remH).padStart(2, '0')}:${String(remM).padStart(2, '0')}:${String(remS).padStart(2, '0')}`
                          : `${String(remM).padStart(2, '0')}:${String(remS).padStart(2, '0')}`;
                      const minC = Number.parseInt(settings.mystery_box_min_coins, 10) || 5;
                      const maxC = Number.parseInt(settings.mystery_box_max_coins, 10) || 30;

                      return (
                        <div className="game-subpanel p-3.5 flex flex-wrap items-center justify-between gap-3 border border-[#38BDF8]/40 bg-gradient-to-r from-[#13263E] via-[#182640] to-[#162138]">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#0C2B48] border-2 border-[#38BDF8] text-[#38BDF8] flex items-center justify-center shrink-0">
                              <Package className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs sm:text-sm font-extrabold text-white block">
                                {L('মাইনিং ট্রেজার বক্স', 'Mining Treasure Box', 'माइनिंग ट्रेज़र बॉक्स')}
                              </span>
                              <p className="text-[11px] text-[#CBD5E1] mt-0.5 font-mono-num">
                                {L('ফ্রি বোনাস:', 'Free bonus:', 'मुफ़्त बोनस:')} {minC}–{maxC} {t('coins_unit')}
                              </p>
                            </div>
                          </div>
                          {boxReady ? (
                            <button
                              type="button"
                              disabled={boxLoading}
                              onClick={() => void handleOpenMysteryBox()}
                              className="game-btn game-btn-blue h-10 px-4 text-xs font-extrabold whitespace-nowrap shrink-0"
                            >
                              <Package className="w-4 h-4" />
                              {boxLoading
                                ? L('খুলছে...', 'Opening...', 'खुल रहा है...')
                                : L('বক্স খুলুন', 'Open Box', 'बॉक्स खोलें')}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D1526] border border-[#2B3E66] text-xs font-bold text-[#93C5FD] font-mono-num whitespace-nowrap shrink-0">
                              <Clock className="w-3.5 h-3.5" />
                              {countdownLabel}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                </div>
              )}
            </div>
          )}

          {/* Coin Raffle Jackpot & Daily Quiz / Tap Miner Arcade Row */}
          {(settings.raffle_enabled !== 'false' ||
            settings.quiz_enabled !== 'false' ||
            settings.tap_game_enabled !== 'false') && (
            <div className="game-panel p-4">
              <div
                className={`grid grid-cols-1 ${
                  settings.raffle_enabled !== 'false' &&
                  (settings.quiz_enabled !== 'false' || settings.tap_game_enabled !== 'false')
                    ? 'sm:grid-cols-2'
                    : ''
                } gap-3.5`}
              >
                {settings.raffle_enabled !== 'false' && (
                  <div className="game-subpanel p-3.5 flex flex-wrap items-center justify-between gap-3 border border-[#F59E0B]/45 bg-gradient-to-r from-[#2A1E0A] via-[#1B2337] to-[#162138]">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#3D2B07] border-2 border-[#F59E0B] text-[#FBBF24] flex items-center justify-center shrink-0">
                        <Crown className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-extrabold text-white">
                            {L('র‍্যাফেল জ্যাকপট ড্র', 'Raffle Jackpot Draw', 'रैफ़ल जैकपॉट ड्रॉ')}
                          </span>
                          <span className="text-[11px] font-extrabold text-[#FCD34D] font-mono-num">
                            · {L('পুল', 'Pool', 'पूल')}{' '}
                            {gamesSummary?.raffle?.activeRound?.jackpot_pool ??
                              (Number.parseInt(settings.raffle_base_pool, 10) || 100)}{' '}
                            {t('coins_unit')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#CBD5E1] mt-0.5 font-mono-num">
                          {L('টিকিট:', 'Ticket:', 'टिकट:')}{' '}
                          {gamesSummary?.raffle?.activeRound?.ticket_cost ??
                            (Number.parseInt(settings.raffle_ticket_cost, 10) || 20)}{' '}
                          {t('coins_unit')} · {L('আপনার:', 'Yours:', 'आपके:')}{' '}
                          {gamesSummary?.raffle?.activeRound?.my_tickets ?? 0}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setArcadeTab('raffle');
                        setArcadeOpen(true);
                      }}
                      className="game-btn game-btn-gold h-10 px-4 text-xs font-extrabold whitespace-nowrap shrink-0"
                    >
                      <Ticket className="w-4 h-4" />
                      {L('টিকিট কিনুন', 'Buy Ticket', 'टिकट खरीदें')}
                    </button>
                  </div>
                )}

                {(settings.quiz_enabled !== 'false' || settings.tap_game_enabled !== 'false') && (
                  <div className="game-subpanel p-3.5 flex flex-wrap items-center justify-between gap-3 border border-[#22C55E]/40 bg-gradient-to-r from-[#103025] via-[#182640] to-[#162138]">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#0F4A28] border-2 border-[#22C55E] text-[#4ADE80] flex items-center justify-center shrink-0">
                        <Brain className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-extrabold text-white block">
                          {L('ডেইলি কুইজ ও ট্যাপ গেম', 'Daily Quiz & Tap Game', 'डेली क्विज़ और टैप गेम')}
                        </span>
                        <p className="text-[11px] text-[#CBD5E1] mt-0.5 font-mono-num">
                          {L('কুইজ:', 'Quiz:', 'क्विज़:')}{' '}
                          {gamesSummary?.quiz?.answeredToday ?? 0}/
                          {gamesSummary?.quiz?.dailyLimit ??
                            (Number.parseInt(settings.quiz_daily_limit, 10) || 3)}{' '}
                          · {L('সর্বোচ্চ', 'Max', 'अधिकतम')} +
                          {gamesSummary?.tapGame?.maxCoins ??
                            (Number.parseInt(settings.tap_game_max_coins, 10) || 20)}{' '}
                          {t('coins_unit')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {settings.quiz_enabled !== 'false' && (
                        <button
                          type="button"
                          onClick={() => {
                            setArcadeTab('quiz');
                            setArcadeOpen(true);
                          }}
                          className="game-btn game-btn-blue h-10 px-3 text-xs font-extrabold whitespace-nowrap"
                        >
                          <Brain className="w-3.5 h-3.5" />
                          {L('কুইজ', 'Quiz', 'क्विज़')}
                        </button>
                      )}
                      {settings.tap_game_enabled !== 'false' && (
                        <button
                          type="button"
                          onClick={() => {
                            setArcadeTab('tap');
                            setArcadeOpen(true);
                          }}
                          className="game-btn game-btn-green h-10 px-3 text-xs font-extrabold whitespace-nowrap"
                        >
                          <Hammer className="w-3.5 h-3.5" />
                          {L('ট্যাপ গেম', 'Tap Game', 'टैप गेम')}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Special Tasks & Partner Offers */}
          {tasks.length > 0 && (
            <div className="game-panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-[#4ADE80]" />
                  <h2 className="text-sm sm:text-base font-extrabold text-white">
                    {L('স্পেশাল টাস্ক ও অফার বোনাস', 'Special Tasks & Partner Offers', 'स्पेशल टास्क व ऑफ़र बोनस')}
                  </h2>
                </div>
                <span className="text-xs font-bold text-[#94A3B8] font-mono-num">
                  {tasks.filter((item) => item.completed).length}/{tasks.length}{' '}
                  {L('সম্পন্ন', 'Done', 'पूर्ण')}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {tasks.map((task) => {
                  const readyAt = startedTaskReadyAt[task.id];
                  const waitSec = readyAt ? Math.max(0, Math.ceil((readyAt - nowMs) / 1000)) : 0;
                  const canClaim = Boolean(readyAt && waitSec <= 0);

                  return (
                    <div
                      key={task.id}
                      className={`game-subpanel p-3.5 flex items-center justify-between gap-3 border ${
                        task.completed
                          ? 'border-[#22C55E]/40 bg-[#0F2F23]/60'
                          : 'border-[#2B3E66]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#111A2E] border border-[#334155] flex items-center justify-center shrink-0 text-[#38BDF8]">
                          {task.platform === 'telegram' ? (
                            <Send className="w-4 h-4" />
                          ) : task.platform === 'youtube' ? (
                            <PlayCircle className="w-4 h-4 text-[#F87171]" />
                          ) : (
                            <Globe className="w-4 h-4 text-[#4ADE80]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {task.title}
                          </p>
                          <p className="text-[11px] text-[#CBD5E1] truncate mt-0.5">
                            {task.description}
                          </p>
                          <p className="text-xs font-extrabold text-[#FBBF24] font-mono-num mt-0.5">
                            +{task.reward_coins} {t('coins_unit')}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {task.completed ? (
                          <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0F4A28] border border-[#22C55E]/50 text-xs font-bold text-[#6EE7B7] whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {L('সম্পন্ন', 'Completed', 'पूर्ण')}
                          </span>
                        ) : !user ? (
                          <button
                            type="button"
                            onClick={onRequireAuth}
                            className="game-btn game-btn-blue h-10 px-3.5 text-xs whitespace-nowrap"
                          >
                            {L('ভিজিট করুন', 'Visit', 'विजिट करें')}
                          </button>
                        ) : canClaim ? (
                          <button
                            type="button"
                            disabled={claimingTaskId === task.id}
                            onClick={() => void handleClaimTask(task)}
                            className="game-btn game-btn-green h-10 px-3.5 text-xs whitespace-nowrap"
                          >
                            {claimingTaskId === task.id
                              ? '...'
                              : `${L('ক্লেইম', 'Claim', 'क्लेम')} +${task.reward_coins}`}
                          </button>
                        ) : readyAt ? (
                          <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#111A2E] border border-[#2B3E66] text-xs font-bold text-[#FBBF24] font-mono-num whitespace-nowrap">
                            <Timer className="w-3.5 h-3.5" />
                            {waitSec}s
                          </span>
                        ) : (
                          <a
                            href={task.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleStartTask(task)}
                            className="game-btn game-btn-blue h-10 px-3.5 text-xs whitespace-nowrap inline-flex items-center gap-1.5"
                          >
                            {L('ভিজিট করুন', 'Visit', 'विजिट करें')}
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search & Duration Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('search_ads_placeholder')}
                className="game-input w-full h-11 pl-10 pr-3.5 text-sm"
              />
            </div>
            <div className="flex items-center gap-1.5 p-1.5 game-subpanel overflow-x-auto">
              {(
                [
                  { id: 'all', label: t('filter_all') },
                  { id: 'short', label: t('filter_short') },
                  { id: 'medium', label: t('filter_medium') },
                  { id: 'long', label: t('filter_long') },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDurationFilter(tab.id)}
                  className={`game-btn h-9 px-3 text-xs whitespace-nowrap shrink-0 ${
                    durationFilter === tab.id ? 'game-btn-gold' : 'game-btn-slate'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void loadAds()}
                aria-label={t('btn_refresh')}
                className="game-btn game-btn-slate h-9 px-2.5 shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {rewardNotice && (
            <div className="rounded-xl bg-[#0F4A28] border-2 border-[#22C55E] px-4 py-3 text-xs sm:text-sm font-bold text-white flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                {rewardNotice}
              </span>
              <button
                type="button"
                onClick={() => setRewardNotice(null)}
                className="text-[#A7F3D0] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {actionError && (
            <div className="rounded-xl bg-[#4C1118] border-2 border-[#EF4444] px-4 py-3 text-xs sm:text-sm font-semibold text-red-100 flex items-center justify-between gap-2">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-red-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {autoPlayActive && (
            <div className="rounded-2xl bg-[#0F4A28] border-2 border-[#22C55E] text-white px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-bold">
                <MiningRobotIcon active className="w-7 h-7 shrink-0" />
                <span>
                  {t('autoplay_running_bar')}{' '}
                  <strong className="font-mono-num text-[#FBBF24]">
                    +{autoEarnedCoins} {t('coins_unit')}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAutoPlayActive(false)}
                className="game-btn game-btn-red h-9 px-3.5 text-xs whitespace-nowrap"
              >
                {t('autoplay_stop')}
              </button>
            </div>
          )}

          {/* Ad Feed Rows */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-[78px] rounded-2xl bg-[#18243E] border-2 border-[#2B3E66] animate-pulse"
                />
              ))}
            </div>
          ) : filteredAds.length === 0 ? (
            <div className="game-panel p-8 text-center">
              <p className="text-sm font-bold text-white">{t('no_ads_title')}</p>
              <p className="text-xs text-[#CBD5E1] mt-1">{t('no_ads_desc')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAds.map((ad) => {
                const isActive = activeView?.ad.id === ad.id;
                const progressPct = isActive
                  ? Math.min(
                      100,
                      Math.round(
                        ((activeView.totalSeconds - activeView.secondsLeft) /
                          activeView.totalSeconds) *
                          100
                      )
                    )
                  : 0;

                return (
                  <div
                    key={ad.id}
                    className={`rounded-2xl border-2 transition-colors shadow-[0_5px_0_#090E1A] ${
                      isActive
                        ? 'bg-[#1D2D4F] border-[#22C55E]'
                        : ad.is_boosted
                        ? 'bg-[#242017] border-[#D97706]'
                        : 'bg-[#18243E] border-[#2B3E66]'
                    }`}
                  >
                    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-xl border-2 flex items-center justify-center shrink-0 ${
                            ad.is_boosted
                              ? 'bg-[#3D2B07] border-[#F59E0B] text-[#FBBF24]'
                              : 'bg-[#103825] border-[#22C55E]/60 text-[#4ADE80]'
                          }`}
                        >
                          {ad.is_boosted ? (
                            <Zap className="w-5 h-5 fill-[#FBBF24] text-[#FBBF24]" />
                          ) : (
                            <Link2 className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-sm sm:text-base text-white font-mono-num">
                              {ad.code}
                            </span>
                            {ad.is_boosted && (
                              <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-[#FBBF24]">
                                {t('ad_boosted')}
                              </span>
                            )}
                            <span className="text-xs font-semibold text-[#94A3B8] truncate">
                              {ad.is_admin_ad ? t('ad_featured') : t('ad_user_ad')}
                            </span>
                          </div>
                          <p className="text-xs text-[#CBD5E1] truncate">{ad.domain}</p>
                          <div className="flex items-center gap-2 text-xs text-[#CBD5E1] mt-0.5 tabular-nums flex-wrap">
                            <span>
                              {ad.duration_seconds} {t('sec_unit')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-extrabold text-[#FBBF24]">
                              +{ad.reward_coins} {t('coins_unit')}
                              {(ad.vip_bonus_coins ?? 0) > 0 && (
                                <span className="text-[#4ADE80]">
                                  {' '}
                                  (+{ad.vip_bonus_coins} VIP)
                                </span>
                              )}
                              {(ad.happy_hour_bonus_coins ?? 0) > 0 && (
                                <span className="text-[#FDE047]">
                                  {' '}
                                  (+{ad.happy_hour_bonus_coins} {liveHappyMultiplier}x)
                                </span>
                              )}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {ad.views_count} {t('views_word')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {ad.is_own ? (
                          <span className="inline-flex items-center px-3 py-2 text-xs font-bold text-[#CBD5E1] bg-[#111A2E] border border-[#2A3C61] rounded-xl whitespace-nowrap">
                            {t('ad_your_link')}
                          </span>
                        ) : ad.cooldown_active && !isActive ? (
                          <span className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-[#93C5FD] bg-[#111A2E] border border-[#2A3C61] rounded-xl whitespace-nowrap font-mono-num">
                            <Clock className="w-3.5 h-3.5" />
                            {t('ad_cooldown_btn', {
                              min: Math.max(1, Math.ceil((ad.cooldown_remaining_seconds ?? 3600) / 60)),
                            })}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void startViewingAd(ad)}
                            disabled={isActive && activeView.status === 'viewing'}
                            aria-label={`${ad.code} ${t('ad_view_btn')}`}
                            className={`game-btn min-h-[44px] px-4 text-xs sm:text-sm whitespace-nowrap ${
                              isActive ? 'game-btn-gold' : 'game-btn-green'
                            }`}
                          >
                            {isActive ? (
                              <Timer className="w-4 h-4" />
                            ) : (
                              <MonitorPlay className="w-4 h-4" />
                            )}
                            <span>
                              {isActive ? t('ad_running_btn') : t('ad_view_btn')}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Ad Display directly below the clicked button */}
                    {isActive && activeView && (
                      <div className="border-t-2 border-[#2B3E66] bg-[#111A2E] p-4 rounded-b-2xl space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                            <Clock className="w-4 h-4 text-[#4ADE80]" />
                            {activeView.status === 'viewing' && (
                              <span className="font-mono-num text-[#FBBF24]">
                                {t('ad_viewing_status', {
                                  sec: activeView.secondsLeft,
                                  coins: activeView.ad.reward_coins,
                                })}
                              </span>
                            )}
                            {activeView.status === 'awaiting_click' && (
                              <span className="text-[#FBBF24]">
                                {activeView.message || t('ad_awaiting_click')}
                              </span>
                            )}
                            {activeView.status === 'claiming' && (
                              <span className="text-[#6EE7B7]">{t('ad_claiming')}</span>
                            )}
                            {activeView.status === 'completed' && (
                              <span className="text-[#4ADE80]">{activeView.message}</span>
                            )}
                            {activeView.status === 'error' && (
                              <span className="text-red-300">{activeView.message}</span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <a
                              href={activeView.ad.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={handleAdClicked}
                              className={`game-btn h-9 px-3.5 text-xs ${
                                activeView.adClicked ? 'game-btn-slate' : 'game-btn-blue'
                              }`}
                            >
                              <MousePointerClick className="w-3.5 h-3.5" />
                              {activeView.adClicked ? t('ad_clicked_done') : t('ad_click_btn')}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveView(null);
                                setAutoPlayActive(false);
                              }}
                              aria-label={t('btn_close')}
                              className="game-btn game-btn-slate h-9 px-2.5"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Mandatory Ad-Click Reminder Banner in Manual Mode */}
                        {activeView.requireAdClick &&
                          !autoPlayActive &&
                          !activeView.adClicked &&
                          (activeView.status === 'viewing' ||
                            activeView.status === 'awaiting_click') && (
                            <a
                              href={activeView.ad.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={handleAdClicked}
                              className="flex items-center justify-between gap-3 rounded-xl bg-[#2D1F07] border-2 border-[#F59E0B] px-3.5 py-2.5 text-xs font-bold text-[#FEF3C7] hover:bg-[#3A2809] transition-colors"
                            >
                              <span className="flex items-center gap-2">
                                <MousePointerClick className="w-4 h-4 text-[#FBBF24] shrink-0" />
                                {t('ad_click_banner')}
                              </span>
                              <span className="px-3 py-1 rounded-lg bg-[#F59E0B] text-[#0F172A] text-xs font-extrabold shrink-0">
                                {t('ad_visit_btn')}
                              </span>
                            </a>
                          )}

                        {/* Countdown Progress Bar */}
                        <div className="h-3 w-full rounded-full bg-[#090F1D] border border-[#2B3E66] overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#22C55E] to-[#FBBF24] transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>

                        {/* Embedded Adsterra Frame */}
                        <div className="rounded-xl overflow-hidden border-2 border-[#2B3E66] bg-white">
                          <a
                            href={activeView.ad.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={handleAdClicked}
                            className="px-3 py-2 bg-[#18243E] border-b border-[#2B3E66] flex items-center justify-between text-xs text-[#CBD5E1] hover:text-[#FBBF24]"
                          >
                            <span className="truncate font-mono-num">{activeView.ad.url}</span>
                            <span className="shrink-0 ml-2 font-bold text-white">{activeView.ad.title}</span>
                          </a>
                          <iframe
                            title={activeView.ad.title}
                            src={activeView.ad.url}
                            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                            className="w-full h-56 sm:h-64 bg-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Sidebar (Desktop) / Summary Cards */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Auto-Play Subscription Card */}
          <div className="game-panel p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-white">{t('autoplay_card_title')}</h3>
                <p className="text-xs text-[#CBD5E1] mt-1">{t('autoplay_card_desc')}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-[#103825] border-2 border-[#22C55E]/50 flex items-center justify-center shrink-0">
                <MiningRobotIcon active={autoPlayActive} className="w-8 h-8" />
              </div>
            </div>

            <div className="game-subpanel p-3 text-xs text-[#E2E8F0]">
              {isAutoSubscribed ? (
                <span>
                  {t('autoplay_status_label')}{' '}
                  <strong className="text-[#4ADE80]">{t('autoplay_active_desc')}</strong>
                </span>
              ) : (
                <span>
                  {t('autoplay_status_label')}{' '}
                  <strong className="text-[#FBBF24]">{t('autoplay_inactive_desc')}</strong>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleAutoPlay}
              className={`game-btn w-full h-12 text-sm ${
                autoPlayActive
                  ? 'game-btn-red'
                  : isAutoSubscribed
                  ? 'game-btn-green'
                  : 'game-btn-gold'
              }`}
            >
              {autoPlayActive ? (
                <>
                  <Pause className="w-4 h-4" />
                  {t('autoplay_btn_stop')}
                </>
              ) : isAutoSubscribed ? (
                <>
                  <MiningRobotIcon active={false} className="w-5 h-5" />
                  {t('autoplay_btn_start')}
                </>
              ) : (
                <>
                  <MiningRobotIcon active={false} className="w-5 h-5" />
                  {t('autoplay_btn_subscribe')}
                </>
              )}
            </button>
          </div>

          {/* Redeem Promo Code Card */}
          <form onSubmit={handleRedeemCode} className="game-panel p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Ticket className="w-4 h-4 text-[#FBBF24]" />
              <h3 className="text-sm font-extrabold text-white">{t('redeem_title')}</h3>
            </div>
            <p className="text-xs text-[#CBD5E1]">{t('redeem_desc')}</p>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={redeemInput}
                onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
                placeholder={t('redeem_placeholder')}
                className="game-input flex-1 min-w-0 h-11 px-3 text-xs font-mono-num uppercase"
              />
              <button
                type="submit"
                disabled={redeemLoading || redeemInput.trim().length === 0}
                className="game-btn game-btn-gold h-11 px-4 text-xs shrink-0"
              >
                {redeemLoading ? '...' : t('redeem_btn')}
              </button>
            </div>
          </form>

          {/* Quick Wallet & Link Guide Card */}
          <div className="game-panel p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-white">{t('guide_title')}</h3>
            <ol className="space-y-2 text-xs text-[#CBD5E1] list-decimal pl-4 leading-relaxed">
              <li>{t('guide_step_1')}</li>
              <li>{t('guide_step_2')}</li>
              <li>{t('guide_step_3')}</li>
              <li>{t('guide_step_4')}</li>
            </ol>
            <div className="pt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="game-btn game-btn-green h-11 px-3 text-xs whitespace-nowrap"
              >
                {t('guide_add_link_btn')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="game-btn game-btn-slate h-11 px-3 text-xs whitespace-nowrap"
              >
                <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
                {t('guide_wallet_btn')}
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Floating Mining-Bot Auto-Play Button */}
      <button
        type="button"
        onClick={handleToggleAutoPlay}
        title={autoPlayActive ? t('autoplay_btn_stop') : t('autoplay_btn_start')}
        aria-label={autoPlayActive ? t('autoplay_btn_stop') : t('autoplay_btn_start')}
        className={`fixed bottom-20 lg:bottom-8 right-4 sm:right-6 z-30 h-14 px-3.5 rounded-2xl border-2 border-b-4 shadow-[0_6px_0_#090E1A] flex items-center gap-2 transition-transform active:translate-y-0.5 cursor-pointer ${
          autoPlayActive
            ? 'bg-[#DC2626] border-[#991B1B] border-b-[#7F1D1D] text-white'
            : 'bg-[#15803D] border-[#22C55E]/50 border-b-[#0B4620] text-white hover:bg-[#16A34A]'
        }`}
      >
        <MiningRobotIcon active={autoPlayActive} className="w-7 h-7 shrink-0" />
        <span className="text-xs font-extrabold whitespace-nowrap">
          {autoPlayActive
            ? t('autoplay_stop')
            : lang === 'en'
            ? 'Auto Bot'
            : lang === 'hi'
            ? 'ऑटो बॉट'
            : 'অটো-প্লে'}
        </span>
        {autoPlayActive && <Pause className="w-3.5 h-3.5 fill-white shrink-0" />}
      </button>

      {user && (
        <SpinWheelModal
          open={spinModalOpen}
          onClose={() => setSpinModalOpen(false)}
          user={user}
          adsPerTicket={Number.parseInt(settings.spin_ads_per_ticket, 10) || 10}
          onSpinComplete={(updatedUser, prizeCoins) => {
            onUserUpdated(updatedUser);
            const msg = L(
              `লাকি স্পিনে +${prizeCoins} বোনাস কয়েন জিতেছেন!`,
              `Won +${prizeCoins} bonus coins on Lucky Spin!`,
              `लकी स्पिन में +${prizeCoins} बोनस कॉइन्स जीते!`
            );
            setRewardNotice(msg);
            onNotify?.('success', msg);
          }}
        />
      )}

      <ArcadeModal
        isOpen={arcadeOpen}
        initialTab={arcadeTab}
        user={user}
        settings={settings}
        onClose={() => {
          setArcadeOpen(false);
          void loadAds();
        }}
        onRequireAuth={onRequireAuth}
        onUserUpdated={onUserUpdated}
        onNotify={onNotify}
      />
    </div>
  );
}
