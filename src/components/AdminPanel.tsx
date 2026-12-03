import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  Brain,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Globe,
  Hammer,
  KeyRound,
  ListChecks,
  Package,
  PauseCircle,
  Pin,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import { api, copyToClipboard } from '../api';
import { useLanguage } from '../i18n';
import type {
  AdminSpecialTaskItem,
  AppSettings,
  PaymentItem,
  RaffleRoundInfo,
  RedeemCodeItem,
  UserLink,
  UserProfile,
  WeeklyPrizeRecord,
  WithdrawalItem,
} from '../types';

interface AdminPanelProps {
  currentUser: UserProfile;
  onSettingsUpdated: (settings: AppSettings) => void;
  onCurrentUserUpdated: (user: UserProfile) => void;
  onNotify?: (type: 'success' | 'warning' | 'error', text: string) => void;
}

export function AdminPanel({
  currentUser,
  onSettingsUpdated,
  onCurrentUserUpdated,
  onNotify,
}: AdminPanelProps) {
  const { t, L } = useLanguage();
  const [subTab, setSubTab] = useState<
    'withdrawals' | 'payments' | 'ads' | 'redeem' | 'tasks' | 'users' | 'settings'
  >('withdrawals');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [ads, setAds] = useState<UserLink[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [redeemCodes, setRedeemCodes] = useState<RedeemCodeItem[]>([]);
  const [specialTasks, setSpecialTasks] = useState<AdminSpecialTaskItem[]>([]);
  const [weeklyPrizeHistory, setWeeklyPrizeHistory] = useState<WeeklyPrizeRecord[]>([]);
  const [activeRaffle, setActiveRaffle] = useState<RaffleRoundInfo | null>(null);
  const [raffleHistory, setRaffleHistory] = useState<RaffleRoundInfo[]>([]);
  const [happyHoursInput, setHappyHoursInput] = useState('2');
  const [happyMultInput, setHappyMultInput] = useState('2');
  const [togglingHappy, setTogglingHappy] = useState(false);
  const [drawingRaffle, setDrawingRaffle] = useState(false);
  const [awardingWeekly, setAwardingWeekly] = useState(false);
  const [settingsForm, setSettingsForm] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // New Admin Ad Form
  const [adTitle, setAdTitle] = useState('');
  const [adUrl, setAdUrl] = useState('');
  const [adDuration, setAdDuration] = useState('15');
  const [adReward, setAdReward] = useState('15');
  const [adCode, setAdCode] = useState('');
  const [adPinned, setAdPinned] = useState(false);
  const [creatingAd, setCreatingAd] = useState(false);

  // New Redeem Code Form
  const [rCode, setRCode] = useState('');
  const [rCoins, setRCoins] = useState('50');
  const [rMaxUses, setRMaxUses] = useState('25');
  const [rExpireDays, setRExpireDays] = useState('0');
  const [creatingRedeem, setCreatingRedeem] = useState(false);
  const [copiedRedeemId, setCopiedRedeemId] = useState<number | null>(null);

  // New Special Task Form
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tUrl, setTUrl] = useState('');
  const [tPlatform, setTPlatform] = useState<'telegram' | 'youtube' | 'website' | 'social'>('telegram');
  const [tReward, setTReward] = useState('25');
  const [creatingTask, setCreatingTask] = useState(false);

  // User search & per-user coin / auto-play adjustment
  const [userSearch, setUserSearch] = useState('');
  const [coinInputs, setCoinInputs] = useState<Record<number, string>>({});
  const [autoDaysInputs, setAutoDaysInputs] = useState<Record<number, string>>({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedToast, setSettingsSavedToast] = useState(false);
  const settingsSavedTimerRef = useRef<number | null>(null);
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    onNotifyRef.current?.(type, text);
  }, []);

  useEffect(() => {
    return () => {
      if (settingsSavedTimerRef.current) {
        window.clearTimeout(settingsSavedTimerRef.current);
      }
    };
  }, []);

  // Admin password change form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState(currentUser.email);
  const [changingPass, setChangingPass] = useState(false);

  // Admin broadcast notification form
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminOverview();
      setUsers(data.users);
      setAds(data.ads);
      setWithdrawals(data.withdrawals);
      setPayments(data.payments);
      setRedeemCodes(data.redeemCodes ?? []);
      setSpecialTasks(data.specialTasks ?? []);
      setWeeklyPrizeHistory(data.weeklyPrizeHistory ?? []);
      setActiveRaffle(data.activeRaffle ?? null);
      setRaffleHistory(data.raffleHistory ?? []);
      setSettingsForm(data.settings);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L(
              'অ্যাডমিন ডেটা লোড করা যায়নি।',
              'Failed to load admin data.',
              'एडमिन डेटा लोड नहीं हो सका।'
            )
      );
    } finally {
      setLoading(false);
    }
  }, [L, showNotice]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending').length;
  const pendingPayments = payments.filter((p) => p.status === 'pending').length;
  const activeAdsCount = ads.filter((a) => a.status === 'active').length;
  const activeRedeemCount = redeemCodes.filter((r) => r.status === 'active').length;
  const activeTasksCount = specialTasks.filter((task) => task.status === 'active').length;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const handleProcessWithdrawal = async (id: number, action: 'approve' | 'reject') => {
    setNotice(null);
    try {
      const res = await api.processWithdrawal(
        id,
        action,
        action === 'approve' ? 'Paid by Admin' : 'Rejected & Refunded'
      );
      setWithdrawals((prev) => prev.map((w) => (w.id === id ? res.withdrawal : w)));
      if (action === 'reject') {
        void loadOverview();
      }
      showNotice(
        'success',
        action === 'approve'
          ? L(
              'উইথড্র রিকুয়েস্ট অ্যাপ্রুভ করা হয়েছে।',
              'Withdrawal request approved.',
              'निकासी अनुरोध स्वीकृत किया गया।'
            )
          : L(
              'রিকুয়েস্ট বাতিল করে ইউজারের কয়েন ফেরত দেওয়া হয়েছে।',
              'Request rejected and coins refunded to user.',
              'अनुरोध अस्वीकृत करके कॉइन्स वापस कर दिए गए।'
            )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('প্রসেস করা যায়নি।', 'Could not process request.', 'प्रोसेस नहीं हो सका।')
      );
    }
  };

  const handleProcessPayment = async (id: number, action: 'approve' | 'reject') => {
    setNotice(null);
    try {
      const res = await api.processPayment(
        id,
        action,
        action === 'approve' ? 'Verified by Admin' : 'Invalid TrxID'
      );
      setPayments((prev) => prev.map((p) => (p.id === id ? res.payment : p)));
      if (action === 'approve') {
        void loadOverview();
      }
      showNotice(
        'success',
        action === 'approve'
          ? L(
              'পেমেন্ট অ্যাপ্রুভ করা হয়েছে ও ইউজারের একাউন্ট আপডেট হয়েছে।',
              'Payment approved and user account updated.',
              'पेमेंट स्वीकृत हो गया और यूज़र अकाउंट अपडेट हो गया।'
            )
          : L('পেমেন্ট রিকুয়েস্ট বাতিল করা হয়েছে।', 'Payment request rejected.', 'पेमेंट अनुरोध अस्वीकृत किया गया।')
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('প্রসেস করা যায়নি।', 'Could not process request.', 'प्रोसेस नहीं हो सका।')
      );
    }
  };

  const handleCreateAdminAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setCreatingAd(true);
    try {
      const res = await api.createAdminAd({
        title: adTitle,
        url: adUrl,
        durationSeconds: Number.parseInt(adDuration, 10) || 15,
        rewardCoins: Number.parseInt(adReward, 10) || 15,
        code: adCode || undefined,
        isPinned: adPinned,
      });
      setAds((prev) =>
        [res.ad, ...prev].sort(
          (a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0) || b.created_at - a.created_at
        )
      );
      setAdTitle('');
      setAdUrl('');
      setAdCode('');
      setAdPinned(false);
      showNotice(
        'success',
        L('নতুন অ্যাডমিন এড সফলভাবে যোগ হয়েছে!', 'New admin ad added successfully!', 'नया एडमिन विज्ञापन सफलतापूर्वक जोड़ा गया!')
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('এড যোগ করা যায়নি।', 'Failed to create ad.', 'विज्ञापन जोड़ा नहीं जा सका।')
      );
    } finally {
      setCreatingAd(false);
    }
  };

  const handleToggleAdStatus = async (ad: UserLink) => {
    const nextStatus = ad.status === 'active' ? 'paused' : 'active';
    try {
      const res = await api.updateAdminAd(ad.id, {
        status: nextStatus,
      });
      setAds((prev) => prev.map((a) => (a.id === ad.id ? res.ad : a)));
      showNotice(
        'success',
        nextStatus === 'active'
          ? L(`"${ad.code}" এড চালু করা হয়েছে।`, `"${ad.code}" ad activated.`, `"${ad.code}" विज्ञापन सक्रिय किया गया।`)
          : L(`"${ad.code}" এড পজ করা হয়েছে।`, `"${ad.code}" ad paused.`, `"${ad.code}" विज्ञापन रोका गया।`)
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('এড আপডেট করা যায়নি।', 'Failed to update ad.', 'विज्ञापन अपडेट नहीं हो सका।')
      );
    }
  };

  const handleToggleAdPin = async (ad: UserLink) => {
    const nextPinned = !ad.is_pinned;
    setNotice(null);
    try {
      const res = await api.updateAdminAd(ad.id, { isPinned: nextPinned });
      setAds((prev) =>
        prev
          .map((a) => (a.id === ad.id ? res.ad : a))
          .sort(
            (a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0) || b.created_at - a.created_at
          )
      );
      showNotice(
        'success',
        nextPinned
          ? L(
              `"${ad.code}" সবার উপরে পিন করা হয়েছে।`,
              `"${ad.code}" pinned to top of feed.`,
              `"${ad.code}" को फ़ीड के शीर्ष पर पिन किया गया।`
            )
          : L(
              `"${ad.code}" থেকে পিন সরানো হয়েছে।`,
              `Removed pin from "${ad.code}".`,
              `"${ad.code}" से पिन हटाया गया।`
            )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('পিন আপডেট করা যায়নি।', 'Failed to update pin.', 'पिन अपडेट नहीं हो सका।')
      );
    }
  };

  const handleToggleAdBoost = async (ad: UserLink) => {
    const isBoosted = (ad.boost_expires_at ?? 0) > Date.now();
    const hours = Number.parseInt(settingsForm?.boost_duration_hours || '6', 10) || 6;
    setNotice(null);
    try {
      const res = await api.updateAdminAd(
        ad.id,
        isBoosted ? { clearBoost: true } : { boostHours: hours }
      );
      setAds((prev) => prev.map((a) => (a.id === ad.id ? res.ad : a)));
      showNotice(
        'success',
        isBoosted
          ? L(
              `"${ad.code}" এডের Boost বাতিল করা হয়েছে।`,
              `Boost cancelled for "${ad.code}".`,
              `"${ad.code}" का Boost रद्द किया गया।`
            )
          : L(
              `"${ad.code}" এডটি ${hours} ঘন্টার জন্য Boost করা হয়েছে।`,
              `"${ad.code}" boosted for ${hours} hours.`,
              `"${ad.code}" को ${hours} घंटे के लिए Boost किया गया।`
            )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('বুস্ট আপডেট করা যায়নি।', 'Failed to update boost.', 'Boost अपडेट नहीं हो सका।')
      );
    }
  };

  const handleDeleteAd = async (id: number) => {
    try {
      await api.deleteAdminAd(id);
      setAds((prev) => prev.filter((a) => a.id !== id));
      showNotice(
        'success',
        L('এড ডিলিট করা হয়েছে।', 'Ad deleted.', 'विज्ञापन हटाया गया।')
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('এড ডিলিট করা যায়নি।', 'Failed to delete ad.', 'विज्ञापन हटाया नहीं जा सका।')
      );
    }
  };

  const handleCreateRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setCreatingRedeem(true);
    try {
      const res = await api.createAdminRedeemCode({
        code: rCode.trim() ? rCode.trim().toUpperCase() : undefined,
        coinsReward: Number.parseInt(rCoins, 10) || 50,
        maxUses: Number.parseInt(rMaxUses, 10) || 1,
        expireDays: Number.parseInt(rExpireDays, 10) || 0,
      });
      setRedeemCodes((prev) => [res.redeemCode, ...prev]);
      setRCode('');
      showNotice(
        'success',
        `${res.redeemCode.code} (+${res.redeemCode.coins_reward} ${t('coins_unit')}, max ${res.redeemCode.max_uses}) created.`
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Redeem code creation failed.'
      );
    } finally {
      setCreatingRedeem(false);
    }
  };

  const handleToggleRedeemStatus = async (item: RedeemCodeItem) => {
    setNotice(null);
    const nextStatus = item.status === 'active' ? 'paused' : 'active';
    try {
      const res = await api.updateAdminRedeemCode(item.id, {
        status: nextStatus,
      });
      setRedeemCodes((prev) => prev.map((r) => (r.id === item.id ? res.redeemCode : r)));
      showNotice(
        'success',
        nextStatus === 'active'
          ? L(`রিডিম কোড "${item.code}" চালু করা হয়েছে।`, `Redeem code "${item.code}" activated.`, `रिडीम कोड "${item.code}" सक्रिय किया गया।`)
          : L(`রিডিম কোড "${item.code}" পজ করা হয়েছে।`, `Redeem code "${item.code}" paused.`, `रिडीम कोड "${item.code}" रोका गया।`)
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to update redeem code.'
      );
    }
  };

  const handleDeleteRedeemCode = async (id: number) => {
    setNotice(null);
    try {
      await api.deleteAdminRedeemCode(id);
      setRedeemCodes((prev) => prev.filter((r) => r.id !== id));
      showNotice(
        'success',
        L('রিডিম কোড ডিলিট করা হয়েছে।', 'Redeem code deleted.', 'रिडीम कोड हटाया गया।')
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to delete redeem code.'
      );
    }
  };

  const handleCopyRedeemCode = async (item: RedeemCodeItem) => {
    const ok = await copyToClipboard(item.code);
    if (ok) {
      setCopiedRedeemId(item.id);
      window.setTimeout(() => setCopiedRedeemId(null), 1500);
    }
  };

  const handleUserUpdate = async (
    targetUser: UserProfile,
    payload: Parameters<typeof api.updateAdminUser>[1]
  ) => {
    setNotice(null);
    try {
      const res = await api.updateAdminUser(targetUser.id, payload);
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, ...res.user } : u))
      );
      if (targetUser.id === currentUser.id) {
        onCurrentUserUpdated(res.user);
      }
      let successMessage = L(
        `${targetUser.name} এর তথ্য আপডেট হয়েছে।`,
        `Updated ${targetUser.name}'s account.`,
        `${targetUser.name} की जानकारी अपडेट हो गई।`
      );
      if (payload.clearAutoPlay) {
        successMessage = L(
          `${targetUser.name}-এর অটো-প্লে বন্ধ করা হয়েছে।`,
          `Auto-Play turned OFF for ${targetUser.name}.`,
          `${targetUser.name} का ऑटो-प्ले बंद कर दिया गया।`
        );
      } else if (payload.setAutoPlayDays && payload.setAutoPlayDays > 0) {
        successMessage = L(
          `${targetUser.name}-এর অটো-প্লে ${payload.setAutoPlayDays} দিনের জন্য চালু (ON) করা হয়েছে।`,
          `Auto-Play turned ON for ${targetUser.name} (${payload.setAutoPlayDays} days).`,
          `${targetUser.name} के लिए ऑटो-प्ले ${payload.setAutoPlayDays} दिनों के लिए चालू किया गया।`
        );
      } else if (payload.addAutoPlayDays && payload.addAutoPlayDays > 0) {
        successMessage = L(
          `${targetUser.name}-এর অটো-প্লে আরও ${payload.addAutoPlayDays} দিন বাড়ানো হয়েছে।`,
          `Auto-Play extended for ${targetUser.name} (+${payload.addAutoPlayDays} days).`,
          `${targetUser.name} के लिए ऑटो-प्ले ${payload.addAutoPlayDays} दिन बढ़ाया गया।`
        );
      }
      showNotice('success', successMessage);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('ইউজার আপডেট ব্যর্থ হয়েছে।', 'Failed to update user.', 'यूज़र अपडेट विफल रहा।')
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm || savingSettings) return;
    setNotice(null);
    setSavingSettings(true);
    try {
      const res = await api.updateSettings(settingsForm);
      setSettingsForm(res.settings);
      onSettingsUpdated(res.settings);
      setSettingsSavedToast(true);
      if (settingsSavedTimerRef.current) {
        window.clearTimeout(settingsSavedTimerRef.current);
      }
      settingsSavedTimerRef.current = window.setTimeout(() => {
        setSettingsSavedToast(false);
      }, 4000);
      showNotice(
        'success',
        L(
          'সিস্টেম সেটিংস সফলভাবে সেভ হয়েছে!',
          'System settings saved successfully!',
          'सिस्टम सेटिंग्स सफलतापूर्वक सेव हो गईं!'
        )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('সেটিংস সেভ করা যায়নি।', 'Failed to save settings.', 'सेटिंग्स सेव नहीं हो सकीं।')
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (newPassword !== confirmPassword) {
      showNotice(
        'error',
        L(
          'নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মেলেনি।',
          'New password and confirm password do not match.',
          'नया पासवर्ड और कन्फर्म पासवर्ड मेल नहीं खाते।'
        )
      );
      return;
    }
    setChangingPass(true);
    try {
      const res = await api.changeAdminPassword({
        currentPassword,
        newPassword,
        newEmail: newAdminEmail.trim() !== currentUser.email ? newAdminEmail.trim() : undefined,
      });
      onCurrentUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showNotice(
        'success',
        L(
          'অ্যাডমিন পাসওয়ার্ড ও তথ্য সফলভাবে পরিবর্তন হয়েছে!',
          'Admin password & details updated successfully!',
          'एडमिन पासवर्ड और जानकारी सफलतापूर्वक बदल गई!'
        )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('পাসওয়ার্ড পরিবর্তন করা যায়নি।', 'Failed to update password.', 'पासवर्ड बदला नहीं जा सका।')
      );
    } finally {
      setChangingPass(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSendingBroadcast(true);
    try {
      const res = await api.adminBroadcast(broadcastTitle, broadcastMessage);
      setBroadcastTitle('');
      setBroadcastMessage('');
      showNotice(
        'success',
        L(
          `${res.sentCount} জন সক্রিয় ইউজারের কাছে নোটিফিকেশন পাঠানো হয়েছে!`,
          `Notification sent to ${res.sentCount} active user(s)!`,
          `${res.sentCount} सक्रिय यूज़र्स को नोटिफिकेशन भेजा गया!`
        )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('নোটিফিকেশন পাঠানো যায়নি।', 'Failed to send notification.', 'नोटिफिकेशन भेजा नहीं जा सका।')
      );
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setCreatingTask(true);
    try {
      const res = await api.createAdminTask({
        title: tTitle.trim(),
        description: tDesc.trim() || undefined,
        url: tUrl.trim(),
        platform: tPlatform,
        rewardCoins: Number.parseInt(tReward, 10) || 25,
      });
      setSpecialTasks((prev) => [res.task, ...prev]);
      setTTitle('');
      setTDesc('');
      setTUrl('');
      setTReward('25');
      showNotice(
        'success',
        L(
          `"${res.task.title}" স্পেশাল টাস্ক সফলভাবে যোগ করা হয়েছে!`,
          `Special task "${res.task.title}" created successfully!`,
          `स्पेशल टास्क "${res.task.title}" सफलतापूर्वक जोड़ा गया!`
        )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('টাস্ক যোগ করা যায়নি।', 'Failed to add task.', 'टास्क जोड़ा नहीं जा सका।')
      );
    } finally {
      setCreatingTask(false);
    }
  };

  const handleToggleTaskStatus = async (task: AdminSpecialTaskItem) => {
    setNotice(null);
    const nextStatus = task.status === 'active' ? 'paused' : 'active';
    try {
      const res = await api.updateAdminTask(task.id, {
        status: nextStatus,
      });
      setSpecialTasks((prev) => prev.map((item) => (item.id === task.id ? res.task : item)));
      showNotice(
        'success',
        nextStatus === 'active'
          ? L(`"${task.title}" টাস্ক চালু করা হয়েছে।`, `Task "${task.title}" activated.`, `टास्क "${task.title}" सक्रिय किया गया।`)
          : L(`"${task.title}" টাস্ক পজ করা হয়েছে।`, `Task "${task.title}" paused.`, `टास्क "${task.title}" रोका गया।`)
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('টাস্ক আপডেট করা যায়নি।', 'Failed to update task.', 'टास्क अपडेट नहीं हो सका।')
      );
    }
  };

  const handleDeleteTask = async (id: number) => {
    setNotice(null);
    try {
      await api.deleteAdminTask(id);
      setSpecialTasks((prev) => prev.filter((item) => item.id !== id));
      showNotice(
        'success',
        L('স্পেশাল টাস্ক ডিলিট করা হয়েছে।', 'Special task deleted.', 'स्पेशल टास्क हटाया गया।')
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('টাস্ক ডিলিট করা যায়নি।', 'Failed to delete task.', 'टास्क हटाया नहीं जा सका।')
      );
    }
  };

  const handleAwardWeeklyNow = async () => {
    setNotice(null);
    setAwardingWeekly(true);
    try {
      const res = await api.awardWeeklyPrizesNow();
      setWeeklyPrizeHistory((prev) => [res.record, ...prev]);
      void loadOverview();
      showNotice(
        'success',
        L(
          `সাপ্তাহিক পুরস্কার (${res.record.week}) টপ ${res.record.winners.length} বিজয়ীকে বিতরণ করা হয়েছে!`,
          `Weekly prizes (${res.record.week}) distributed to top ${res.record.winners.length} winners!`,
          `साप्ताहिक पुरस्कार (${res.record.week}) शीर्ष ${res.record.winners.length} विजेताओं को वितरित किए गए!`
        )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L(
              'সাপ্তাহিক পুরস্কার বিতরণ করা যায়নি।',
              'Failed to distribute weekly prizes.',
              'साप्ताहिक पुरस्कार वितरित नहीं किए जा सके।'
            )
      );
    } finally {
      setAwardingWeekly(false);
    }
  };

  const handleSetHappyHour = async (hoursOverride?: number) => {
    setNotice(null);
    setTogglingHappy(true);
    try {
      const hours = hoursOverride !== undefined ? hoursOverride : Number.parseFloat(happyHoursInput) || 2;
      const mult = Number.parseFloat(happyMultInput) || 2;
      const res = await api.setAdminHappyHour(hours, mult);
      setSettingsForm(res.settings);
      onSettingsUpdated(res.settings);
      showNotice(
        'success',
        res.active
          ? L(
              `হ্যাপি আওয়ার ${res.multiplier}x বোনাস ${hours} ঘন্টার জন্য চালু করা হয়েছে!`,
              `Happy Hour ${res.multiplier}x bonus activated for ${hours} hours!`,
              `हैप्पी आवर ${res.multiplier}x बोनस ${hours} घंटे के लिए सक्रिय किया गया!`
            )
          : L('হ্যাপি আওয়ার বোনাস বন্ধ করা হয়েছে।', 'Happy Hour bonus turned off.', 'हैप्पी आवर बोनस बंद कर दिया गया।')
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('হ্যাপি আওয়ার আপডেট করা যায়নি।', 'Failed to update Happy Hour.', 'हैप्पी आवर अपडेट नहीं हो सका।')
      );
    } finally {
      setTogglingHappy(false);
    }
  };

  const handleDrawRaffle = async () => {
    setNotice(null);
    setDrawingRaffle(true);
    try {
      const res = await api.drawAdminRaffle();
      setActiveRaffle(res.activeRaffle);
      setRaffleHistory((prev) => [res.drawnRound, ...prev]);
      void loadOverview();
      showNotice(
        'success',
        L(
          `${res.drawnRound.title} বিজয়ী: ${res.drawnRound.winner_name} (${res.drawnRound.winner_uid}) — +${res.drawnRound.winner_prize} কয়েন পাঠানো হয়েছে!`,
          `${res.drawnRound.title} winner: ${res.drawnRound.winner_name} (${res.drawnRound.winner_uid}) — +${res.drawnRound.winner_prize} coins sent!`,
          `${res.drawnRound.title} विजेता: ${res.drawnRound.winner_name} (${res.drawnRound.winner_uid}) — +${res.drawnRound.winner_prize} कॉइन्स भेजे गए!`
        )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('র‍্যাফেল ড্র সম্পন্ন করা যায়নি।', 'Failed to draw raffle.', 'रैफ़ल ड्रॉ पूरा नहीं हो सका।')
      );
    } finally {
      setDrawingRaffle(false);
    }
  };

  const escapeCsvCell = (val: string | number | null | undefined): string => {
    const raw = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportWithdrawalsCsv = () => {
    const headers = ['ID', 'UID', 'Name', 'Gateway', 'Account', 'Coins', 'BDT', 'Status', 'Created'];
    const rows = withdrawals.map((w) =>
      [
        w.id,
        w.user_uid,
        w.user_name,
        w.gateway,
        w.account_number,
        w.coins_amount,
        w.bdt_amount,
        w.status,
        new Date(w.created_at).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    triggerDownload(
      '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n'),
      `withdrawals-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  const handleExportPaymentsCsv = () => {
    const headers = [
      'ID',
      'UID',
      'Name',
      'Type',
      'PlanDays',
      'Coins',
      'BDT',
      'Gateway',
      'Sender',
      'TrxID',
      'Status',
      'Created',
    ];
    const rows = payments.map((p) =>
      [
        p.id,
        p.user_uid,
        p.user_name,
        p.type,
        p.plan_days,
        p.coins_amount,
        p.bdt_amount,
        p.gateway,
        p.sender_number,
        p.trx_id,
        p.status,
        new Date(p.created_at).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    triggerDownload(
      '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n'),
      `payments-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  const handleDownloadBackup = async () => {
    setNotice(null);
    setDownloadingBackup(true);
    try {
      const snapshot = await api.downloadAdminBackup();
      triggerDownload(
        JSON.stringify(snapshot, null, 2),
        `admint-sqlite-backup-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json;charset=utf-8;'
      );
      showNotice(
        'success',
        L(
          'SQLite ডেটাবেস ব্যাকআপ ফাইল সফলভাবে ডাউনলোড হয়েছে।',
          'SQLite database backup downloaded successfully.',
          'SQLite डेटाबेस बैकअप फ़ाइल डाउनलोड हो गई।'
        )
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : L('ব্যাকআপ ডাউনলোড করা যায়নি।', 'Failed to download backup.', 'बैकअप डाउनलोड नहीं हो सका।')
      );
    } finally {
      setDownloadingBackup(false);
    }
  };

  return (
    <div className="space-y-5 pb-24 lg:pb-8">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="game-panel p-4">
          <p className="text-xs font-semibold text-[#CBD5E1]">{t('adm_total_users')}</p>
          <p className="mt-1 text-2xl font-extrabold text-white font-mono-num">{users.length}</p>
        </div>
        <div className="game-panel p-4">
          <p className="text-xs font-semibold text-[#CBD5E1]">{t('adm_active_ads')}</p>
          <p className="mt-1 text-2xl font-extrabold text-[#4ADE80] font-mono-num">
            {activeAdsCount} / {ads.length}
          </p>
        </div>
        <div className="game-panel p-4">
          <p className="text-xs font-semibold text-[#CBD5E1]">{t('adm_pending_wd')}</p>
          <p className="mt-1 text-2xl font-extrabold text-[#FBBF24] font-mono-num">
            {pendingWithdrawals}
          </p>
        </div>
        <div className="game-panel p-4">
          <p className="text-xs font-semibold text-[#CBD5E1]">{t('adm_pending_pay')}</p>
          <p className="mt-1 text-2xl font-extrabold text-[#FBBF24] font-mono-num">
            {pendingPayments}
          </p>
        </div>
      </div>

      {/* Admin Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1">
          {(
            [
              { id: 'withdrawals', label: t('adm_tab_wd', { count: pendingWithdrawals }) },
              { id: 'payments', label: t('adm_tab_pay', { count: pendingPayments }) },
              { id: 'ads', label: t('adm_tab_ads') },
              { id: 'redeem', label: t('adm_tab_redeem', { count: activeRedeemCount }) },
              {
                id: 'tasks',
                label: L(
                  `স্পেশাল টাস্ক (${activeTasksCount})`,
                  `Special Tasks (${activeTasksCount})`,
                  `स्पेशल टास्क (${activeTasksCount})`
                ),
              },
              { id: 'users', label: t('adm_tab_users') },
              { id: 'settings', label: t('adm_tab_settings') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`game-btn px-3.5 py-2 text-xs whitespace-nowrap shrink-0 ${
                subTab === tab.id ? 'game-btn-gold' : 'game-btn-slate'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="game-btn game-btn-slate h-10 px-4 text-xs whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {t('btn_refresh')}
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold border-2 ${
            notice.type === 'success'
              ? 'bg-[#0F3F23] border-[#34D399]/50 text-[#D1FAE5]'
              : 'bg-[#4C1118] border-[#F87171]/50 text-[#FEE2E2]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {loading ? (
        <div className="h-48 game-panel animate-pulse" />
      ) : (
        <>
          {/* 1. Withdrawals */}
          {subTab === 'withdrawals' && (
            <div className="game-panel overflow-hidden">
              <div className="px-5 py-4 border-b border-[#2B3E66] bg-[#111A2E] flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">
                  {L(
                    'বিকাশ ও নগদ উইথড্র রিকুয়েস্ট',
                    'bKash & Nagad Withdrawal Requests',
                    'bKash और Nagad निकासी अनुरोध'
                  )}
                </h2>
                {withdrawals.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportWithdrawalsCsv}
                    className="game-btn game-btn-slate h-9 px-3 text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {L('CSV এক্সপোর্ট', 'Export CSV', 'CSV निर्यात')}
                  </button>
                )}
              </div>
              {withdrawals.length === 0 ? (
                <p className="p-6 text-xs text-[#CBD5E1]">
                  {L('কোনো উইথড্র রিকুয়েস্ট নেই।', 'No withdrawal requests yet.', 'अभी कोई निकासी अनुरोध नहीं है।')}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#111A2E] text-[#CBD5E1] border-b border-[#2B3E66]">
                      <tr>
                        <th className="py-3 px-4 font-bold">{L('ইউজার', 'User', 'यूज़र')}</th>
                        <th className="py-3 px-4 font-bold">{L('গেটওয়ে ও নম্বর', 'Gateway & Number', 'गेटवे व नंबर')}</th>
                        <th className="py-3 px-4 font-bold text-right">{L('কয়েন', 'Coins', 'कॉइन्स')}</th>
                        <th className="py-3 px-4 font-bold text-right">{L('টাকা (BDT)', 'Amount (BDT)', 'राशि (BDT)')}</th>
                        <th className="py-3 px-4 font-bold">{L('স্ট্যাটাস', 'Status', 'स्थिति')}</th>
                        <th className="py-3 px-4 font-bold text-right">{L('অ্যাকশন', 'Action', 'कार्रवाई')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#253659]">
                      {withdrawals.map((w) => (
                        <tr key={w.id} className="hover:bg-[#1E2E4E] transition-colors">
                          <td className="py-3 px-4">
                            <p className="font-bold text-white">{w.user_name}</p>
                            <p className="text-[11px] text-[#94A3B8] font-mono-num">
                              UID: {w.user_uid}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-mono-num text-[#E2E8F0]">
                            <span className="font-bold uppercase text-[#FBBF24]">{w.gateway}</span> ·{' '}
                            {w.account_number}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#E2E8F0]">
                            {w.coins_amount}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-[#4ADE80]">
                            ৳{w.bdt_amount}
                          </td>
                          <td className="py-3 px-4 font-bold capitalize">
                            <span
                              className={
                                w.status === 'approved'
                                  ? 'text-[#4ADE80]'
                                  : w.status === 'rejected'
                                  ? 'text-[#F87171]'
                                  : 'text-[#FBBF24]'
                              }
                            >
                              {w.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {w.status === 'pending' ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleProcessWithdrawal(w.id, 'approve')}
                                  className="game-btn game-btn-green px-3 py-1.5 text-xs"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleProcessWithdrawal(w.id, 'reject')}
                                  className="game-btn game-btn-red px-3 py-1.5 text-xs"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-[#94A3B8] font-semibold">Processed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 2. Payments (Recharges & Subscriptions) */}
          {subTab === 'payments' && (
            <div className="game-panel overflow-hidden">
              <div className="px-5 py-4 border-b border-[#2B3E66] bg-[#111A2E] flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">
                  {L(
                    'কয়েন রিচার্জ ও সাবস্ক্রিপশন রিকুয়েস্ট',
                    'Coin Recharge & Subscription Requests',
                    'कॉइन रिचार्ज और सब्सक्रिप्शन अनुरोध'
                  )}
                </h2>
                {payments.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportPaymentsCsv}
                    className="game-btn game-btn-slate h-9 px-3 text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {L('CSV এক্সপোর্ট', 'Export CSV', 'CSV निर्यात')}
                  </button>
                )}
              </div>
              {payments.length === 0 ? (
                <p className="p-6 text-xs text-[#CBD5E1]">
                  {L('কোনো পেমেন্ট রিকুয়েস্ট নেই।', 'No payment requests yet.', 'अभी कोई पेमेंट अनुरोध नहीं है।')}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#111A2E] text-[#CBD5E1] border-b border-[#2B3E66]">
                      <tr>
                        <th className="py-3 px-4 font-bold">{L('ইউজার', 'User', 'यूज़र')}</th>
                        <th className="py-3 px-4 font-bold">{L('ধরন', 'Type', 'प्रकार')}</th>
                        <th className="py-3 px-4 font-bold">{L('গেটওয়ে / TrxID', 'Gateway / TrxID', 'गेटवे / TrxID')}</th>
                        <th className="py-3 px-4 font-bold text-right">{L('টাকা', 'Amount', 'राशि')}</th>
                        <th className="py-3 px-4 font-bold">{L('স্ট্যাটাস', 'Status', 'स्थिति')}</th>
                        <th className="py-3 px-4 font-bold text-right">{L('অ্যাকশন', 'Action', 'कार्रवाई')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#253659]">
                      {payments.map((p) => (
                        <tr key={p.id} className="hover:bg-[#1E2E4E] transition-colors">
                          <td className="py-3 px-4">
                            <p className="font-bold text-white">{p.user_name}</p>
                            <p className="text-[11px] text-[#94A3B8] font-mono-num">
                              UID: {p.user_uid}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            {p.type === 'subscription' ? (
                              <span className="font-bold text-[#4ADE80]">
                                Auto-Play ({p.plan_days} {t('days_unit')})
                              </span>
                            ) : (
                              <span className="font-bold text-[#FBBF24]">
                                Recharge (+{p.coins_amount} {t('coins_unit')})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-num">
                            <p className="font-bold uppercase text-white">
                              {p.gateway} · {p.trx_id}
                            </p>
                            <p className="text-[11px] text-[#CBD5E1]">From: {p.sender_number}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-[#4ADE80]">
                            ৳{p.bdt_amount}
                          </td>
                          <td className="py-3 px-4 font-bold capitalize">
                            <span
                              className={
                                p.status === 'approved'
                                  ? 'text-[#4ADE80]'
                                  : p.status === 'rejected'
                                  ? 'text-[#F87171]'
                                  : 'text-[#FBBF24]'
                              }
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {p.status === 'pending' ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleProcessPayment(p.id, 'approve')}
                                  className="game-btn game-btn-green px-3 py-1.5 text-xs"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleProcessPayment(p.id, 'reject')}
                                  className="game-btn game-btn-red px-3 py-1.5 text-xs"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-[#94A3B8] font-semibold">Processed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 3. Admin Ads Manager */}
          {subTab === 'ads' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <form
                onSubmit={handleCreateAdminAd}
                className="lg:col-span-5 game-panel p-5 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#4ADE80]" />
                  <h2 className="text-sm font-bold text-white">
                    {L(
                      'অ্যাডমিন প্যানেল থেকে নতুন এড বসান',
                      'Publish New Ad from Admin Panel',
                      'एडमिन पैनल से नया विज्ञापन जोड़ें'
                    )}
                  </h2>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                    {L('এডের টাইটেল', 'Ad Title', 'विज्ञापन शीर्षक')}
                  </label>
                  <input
                    type="text"
                    required
                    value={adTitle}
                    onChange={(e) => setAdTitle(e.target.value)}
                    placeholder={L('যেমন: Sponsored Offer 1', 'e.g., Sponsored Offer 1', 'जैसे: Sponsored Offer 1')}
                    className="game-input w-full h-10 px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                    Adsterra / Target URL
                  </label>
                  <input
                    type="url"
                    required
                    value={adUrl}
                    onChange={(e) => setAdUrl(e.target.value)}
                    placeholder="https://..."
                    className="game-input w-full h-10 px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                      {L('সময় (সেকেন্ড)', 'Duration (sec)', 'समय (सेकंड)')}
                    </label>
                    <input
                      type="number"
                      required
                      min={5}
                      max={300}
                      value={adDuration}
                      onChange={(e) => setAdDuration(e.target.value)}
                      className="game-input w-full h-10 px-3 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                      {L('রিওয়ার্ড (কয়েন)', 'Reward (Coins)', 'रिवॉर्ड (कॉइन्स)')}
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={5000}
                      value={adReward}
                      onChange={(e) => setAdReward(e.target.value)}
                      className="game-input w-full h-10 px-3 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                      {L('কোড (ঐচ্ছিক)', 'Code (Optional)', 'कोड (वैकल्पिक)')}
                    </label>
                    <input
                      type="text"
                      maxLength={8}
                      value={adCode}
                      onChange={(e) => setAdCode(e.target.value)}
                      placeholder="EFEG"
                      className="game-input w-full h-10 px-3 text-sm font-mono-num uppercase"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-[#E2E8F0] cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={adPinned}
                    onChange={(e) => setAdPinned(e.target.checked)}
                    className="w-4 h-4 accent-[#F59E0B] rounded cursor-pointer"
                  />
                  <span>{t('adm_pin_checkbox')}</span>
                </label>

                <button
                  type="submit"
                  disabled={creatingAd}
                  className="game-btn game-btn-green w-full h-11 text-sm"
                >
                  {creatingAd
                    ? L('যোগ হচ্ছে...', 'Publishing...', 'जोड़ा जा रहा है...')
                    : L('হোম পেইজে এড পাবলিশ করুন', 'Publish Ad to Home Feed', 'होम फ़ीड पर विज्ञापन प्रकाशित करें')}
                </button>
              </form>

              <div className="lg:col-span-7 game-panel overflow-hidden">
                <div className="px-5 py-4 border-b border-[#2B3E66] bg-[#111A2E]">
                  <h2 className="text-sm font-bold text-white">
                    {L('সকল এড লিস্ট (Admin + Users)', 'All Ads List (Admin + Users)', 'सभी विज्ञापन (Admin + Users)')}
                  </h2>
                </div>
                <div className="divide-y divide-[#253659]">
                  {ads.map((ad) => {
                    const isBoosted = (ad.boost_expires_at ?? 0) > Date.now();
                    const isPinned = Boolean(ad.is_pinned);
                    const boostHours =
                      Number.parseInt(settingsForm?.boost_duration_hours || '6', 10) || 6;
                    return (
                      <div
                        key={ad.id}
                        className={`px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
                          isPinned ? 'bg-[#122D25]' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold font-mono-num text-[#FBBF24]">{ad.code}</span>
                            {isPinned && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4ADE80]">
                                <Pin className="w-3 h-3 fill-[#4ADE80]" />
                                {t('adm_pinned_tag')}
                              </span>
                            )}
                            {isBoosted && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#FBBF24]">
                                · ⚡ Boosted
                              </span>
                            )}
                            <span className="font-bold text-white truncate">
                              {ad.title}
                            </span>
                            <span className="text-[#CBD5E1]">
                              · {ad.is_admin_ad ? 'Admin Ad' : `User (${ad.owner_uid})`}
                            </span>
                          </div>
                          <p className="text-[#94A3B8] truncate max-w-md">{ad.url}</p>
                          <p className="text-[11px] text-[#CBD5E1] font-mono-num mt-0.5">
                            {ad.duration_seconds}s · +{ad.reward_coins} coins · {ad.views_count} views ·{' '}
                            <strong
                              className={
                                ad.status === 'active' ? 'text-[#4ADE80]' : 'text-[#FBBF24]'
                              }
                            >
                              {ad.status}
                            </strong>
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => void handleToggleAdPin(ad)}
                            className={`game-btn px-2.5 py-1.5 text-xs ${
                              isPinned ? 'game-btn-green' : 'game-btn-slate'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                            {isPinned ? t('adm_unpin_btn') : t('adm_pin_btn')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleAdBoost(ad)}
                            className={`game-btn px-2.5 py-1.5 text-xs ${
                              isBoosted ? 'game-btn-gold' : 'game-btn-slate'
                            }`}
                          >
                            <Zap className="w-3.5 h-3.5" />
                            {isBoosted ? 'Unboost' : `Boost (${boostHours}h)`}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleAdStatus(ad)}
                            className="game-btn game-btn-slate px-2.5 py-1.5 text-xs"
                          >
                            {ad.status === 'active' ? (
                              <>
                                <PauseCircle className="w-3.5 h-3.5 text-[#FBBF24]" />
                                Pause
                              </>
                            ) : (
                              <>
                                <PlayCircle className="w-3.5 h-3.5 text-[#4ADE80]" />
                                Activate
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAd(ad.id)}
                            aria-label={L('এড ডিলিট করুন', 'Delete Ad', 'विज्ञापन हटाएं')}
                            className="game-btn game-btn-red px-2.5 py-1.5 text-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 4. Redeem Codes Manager */}
          {subTab === 'redeem' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <form
                onSubmit={handleCreateRedeemCode}
                className="lg:col-span-5 game-panel p-5 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#FBBF24]" />
                  <h2 className="text-sm font-bold text-white">
                    {t('adm_redeem_create_title')}
                  </h2>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                    {t('adm_redeem_code_label')}
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={rCode}
                    onChange={(e) => setRCode(e.target.value.toUpperCase())}
                    placeholder={t('adm_redeem_code_ph')}
                    className="game-input w-full h-10 px-3 text-sm font-mono-num uppercase"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                      {t('adm_redeem_coins_label')}
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={1000000}
                      value={rCoins}
                      onChange={(e) => setRCoins(e.target.value)}
                      className="game-input w-full h-10 px-3 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                      {t('adm_redeem_max_label')}
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={1000000}
                      value={rMaxUses}
                      onChange={(e) => setRMaxUses(e.target.value)}
                      className="game-input w-full h-10 px-3 text-sm font-mono-num"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                    {t('adm_redeem_exp_label')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    value={rExpireDays}
                    onChange={(e) => setRExpireDays(e.target.value)}
                    className="game-input w-full h-10 px-3 text-sm font-mono-num"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creatingRedeem}
                  className="game-btn game-btn-green w-full h-11 text-sm"
                >
                  {creatingRedeem ? t('btn_wait') : t('adm_redeem_create_btn')}
                </button>
              </form>

              <div className="lg:col-span-7 game-panel overflow-hidden">
                <div className="px-5 py-4 border-b border-[#2B3E66] bg-[#111A2E]">
                  <h2 className="text-sm font-bold text-white">{t('adm_redeem_list_title')}</h2>
                </div>
                {redeemCodes.length === 0 ? (
                  <p className="p-6 text-xs text-[#CBD5E1]">{t('adm_redeem_empty')}</p>
                ) : (
                  <div className="divide-y divide-[#253659]">
                    {redeemCodes.map((item) => {
                      const usedCount = item.used_user_ids?.length ?? 0;
                      const isExpired = item.expires_at > 0 && Date.now() > item.expires_at;
                      const isFull = usedCount >= item.max_uses;
                      const pct = Math.min(
                        100,
                        Math.round((usedCount / Math.max(1, item.max_uses)) * 100)
                      );
                      return (
                        <div
                          key={item.id}
                          className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold font-mono-num text-sm text-white tracking-wider">
                                {item.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyRedeemCode(item)}
                                className="game-btn game-btn-slate px-2.5 py-1 text-[11px]"
                              >
                                {copiedRedeemId === item.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-[#4ADE80]" />
                                    {t('btn_copied')}
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    {t('btn_copy')}
                                  </>
                                )}
                              </button>
                              <span className="font-bold font-mono-num text-[#4ADE80]">
                                +{item.coins_reward} {t('coins_unit')}
                              </span>
                            </div>

                            <div className="mt-1.5 flex items-center gap-3 flex-wrap text-[11px] text-[#CBD5E1] font-mono-num">
                              <span>
                                {t('adm_redeem_used', {
                                  used: usedCount,
                                  max: item.max_uses,
                                })}
                              </span>
                              <span
                                className={`font-bold ${
                                  isExpired || isFull
                                    ? 'text-[#F87171]'
                                    : item.status === 'active'
                                    ? 'text-[#4ADE80]'
                                    : 'text-[#FBBF24]'
                                }`}
                              >
                                {isExpired
                                  ? 'Expired'
                                  : isFull
                                  ? 'Limit Reached'
                                  : item.status === 'active'
                                  ? 'Active'
                                  : 'Paused'}
                              </span>
                            </div>
                            <div className="mt-1.5 w-full max-w-xs h-2 rounded-full bg-[#0D1526] border border-[#293B60] overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#22C55E] to-[#FBBF24] rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleToggleRedeemStatus(item)}
                              className="game-btn game-btn-slate px-2.5 py-1.5 text-xs"
                            >
                              {item.status === 'active' ? (
                                <>
                                  <PauseCircle className="w-3.5 h-3.5 text-[#FBBF24]" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  <PlayCircle className="w-3.5 h-3.5 text-[#4ADE80]" />
                                  Activate
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteRedeemCode(item.id)}
                              aria-label="Delete redeem code"
                              className="game-btn game-btn-red px-2.5 py-1.5 text-xs"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4B. Special Tasks Manager */}
          {subTab === 'tasks' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <form
                onSubmit={handleCreateTask}
                className="lg:col-span-5 game-panel p-5 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-[#38BDF8]" />
                  <h2 className="text-sm font-bold text-white">
                    {L(
                      'নতুন স্পেশাল টাস্ক / অফার যোগ করুন',
                      'Add New Special Task / Offer',
                      'नया स्पेशल टास्क / ऑफ़र जोड़ें'
                    )}
                  </h2>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                    {L('টাস্কের নাম', 'Task Title', 'टास्क का नाम')}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={tTitle}
                    onChange={(e) => setTTitle(e.target.value)}
                    placeholder={L(
                      'যেমন: আমাদের টেলিগ্রাম চ্যানেলে জয়েন করুন',
                      'e.g., Join our Telegram channel',
                      'जैसे: हमारे टेलीग्राम चैनल से जुड़ें'
                    )}
                    className="game-input w-full h-10 px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                    {L(
                      'সংক্ষিপ্ত নির্দেশনা (ঐচ্ছিক)',
                      'Short Instructions (Optional)',
                      'संक्षिप्त निर्देश (वैकल्पिक)'
                    )}
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={tDesc}
                    onChange={(e) => setTDesc(e.target.value)}
                    placeholder={L(
                      'যেমন: চ্যানেল ওপেন করে জয়েন বাটনে চাপ দিন',
                      'e.g., Open channel and tap Join',
                      'जैसे: चैनल खोलकर Join दबाएं'
                    )}
                    className="game-input w-full h-10 px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                    {L('টাস্ক লিংক (URL)', 'Task Link (URL)', 'टास्क लिंक (URL)')}
                  </label>
                  <input
                    type="url"
                    required
                    value={tUrl}
                    onChange={(e) => setTUrl(e.target.value)}
                    placeholder="https://t.me/... / https://youtube.com/..."
                    className="game-input w-full h-10 px-3 text-sm font-mono-num"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                      {L('প্ল্যাটফর্ম', 'Platform', 'प्लेटफ़ॉर्म')}
                    </label>
                    <select
                      value={tPlatform}
                      onChange={(e) =>
                        setTPlatform(
                          e.target.value as 'telegram' | 'youtube' | 'website' | 'social'
                        )
                      }
                      className="game-input w-full h-10 px-3 text-xs"
                    >
                      <option value="telegram">Telegram</option>
                      <option value="youtube">YouTube</option>
                      <option value="website">Website / Offer</option>
                      <option value="social">Social / Page</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E2E8F0] mb-1">
                      {L('পুরস্কার (Coins)', 'Reward (Coins)', 'पुरस्कार (कॉइन्स)')}
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={10000}
                      value={tReward}
                      onChange={(e) => setTReward(e.target.value)}
                      className="game-input w-full h-10 px-3 text-sm font-mono-num"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingTask}
                  className="game-btn game-btn-blue w-full h-11 text-sm"
                >
                  <Plus className="w-4 h-4" />
                  {creatingTask
                    ? L('যোগ হচ্ছে...', 'Publishing...', 'जोड़ा जा रहा है...')
                    : L('স্পেশাল টাস্ক পাবলিশ করুন', 'Publish Special Task', 'स्पेशल टास्क प्रकाशित करें')}
                </button>
              </form>

              <div className="lg:col-span-7 game-panel overflow-hidden">
                <div className="px-5 py-4 border-b border-[#2B3E66] bg-[#111A2E]">
                  <h2 className="text-sm font-bold text-white">
                    {L(
                      `সকল স্পেশাল টাস্ক (${specialTasks.length})`,
                      `All Special Tasks (${specialTasks.length})`,
                      `सभी स्पेशल टास्क (${specialTasks.length})`
                    )}
                  </h2>
                </div>
                {specialTasks.length === 0 ? (
                  <p className="p-6 text-xs text-[#CBD5E1]">
                    {L(
                      'এখনো কোনো স্পেশাল টাস্ক যোগ করা হয়নি।',
                      'No special tasks added yet.',
                      'अभी तक कोई स्पेशल टास्क नहीं जोड़ा गया है।'
                    )}
                  </p>
                ) : (
                  <div className="divide-y divide-[#253659]">
                    {specialTasks.map((task) => {
                      const doneCount = task.completed_user_ids?.length ?? 0;
                      const platformLabel =
                        task.platform === 'telegram'
                          ? 'Telegram'
                          : task.platform === 'youtube'
                          ? 'YouTube'
                          : task.platform === 'social'
                          ? 'Social'
                          : 'Website';
                      return (
                        <div
                          key={task.id}
                          className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1 font-bold text-[#38BDF8]">
                                {task.platform === 'telegram' ? (
                                  <Send className="w-3.5 h-3.5" />
                                ) : task.platform === 'youtube' ? (
                                  <PlayCircle className="w-3.5 h-3.5 text-[#F87171]" />
                                ) : (
                                  <Globe className="w-3.5 h-3.5 text-[#4ADE80]" />
                                )}
                                {platformLabel}
                              </span>
                              <span className="text-[#475569]">·</span>
                              <span className="font-bold text-sm text-white truncate">
                                {task.title}
                              </span>
                              <span className="font-bold font-mono-num text-[#FBBF24]">
                                +{task.reward_coins} {t('coins_unit')}
                              </span>
                            </div>
                            {task.description && (
                              <p className="text-[11px] text-[#CBD5E1] mt-0.5 truncate">
                                {task.description}
                              </p>
                            )}
                            <div className="mt-1 flex items-center gap-3 flex-wrap text-[11px] text-[#94A3B8] font-mono-num">
                              <a
                                href={task.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline truncate max-w-[260px]"
                              >
                                {task.url}
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                              <span>
                                {L(`সম্পন্ন: ${doneCount} জন`, `Completed: ${doneCount}`, `पूर्ण: ${doneCount}`)}
                              </span>
                              <span
                                className={`font-bold ${
                                  task.status === 'active' ? 'text-[#4ADE80]' : 'text-[#FBBF24]'
                                }`}
                              >
                                {task.status === 'active' ? 'Active' : 'Paused'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleToggleTaskStatus(task)}
                              className="game-btn game-btn-slate px-2.5 py-1.5 text-xs"
                            >
                              {task.status === 'active' ? (
                                <>
                                  <PauseCircle className="w-3.5 h-3.5 text-[#FBBF24]" />
                                  Pause
                                </>
                              ) : (
                                <>
                                  <PlayCircle className="w-3.5 h-3.5 text-[#4ADE80]" />
                                  Activate
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTask(task.id)}
                              aria-label="Delete task"
                              className="game-btn game-btn-red px-2.5 py-1.5 text-xs"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. Users Manager */}
          {subTab === 'users' && (
            <div className="game-panel overflow-hidden">
              <div className="px-5 py-4 border-b border-[#2B3E66] bg-[#111A2E] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#4ADE80]" />
                  <h2 className="text-sm font-bold text-white">
                    {L('ইউজার ম্যানেজমেন্ট', 'User Management', 'यूज़र प्रबंधन')}
                  </h2>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={L(
                      'UID, নাম বা ইমেইল খুঁজুন...',
                      'Search UID, name or email...',
                      'UID, नाम या ईमेल खोजें...'
                    )}
                    className="game-input w-full h-10 pl-9 pr-3 text-xs"
                  />
                </div>
              </div>

              <div className="divide-y divide-[#253659]">
                {filteredUsers.map((u) => {
                  const coinInputVal = coinInputs[u.id] ?? '100';
                  const autoDaysVal = autoDaysInputs[u.id] ?? '7';
                  const remainingMs = u.auto_play_expires_at - Date.now();
                  const hasAuto = remainingMs > 0;
                  const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
                  const remainingHours = Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000)));
                  const autoRemainingLabel =
                    remainingMs >= 24 * 60 * 60 * 1000
                      ? L(`${remainingDays} দিন বাকি`, `${remainingDays}d left`, `${remainingDays} दिन शेष`)
                      : L(`${remainingHours} ঘন্টা বাকি`, `${remainingHours}h left`, `${remainingHours} घंटे शेष`);
                  return (
                    <div
                      key={u.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-white">{u.name}</span>
                          <span className="font-mono-num text-[#CBD5E1]">UID: {u.uid}</span>
                          {u.vip && (
                            <span className="font-bold text-[#FBBF24]">
                              · VIP: {u.vip.label}
                            </span>
                          )}
                          {u.role === 'admin' && (
                            <span className="font-bold text-[#4ADE80] inline-flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5" /> Admin
                            </span>
                          )}
                          {u.status === 'banned' && (
                            <span className="font-bold text-[#F87171]">· Banned</span>
                          )}
                          {u.referral_blocked_reason && (
                            <span className="px-2 py-0.5 rounded-md bg-[#2A1D09] border border-[#F59E0B]/40 text-[11px] font-bold text-[#FDE68A]">
                              Self-Ref Blocked ({u.referral_blocked_reason})
                            </span>
                          )}
                        </div>
                        <p className="text-[#CBD5E1]">
                          {u.email}
                          {(u.last_ip || u.register_ip) && (
                            <span className="ml-2 font-mono-num text-xs text-[#94A3B8]">
                              · IP: {u.last_ip || u.register_ip}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 font-mono-num text-[#E2E8F0]">
                          {L('কয়েন:', 'Coins:', 'कॉइन्स:')}{' '}
                          <strong className="text-[#FBBF24]">{u.coins}</strong> ·{' '}
                          {L('লিংক:', 'Links:', 'लिंक:')} {u.links_count ?? 0}/10 ·{' '}
                          {L('ভিউ:', 'Views:', 'व्यूज:')} {u.total_ads_viewed} ·{' '}
                          {L('রেফার:', 'Refs:', 'रेफर:')} {u.referral_count ?? 0} ·{' '}
                          {L('অটো-প্লে:', 'Auto:', 'ऑटो:')}{' '}
                          <strong className={hasAuto ? 'text-[#4ADE80]' : 'text-[#94A3B8]'}>
                            {hasAuto
                              ? `${L('চালু', 'Active', 'सक्रिय')} (${autoRemainingLabel})`
                              : L('বন্ধ', 'Off', 'बंद')}
                          </strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            value={coinInputVal}
                            onChange={(e) =>
                              setCoinInputs((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            className="game-input w-20 h-9 px-2 font-mono-num text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void handleUserUpdate(u, {
                                coinsDelta: Math.abs(Number.parseInt(coinInputVal, 10) || 0),
                              })
                            }
                            className="game-btn game-btn-green h-9 px-2.5 text-xs"
                          >
                            <Coins className="w-3.5 h-3.5" />+ {L('কয়েন', 'Coins', 'कॉइन्स')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleUserUpdate(u, {
                                coinsDelta: -Math.abs(Number.parseInt(coinInputVal, 10) || 0),
                              })
                            }
                            className="game-btn game-btn-gold h-9 px-2.5 text-xs"
                          >
                            - {L('কয়েন', 'Coins', 'कॉइन्स')}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            value={autoDaysVal}
                            onChange={(e) =>
                              setAutoDaysInputs((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            title={L('অটো-প্লে দিন সংখ্যা', 'Auto-Play Days', 'ऑटो-प्ले दिन')}
                            className="game-input w-16 h-9 px-2 font-mono-num text-xs"
                          />
                          {hasAuto ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const days = Math.max(
                                    1,
                                    Math.min(3650, Number.parseInt(autoDaysVal, 10) || 7)
                                  );
                                  void handleUserUpdate(u, { addAutoPlayDays: days });
                                }}
                                className="game-btn game-btn-blue h-9 px-2.5 text-xs"
                              >
                                <PlayCircle className="w-3.5 h-3.5" />
                                {L(`+${autoDaysVal || 7} দিন`, `+${autoDaysVal || 7}d`, `+${autoDaysVal || 7} दिन`)}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUserUpdate(u, { clearAutoPlay: true })}
                                className="game-btn game-btn-red h-9 px-2.5 text-xs"
                              >
                                <PauseCircle className="w-3.5 h-3.5" />
                                {L('OFF করুন', 'Turn OFF', 'OFF करें')}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const days = Math.max(
                                  1,
                                  Math.min(3650, Number.parseInt(autoDaysVal, 10) || 7)
                                );
                                void handleUserUpdate(u, { setAutoPlayDays: days });
                              }}
                              className="game-btn game-btn-green h-9 px-2.5 text-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {L(
                                `ON করুন (${autoDaysVal || 7} দিন)`,
                                `Turn ON (${autoDaysVal || 7}d)`,
                                `ON करें (${autoDaysVal || 7} दिन)`
                              )}
                            </button>
                          )}
                        </div>

                        {u.id !== currentUser.id && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleUserUpdate(u, {
                                status: u.status === 'active' ? 'banned' : 'active',
                              })
                            }
                            className={`game-btn h-9 px-3 text-xs ${
                              u.status === 'active' ? 'game-btn-red' : 'game-btn-green'
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" />
                            {u.status === 'active' ? 'Ban' : 'Unban'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. Settings & cPanel Guide */}
          {subTab === 'settings' && settingsForm && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <form
                onSubmit={handleSaveSettings}
                className="lg:col-span-7 game-panel p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#FBBF24]" />
                  <h2 className="text-sm font-bold text-white">
                    {L(
                      'গেটওয়ে, কয়েন রেট ও সাবস্ক্রিপশন সেটিংস',
                      'Gateway, Coin Rate & Subscription Settings',
                      'गेटवे, कॉइन रेट और सब्सक्रिप्शन सेटिंग्स'
                    )}
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-[#E2E8F0] mb-1">
                      {L(
                        'বিকাশ পার্সোনাল/মার্চেন্ট নম্বর',
                        'bKash Personal/Merchant Number',
                        'bKash पर्सनल/मर्चेंट नंबर'
                      )}
                    </label>
                    <input
                      type="text"
                      value={settingsForm.bkash_number}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, bkash_number: e.target.value })
                      }
                      className="game-input w-full h-10 px-3 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#E2E8F0] mb-1">
                      {L(
                        'নগদ পার্সোনাল/মার্চেন্ট নম্বর',
                        'Nagad Personal/Merchant Number',
                        'Nagad पर्सनल/मर्चेंट नंबर'
                      )}
                    </label>
                    <input
                      type="text"
                      value={settingsForm.nagad_number}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, nagad_number: e.target.value })
                      }
                      className="game-input w-full h-10 px-3 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#E2E8F0] mb-1">
                      {L('১০ টাকায় কত কয়েন (Rate)', 'Coins per 10 BDT (Rate)', '10 BDT में कितने कॉइन्स (रेट)')}
                    </label>
                    <input
                      type="number"
                      value={settingsForm.coins_per_10_bdt}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, coins_per_10_bdt: e.target.value })
                      }
                      className="game-input w-full h-10 px-3 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#E2E8F0] mb-1">
                      {L('সর্বনিম্ন উইথড্র (Coins)', 'Minimum Withdraw (Coins)', 'न्यूनतम निकासी (कॉइन्स)')}
                    </label>
                    <input
                      type="number"
                      value={settingsForm.min_withdraw_coins}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, min_withdraw_coins: e.target.value })
                      }
                      className="game-input w-full h-10 px-3 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#E2E8F0] mb-1">
                      {L('প্রতি ভিউয়ে মালিকের কয়েন খরচ', 'Owner Cost Per View (Coins)', 'प्रति व्यू मालिक का खर्च (कॉइन्स)')}
                    </label>
                    <input
                      type="number"
                      value={settingsForm.owner_view_cost_coins}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          owner_view_cost_coins: e.target.value,
                        })
                      }
                      className="game-input w-full h-10 px-3 font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#E2E8F0] mb-1">
                      {L('নতুন ইউজার ওয়েলকাম বোনাস (Coins)', 'Welcome Bonus (Coins)', 'नया यूज़र वेलकम बोनस (कॉइन्स)')}
                    </label>
                    <input
                      type="number"
                      value={settingsForm.welcome_bonus_coins}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          welcome_bonus_coins: e.target.value,
                        })
                      }
                      className="game-input w-full h-10 px-3 font-mono-num"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#E2E8F0] mb-1">
                      {L(
                        'শো হওয়ার আগে মিনিমাম ৫টি লিংক শর্ত',
                        'Require Minimum 5 Links Before Receiving Views',
                        'व्यूज पाने से पहले न्यूनतम 5 लिंक की शर्त'
                      )}
                    </label>
                    <select
                      value={settingsForm.require_min_5_links}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          require_min_5_links: e.target.value,
                        })
                      }
                      className="game-input w-full h-10 px-3"
                    >
                      <option value="false">
                        {L('বন্ধ (১টি লিংক দিলেই শো হবে)', 'Off (Show with just 1 link)', 'बंद (1 लिंक से ही दिखेगा)')}
                      </option>
                      <option value="true">
                        {L('চালু (কমপক্ষে ৫টি লিংক লাগবে)', 'On (At least 5 links required)', 'चालू (कम से कम 5 लिंक ज़रूरी)')}
                      </option>
                    </select>
                  </div>

                  {/* Auto-Play Subscription Control Section */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66]">
                    <p className="font-bold text-[#4ADE80] mb-2">
                      {L(
                        'অটো-প্লে সাবস্ক্রিপশন কন্ট্রোল ও প্রাইস (শুধুমাত্র বিকাশ / নগদ)',
                        'Auto-Play Subscription Control & Pricing (bKash / Nagad Only)',
                        'ऑटो-प्ले सब्सक्रिप्शन नियंत्रण और कीमतें (केवल bKash / Nagad)'
                      )}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('অটো-প্লে সাবস্ক্রিপশন সিস্টেম (ON/OFF)', 'Auto-Play System (ON/OFF)', 'ऑटो-प्ले सिस्टम (ON/OFF)')}
                        </label>
                        <select
                          value={settingsForm.auto_play_enabled}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              auto_play_enabled: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3"
                        >
                          <option value="true">
                            {L('চালু (ON — বিকাশ/নগদে কেনা যাবে)', 'ON (Available via bKash/Nagad)', 'चालू (bKash/Nagad से खरीद)')}
                          </option>
                          <option value="false">{L('বন্ধ (OFF)', 'OFF (Disabled)', 'बंद (Disabled)')}</option>
                        </select>
                      </div>
                      <div className="game-subpanel p-3 flex items-center text-[11px] font-semibold text-[#FDE68A]">
                        {L(
                          'ইউজাররা কয়েন দিয়ে অটো-প্লে কিনতে পারবে না — শুধুমাত্র বিকাশ/নগদ পেমেন্ট অথবা ইউজার ট্যাব থেকে অ্যাডমিন দিন সেট করে ON/OFF করতে পারবেন।',
                          'Users cannot buy Auto-Play with coins — only via bKash/Nagad or by Admin setting days ON/OFF in the Users tab.',
                          'यूज़र्स कॉइन्स से ऑटो-प्ले नहीं खरीद सकते — केवल bKash/Nagad से या एडमिन Users टैब से दिन सेट करके ON/OFF कर सकते हैं।'
                        )}
                      </div>

                      <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-[#E2E8F0] mb-1">
                            {L('প্ল্যান ১ — দিন (Days)', 'Plan 1 — Days', 'प्लान 1 — दिन (Days)')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.plan_1_days}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, plan_1_days: e.target.value })
                            }
                            className="game-input w-full h-10 px-3 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-[#E2E8F0] mb-1">
                            {L('প্ল্যান ১ — প্রাইস (BDT)', 'Plan 1 — Price (BDT)', 'प्लान 1 — कीमत (BDT)')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.plan_7d_bdt}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, plan_7d_bdt: e.target.value })
                            }
                            className="game-input w-full h-10 px-3 font-mono-num"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-[#E2E8F0] mb-1">
                            {L('প্ল্যান ২ — দিন (Days)', 'Plan 2 — Days', 'प्लान 2 — दिन (Days)')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.plan_2_days}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, plan_2_days: e.target.value })
                            }
                            className="game-input w-full h-10 px-3 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-[#E2E8F0] mb-1">
                            {L('প্ল্যান ২ — প্রাইস (BDT)', 'Plan 2 — Price (BDT)', 'प्लान 2 — कीमत (BDT)')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.plan_15d_bdt}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, plan_15d_bdt: e.target.value })
                            }
                            className="game-input w-full h-10 px-3 font-mono-num"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-[#E2E8F0] mb-1">
                            {L('প্ল্যান ৩ — দিন (Days)', 'Plan 3 — Days', 'प्लान 3 — दिन (Days)')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.plan_3_days}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, plan_3_days: e.target.value })
                            }
                            className="game-input w-full h-10 px-3 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-[#E2E8F0] mb-1">
                            {L('প্ল্যান ৩ — প্রাইস (BDT)', 'Plan 3 — Price (BDT)', 'प्लान 3 — कीमत (BDT)')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.plan_30d_bdt}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, plan_30d_bdt: e.target.value })
                            }
                            className="game-input w-full h-10 px-3 font-mono-num"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Referral, Check-in & Mission Rewards Control Section */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66]">
                    <p className="font-bold text-[#4ADE80] mb-2">
                      {L(
                        'রেফারেল, ডেইলি চেক-ইন ও মিশন সেটিংস',
                        'Referral, Daily Check-in & Mission Settings',
                        'रेफरल, डेली चेक-इन और मिशन सेटिंग्स'
                      )}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('রেফারেল সাইনআপ বোনাস (Coins)', 'Referral Signup Bonus (Coins)', 'रेफरल साइनअप बोनस (कॉइन्स)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.referral_signup_bonus_coins}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              referral_signup_bonus_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('রেফারেল লাইফটাইম কমিশন (%)', 'Referral Lifetime Commission (%)', 'रेफरल लाइफटाइम कमीशन (%)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={settingsForm.referral_commission_percent}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              referral_commission_percent: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('ডেইলি চেক-ইন বোনাস (Coins)', 'Daily Check-in Bonus (Coins)', 'डेली चेक-इन बोनस (कॉइन्स)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.daily_checkin_coins}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              daily_checkin_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('ডেইলি মিশন টার্গেট (কতটি এড)', 'Daily Mission Target (Ads)', 'डेली मिशन लक्ष्य (विज्ञापन)')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.daily_mission_target_ads}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              daily_mission_target_ads: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('ডেইলি মিশন সম্পন্ন করলে বোনাস (Coins)', 'Daily Mission Reward (Coins)', 'डेली मिशन रिवॉर्ड (कॉइन्स)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.daily_mission_reward_coins}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              daily_mission_reward_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L(
                            'একই ডিভাইস বা একই IP থেকে রেফারেল নিয়ন্ত্রণ',
                            'Same-Device / Same-IP Anti-Fraud Referral Block',
                            'एक ही डिवाइस या IP से रेफरल रोक'
                          )}
                        </label>
                        <select
                          value={settingsForm.prevent_same_ip_device_referral ?? 'true'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              prevent_same_ip_device_referral: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3"
                        >
                          <option value="true">
                            {L(
                              'চালু (একই ডিভাইস বা IP থেকে রেফারেল বোনাস কাউন্ট হবে না)',
                              'On (Block same-device or same-IP referral bonus)',
                              'चालू (एक ही डिवाइस/IP पर रेफरल बोनस नहीं मिलेगा)'
                            )}
                          </option>
                          <option value="false">
                            {L('বন্ধ (সব রেফারেল কাউন্ট হবে)', 'Off (Allow all referrals)', 'बंद (सभी रेफरल गिने जाएंगे)')}
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Hourly Click Limit & Ad-Click Enforcement Section */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66]">
                    <p className="font-bold text-[#4ADE80] mb-2">
                      {L(
                        '১ ঘন্টার ক্লিক লিমিট, কুলডাউন ও এড-ক্লিক নিয়ম',
                        'Hourly Click Limit, Cooldown & Ad-Click Rules',
                        '1 घंटे की क्लिक सीमा, कूलडाउन और विज्ञापन-क्लिक नियम'
                      )}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L(
                            '১ ঘন্টায় সর্বোচ্চ ক্লিক (0 = আনলিমিটেড)',
                            'Max Clicks/Hour (0 = Unlimited)',
                            '1 घंटे में अधिकतम क्लिक (0 = असीमित)'
                          )}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.hourly_max_clicks}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              hourly_max_clicks: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L(
                            'একই এড পুনরায় দেখার বিরতি (মিনিট)',
                            'Same-Ad Cooldown (Minutes)',
                            'एक ही विज्ञापन कूलडाउन (मिनट)'
                          )}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.ad_cooldown_minutes}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              ad_cooldown_minutes: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L(
                            'ম্যানুয়াল এডে ক্লিক বাধ্যতামূলক?',
                            'Require Manual Ad Click?',
                            'मैनुअल विज्ञापन क्लिक अनिवार्य?'
                          )}
                        </label>
                        <select
                          value={settingsForm.require_ad_click}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              require_ad_click: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3"
                        >
                          <option value="true">
                            {L('হ্যাঁ (এডে ক্লিক করাই লাগবে)', 'Yes (Click required)', 'हाँ (क्लिक ज़रूरी है)')}
                          </option>
                          <option value="false">
                            {L('না (শুধু টাইমার দেখলেই হবে)', 'No (Timer only)', 'नहीं (केवल टाइमर)')}
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Per-Duration Reward & Owner Cost Table */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66]">
                    <p className="font-bold text-[#4ADE80] mb-1">
                      {L(
                        'সেকেন্ড অনুযায়ী এড দেখা ও এড দেওয়ার কয়েন সেটিংস',
                        'Per-Duration Viewer Reward & Owner Cost Settings',
                        'अवधि के अनुसार दर्शक रिवॉर्ड और मालिक खर्च सेटिंग्स'
                      )}
                    </p>
                    <p className="text-[11px] text-[#CBD5E1] mb-3">
                      {L(
                        'কোন সেকেন্ডের এড দেখলে ইউজার কত কয়েন পাবে এবং এড দিতে মালিকের কত কয়েন খরচ হবে তা নির্ধারণ করুন।',
                        'Set how many coins viewers earn and link owners spend for each ad duration.',
                        'प्रत्येक विज्ञापन अवधि के लिए दर्शक को मिलने वाले और मालिक के खर्च होने वाले कॉइन्स तय करें।'
                      )}
                    </p>
                    <div className="game-subpanel overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#0D1526] text-[#CBD5E1] border-b border-[#2B3E66]">
                          <tr>
                            <th className="py-2.5 px-3 font-bold">
                              {L('সময় (সেকেন্ড)', 'Duration (sec)', 'समय (सेकंड)')}
                            </th>
                            <th className="py-2.5 px-3 font-bold">
                              {L('দেখলে পাবে (Coins)', 'Viewer Reward (Coins)', 'देखने पर (कॉइन्स)')}
                            </th>
                            <th className="py-2.5 px-3 font-bold">
                              {L('এড দিতে খরচ (Coins/ভিউ)', 'Owner Cost (Coins/view)', 'मालिक खर्च (कॉइन्स/व्यू)')}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#253659]">
                          {(
                            [
                              {
                                sec: '10',
                                rewardKey: 'reward_10s_coins',
                                costKey: 'cost_10s_coins',
                              },
                              {
                                sec: '15',
                                rewardKey: 'reward_15s_coins',
                                costKey: 'cost_15s_coins',
                              },
                              {
                                sec: '20',
                                rewardKey: 'reward_20s_coins',
                                costKey: 'cost_20s_coins',
                              },
                              {
                                sec: '30',
                                rewardKey: 'reward_30s_coins',
                                costKey: 'cost_30s_coins',
                              },
                              {
                                sec: '45',
                                rewardKey: 'reward_45s_coins',
                                costKey: 'cost_45s_coins',
                              },
                              {
                                sec: '60',
                                rewardKey: 'reward_60s_coins',
                                costKey: 'cost_60s_coins',
                              },
                            ] as const
                          ).map((row) => (
                            <tr key={row.sec}>
                              <td className="py-2 px-3 font-bold text-white whitespace-nowrap font-mono-num">
                                {row.sec} {t('sec_unit')}
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  min={1}
                                  value={settingsForm[row.rewardKey]}
                                  onChange={(e) =>
                                    setSettingsForm({
                                      ...settingsForm,
                                      [row.rewardKey]: e.target.value,
                                    })
                                  }
                                  className="game-input w-full h-9 px-2.5 font-mono-num"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  min={1}
                                  value={settingsForm[row.costKey]}
                                  onChange={(e) =>
                                    setSettingsForm({
                                      ...settingsForm,
                                      [row.costKey]: e.target.value,
                                    })
                                  }
                                  className="game-input w-full h-9 px-2.5 font-mono-num"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Live Notice & Lucky Spin Wheel Settings */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66] space-y-3">
                    <p className="font-bold text-[#38BDF8] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      {L(
                        'হোম পেইজ লাইভ নোটিস ও লাকি স্পিন সেটিংস',
                        'Home Live Notice & Lucky Spin Settings',
                        'होम लाइव नोटिस और लकी स्पिन सेटिंग्स'
                      )}
                    </p>
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L(
                          'হোম পেইজ লাইভ নোটিস ব্যানার (খালি রাখলে দেখাবে না)',
                          'Home Live Notice Banner (leave empty to hide)',
                          'होम लाइव नोटिस बैनर (छुपाने के लिए खाली छोड़ें)'
                        )}
                      </label>
                      <input
                        type="text"
                        maxLength={240}
                        value={settingsForm.site_notice_text ?? ''}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            site_notice_text: e.target.value,
                          })
                        }
                        placeholder={L(
                          'যেমন: আজ বিকাশ পেমেন্ট ১০০% চালু আছে — সবাই দ্রুত উইথড্র দিন!',
                          'e.g., bKash payouts active 100% today — withdraw anytime!',
                          'जैसे: आज पेमेंट 100% चालू है — तुरंत निकासी करें!'
                        )}
                        className="game-input w-full h-10 px-3 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('লাকি স্পিন হুইল', 'Lucky Spin Wheel', 'लकी स्पिन व्हील')}
                        </label>
                        <select
                          value={settingsForm.spin_enabled ?? 'true'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              spin_enabled: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3"
                        >
                          <option value="true">{L('চালু', 'Enabled', 'चालू')}</option>
                          <option value="false">{L('বন্ধ', 'Disabled', 'बंद')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('দৈনিক ফ্রি স্পিন টিকিট', 'Daily Free Spin Tickets', 'दैनिक मुफ्त स्पिन टिकट')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          value={settingsForm.spin_daily_free ?? '1'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              spin_daily_free: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('কত এডে ১টি ফ্রি স্পিন?', 'Ads Per Free Spin', 'कितने विज्ञापन पर 1 स्पिन?')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={settingsForm.spin_ads_per_ticket ?? '10'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              spin_ads_per_ticket: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Mystery Box & Weekly Prize Pool Settings */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66] space-y-3">
                    <p className="font-bold text-[#FBBF24] flex items-center gap-1.5">
                      <Package className="w-4 h-4" />
                      {L(
                        'ট্রেজার বক্স ও সাপ্তাহিক লিডারবোর্ড পুরস্কার পুল',
                        'Treasure Box & Weekly Leaderboard Prize Pool',
                        'ट्रेज़र बॉक्स और साप्ताहिक लीडरबोर्ड पुरस्कार पूल'
                      )}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('ট্রেজার বক্স', 'Treasure Box', 'ट्रेज़र बॉक्स')}
                        </label>
                        <select
                          value={settingsForm.mystery_box_enabled ?? 'true'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              mystery_box_enabled: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3"
                        >
                          <option value="true">{L('চালু', 'Enabled', 'चालू')}</option>
                          <option value="false">{L('বন্ধ', 'Disabled', 'बंद')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('বিরতি (মিনিট)', 'Cooldown (min)', 'कूलडाउन (मिनट)')}
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={1440}
                          value={settingsForm.mystery_box_cooldown_minutes ?? '120'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              mystery_box_cooldown_minutes: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('সর্বনিম্ন কয়েন', 'Min Coins', 'न्यूनतम कॉइन्स')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.mystery_box_min_coins ?? '5'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              mystery_box_min_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('সর্বোচ্চ কয়েন', 'Max Coins', 'अधिकतम कॉइन्स')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.mystery_box_max_coins ?? '30'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              mystery_box_max_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('সাপ্তাহিক পুরস্কার', 'Weekly Prizes', 'साप्ताहिक पुरस्कार')}
                        </label>
                        <select
                          value={settingsForm.weekly_prize_enabled ?? 'true'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              weekly_prize_enabled: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3"
                        >
                          <option value="true">{L('চালু', 'Enabled', 'चालू')}</option>
                          <option value="false">{L('বন্ধ', 'Disabled', 'बंद')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('১ম স্থান পুরস্কার', '1st Place Prize', 'प्रथम स्थान पुरस्कार')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.weekly_prize_1_coins ?? '200'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              weekly_prize_1_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('২য় স্থান পুরস্কার', '2nd Place Prize', 'द्वितीय स्थान पुरस्कार')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.weekly_prize_2_coins ?? '100'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              weekly_prize_2_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('৩য় স্থান পুরস্কার', '3rd Place Prize', 'तृतीय स्थान पुरस्कार')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.weekly_prize_3_coins ?? '50'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              weekly_prize_3_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Ad Boost & VIP Level Settings Section */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66] space-y-3">
                    <p className="font-bold text-[#FBBF24]">
                      {L(
                        'এড বুস্ট ও VIP লেভেল সেটিংস (Bronze / Silver / Gold)',
                        'Ad Boost & VIP Tier Settings (Bronze / Silver / Gold)',
                        'विज्ञापन Boost और VIP लेवल सेटिंग्स (Bronze / Silver / Gold)'
                      )}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('এড বুস্ট খরচ (Coins)', 'Ad Boost Cost (Coins)', 'विज्ञापन Boost खर्च (कॉइन्स)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.boost_cost_coins}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              boost_cost_coins: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('বুস্ট মেয়াদ (ঘন্টা)', 'Boost Duration (Hours)', 'Boost अवधि (घंटे)')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.boost_duration_hours}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              boost_duration_hours: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('Bronze উইথড্র ফি (%)', 'Bronze Withdraw Fee (%)', 'Bronze निकासी शुल्क (%)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          step="0.5"
                          value={settingsForm.vip_bronze_fee_pct}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              vip_bronze_fee_pct: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                    </div>

                    <div className="game-subpanel p-3.5 space-y-2.5">
                      <p className="font-bold text-[#E2E8F0]">
                        {L('Silver VIP শর্ত ও সুবিধা', 'Silver VIP Requirements & Perks', 'Silver VIP शर्तें और लाभ')}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#CBD5E1] mb-1">
                            {L('মোট এড দেখা', 'Total Ads Viewed', 'कुल विज्ञापन देखे')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.vip_silver_ads}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, vip_silver_ads: e.target.value })
                            }
                            className="game-input w-full h-9 px-2.5 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#CBD5E1] mb-1">
                            {L('অথবা মোট রেফার', 'Or Total Referrals', 'या कुल रेफरल')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.vip_silver_refs}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, vip_silver_refs: e.target.value })
                            }
                            className="game-input w-full h-9 px-2.5 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#CBD5E1] mb-1">
                            {L('প্রতি এডে বোনাস (%)', 'Bonus Per Ad (%)', 'प्रति विज्ञापन बोनस (%)')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={settingsForm.vip_silver_bonus_pct}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                vip_silver_bonus_pct: e.target.value,
                              })
                            }
                            className="game-input w-full h-9 px-2.5 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#CBD5E1] mb-1">
                            {L('উইথড্র ফি (%)', 'Withdraw Fee (%)', 'निकासी शुल्क (%)')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step="0.5"
                            value={settingsForm.vip_silver_fee_pct}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                vip_silver_fee_pct: e.target.value,
                              })
                            }
                            className="game-input w-full h-9 px-2.5 font-mono-num"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#242017] border-2 border-[#F59E0B]/40 p-3.5 space-y-2.5">
                      <p className="font-bold text-[#FBBF24]">
                        {L('Gold VIP শর্ত ও সুবিধা', 'Gold VIP Requirements & Perks', 'Gold VIP शर्तें और लाभ')}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#FEF3C7] mb-1">
                            {L('মোট এড দেখা', 'Total Ads Viewed', 'कुल विज्ञापन देखे')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.vip_gold_ads}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, vip_gold_ads: e.target.value })
                            }
                            className="game-input w-full h-9 px-2.5 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#FEF3C7] mb-1">
                            {L('অথবা মোট রেফার', 'Or Total Referrals', 'या कुल रेफरल')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={settingsForm.vip_gold_refs}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, vip_gold_refs: e.target.value })
                            }
                            className="game-input w-full h-9 px-2.5 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#FEF3C7] mb-1">
                            {L('প্রতি এডে বোনাস (%)', 'Bonus Per Ad (%)', 'प्रति विज्ञापन बोनस (%)')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={settingsForm.vip_gold_bonus_pct}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                vip_gold_bonus_pct: e.target.value,
                              })
                            }
                            className="game-input w-full h-9 px-2.5 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#FEF3C7] mb-1">
                            {L('উইথড্র ফি (%)', 'Withdraw Fee (%)', 'निकासी शुल्क (%)')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step="0.5"
                            value={settingsForm.vip_gold_fee_pct}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                vip_gold_fee_pct: e.target.value,
                              })
                            }
                            className="game-input w-full h-9 px-2.5 font-mono-num"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Raffle, Quiz & Tap Miner Arcade Settings */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66] space-y-3">
                    <p className="font-bold text-[#FBBF24] flex items-center gap-1.5">
                      <Brain className="w-4 h-4" />
                      {L(
                        'র‍্যাফেল জ্যাকপট, কুইজ ও ট্যাপ মাইনার সেটিংস',
                        'Raffle Jackpot, Quiz & Tap Miner Settings',
                        'रैफ़ल जैकपॉट, क्विज़ और टैप माइनर सेटिंग्स'
                      )}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('র‍্যাফেল ড্র', 'Raffle Draw', 'रैफ़ल ड्रॉ')}
                        </label>
                        <select
                          value={settingsForm.raffle_enabled ?? 'true'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, raffle_enabled: e.target.value })
                          }
                          className="game-input w-full h-9 px-2"
                        >
                          <option value="true">{L('চালু', 'Enabled', 'चालू')}</option>
                          <option value="false">{L('বন্ধ', 'Disabled', 'बंद')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('টিকিট মূল্য', 'Ticket Cost', 'टिकट मूल्य')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.raffle_ticket_cost ?? '20'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, raffle_ticket_cost: e.target.value })
                          }
                          className="game-input w-full h-9 px-2.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('বেস পুল', 'Base Pool', 'बेस पूल')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settingsForm.raffle_base_pool ?? '100'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, raffle_base_pool: e.target.value })
                          }
                          className="game-input w-full h-9 px-2.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('হাউস কাট (%)', 'House Cut (%)', 'हाउस कट (%)')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={settingsForm.raffle_house_cut_pct ?? '15'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, raffle_house_cut_pct: e.target.value })
                          }
                          className="game-input w-full h-9 px-2.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('সর্বোচ্চ টিকিট', 'Max Tickets', 'अधिकतम टिकट')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.raffle_max_tickets_per_user ?? '20'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              raffle_max_tickets_per_user: e.target.value,
                            })
                          }
                          className="game-input w-full h-9 px-2.5 font-mono-num"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('ডেইলি কুইজ', 'Daily Quiz', 'डेली क्विज़')}
                        </label>
                        <select
                          value={settingsForm.quiz_enabled ?? 'true'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, quiz_enabled: e.target.value })
                          }
                          className="game-input w-full h-9 px-2.5"
                        >
                          <option value="true">{L('চালু', 'Enabled', 'चालू')}</option>
                          <option value="false">{L('বন্ধ', 'Disabled', 'बंद')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('দৈনিক প্রশ্ন লিমিট', 'Daily Questions Limit', 'दैनिक प्रश्न सीमा')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={settingsForm.quiz_daily_limit ?? '3'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, quiz_daily_limit: e.target.value })
                          }
                          className="game-input w-full h-9 px-2.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('সঠিক উত্তরে কয়েন', 'Coins Per Answer', 'सही उत्तर पर कॉइन्स')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.quiz_reward_coins ?? '10'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, quiz_reward_coins: e.target.value })
                          }
                          className="game-input w-full h-9 px-2.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('ট্যাপ মাইনিং গেম', 'Tap Miner Game', 'टैप माइनिंग गेम')}
                        </label>
                        <select
                          value={settingsForm.tap_game_enabled ?? 'true'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, tap_game_enabled: e.target.value })
                          }
                          className="game-input w-full h-9 px-2.5"
                        >
                          <option value="true">{L('চালু', 'Enabled', 'चालू')}</option>
                          <option value="false">{L('বন্ধ', 'Disabled', 'बंद')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('বিরতি (মিনিট)', 'Cooldown (min)', 'कूलडाउन (मिनट)')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.tap_game_cooldown_minutes ?? '120'}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              tap_game_cooldown_minutes: e.target.value,
                            })
                          }
                          className="game-input w-full h-9 px-2.5 font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#E2E8F0] mb-1">
                          {L('সর্বোচ্চ কয়েন', 'Max Coins', 'अधिकतम कॉइन्स')}
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={settingsForm.tap_game_max_coins ?? '20'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, tap_game_max_coins: e.target.value })
                          }
                          className="game-input w-full h-9 px-2.5 font-mono-num"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Maintenance Mode & Promo Popup Settings */}
                  <div className="sm:col-span-2 pt-3 border-t border-[#2B3E66] space-y-3">
                    <p className="font-bold text-[#38BDF8] flex items-center gap-1.5">
                      <Wrench className="w-4 h-4" />
                      {L(
                        'মেইনটেন্যান্স মোড ও প্রোমো পপ-আপ ব্যানার',
                        'Maintenance Mode & Promo Popup Banner',
                        'मेंटेनेंस मोड और प्रोमो पॉप-अप बैनर'
                      )}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('মেইনটেন্যান্স মোড', 'Maintenance Mode', 'मेंटेनेंस मोड')}
                        </label>
                        <select
                          value={settingsForm.maintenance_mode ?? 'false'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, maintenance_mode: e.target.value })
                          }
                          className="game-input w-full h-10 px-3"
                        >
                          <option value="false">{L('বন্ধ (সাইট লাইভ)', 'Off (Site Live)', 'बंद (साइट लाइव)')}</option>
                          <option value="true">
                            {L('চালু (শুধু অ্যাডমিন ঢুকতে পারবে)', 'On (Admin Only)', 'चालू (केवल एडमिन के लिए)')}
                          </option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('মেইনটেন্যান্স বার্তা', 'Maintenance Message', 'मेंटेनेंस संदेश')}
                        </label>
                        <input
                          type="text"
                          maxLength={300}
                          value={settingsForm.maintenance_message ?? ''}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              maintenance_message: e.target.value,
                            })
                          }
                          className="game-input w-full h-10 px-3"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('ওয়েলকাম / নোটিফিকেশন পপ-আপ', 'Welcome / Notification Popup', 'वेलकम / नोटिफिकेशन पॉप-अप')}
                        </label>
                        <select
                          value={settingsForm.popup_enabled ?? 'false'}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, popup_enabled: e.target.value })
                          }
                          className="game-input w-full h-10 px-3"
                        >
                          <option value="false">{L('বন্ধ', 'Off', 'बंद')}</option>
                          <option value="true">
                            {L('চালু (নির্ধারিত সময় পর পর দেখাবে)', 'On (Shows on set interval)', 'चालू (निर्धारित समय पर दिखेगा)')}
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('পপ-আপ টাইটেল', 'Popup Title', 'पॉप-अप शीर्षक')}
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={settingsForm.popup_title ?? ''}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, popup_title: e.target.value })
                          }
                          className="game-input w-full h-10 px-3"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('বাটনের লেখা (CTA)', 'Button Label (CTA)', 'बटन का टेक्स्ट (CTA)')}
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={settingsForm.popup_cta_text ?? ''}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, popup_cta_text: e.target.value })
                          }
                          className="game-input w-full h-10 px-3"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block font-semibold text-[#FBBF24] mb-1">
                          {L(
                            'কতক্ষণ পর পর নোটিফিকেশন শো করবে (মিনিট · ০ = প্রতি ভিজিটে ১ বার)',
                            'Notification Show Interval (Minutes · 0 = once per session)',
                            'कितनी देर बाद नोटिफिकेशन दिखेगा (मिनट · 0 = प्रति सत्र 1 बार)'
                          )}
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            max={1440}
                            value={settingsForm.popup_interval_minutes ?? '30'}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                popup_interval_minutes: e.target.value,
                              })
                            }
                            className="game-input w-28 h-10 px-3 font-mono-num"
                          />
                          {[
                            { val: '0', label: L('০ (১ বার)', '0 (Once)', '0 (1 बार)') },
                            { val: '5', label: L('৫ মিনিট', '5 min', '5 मिनट') },
                            { val: '15', label: L('১৫ মিনিট', '15 min', '15 मिनट') },
                            { val: '30', label: L('৩০ মিনিট', '30 min', '30 मिनट') },
                            { val: '60', label: L('৬০ মিনিট', '60 min', '60 मिनट') },
                          ].map((preset) => (
                            <button
                              key={preset.val}
                              type="button"
                              onClick={() =>
                                setSettingsForm({
                                  ...settingsForm,
                                  popup_interval_minutes: preset.val,
                                })
                              }
                              className={`game-btn h-9 px-3 text-xs ${
                                (settingsForm.popup_interval_minutes ?? '30') === preset.val
                                  ? 'game-btn-gold'
                                  : 'game-btn-slate'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block font-semibold text-[#E2E8F0] mb-1">
                          {L('পপ-আপ বিস্তারিত মেসেজ', 'Popup Message Details', 'पॉप-अप विस्तृत संदेश')}
                        </label>
                        <input
                          type="text"
                          maxLength={300}
                          value={settingsForm.popup_message ?? ''}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, popup_message: e.target.value })
                          }
                          className="game-input w-full h-10 px-3"
                        />
                      </div>
                      <div className="sm:col-span-3 pt-2 border-t border-[#2B3E66]/60">
                        <label className="block font-semibold text-[#38BDF8] mb-1">
                          {L(
                            'অ্যান্ড্রয়েড APK ডাউনলোড লিংক (ঐচ্ছিক — দিলে যেকোনো ব্রাউজার থেকে সরাসরি .apk ডাউনলোড হবে)',
                            'Android APK Download URL (Optional — enables direct .apk download in any browser)',
                            'एंड्रॉइड APK डाउनलोड लिंक (वैकल्पिक — किसी भी ब्राउज़र से सीधा .apk डाउनलोड)'
                          )}
                        </label>
                        <input
                          type="text"
                          maxLength={320}
                          value={settingsForm.apk_download_url ?? ''}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, apk_download_url: e.target.value })
                          }
                          placeholder="https://hoopa.shop/app.apk অথবা /app.apk (PWABuilder থেকে তৈরি .apk)"
                          className="game-input w-full h-10 px-3 font-mono-num"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className={`game-btn game-btn-green h-11 px-6 text-sm ${
                      savingSettings ? 'opacity-65 cursor-wait' : ''
                    }`}
                  >
                    {savingSettings ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    {savingSettings
                      ? L('সেভ হচ্ছে...', 'Saving...', 'सेव हो रहा है...')
                      : t('adm_save_settings')}
                  </button>

                  {settingsSavedToast && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F3F23] border border-[#34D399]/60 text-xs font-extrabold text-[#D1FAE5]">
                      <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />
                      {L('সফলভাবে সেভ হয়েছে!', 'Saved successfully!', 'सफलतापूर्वक सेव हुआ!')}
                    </span>
                  )}
                </div>
              </form>

              <div className="lg:col-span-5 space-y-5">
                {/* Happy Hour 2x Bonus Control Card */}
                <div className="game-panel p-5 space-y-3 border border-[#FBBF24]/50">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-[#FBBF24] fill-[#FBBF24]" />
                      <h2 className="text-sm font-bold text-white">
                        {L('হ্যাপি আওয়ার (2x বোনাস টাইম)', 'Happy Hour (Bonus Multiplier)', 'हैप्पी आवर (बोनस समय)')}
                      </h2>
                    </div>
                    {(() => {
                      const endsAt = Number.parseInt(settingsForm.happy_hour_ends_at || '0', 10) || 0;
                      const active = endsAt > Date.now();
                      return (
                        <span
                          className={`text-[11px] font-extrabold font-mono-num ${
                            active ? 'text-[#4ADE80]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {active
                            ? `${settingsForm.happy_hour_multiplier || '2'}x ${L('চালু', 'Live', 'चालू')}`
                            : L('বন্ধ আছে', 'Inactive', 'बंद है')}
                        </span>
                      );
                    })()}
                  </div>

                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {L(
                      'চালু করলে নির্ধারিত সময়ের জন্য হোম পেইজের সব এড দেখলে ইউজাররা গুণিতক কয়েন বোনাস পাবেন এবং সবার কাছে নোটিফিকেশন যাবে।',
                      'When active, viewers earn multiplied coins on every ad for the selected hours and receive a live notification.',
                      'सक्रिय करने पर चुने हुए समय के लिए सभी विज्ञापनों पर गुणित कॉइन बोनस मिलेगा और सभी यूज़र्स को नोटिफिकेशन जाएगा।'
                    )}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L('বোনাস গুণিতক', 'Bonus Multiplier', 'बोनस गुणक')}
                      </label>
                      <select
                        value={happyMultInput}
                        onChange={(e) => setHappyMultInput(e.target.value)}
                        className="game-input w-full h-10 px-3 font-mono-num"
                      >
                        <option value="1.5">1.5x {L('বোনাস', 'Bonus', 'बोनस')}</option>
                        <option value="2">2x (Double)</option>
                        <option value="3">3x (Triple)</option>
                        <option value="5">5x (Mega)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L('সময়সীমা (ঘন্টা)', 'Duration (Hours)', 'अवधि (घंटे)')}
                      </label>
                      <select
                        value={happyHoursInput}
                        onChange={(e) => setHappyHoursInput(e.target.value)}
                        className="game-input w-full h-10 px-3 font-mono-num"
                      >
                        <option value="1">1 {L('ঘন্টা', 'Hour', 'घंटा')}</option>
                        <option value="2">2 {L('ঘন্টা', 'Hours', 'घंटे')}</option>
                        <option value="6">6 {L('ঘন্টা', 'Hours', 'घंटे')}</option>
                        <option value="12">12 {L('ঘন্টা', 'Hours', 'घंटे')}</option>
                        <option value="24">24 {L('ঘন্টা', 'Hours', 'घंटे')}</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={togglingHappy}
                      onClick={() => void handleSetHappyHour()}
                      className="game-btn game-btn-gold h-10 text-xs"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      {togglingHappy ? '...' : L('হ্যাপি আওয়ার চালু', 'Start Happy Hour', 'हैप्पी आवर शुरू करें')}
                    </button>
                    <button
                      type="button"
                      disabled={togglingHappy}
                      onClick={() => void handleSetHappyHour(0)}
                      className="game-btn game-btn-red h-10 text-xs"
                    >
                      {t('btn_close')}
                    </button>
                  </div>
                </div>

                {/* Raffle Jackpot Draw Control Card */}
                {activeRaffle && (
                  <div className="game-panel p-5 space-y-3 border border-[#38BDF8]/40">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Ticket className="w-4 h-4 text-[#FBBF24]" />
                        <h2 className="text-sm font-bold text-white">
                          {L('র‍্যাফেল জ্যাকপট ড্র কন্ট্রোল', 'Raffle Jackpot Draw Control', 'रैफ़ल जैकपॉट ड्रॉ नियंत्रण')}
                        </h2>
                      </div>
                      <span className="text-[11px] font-mono-num font-bold text-[#38BDF8]">
                        {activeRaffle.title}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="game-subpanel p-2.5">
                        <p className="text-[10px] text-[#94A3B8]">
                          {L('জ্যাকপট পুল', 'Jackpot Pool', 'जैकपॉट पूल')}
                        </p>
                        <p className="font-extrabold text-[#FBBF24] font-mono-num">
                          {activeRaffle.jackpot_pool}
                        </p>
                      </div>
                      <div className="game-subpanel p-2.5">
                        <p className="text-[10px] text-[#94A3B8]">
                          {L('বিক্রিত টিকিট', 'Tickets Sold', 'बिके टिकट')}
                        </p>
                        <p className="font-extrabold text-white font-mono-num">
                          {activeRaffle.total_tickets}
                        </p>
                      </div>
                      <div className="game-subpanel p-2.5">
                        <p className="text-[10px] text-[#94A3B8]">
                          {L('অংশগ্রহণকারী', 'Participants', 'प्रतिभागी')}
                        </p>
                        <p className="font-extrabold text-[#4ADE80] font-mono-num">
                          {activeRaffle.participants_count}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={drawingRaffle || activeRaffle.total_tickets < 1}
                      onClick={() => void handleDrawRaffle()}
                      className="game-btn game-btn-gold w-full h-10 text-xs"
                    >
                      <Crown className="w-4 h-4" />
                      {drawingRaffle
                        ? L('ড্র হচ্ছে...', 'Drawing...', 'ड्रॉ हो रहा है...')
                        : activeRaffle.total_tickets < 1
                        ? L('এখনো কোনো টিকিট বিক্রি হয়নি', 'No tickets sold yet', 'अभी तक कोई टिकट नहीं बिका')
                        : L(
                            'লটারি ড্র করুন ও বিজয়ী ঘোষণা দিন',
                            'Draw Raffle & Announce Winner',
                            'रैफ़ल ड्रॉ करें व विजेता घोषित करें'
                          )}
                    </button>

                    {raffleHistory.length > 0 && (
                      <div className="pt-2 border-t border-[#2B3E66] space-y-1.5 text-[11px]">
                        <p className="font-bold text-[#94A3B8]">
                          {L('সর্বশেষ র‍্যাফেল বিজয়ী', 'Latest Raffle Winners', 'हाल के रैफ़ल विजेता')}
                        </p>
                        {raffleHistory.slice(0, 3).map((rec) => (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between text-[#CBD5E1]"
                          >
                            <span className="truncate">
                              {rec.title}: {rec.winner_name} ({rec.winner_uid})
                            </span>
                            <span className="font-mono-num font-bold text-[#4ADE80] shrink-0">
                              +{rec.winner_prize}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Weekly Leaderboard Prize Payout Card */}
                <div className="game-panel p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Crown className="w-4 h-4 text-[#FBBF24]" />
                      <h2 className="text-sm font-bold text-white">
                        {L(
                          'সাপ্তাহিক লিডারবোর্ড পুরস্কার বিতরণ',
                          'Weekly Leaderboard Prize Payout',
                          'साप्ताहिक लीडरबोर्ड पुरस्कार वितरण'
                        )}
                      </h2>
                    </div>
                    {currentUser.current_week && (
                      <span className="text-[11px] font-mono-num text-[#CBD5E1]">
                        {currentUser.current_week}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {L(
                      'সপ্তাহ শেষ হলে অটোমেটিক পুরস্কার দেওয়া হয়, অথবা চাইলে নিচের বাটনে ক্লিক করে চলতি সপ্তাহের টপ ৩ বিজয়ীকে এখনি পুরস্কার পাঠাতে পারবেন।',
                      'Prizes are distributed automatically at the end of the week, or click below to send prizes to the current Top 3 winners now.',
                      'सप्ताह समाप्त होने पर पुरस्कार अपने आप मिलते हैं, या आप नीचे क्लिक करके इस सप्ताह के शीर्ष 3 विजेताओं को अभी पुरस्कार भेज सकते हैं।'
                    )}
                  </p>
                  {(() => {
                    const alreadyAwardedCurrent = Boolean(
                      currentUser.current_week &&
                        weeklyPrizeHistory.some((r) => r.week === currentUser.current_week)
                    );
                    return (
                      <button
                        type="button"
                        disabled={awardingWeekly || alreadyAwardedCurrent}
                        onClick={() => void handleAwardWeeklyNow()}
                        className="game-btn game-btn-gold w-full h-10 text-xs"
                      >
                        <Crown className="w-4 h-4" />
                        {alreadyAwardedCurrent
                          ? L(
                              'চলতি সপ্তাহের পুরস্কার দেওয়া হয়েছে',
                              'Current Week Already Awarded',
                              'इस सप्ताह के पुरस्कार दिए जा चुके हैं'
                            )
                          : awardingWeekly
                          ? L('বিতরণ হচ্ছে...', 'Distributing...', 'वितरण हो रहा है...')
                          : L(
                              'চলতি সপ্তাহের পুরস্কার এখনি দিন',
                              'Distribute Weekly Prizes Now',
                              'साप्ताहिक पुरस्कार अभी भेजें'
                            )}
                      </button>
                    );
                  })()}

                  {weeklyPrizeHistory.length > 0 && (
                    <div className="pt-2 border-t border-[#2B3E66] space-y-2">
                      <p className="text-[11px] font-bold text-[#94A3B8]">
                        {L('সাম্প্রতিক পুরস্কার ইতিহাস', 'Recent Prize History', 'हाल का पुरस्कार इतिहास')}
                      </p>
                      {weeklyPrizeHistory.slice(0, 3).map((rec) => (
                        <div
                          key={rec.week}
                          className="rounded-lg bg-[#0D1526] border border-[#253659] px-3 py-2 text-[11px]"
                        >
                          <div className="flex items-center justify-between font-mono-num text-[#FBBF24] font-bold">
                            <span>{rec.week}</span>
                            <span>
                              {rec.winners.length} {L('বিজয়ী', 'winners', 'विजेता')}
                            </span>
                          </div>
                          <div className="mt-1 space-y-0.5 text-[#CBD5E1]">
                            {rec.winners.map((w) => (
                              <div key={w.uid} className="flex items-center justify-between">
                                <span className="truncate">
                                  #{w.rank} {w.name}
                                </span>
                                <span className="font-mono-num text-[#4ADE80] shrink-0">
                                  +{w.prize_coins} {t('coins_unit')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Admin Broadcast Notification Card */}
                <form
                  onSubmit={handleSendBroadcast}
                  className="game-panel p-5 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#38BDF8]" />
                    <h2 className="text-sm font-bold text-white">
                      {L(
                        'সকল ইউজারকে লাইভ নোটিফিকেশন পাঠান (🔔)',
                        'Send Live Notification to All Users (🔔)',
                        'सभी यूज़र्स को लाइव नोटिफिकेशन भेजें (🔔)'
                      )}
                    </h2>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L('নোটিফিকেশন শিরোনাম', 'Notification Title', 'नोटिफिकेशन शीर्षक')}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={broadcastTitle}
                        onChange={(e) => setBroadcastTitle(e.target.value)}
                        placeholder={L(
                          'যেমন: নতুন প্রোমো কোড এসেছে!',
                          'e.g., New Promo Code Available!',
                          'जैसे: नया प्रोमो कोड आ गया है!'
                        )}
                        className="game-input w-full h-10 px-3"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L('বিস্তারিত বার্তা', 'Message Details', 'संदेश विवरण')}
                      </label>
                      <textarea
                        required
                        rows={3}
                        maxLength={240}
                        value={broadcastMessage}
                        onChange={(e) => setBroadcastMessage(e.target.value)}
                        placeholder={L(
                          'সকল ইউজারদের বেল আইকনে এই বার্তা পৌঁছে যাবে...',
                          'This message will appear in every user bell inbox...',
                          'यह संदेश सभी यूज़र्स के बेल आइकन में दिखाई देगा...'
                        )}
                        className="game-input w-full p-3 resize-none"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={sendingBroadcast}
                    className="game-btn game-btn-blue w-full h-11 text-sm"
                  >
                    <Send className="w-4 h-4" />
                    {sendingBroadcast
                      ? L('পাঠানো হচ্ছে...', 'Sending...', 'भेजा जा रहा है...')
                      : L('সকলকে নোটিফিকেশন পাঠান', 'Send Notification to All', 'सभी को नोटिफिकेशन भेजें')}
                  </button>
                </form>

                {/* Admin Password & Email Change Card */}
                <form
                  onSubmit={handleChangeAdminPassword}
                  className="game-panel p-5 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#FBBF24]" />
                    <h2 className="text-sm font-bold text-white">
                      {L(
                        'অ্যাডমিন পাসওয়ার্ড ও ইমেইল পরিবর্তন',
                        'Change Admin Email & Password',
                        'एडमिन ईमेल और पासवर्ड बदलें'
                      )}
                    </h2>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L('অ্যাডমিন ইমেইল', 'Admin Email', 'एडमिन ईमेल')}
                      </label>
                      <input
                        type="email"
                        required
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        className="game-input w-full h-10 px-3"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L('বর্তমান পাসওয়ার্ড', 'Current Password', 'वर्तमान पासवर्ड')}
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder={L('বর্তমান পাসওয়ার্ড দিন', 'Enter current password', 'वर्तमान पासवर्ड दर्ज करें')}
                        className="game-input w-full h-10 px-3"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L(
                          'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)',
                          'New Password (min 6 chars)',
                          'नया पासवर्ड (कम से कम 6 अक्षर)'
                        )}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={L('নতুন পাসওয়ার্ড দিন', 'Enter new password', 'नया पासवर्ड दर्ज करें')}
                        className="game-input w-full h-10 px-3"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#E2E8F0] mb-1">
                        {L('নতুন পাসওয়ার্ড আবার দিন', 'Confirm New Password', 'नया पासवर्ड दोबारा दर्ज करें')}
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={L('পাসওয়ার্ড নিশ্চিত করুন', 'Confirm password', 'पासवर्ड की पुष्टि करें')}
                        className="game-input w-full h-10 px-3"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={changingPass}
                    className="game-btn game-btn-gold w-full h-11 text-sm"
                  >
                    {changingPass
                      ? L('আপডেট হচ্ছে...', 'Updating...', 'अपडेट हो रहा है...')
                      : L('পাসওয়ার্ড পরিবর্তন করুন', 'Update Password', 'पासवर्ड बदलें')}
                  </button>
                </form>

                {/* cPanel Guide & Backup Card */}
                <div className="game-panel p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Server className="w-4 h-4 text-[#4ADE80]" />
                      <h2 className="text-sm font-bold text-white">
                        {L(
                          'cPanel হোস্টিং গাইড ও SQLite ব্যাকআপ',
                          'cPanel Hosting Guide & SQLite Backup',
                          'cPanel होस्टिंग गाइड और SQLite बैकअप'
                        )}
                      </h2>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingBackup}
                      onClick={() => void handleDownloadBackup()}
                      className="game-btn game-btn-green h-9 px-3 text-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadingBackup
                        ? L('তৈরি হচ্ছে...', 'Preparing...', 'तैयार हो रहा है...')
                        : L('ব্যাকআপ ডাউনলোড', 'Download Backup', 'बैकअप डाउनलोड')}
                    </button>
                  </div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {L(
                      'cPanel-এ আলাদা কোনো MySQL বা এক্সটার্নাল ডাটাবেস খুলতে হবে না। সব ইউজার, এড, বিকাশ/নগদ রিকুয়েস্ট ও সেটিংস সরাসরি আপনার অ্যাপ ফোল্ডারের data/admint.db SQLite ডাটাবেস ফাইলে নিরাপদভাবে সংরক্ষিত থাকে।',
                      'No separate MySQL or external database setup is required in cPanel. All users, ads, payment requests, and settings are stored automatically in data/admint.db inside your app folder.',
                      'cPanel में अलग से MySQL या बाहरी डेटाबेस बनाने की ज़रूरत नहीं है। सभी यूज़र, विज्ञापन, पेमेंट और सेटिंग्स आपके ऐप फ़ोल्डर के data/admint.db में सुरक्षित रहते हैं।'
                    )}
                  </p>
                  <ol className="text-xs text-[#E2E8F0] space-y-2 list-decimal pl-4">
                    <li>
                      {L(
                        'cPanel-এর অ্যাপ ফোল্ডারে (যেমন admint-app) অবশ্যই package.json, server.mjs এবং cpanel_dist/ (অথবা dist/) ফোল্ডার একসাথে আপলোড করুন। আপডেটের সময় আগের data/ ফোল্ডারটি রেখে দেবেন।',
                        'Upload package.json, server.mjs, and cpanel_dist/ (or dist/) together into your cPanel app folder (e.g., admint-app). Keep your existing data/ folder when updating.',
                        'अपने cPanel ऐप फ़ोल्डर (जैसे admint-app) में package.json, server.mjs और cpanel_dist/ (या dist/) एक साथ अपलोड करें। अपडेट करते समय पुराना data/ फ़ोल्डर सुरक्षित रखें।'
                      )}
                    </li>
                    <li>
                      {L(
                        'cPanel → Setup Node.js App এ গিয়ে Node.js 20 বা 22 নির্বাচন করুন।',
                        'Open cPanel → Setup Node.js App and select Node.js 20 or 22.',
                        'cPanel → Setup Node.js App में जाकर Node.js 20 या 22 चुनें।'
                      )}
                    </li>
                    <li>
                      {L(
                        'Application Startup File দিন: server.mjs (বা Node 22 হলে server.ts)।',
                        'Set Application Startup File to: server.mjs (or server.ts on Node 22+).',
                        'Application Startup File सेट करें: server.mjs (या Node 22+ पर server.ts)।'
                      )}
                    </li>
                    <li>
                      {L(
                        'Environment Variable যোগ করুন: NODE_ENV=production ও SESSION_SECRET (কমপক্ষে ১৬ অক্ষরের গোপন কী)।',
                        'Add Environment Variables: NODE_ENV=production and SESSION_SECRET (at least 16 secret characters).',
                        'Environment Variables जोड़ें: NODE_ENV=production और SESSION_SECRET (कम से कम 16 अक्षरों की गुप्त कुंजी)।'
                      )}
                    </li>
                    <li>
                      {L(
                        'package.json ফোল্ডারে থাকলে "Run NPM Install" বাটনে ক্লিক করে অ্যাপটি Start/Restart করুন (টার্মিনালের দরকার হবে না)।',
                        'With package.json in the folder, click "Run NPM Install" and Start/Restart the app.',
                        'फ़ोल्डर में package.json होने पर "Run NPM Install" पर क्लिक करें और ऐप Start/Restart करें।'
                      )}
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
